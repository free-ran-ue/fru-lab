package processor

import (
	"backend/constant"
	flctx "backend/internal/context"
	"backend/model"
	"context"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"
)

// reProfileID is a saved profile's ID (see newProfileID).
var reProfileID = regexp.MustCompile(`^[0-9a-f]{12}$`)

// isGnbTarget tells whether target materializes a gNB container: a
// profile gNB, gnb-<profile id>.
func isGnbTarget(target string) bool {
	return flctx.IsGnbInstance(target)
}

// runningGnb is a gNB that runs now and what it runs with.
type runningGnb struct {
	Target      string
	ProfileName string
	Core        string
	CoreNetwork string
	Sd          string
	GnbID       string
	N2Ip        string
	// external core: its own N3 address when it differs from N2
	N3Ip  string
	RanIp string
	// where its API and Xn listen (see apiIpOf)
	ApiIp string
}

// coreWithSlot is saved core network id; an external one saved before
// external cores had slots gets its slot now (and is saved with it).
func (p *Processor) coreWithSlot(id string) (*model.CoreNetwork, error) {
	n, err := p.FlContext.GetCoreNetwork(id)
	if err != nil || n == nil || n.IsFree5gc() || n.Slot >= 1 {
		return n, err
	}
	others, err := p.FlContext.ListCoreNetworks()
	if err != nil {
		return nil, err
	}
	if detail := assignExternalSlot(n, nil, others); detail != nil {
		return nil, errors.New(detail.Detail)
	}
	return n, p.FlContext.SaveCoreNetwork(n)
}

// apiIpOf is where gNB deployment d's API and Xn listen: recorded, else
// (a gNB deployed before that was) its N2 address.
func apiIpOf(d *model.GnbDeployment) string {
	if d.ApiIp != "" {
		return d.ApiIp
	}
	return d.N2Ip
}

// runningGnbs are the profile gNBs (by profile ID) that run now.
func (p *Processor) runningGnbs(ctx context.Context) ([]runningGnb, error) {
	var out []runningGnb
	ids, err := p.FlContext.ListGnbInstances()
	if err != nil {
		return nil, err
	}
	for _, id := range ids {
		target := flctx.GnbInstanceTarget(id)
		d := p.FlContext.GnbInstanceDeployment(id)
		if d == nil {
			continue
		}
		running, err := p.isTargetRunning(ctx, target)
		if err != nil {
			return nil, err
		}
		if running {
			out = append(out, runningGnb{
				Target: target, ProfileName: d.ProfileName, Core: d.Core, CoreNetwork: d.CoreNetwork, Sd: d.Sd,
				GnbID: d.GnbID, N2Ip: d.N2Ip, N3Ip: d.N3Ip, RanIp: d.RanIp, ApiIp: apiIpOf(d),
			})
		}
	}
	return out, nil
}

// pickUeGnb picks the gNB a UE serving sd attaches to among the running
// gNBs: the requested one, which must run; else the first one with its SD;
// else the first one. The problem is why there is none.
func pickUeGnb(sd, requested string, gnbs []runningGnb) (runningGnb, string) {
	if requested != "" {
		for _, g := range gnbs {
			if g.Target == requested {
				return g, ""
			}
		}
		if !isGnbTarget(requested) {
			return runningGnb{}, "Unknown gNB " + requested
		}
		return runningGnb{}, "gNB " + requested + " is not running"
	}
	for _, g := range gnbs {
		if g.Sd == sd {
			return g, ""
		}
	}
	if len(gnbs) > 0 {
		return gnbs[0], ""
	}
	return runningGnb{}, "Deploy a gNB first: no gNB is running"
}

// gnbDeployConflicts are why gNB profile prof cannot run next to the
// running gNBs: a gNB ID another one uses, or an external host address
// another external gNB listens on. (A lab-type gNB's N2 address is
// assigned on deploy, so it cannot clash.)
func gnbDeployConflicts(prof *model.GnbProfile, gnbs []runningGnb) []string {
	self := flctx.GnbInstanceTarget(prof.ID)
	var out []string
	for _, g := range gnbs {
		if g.Target == self {
			continue
		}
		if g.GnbID != "" && strings.EqualFold(g.GnbID, prof.GnbID) {
			out = append(out, fmt.Sprintf("gNB ID %s is used by running gNB %s (%s)", prof.GnbID, g.Target, g.ProfileName))
		}
		if prof.Core == model.GnbCoreExternal && g.Core == model.GnbCoreExternal {
			for _, a := range localAddrs(prof) {
				if a == g.N2Ip || (g.N3Ip != "" && a == g.N3Ip) {
					out = append(out, fmt.Sprintf("address %s is used by running gNB %s (%s)", a, g.Target, g.ProfileName))
				}
			}
		}
	}
	return out
}

func conflict(format string, args ...any) *model.ErrorDetail {
	return &model.ErrorDetail{HttpStatus: http.StatusConflict, Detail: fmt.Sprintf(format, args...)}
}

// gnbPlacement is where a gNB deploy goes.
type gnbPlacement struct {
	// the saved core network; nil for the lab free5GC or an external core
	// given by address
	coreNetwork *model.CoreNetwork
	// lab-type gNB: the cn-ran network it joins, and the deploy target
	// and name of the core that must run first; nil on an external core
	cnRan      *flctx.GnbCnRan
	coreTarget string
	coreName   string
}

// undeployable is the 409 of a gNB profile that does not make a deployable
// gNB.
func undeployable(prof *model.GnbProfile, detail *model.ErrorDetail) *model.ErrorDetail {
	detail.HttpStatus = http.StatusConflict
	detail.Detail = "gNB profile " + prof.Name + " cannot be deployed: " + detail.Detail
	return detail
}

// resolveGnbCore points prof at the core one deploy goes to and checks
// the profile for it. core empty is the profile's saved core network, or
// else the profile's own core; "lab" is the lab free5GC; anything else a
// saved core network's id (lookup reads one). On the lab free5GC and a
// free5gc-kind core network the gNB is lab-type: it joins that core's
// cn-ran network at an address assigned on deploy. On an external-kind
// core network it is external: the core's N2 / N3 addresses become the
// AMF / UPF, its N2 interface the host interface, and the profile's
// typed-in host IP is where it listens.
func resolveGnbCore(prof *model.GnbProfile, core string, lookup func(string) (*model.CoreNetwork, error)) (*gnbPlacement, *model.ErrorDetail) {
	if core == "" {
		core = prof.CoreNetwork
	}
	if core == "" && prof.Core == model.GnbCoreExternal {
		// an external core typed into the profile (before core network
		// records): it has no xn network for the gNB's API / Xn
		return nil, conflict("gNB profile %s dials an external core given by address; pick a saved external core network (Core Network → + Add network) in the profile", prof.Name)
	}
	if core == "" || core == model.GnbCoreLab {
		prof.Core, prof.CoreNetwork = model.GnbCoreLab, ""
		if detail := normalizeGnbProfile(prof); detail != nil {
			return nil, undeployable(prof, detail)
		}
		lab := flctx.LabCnRan()
		return &gnbPlacement{cnRan: &lab, coreTarget: constant.DEPLOY_TARGET_FREE5GC, coreName: model.LabCoreName}, nil
	}
	n, err := lookup(core)
	if err != nil {
		return nil, internal(err)
	}
	if n == nil {
		return nil, notFound("core network", core)
	}
	profileOnCoreNetwork(prof, n)
	if detail := normalizeGnbProfile(prof); detail != nil {
		return nil, undeployable(prof, detail)
	}
	if n.IsFree5gc() {
		on := flctx.CoreCnRan(n.ID, n.Slot)
		return &gnbPlacement{coreNetwork: n, cnRan: &on, coreTarget: flctx.CoreInstanceTarget(n.ID), coreName: n.Name}, nil
	}
	if !n.Enabled {
		return nil, conflict("core network %s is disabled; enable it on Core Network first", n.Name)
	}
	prof.AmfIp, prof.UpfIp = n.N2Ip, n.N3Ip
	if prof.HostInterface == "" {
		return nil, conflict("core network %s has no N2 interface: set the host interface that reaches its AMF on Core Network", n.Name)
	}
	if prof.LocalN2Ip == "" {
		return nil, conflict("gNB profile %s has no N2 address: type the gNB's own N2 address into gNB profile %s", prof.Name, prof.Name)
	}
	if n.Slot < 1 || n.Slot > flctx.MaxExternalSlot {
		return nil, conflict("core network %s has no slot yet; save it again on Core Network", n.Name)
	}
	xn := flctx.ExternalXnOf(n.ID, n.Slot)
	return &gnbPlacement{coreNetwork: n, cnRan: &xn}, nil
}

// DeployGnbProfileUp deploys the gNB of gNB profile profileID, on the
// profile's core or on `core` (see resolveGnbCore).
func (p *Processor) DeployGnbProfileUp(ctx context.Context, profileID, core string) (*model.ResponseDeployAction, *model.ErrorDetail) {
	if !reProfileID.MatchString(profileID) {
		return nil, notFound("gNB profile", profileID)
	}
	prof, err := p.FlContext.GetGnbProfile(profileID)
	if err != nil {
		return nil, internal(err)
	}
	if prof == nil {
		return nil, notFound("gNB profile", profileID)
	}
	placement, detail := resolveGnbCore(prof, core, p.coreWithSlot)
	if detail != nil {
		return nil, detail
	}
	target := flctx.GnbInstanceTarget(profileID)

	unlock := p.FlContext.LockGnbDeploys()
	defer unlock()

	if running, err := p.isTargetRunning(ctx, target); err != nil {
		return nil, internal(err)
	} else if running {
		return nil, conflict("gNB %s (%s) is already running; stop it first", prof.Name, target)
	}

	// a core fru-lab deploys must run first (an external core's gNB
	// addresses are checked by UpGnbInstance)
	if placement.coreTarget != "" {
		if detail := p.requireCoreRunning(ctx, placement, prof.Name); detail != nil {
			return nil, detail
		}
	}
	gnbs, err := p.runningGnbs(ctx)
	if err != nil {
		return nil, internal(err)
	}
	if problems := gnbDeployConflicts(prof, gnbs); len(problems) > 0 {
		return nil, conflict("Cannot deploy gNB %s: %s", prof.Name, strings.Join(problems, "; "))
	}

	d, err := p.FlContext.UpGnbInstance(ctx, prof, placement.cnRan)
	if err != nil {
		p.ProcLog.Errorf("Failed to deploy %s with profile %q: %v", target, prof.Name, err)
		return nil, &model.ErrorDetail{
			HttpStatus: http.StatusInternalServerError,
			Detail:     "Failed to deploy gNB " + prof.Name + ", so it was taken down again: " + err.Error(),
		}
	}
	return &model.ResponseDeployAction{
		Message: fmt.Sprintf("Deploy started for gNB %s (%s, N2 %s, UEs dial %s)", prof.Name, target, d.N2Ip, d.RanIp),
	}, nil
}

// requireCoreRunning checks that the core a lab-type gNB registers with
// runs: a gNB with no core to register against just fails to connect.
func (p *Processor) requireCoreRunning(ctx context.Context, placement *gnbPlacement, gnbName string) *model.ErrorDetail {
	status, err := p.targetStatus(ctx, placement.coreTarget)
	if err != nil {
		p.ProcLog.Warnf("Failed to check the status of %s before deploying a gNB: %v", placement.coreTarget, err)
		return nil
	}
	if status != "running" {
		return conflict("free5GC core %s is not running; deploy it before deploying gNB %s on it", placement.coreName, gnbName)
	}
	return nil
}

// DeployGnbProfileDown stops the gNB of gNB profile profileID and removes
// it from the list.
func (p *Processor) DeployGnbProfileDown(ctx context.Context, profileID string) (*model.ResponseDeployAction, *model.ErrorDetail) {
	if !reProfileID.MatchString(profileID) {
		return nil, notFound("gNB", profileID)
	}
	target := flctx.GnbInstanceTarget(profileID)
	if detail := p.checkStopDependents(ctx, target); detail != nil {
		return nil, detail
	}
	if err := p.FlContext.DownGnbInstance(ctx, profileID); err != nil {
		p.ProcLog.Errorf("Failed to stop %s: %v", target, err)
		return nil, &model.ErrorDetail{HttpStatus: http.StatusInternalServerError, Detail: "Failed to stop " + target + ": " + err.Error()}
	}
	return &model.ResponseDeployAction{Message: "Stopped " + target}, nil
}

// DeployGnbList lists the deployed profile gNBs.
func (p *Processor) DeployGnbList(ctx context.Context) (*model.ResponseDeployGnbList, *model.ErrorDetail) {
	ids, err := p.FlContext.ListGnbInstances()
	if err != nil {
		return nil, internal(err)
	}
	out := &model.ResponseDeployGnbList{Instances: make([]model.GnbInstance, 0, len(ids))}
	for _, id := range ids {
		target := flctx.GnbInstanceTarget(id)
		result, err := p.FlContext.Status(ctx, target)
		if err != nil {
			p.ProcLog.Warnf("Failed to get status for %s: %v", target, err)
			continue
		}
		inst := model.GnbInstance{
			Instance:     target,
			ProfileID:    id,
			Status:       aggregateServiceStatus(result.Services),
			Services:     result.Services,
			LastDeployed: result.LastDeployed,
		}
		if d := p.FlContext.GnbInstanceDeployment(id); d != nil {
			inst.Gnb = *d
		}
		out.Instances = append(out.Instances, inst)
	}
	return out, nil
}

// DeployGnbProfileLogs is the recent log of the gNB of profile profileID.
func (p *Processor) DeployGnbProfileLogs(ctx context.Context, profileID string) (*model.ResponseDeployLogs, *model.ErrorDetail) {
	if !reProfileID.MatchString(profileID) {
		return nil, notFound("gNB", profileID)
	}
	return p.DeployLogs(ctx, flctx.GnbInstanceTarget(profileID), nil)
}

// UeInstanceID is the UE instance of a UE profile, imsi-<mcc><mnc><msin>.
func UeInstanceID(prof *model.UeProfile) string {
	return "imsi-" + prof.Mcc + prof.Mnc + prof.Msin
}

// DeployUeProfileUp deploys the UE of UE profile profileID onto gNB gnb
// (a gNB target), or one fru-lab picks when gnb is empty.
func (p *Processor) DeployUeProfileUp(ctx context.Context, profileID, gnb string) (*model.ResponseDeployAction, *model.ErrorDetail) {
	prof, err := p.FlContext.GetUeProfile(profileID)
	if err != nil {
		return nil, internal(err)
	}
	if prof == nil {
		return nil, notFound("UE profile", profileID)
	}
	if detail := normalizeUeProfile(prof); detail != nil {
		detail.HttpStatus = http.StatusConflict
		detail.Detail = "UE profile " + prof.Name + " cannot be deployed: " + detail.Detail
		return nil, detail
	}
	instance := UeInstanceID(prof)
	if running, err := p.ueRunning(ctx, instance); err != nil {
		return nil, internal(err)
	} else if running {
		return nil, conflict("UE %s (%s) is already running; stop it first", prof.Name, instance)
	}
	// no gNB picked for this deploy: the profile's preset one; "auto"
	// skips the preset and picks by SD
	switch {
	case gnb == "auto":
		gnb = ""
	case gnb == "" && prof.GnbProfileID != "":
		gnb = flctx.GnbInstanceTarget(prof.GnbProfileID)
	}
	return p.deployUe(ctx, instance, gnb, &flctx.UeInstanceConfig{
		Mcc: prof.Mcc, Mnc: prof.Mnc, Msin: prof.Msin,
		PermanentKey: prof.PermanentKey, OpValue: prof.OpValue, Amf: prof.Amf, Sqn: prof.Sqn,
		Dnn: prof.Dnn, Sst: prof.Sst, Sd: prof.Sd,
	})
}

func (p *Processor) ueRunning(ctx context.Context, instance string) (bool, error) {
	ids, err := p.FlContext.ListUeInstances()
	if err != nil {
		return false, err
	}
	for _, id := range ids {
		if id != instance {
			continue
		}
		result, err := p.FlContext.StatusUe(ctx, instance)
		if err != nil {
			return false, err
		}
		return aggregateServiceStatus(result.Services) != "stopped", nil
	}
	return false, nil
}

// HostInterfaces lists the host's interfaces with an IPv4 address an
// external-core gNB can listen on (see context.HostInterfaces).
func (p *Processor) HostInterfaces() ([]model.HostInterface, *model.ErrorDetail) {
	list, err := flctx.HostInterfaces()
	if err != nil {
		return nil, internal(err)
	}
	return list, nil
}

// localAddrs are an external-core gNB profile's own N2 and N3 addresses
// (one when they are the same).
func localAddrs(prof *model.GnbProfile) []string {
	var out []string
	if n2, _, ok := prof.LocalN2(); ok {
		out = append(out, n2.Addr().String())
	}
	if n3, _, ok := prof.LocalN3(); ok && (len(out) == 0 || n3.Addr().String() != out[0]) {
		out = append(out, n3.Addr().String())
	}
	return out
}
