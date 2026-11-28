package context

import (
	"backend/constant"
	"backend/model"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/netip"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"text/template"

	"github.com/compose-spec/compose-go/v2/loader"
	"github.com/compose-spec/compose-go/v2/types"
	cerrdefs "github.com/containerd/errdefs"
	"github.com/docker/compose/v5/pkg/api"
	dockerclient "github.com/moby/moby/client"
)

// A lab-type gNB's N2/N3 address is leased at deploy from the gnb-n2
// range of its core's cn-ran pool (see GnbCnRan), its ran-ue address from
// the gnb-ran range of the ran-ue pool (see ipamPlan.go).

// GnbRanIpPreview is the ran-ue address a config preview shows for a gNB
// that is not deployed (the real one is leased at deploy): the first of
// the gnb-ran range.
var GnbRanIpPreview = func() string {
	r, _ := ranUePool().Range(RangeGnbRan)
	return r.First.String()
}()

// DefaultGnbProfile is the default values of a new gNB profile.
func DefaultGnbProfile() model.GnbProfile {
	r := model.DefaultGnbRadio()
	return model.GnbProfile{
		Name:     "Lab default",
		GnbID:    "000314",
		GnbName:  "gNB",
		Mcc:      "208",
		Mnc:      "93",
		Tac:      "000001",
		Sst:      "1",
		Sd:       "010203",
		Core:     model.GnbCoreLab,
		LogLevel: "info",

		SsbPower: r.SsbPower, Frequency: r.Frequency, PathLossExponent: r.PathLossExponent,
	}
}

// gnbAddresses are where the gNB listens and what it dials.
type gnbAddresses struct {
	AmfIp, UpfIp     string
	AmfPort, UpfPort int
	RanN2Ip, RanN3Ip string
	RanUeIp, ApiIp   string
}

// gnbAddressesFor are p's addresses when UEs dial it at ranIp. A lab-type
// gNB listens on p.N2Ip (the assigned address; its API and Xn too) and
// dials p.AmfIp / p.UpfIp (the lab free5GC's when empty). An external-core
// one has the user's own N2 and N3 addresses (on macvlan networks over the
// host interfaces), UEs dial it at ranIp on ran-ue like any gNB, and its
// API and Xn are at p.N2Ip, its address on the core's xn network (set by
// UpGnbInstance, or by the preview).
func gnbAddressesFor(p *model.GnbProfile, ranIp string) gnbAddresses {
	if p.Core == model.GnbCoreExternal {
		n2, _, _ := p.LocalN2()
		n3, _, _ := p.LocalN3()
		n2Ip, n3Ip := addrOrEmpty(n2), addrOrEmpty(n3)
		return gnbAddresses{
			AmfIp: p.AmfIp, AmfPort: p.AmfPort, UpfIp: p.UpfIp, UpfPort: p.UpfPort,
			RanN2Ip: n2Ip, RanN3Ip: n3Ip, RanUeIp: ranIp, ApiIp: p.N2Ip,
		}
	}
	amfIp, upfIp := p.AmfIp, p.UpfIp
	lab := LabCnRan()
	if amfIp == "" {
		amfIp = lab.AmfIp
	}
	if upfIp == "" {
		upfIp = lab.UpfIp
	}
	return gnbAddresses{
		AmfIp: amfIp, AmfPort: AmfN2Port, UpfIp: upfIp, UpfPort: GtpuPort,
		RanN2Ip: p.N2Ip, RanN3Ip: p.N2Ip, RanUeIp: ranIp, ApiIp: p.N2Ip,
	}
}

// gnbComposeTemplate is a profile gNB's compose file: every network it
// joins at a fixed address. A lab-type gNB: its core's cn-ran and the
// shared ran-ue. An external-core one: the macvlan network(s) of its own
// N2 / N3 addresses, its core's xn network (API, Xn) and ran-ue.
var gnbComposeTemplate = template.Must(template.New("compose").Parse(`services:
  gnb:
    container_name: {{.Container}}
    image: alonza0314/free-ran-ue:latest
    command: ./free-ran-ue gnb -c ./gnbcfg.yaml
    volumes:
      - ./config/gnbcfg.yaml:/free-ran-ue/gnbcfg.yaml
    networks:
{{- range .Nets}}
      {{.Key}}:
        ipv4_address: {{.Ip}}
{{- end}}

networks:
{{- range .Nets}}
  {{.Key}}:
    external: true
    name: {{.Name}}
{{- end}}
`))

// gnbNet is one network a gNB joins: its key in the compose file, its
// Docker name and the gNB's address there.
type gnbNet struct{ Key, Name, Ip string }

// renderGnbCompose is the compose file of gNB container on nets.
func renderGnbCompose(container string, nets []gnbNet) (string, error) {
	var buf bytes.Buffer
	err := gnbComposeTemplate.Execute(&buf, struct {
		Container string
		Nets      []gnbNet
	}{Container: container, Nets: nets})
	return buf.String(), err
}

const gnbDeploymentFile = "fru-lab-gnb.json"

var (
	gnbInstanceTarget  = regexp.MustCompile(`^gnb-[0-9a-f]{12}$`)
	gnbInstanceProject = regexp.MustCompile(`^frulab-gnb-[0-9a-f]{12}$`)
)

// IsGnbInstance tells whether target is a profile gNB, gnb-<profile id>.
func IsGnbInstance(target string) bool {
	return gnbInstanceTarget.MatchString(target)
}

// GnbInstanceTarget is the target (and container) name of the gNB of
// profile profileID.
func GnbInstanceTarget(profileID string) string {
	return constant.GNB_INSTANCE_PREFIX + profileID
}

func gnbInstanceProjectName(target string) string {
	return "frulab-" + target
}

func (c *composeContext) gnbInstanceDir(target string) string {
	return filepath.Join(c.workDir, target)
}

func (c *composeContext) gnbInstanceMaterialized(target string) bool {
	_, err := os.Stat(filepath.Join(c.gnbInstanceDir(target), "docker-compose.yaml"))
	return err == nil
}

// loadGnbInstanceProject loads a deployed profile gNB's project from the
// files UpGnbInstance rendered.
func (c *composeContext) loadGnbInstanceProject(ctx context.Context, target string) (*types.Project, error) {
	c.materializeMu.Lock()
	defer c.materializeMu.Unlock()
	if !c.gnbInstanceMaterialized(target) {
		return nil, fmt.Errorf("%s is not deployed", target)
	}
	dir := c.gnbInstanceDir(target)
	project, err := loader.LoadWithContext(ctx, types.ConfigDetails{
		WorkingDir:  dir,
		ConfigFiles: []types.ConfigFile{{Filename: filepath.Join(dir, "docker-compose.yaml")}},
	}, func(o *loader.Options) {
		o.SetProjectName(gnbInstanceProjectName(target), true)
	})
	if err != nil {
		return nil, fmt.Errorf("failed to load compose project for %s: %v", target, err)
	}
	stampComposeLabels(project)
	return project, nil
}

// LockGnbDeploys serializes profile gNB deploys; the caller checks what
// the gNB may use and calls UpGnbInstance before unlocking.
func (c *composeContext) LockGnbDeploys() func() {
	c.gnbDeployMu.Lock()
	return c.gnbDeployMu.Unlock
}

// UpGnbInstance deploys the gNB of profile p (which must have an ID) into
// <workDir>/gnb-<id>, on on.
//
// A lab-type gNB joins cn-ran pool on (the lab free5GC's when nil) at its
// leased address of the gnb-n2 range there (see ipamContext.Allocate: the
// same one as last time, else the lowest free one) and dials that core's
// AMF / UPF.
//
// An external-core one (on is its core's xn pool, see ExternalXnOf) gets
// the user's own N2 / N3 addresses on macvlan networks over the core's host
// interfaces (see macvlan.go) and its API / Xn address leased from the
// gnb-xn range of the xn pool.
//
// Both get their leased address of the gnb-ran range of ran-ue, where UEs
// dial them. A failed deploy leaves nothing behind but its leases. The
// caller holds LockGnbDeploys.
func (c *composeContext) UpGnbInstance(ctx context.Context, prof *model.GnbProfile, on *GnbCnRan) (*model.GnbDeployment, error) {
	p := *prof
	target := GnbInstanceTarget(p.ID)
	d := &model.GnbDeployment{
		ProfileID: p.ID, ProfileName: p.Name, Core: p.Core, AmfIp: p.AmfIp,
		GnbID: p.GnbID, GnbName: p.GnbName, Sd: p.Sd,
		CoreNetwork: p.CoreNetwork,
	}
	ranIp, err := c.ipam.Allocate(ctx, ranUePool(), RangeGnbRan, target, LeaseRoleRan)
	if err != nil {
		return nil, err
	}
	d.RanIp = ranIp.String()
	nets := []gnbNet{}

	if p.Core == model.GnbCoreExternal {
		if on == nil {
			return nil, fmt.Errorf("gNB profile %s is on an external core without an xn network", p.Name)
		}
		n2, n2If, ok2 := p.LocalN2()
		n3, n3If, ok3 := p.LocalN3()
		if !ok2 || !ok3 || n2.Bits() > 30 || n3.Bits() > 30 {
			return nil, fmt.Errorf("gNB profile %s needs its own N2 (and N3) address with a prefix length, like 192.168.20.10/24", p.Name)
		}
		if n2If == "" {
			return nil, fmt.Errorf("gNB profile %s has no host interface for its N2", p.Name)
		}
		if err := checkNotHostAddr(n2, n3); err != nil {
			return nil, err
		}
		xnIp, err := c.ipam.Allocate(ctx, on.pool, RangeGnbXn, target, LeaseRoleXn)
		if err != nil {
			return nil, err
		}
		if err := c.ensureNetwork(ctx, on.pool); err != nil {
			return nil, err
		}
		n2Net, err := c.ensureMacvlan(ctx, n2If, n2)
		if err != nil {
			return nil, err
		}
		nets = append(nets, gnbNet{"n2", n2Net, n2.Addr().String()})
		d.MacvlanNetworks = []string{n2Net}
		if n3Net := MacvlanNetwork(n3If, n3); n3Net != n2Net {
			if _, err := c.ensureMacvlan(ctx, n3If, n3); err != nil {
				c.removeMacvlanIfUnused(ctx, n2Net)
				return nil, err
			}
			nets = append(nets, gnbNet{"n3", n3Net, n3.Addr().String()})
			d.MacvlanNetworks = append(d.MacvlanNetworks, n3Net)
		} else if n3.Addr() != n2.Addr() {
			return nil, fmt.Errorf("N2 %s and N3 %s are on one network (%s on %s): use one address for both, or another subnet or interface", n2, n3, n2.Masked(), n2If)
		}
		nets = append(nets, gnbNet{"xn", on.Network, xnIp.String()})
		// its API / Xn address goes into the config as p.N2Ip
		p.N2Ip = xnIp.String()
		d.N2Ip, d.ApiIp = n2.Addr().String(), xnIp.String()
		if n3.Addr() != n2.Addr() {
			d.N3Ip = n3.Addr().String()
		}
		d.HostInterface, d.HostN3Interface = n2If, n3If
	} else {
		if on == nil {
			lab := LabCnRan()
			on = &lab
		}
		n2Ip, err := c.ipam.Allocate(ctx, on.pool, RangeGnbN2, target, LeaseRoleN2)
		if err != nil {
			return nil, err
		}
		p.N2Ip, p.AmfIp, p.UpfIp = n2Ip.String(), on.AmfIp, on.UpfIp
		p.HostIp, p.HostInterface = "", ""
		nets = append(nets, gnbNet{"cn-ran", on.Network, p.N2Ip})
		d.AmfIp, d.N2Ip, d.ApiIp, d.CoreNetwork = on.AmfIp, p.N2Ip, p.N2Ip, on.CoreNetwork
	}
	nets = append(nets, gnbNet{"ran-ue", RanUeNetwork, d.RanIp})

	if err := c.materializeGnbInstance(target, &p, d, nets); err != nil {
		c.removeGnbInstanceDir(target)
		c.removeMacvlans(ctx, d)
		return nil, err
	}
	project, err := c.loadGnbInstanceProject(ctx, target)
	if err != nil {
		c.removeGnbInstanceDir(target)
		c.removeMacvlans(ctx, d)
		return nil, err
	}
	c.CtxLog.Infof("Deploying %s with profile %q (core %s %s, n2 %s, ran-ue %s)", target, p.Name, p.Core, d.CoreNetwork, d.N2Ip, d.RanIp)
	if err := c.up(ctx, project); err != nil {
		c.removeGnbInstanceDir(target)
		c.removeMacvlans(ctx, d)
		return nil, err
	}
	return d, nil
}

// removeMacvlans removes the macvlan networks gNB deployment d joined
// that no other gNB is on.
func (c *composeContext) removeMacvlans(ctx context.Context, d *model.GnbDeployment) {
	if d == nil {
		return
	}
	for _, n := range d.MacvlanNetworks {
		c.removeMacvlanIfUnused(ctx, n)
	}
}

// checkNotHostAddr refuses an address the host itself has: a macvlan
// address must be another machine's on the LAN.
var checkNotHostAddr = func(addrs ...netip.Prefix) error {
	hn, err := localHostNet()
	if err != nil {
		return nil
	}
	for _, h := range hn.ifaces {
		for _, a := range h.Addrs {
			for _, want := range addrs {
				if a.Addr() == want.Addr() {
					return fmt.Errorf("%s is the host's own address (on %s); a gNB needs an address of its own", want.Addr(), h.Name)
				}
			}
		}
	}
	return nil
}

func (c *composeContext) materializeGnbInstance(target string, p *model.GnbProfile, d *model.GnbDeployment, nets []gnbNet) error {
	cfg, err := RenderGnbConfig(p, d.RanIp)
	if err != nil {
		return fmt.Errorf("failed to render gnb config: %v", err)
	}
	compose, err := renderGnbCompose(target, nets)
	if err != nil {
		return fmt.Errorf("failed to render gnb compose file: %v", err)
	}
	info, err := json.Marshal(d)
	if err != nil {
		return err
	}

	c.materializeMu.Lock()
	defer c.materializeMu.Unlock()
	dir := c.gnbInstanceDir(target)
	if err := os.RemoveAll(dir); err != nil {
		return fmt.Errorf("failed to clean working dir %s: %v", dir, err)
	}
	if err := os.MkdirAll(filepath.Join(dir, "config"), 0755); err != nil {
		return fmt.Errorf("failed to create working dir %s: %v", dir, err)
	}
	for name, content := range map[string][]byte{
		"config/gnbcfg.yaml":  []byte(cfg),
		"docker-compose.yaml": []byte(compose),
		gnbDeploymentFile:     info,
	} {
		if err := os.WriteFile(filepath.Join(dir, name), content, 0644); err != nil {
			return err
		}
	}
	return nil
}

func (c *composeContext) removeGnbInstanceDir(target string) {
	c.materializeMu.Lock()
	defer c.materializeMu.Unlock()
	if err := os.RemoveAll(c.gnbInstanceDir(target)); err != nil {
		c.CtxLog.Errorf("Failed to remove working dir of %s: %v", target, err)
	}
}

// DownGnbInstance stops the gNB of profile profileID and removes its
// working dir, so it no longer is listed.
func (c *composeContext) DownGnbInstance(ctx context.Context, profileID string) error {
	target := GnbInstanceTarget(profileID)
	opts := api.DownOptions{RemoveOrphans: true}
	if project, err := c.loadGnbInstanceProject(ctx, target); err == nil {
		opts.Project = project
	}
	d := c.GnbInstanceDeployment(profileID)
	c.CtxLog.Infof("Stopping %s", target)
	if err := c.service.Down(ctx, gnbInstanceProjectName(target), opts); err != nil {
		return err
	}
	c.removeGnbInstanceDir(target)
	c.removeMacvlans(ctx, d)
	return nil
}

func addrOrEmpty(p netip.Prefix) string {
	if !p.IsValid() {
		return ""
	}
	return p.Addr().String()
}

// ListGnbInstances is the profile IDs of the deployed profile gNBs.
func (c *composeContext) ListGnbInstances() ([]string, error) {
	entries, err := os.ReadDir(c.workDir)
	if err != nil {
		if os.IsNotExist(err) {
			return []string{}, nil
		}
		return nil, fmt.Errorf("failed to list gnb instances: %v", err)
	}
	ids := make([]string, 0)
	for _, e := range entries {
		if e.IsDir() && IsGnbInstance(e.Name()) && c.gnbInstanceMaterialized(e.Name()) {
			ids = append(ids, strings.TrimPrefix(e.Name(), constant.GNB_INSTANCE_PREFIX))
		}
	}
	sort.Strings(ids)
	return ids, nil
}

// GnbInstanceDeployment is what the gNB of profile profileID was deployed
// with; nil when it is not deployed.
func (c *composeContext) GnbInstanceDeployment(profileID string) *model.GnbDeployment {
	raw, err := os.ReadFile(filepath.Join(c.gnbInstanceDir(GnbInstanceTarget(profileID)), gnbDeploymentFile))
	if err != nil {
		return nil
	}
	var d model.GnbDeployment
	if json.Unmarshal(raw, &d) != nil {
		return nil
	}
	return &d
}

// NetworkAddresses maps the IPv4 address of every container attached to
// docker network name to the container's name; empty when the network
// does not exist.
func (c *composeContext) NetworkAddresses(ctx context.Context, name string) (map[netip.Addr]string, error) {
	if c.inspectNetworkFn != nil {
		return c.inspectNetworkFn(ctx, name)
	}
	res, err := c.dockerCli.Client().NetworkInspect(ctx, name, dockerclient.NetworkInspectOptions{})
	if err != nil {
		if cerrdefs.IsNotFound(err) {
			return map[netip.Addr]string{}, nil
		}
		return nil, fmt.Errorf("failed to inspect network %s: %v", name, err)
	}
	out := make(map[netip.Addr]string, len(res.Network.Containers))
	for _, ep := range res.Network.Containers {
		if ep.IPv4Address.IsValid() {
			out[ep.IPv4Address.Addr()] = ep.Name
		}
	}
	return out, nil
}

// gnbLeaseRecords are the addresses of every deployed lab-type profile
// gNB as leases, for IPAM to adopt the ones fru-lab handed out before it
// recorded leases.
func (c *composeContext) gnbLeaseRecords() []IpamLease {
	ids, err := c.ListGnbInstances()
	if err != nil {
		return nil
	}
	var out []IpamLease
	for _, id := range ids {
		d := c.GnbInstanceDeployment(id)
		if d == nil || d.Core == model.GnbCoreExternal {
			continue
		}
		target := GnbInstanceTarget(id)
		pool := PoolCnRan
		if d.CoreNetwork != "" {
			pool = PoolCnRan + "-" + d.CoreNetwork
		}
		if d.N2Ip != "" {
			out = append(out, IpamLease{Pool: pool, Addr: d.N2Ip, Owner: target, Role: LeaseRoleN2})
		}
		if d.RanIp != "" {
			out = append(out, IpamLease{Pool: PoolRanUe, Addr: d.RanIp, Owner: target, Role: LeaseRoleRan})
		}
	}
	return out
}
