package processor

import (
	flctx "backend/internal/context"
	"backend/model"
	"context"
	"fmt"
	"math"
	"net"
	"net/http"
	"regexp"
	"slices"
	"strings"
)

var (
	reDigits = func(min, max int) *regexp.Regexp {
		return regexp.MustCompile(fmt.Sprintf(`^[0-9]{%d,%d}$`, min, max))
	}
	reMcc     = reDigits(3, 3)
	reMnc     = reDigits(2, 3)
	reMsin    = reDigits(9, 10)
	reSst     = regexp.MustCompile(`^[0-9]{1,3}$`)
	reHex     = func(n int) *regexp.Regexp { return regexp.MustCompile(fmt.Sprintf(`^[0-9a-fA-F]{%d}$`, n)) }
	reSd      = reHex(6)
	reGnbID   = reHex(6)
	reTac     = reHex(6)
	reKey     = reHex(32)
	reAmf     = reHex(4)
	reSqn     = reHex(12)
	logLevels = map[string]bool{"error": true, "warn": true, "info": true, "debug": true, "trace": true, "test": true}
)

func bad(format string, args ...any) *model.ErrorDetail {
	return &model.ErrorDetail{HttpStatus: http.StatusBadRequest, Detail: fmt.Sprintf(format, args...)}
}

func notFound(what, id string) *model.ErrorDetail {
	return &model.ErrorDetail{HttpStatus: http.StatusNotFound, Detail: what + " " + id + " not found"}
}

func internal(err error) *model.ErrorDetail {
	return &model.ErrorDetail{HttpStatus: http.StatusInternalServerError, Detail: err.Error()}
}

// normalizeGnbProfile fills defaults and checks every field.
//
// Stored forms: core lab is the lab free5GC (coreNetwork empty) or a
// free5gc-kind core network (coreNetwork its id) - the N2/N3 address is
// assigned on deploy, so n2Ip and every external field are cleared. Core
// external is either given by address (amfIp / upfIp / hostInterface /
// hostIp) or an external-kind core network (coreNetwork its id; amfIp /
// upfIp come from the core on deploy and are cleared, hostInterface is
// the core's N2 interface, hostIp is typed in and may still be empty).
// Which kind coreNetwork is, is checked against the saved core networks
// by applyProfileCoreNetwork, not here.
func normalizeGnbProfile(p *model.GnbProfile) *model.ErrorDetail {
	p.Name = strings.TrimSpace(p.Name)
	if p.Name == "" {
		return bad("name is required")
	}
	if p.GnbName == "" {
		p.GnbName = "gNB"
	}
	if p.LogLevel == "" {
		p.LogLevel = "info"
	}
	model.FillGnbRadio(p)
	if p.Core == "" {
		p.Core = model.GnbCoreLab
	}
	p.GnbID = strings.ToLower(p.GnbID)
	switch {
	case !reGnbID.MatchString(p.GnbID):
		return bad("gnbId must be 6 hex digits")
	case !reMcc.MatchString(p.Mcc):
		return bad("mcc must be 3 digits")
	case !reMnc.MatchString(p.Mnc):
		return bad("mnc must be 2 or 3 digits")
	case !reTac.MatchString(p.Tac):
		return bad("tac must be 6 hex digits")
	case !reSst.MatchString(p.Sst):
		return bad("sst must be a number")
	case p.Sd != "" && !reSd.MatchString(p.Sd):
		return bad("sd must be 6 hex digits")
	case !logLevels[p.LogLevel]:
		return bad("unknown log level %s", p.LogLevel)
	case !inRange(p.SsbPower, model.SsbPowerMin, model.SsbPowerMax):
		return bad("ssbPower must be %g to %g dBm", model.SsbPowerMin, model.SsbPowerMax)
	case !inRange(p.Frequency, model.FrequencyMin, model.FrequencyMax):
		return bad("frequency must be %g to %g MHz", model.FrequencyMin, model.FrequencyMax)
	case !inRange(p.PathLossExponent, model.PleMin, model.PleMax):
		return bad("pathLossExponent must be %g to %g", model.PleMin, model.PleMax)
	}
	switch p.Core {
	case model.GnbCoreLab:
		// the N2/N3 address is assigned on deploy; an old profile's n2Ip
		// is dropped
		p.AmfIp, p.AmfPort, p.UpfIp, p.UpfPort, p.HostIp, p.HostInterface, p.N2Ip = "", 0, "", 0, "", "", ""
	case model.GnbCoreExternal:
		p.N2Ip = ""
		if p.AmfPort == 0 {
			p.AmfPort = 38412
		}
		if p.UpfPort == 0 {
			p.UpfPort = 2152
		}
		p.HostInterface = strings.TrimSpace(p.HostInterface)
		p.HostN3Interface = strings.TrimSpace(p.HostN3Interface)
		// a profile from before localN2Ip: its host address is the N2 one
		if strings.TrimSpace(p.LocalN2Ip) == "" && strings.TrimSpace(p.HostIp) != "" {
			p.LocalN2Ip = p.HostIp
		}
		p.HostIp = ""
		for _, f := range []struct {
			name string
			v    *string
		}{{"localN2Ip", &p.LocalN2Ip}, {"localN3Ip", &p.LocalN3Ip}} {
			*f.v = strings.TrimSpace(*f.v)
			if *f.v == "" {
				continue
			}
			pr, err := model.ParseLocalIp(*f.v)
			if err != nil {
				return bad("%s: %v", f.name, err)
			}
			// the gNB joins a macvlan network for the address's subnet
			if pr.Bits() > 30 {
				return bad("%s needs its prefix length (the subnet it is on), like 192.168.20.10/24", f.name)
			}
			*f.v = pr.String()
		}
		if p.LocalN3Ip == p.LocalN2Ip {
			p.LocalN3Ip = ""
		}
		// on a saved core network the AMF / UPF and the interfaces come
		// from that core on deploy; the N2 address may still be empty here
		// (it is required on deploy)
		if p.CoreNetwork != "" {
			p.AmfIp, p.UpfIp = "", ""
			break
		}
		for _, f := range []struct{ name, ip string }{{"amfIp", p.AmfIp}, {"upfIp", p.UpfIp}} {
			if net.ParseIP(f.ip) == nil {
				return bad("%s must be an IP address", f.name)
			}
		}
		if p.HostInterface == "" {
			return bad("hostInterface is required on an external core")
		}
		if p.LocalN2Ip == "" {
			return bad("localN2Ip is required on an external core")
		}
	default:
		return bad("core must be %q or %q", model.GnbCoreLab, model.GnbCoreExternal)
	}
	return nil
}

// normalizeUeProfile fills defaults and checks every field.
func normalizeUeProfile(p *model.UeProfile) *model.ErrorDetail {
	p.Name = strings.TrimSpace(p.Name)
	if p.Name == "" {
		return bad("name is required")
	}
	if p.Dnn == "" {
		p.Dnn = "internet"
	}
	switch {
	case !reMcc.MatchString(p.Mcc):
		return bad("mcc must be 3 digits")
	case !reMnc.MatchString(p.Mnc):
		return bad("mnc must be 2 or 3 digits")
	case !reMsin.MatchString(p.Msin):
		return bad("msin must be 9 or 10 digits")
	case !reKey.MatchString(p.PermanentKey):
		return bad("permanentKey must be 32 hex digits")
	case !reKey.MatchString(p.OpValue):
		return bad("opValue (OPc) must be 32 hex digits")
	case !reAmf.MatchString(p.Amf):
		return bad("amf must be 4 hex digits")
	case !reSqn.MatchString(p.Sqn):
		return bad("sqn must be 12 hex digits")
	case !reSst.MatchString(p.Sst):
		return bad("sst must be a number")
	case p.Sd != "" && !reSd.MatchString(p.Sd):
		return bad("sd must be 6 hex digits")
	}
	return nil
}

func (p *Processor) ListGnbProfiles() ([]model.GnbProfile, *model.ErrorDetail) {
	list, err := p.FlContext.ListGnbProfiles()
	if err != nil {
		return nil, internal(err)
	}
	return list, nil
}

func (p *Processor) SaveGnbProfile(id string, prof *model.GnbProfile) (*model.GnbProfile, *model.ErrorDetail) {
	if id != "" {
		existing, err := p.FlContext.GetGnbProfile(id)
		if err != nil {
			return nil, internal(err)
		}
		if existing == nil {
			return nil, notFound("gNB profile", id)
		}
	}
	prof.ID = id
	if detail := p.applyProfileCoreNetwork(prof); detail != nil {
		return nil, detail
	}
	if detail := normalizeGnbProfile(prof); detail != nil {
		return nil, detail
	}
	others, err := p.FlContext.ListGnbProfiles()
	if err != nil {
		return nil, internal(err)
	}
	if detail := conflictDetail(gnbConflicts(prof, others)); detail != nil {
		return nil, detail
	}
	if err := p.FlContext.SaveGnbProfile(prof); err != nil {
		return nil, internal(err)
	}
	return prof, nil
}

// DeleteGnbProfile removes a gNB profile, forgets its gNB instance (what is
// left of its compose project, its working dir and macvlan networks, which
// would otherwise keep it listed as a stopped gNB with no profile) and
// releases its IPAM leases (which it kept while stopped, to get the same
// addresses back). A running gNB must be stopped first.
func (p *Processor) DeleteGnbProfile(ctx context.Context, id string) *model.ErrorDetail {
	if !reProfileID.MatchString(id) {
		if err := p.FlContext.DeleteGnbProfile(id); err != nil {
			return internal(err)
		}
		return nil
	}
	target := flctx.GnbInstanceTarget(id)
	unlock := p.FlContext.LockGnbDeploys()
	defer unlock()
	if running, err := p.isTargetRunning(ctx, target); err != nil {
		return internal(err)
	} else if running {
		return conflict("gNB %s is running; stop it first", target)
	}
	if err := p.FlContext.DeleteGnbProfile(id); err != nil {
		return internal(err)
	}
	if ids, err := p.FlContext.ListGnbInstances(); err != nil {
		p.ProcLog.Warnf("Failed to list gNB instances while deleting profile %s: %v", id, err)
	} else if slices.Contains(ids, id) {
		if err := p.FlContext.DownGnbInstance(ctx, id); err != nil {
			p.ProcLog.Warnf("Failed to remove %s of deleted profile %s: %v", target, id, err)
		}
	}
	if err := p.FlContext.IpamReleaseOwner(target); err != nil {
		p.ProcLog.Warnf("Failed to release the addresses of gNB profile %s: %v", id, err)
	}
	return nil
}

// applyProfileCoreNetwork makes prof's core follow its saved core network:
// a free5gc-kind one keeps the gNB lab-type (on that core's cn-ran
// network), an external-kind one makes it external on the core's N2
// interface. See normalizeGnbProfile for the stored forms.
func (p *Processor) applyProfileCoreNetwork(prof *model.GnbProfile) *model.ErrorDetail {
	prof.CoreNetwork = strings.TrimSpace(prof.CoreNetwork)
	if prof.CoreNetwork == "" {
		return nil
	}
	n, err := p.FlContext.GetCoreNetwork(prof.CoreNetwork)
	if err != nil {
		return internal(err)
	}
	if n == nil {
		return bad("core network %s does not exist", prof.CoreNetwork)
	}
	profileOnCoreNetwork(prof, n)
	return nil
}

// profileOnCoreNetwork sets prof's core for core network n.
func profileOnCoreNetwork(prof *model.GnbProfile, n *model.CoreNetwork) {
	prof.CoreNetwork = n.ID
	if n.IsFree5gc() {
		prof.Core = model.GnbCoreLab
		return
	}
	if prof.Core != model.GnbCoreExternal {
		// coming from lab: the ports are the defaults
		prof.AmfPort, prof.UpfPort = 0, 0
	}
	prof.Core = model.GnbCoreExternal
	prof.HostInterface = n.N2Interface
	prof.HostN3Interface = n.N3Interface
}

func (p *Processor) RenderGnbProfile(prof *model.GnbProfile) (*model.ResponseRenderedConfig, *model.ErrorDetail) {
	if prof.Name == "" {
		prof.Name = "preview"
	}
	if detail := p.applyProfileCoreNetwork(prof); detail != nil {
		return nil, detail
	}
	if detail := normalizeGnbProfile(prof); detail != nil {
		return nil, detail
	}
	// a deployed gNB shows what it runs with; a stopped one the addresses
	// it keeps leased (it gets them back on deploy)
	var deployed *model.GnbDeployment
	var n2Lease, ranLease, xnLease flctx.IpamLease
	var hasN2Lease, hasRanLease, hasXnLease bool
	if reProfileID.MatchString(prof.ID) {
		deployed = p.FlContext.GnbInstanceDeployment(prof.ID)
		target := flctx.GnbInstanceTarget(prof.ID)
		n2Lease, hasN2Lease, _ = p.FlContext.Lookup(target, flctx.LeaseRoleN2)
		ranLease, hasRanLease, _ = p.FlContext.Lookup(target, flctx.LeaseRoleRan)
		xnLease, hasXnLease, _ = p.FlContext.Lookup(target, flctx.LeaseRoleXn)
	}
	ranIp := flctx.GnbRanIpPreview
	switch {
	case deployed != nil && deployed.RanIp != "":
		ranIp = deployed.RanIp
	case hasRanLease:
		ranIp = ranLease.Addr
	}
	switch {
	case prof.Core != model.GnbCoreExternal:
		on := flctx.LabCnRan()
		if prof.CoreNetwork != "" {
			n, err := p.FlContext.GetCoreNetwork(prof.CoreNetwork)
			if err != nil {
				return nil, internal(err)
			}
			if n != nil && n.IsFree5gc() {
				on = flctx.CoreCnRan(n.ID, n.Slot)
			}
		}
		prof.AmfIp, prof.UpfIp, prof.N2Ip = on.AmfIp, on.UpfIp, on.N2Preview()
		switch {
		case deployed != nil && deployed.Core != model.GnbCoreExternal && deployed.CoreNetwork == on.CoreNetwork && deployed.N2Ip != "":
			prof.N2Ip = deployed.N2Ip
		case hasN2Lease && n2Lease.Pool == on.PoolID():
			prof.N2Ip = n2Lease.Addr
		}
	case prof.CoreNetwork != "":
		n, err := p.FlContext.GetCoreNetwork(prof.CoreNetwork)
		if err != nil || n == nil {
			break
		}
		prof.AmfIp, prof.UpfIp = n.N2Ip, n.N3Ip
		// its API / Xn address on the core's xn network: the one it runs
		// with, the one it keeps leased, else the first it would get (a
		// core without a slot yet gets one on the first deploy)
		slot := n.Slot
		if slot < 1 {
			if others, err := p.FlContext.ListCoreNetworks(); err == nil {
				c := *n
				if assignExternalSlot(&c, nil, others) == nil {
					slot = c.Slot
				}
			}
		}
		xn := flctx.ExternalXnOf(n.ID, slot)
		prof.N2Ip = xn.XnPreview()
		switch {
		case deployed != nil && deployed.Core == model.GnbCoreExternal && deployed.CoreNetwork == n.ID && deployed.ApiIp != "":
			prof.N2Ip = deployed.ApiIp
		case hasXnLease && xnLease.Pool == xn.PoolID():
			prof.N2Ip = xnLease.Addr
		}
	}
	yaml, err := flctx.RenderGnbConfig(prof, ranIp)
	if err != nil {
		return nil, internal(err)
	}
	return &model.ResponseRenderedConfig{Yaml: yaml}, nil
}

func (p *Processor) ListUeProfiles() ([]model.UeProfile, *model.ErrorDetail) {
	list, err := p.FlContext.ListUeProfiles()
	if err != nil {
		return nil, internal(err)
	}
	return list, nil
}

func (p *Processor) SaveUeProfile(id string, prof *model.UeProfile) (*model.UeProfile, *model.ErrorDetail) {
	if id != "" {
		existing, err := p.FlContext.GetUeProfile(id)
		if err != nil {
			return nil, internal(err)
		}
		if existing == nil {
			return nil, notFound("UE profile", id)
		}
	}
	prof.ID = id
	if detail := normalizeUeProfile(prof); detail != nil {
		return nil, detail
	}
	others, err := p.FlContext.ListUeProfiles()
	if err != nil {
		return nil, internal(err)
	}
	if detail := conflictDetail(ueConflicts(prof, others)); detail != nil {
		return nil, detail
	}
	if err := p.FlContext.SaveUeProfile(prof); err != nil {
		return nil, internal(err)
	}
	return prof, nil
}

// DeleteUeProfile removes a UE profile and forgets its UE instance (its
// stopped container and working dir), which would otherwise stay listed as
// a UE with no profile. A running UE must be stopped first; an instance
// another profile still maps to (same IMSI) is kept.
func (p *Processor) DeleteUeProfile(ctx context.Context, id string) *model.ErrorDetail {
	prof, err := p.FlContext.GetUeProfile(id)
	if err != nil {
		return internal(err)
	}
	instance := ""
	if prof != nil {
		instance = UeInstanceID(prof)
		if running, err := p.ueRunning(ctx, instance); err != nil {
			return internal(err)
		} else if running {
			return conflict("UE %s (%s) is running; stop it first", prof.Name, instance)
		}
		all, err := p.FlContext.ListUeProfiles()
		if err != nil {
			return internal(err)
		}
		for _, o := range all {
			if o.ID != id && UeInstanceID(&o) == instance {
				instance = ""
				break
			}
		}
	}
	if err := p.FlContext.DeleteUeProfile(id); err != nil {
		return internal(err)
	}
	if instance != "" {
		if err := p.FlContext.RemoveUeInstance(ctx, instance); err != nil {
			p.ProcLog.Warnf("Failed to remove UE instance %s of deleted profile %s: %v", instance, id, err)
		}
	}
	return nil
}

// RenderUeProfile is the uecfg.yaml of the profile's UE, dialing the gNB
// a deploy would pick now (or the first address of the gNB range).
func (p *Processor) RenderUeProfile(ctx context.Context, prof *model.UeProfile) (*model.ResponseRenderedConfig, *model.ErrorDetail) {
	if prof.Name == "" {
		prof.Name = "preview"
	}
	if detail := normalizeUeProfile(prof); detail != nil {
		return nil, detail
	}
	ranIp := flctx.GnbRanIpPreview
	if gnbs, err := p.runningGnbs(ctx); err == nil {
		if g, problem := pickUeGnb(prof.Sd, "", gnbs); problem == "" {
			ranIp = g.RanIp
		}
	}
	yaml, err := flctx.RenderUeConfig(&flctx.UeInstanceConfig{
		Mcc: prof.Mcc, Mnc: prof.Mnc, Msin: prof.Msin,
		PermanentKey: prof.PermanentKey, OpValue: prof.OpValue, Amf: prof.Amf, Sqn: prof.Sqn,
		Dnn: prof.Dnn, Sst: prof.Sst, Sd: prof.Sd, RanIp: ranIp,
	})
	if err != nil {
		return nil, internal(err)
	}
	return &model.ResponseRenderedConfig{Yaml: yaml}, nil
}

// inRange tells whether v is a number in [lo, hi].
func inRange(v, lo, hi float64) bool {
	return !math.IsNaN(v) && v >= lo && v <= hi
}
