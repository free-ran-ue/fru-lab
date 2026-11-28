package context

import (
	"backend/model"
	"context"
	"encoding/json"
	"errors"
	fru "github.com/free-ran-ue/free-ran-ue/v2/model"
	"github.com/free-ran-ue/util"
	"gopkg.in/yaml.v2"
	"net/netip"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/compose-spec/compose-go/v2/types"
)

// renderGnb renders p's config and reads it back the way free-ran-ue does.
func renderGnb(t *testing.T, p *model.GnbProfile, ranIp string) fru.GnbIE {
	t.Helper()
	raw, err := RenderGnbConfig(p, ranIp)
	if err != nil {
		t.Fatal(err)
	}
	var cfg fru.GnbConfig
	if err := yaml.Unmarshal([]byte(raw), &cfg); err != nil {
		t.Fatalf("%v in\n%s", err, raw)
	}
	return cfg.Gnb
}

// A lab-core gNB listens on its profile's N2 IP and the picked ran-ue IP,
// with Xn on at its N2 address (free-ran-ue v2.6.1: no dial target).
func TestRenderGnbConfigLab(t *testing.T) {
	p := DefaultGnbProfile()
	p.N2Ip = "10.0.1.21"
	g := renderGnb(t, &p, "10.0.2.201")
	for name, c := range map[string][2]any{
		"amfN2Ip": {g.AmfN2Ip, "10.0.1.3"}, "upfN3Ip": {g.UpfN3Ip, "10.0.1.5"},
		"ranN2Ip": {g.RanN2Ip, "10.0.1.21"}, "ranN3Ip": {g.RanN3Ip, "10.0.1.21"},
		"ranControlPlaneIp": {g.RanControlPlaneIp, "10.0.2.201"}, "api.ip": {g.Api.Ip, "10.0.1.21"}, "api.port": {g.Api.Port, GnbApiPort},
		"gnbId": {g.GnbId, "000314"}, "tac": {g.Tai.Tac, "000001"}, "sd": {g.Snssai.Sd, "010203"},
		"xn.enable": {g.XnInterface.Enable, true}, "xn.ip": {g.XnInterface.XnListenIp, "10.0.1.21"}, "xn.port": {g.XnInterface.XnListenPort, GnbXnPort},
		"xn.dialIp": {g.XnInterface.XnDialIp, ""},
	} {
		if c[0] != c[1] {
			t.Errorf("%s = %v, want %v", name, c[0], c[1])
		}
	}
}

// An external core is dialed from the gNB's own N2 and N3 addresses (N3
// defaults to N2); UEs dial it on ran-ue, its API and Xn are on the core's
// xn network.
func TestRenderGnbConfigExternal(t *testing.T) {
	p := DefaultGnbProfile()
	p.Core, p.AmfIp, p.AmfPort, p.UpfIp, p.UpfPort = model.GnbCoreExternal, "192.168.1.10", 38412, "192.168.1.11", 2152
	p.LocalN2Ip, p.LocalN3Ip = "192.168.1.50/24", "10.30.0.5"
	// N2Ip is its address on the core's xn network (set by UpGnbInstance)
	p.N2Ip = "10.0.134.20"
	g := renderGnb(t, &p, "10.0.2.201")
	if g.AmfN2Ip != "192.168.1.10" || g.UpfN3Ip != "192.168.1.11" || g.RanN2Ip != "192.168.1.50" || g.RanN3Ip != "10.30.0.5" ||
		g.RanControlPlaneIp != "10.0.2.201" || g.XnInterface.XnListenIp != "10.0.134.20" || g.Api.Ip != "10.0.134.20" {
		t.Errorf("unexpected addresses: %+v", g)
	}
	p.LocalN3Ip = ""
	if g := renderGnb(t, &p, "10.0.2.201"); g.RanN3Ip != "192.168.1.50" {
		t.Errorf("N3 must default to N2: %+v", g)
	}
}

// A UE's config reads back with its subscriber's values; numeric-looking
// strings (MSIN, OP, SQN) stay strings.
func TestRenderUeConfig(t *testing.T) {
	raw, err := RenderUeConfig(&UeInstanceConfig{Mcc: "208", Mnc: "93", Msin: "0000000001", PermanentKey: "8baf", OpValue: "8e27", Amf: "8000", Sqn: "000000000023", Dnn: "internet", Sst: "1", Sd: "010203", RanIp: "10.0.2.200"})
	if err != nil {
		t.Fatal(err)
	}
	var cfg fru.UeConfig
	if err := yaml.Unmarshal([]byte(raw), &cfg); err != nil {
		t.Fatal(err)
	}
	u := cfg.Ue
	if u.Msin != "0000000001" || u.AuthenticationSubscription.EncOpcKey != "8e27" || u.AuthenticationSubscription.SequenceNumber != "000000000023" ||
		u.RanControlPlaneIp != "10.0.2.200" || u.PduSession.Snssai.Sd != "010203" || !u.IntegrityAlgorithm.Nia2 || !u.CipheringAlgorithm.Nea0 || string(u.AccessType) != "3GPP_ACCESS" {
		t.Errorf("unexpected ue config: %+v", u)
	}
}

func TestPickFreeAddr(t *testing.T) {
	first, last := netip.MustParseAddr("10.0.2.200"), netip.MustParseAddr("10.0.2.202")
	used := map[netip.Addr]bool{}
	pick := func() string {
		a, ok := PickFreeAddr(first, last, func(a netip.Addr) bool { return used[a] })
		if !ok {
			return "none"
		}
		return a.String()
	}
	if got := pick(); got != "10.0.2.200" {
		t.Fatalf("empty network: %s", got)
	}
	used[netip.MustParseAddr("10.0.2.200")] = true
	used[netip.MustParseAddr("10.0.2.3")] = true // a container outside the range
	if got := pick(); got != "10.0.2.201" {
		t.Fatalf("got %s; want the lowest free one", got)
	}
	used[netip.MustParseAddr("10.0.2.202")] = true
	if got := pick(); got != "10.0.2.201" {
		t.Fatalf("got %s; want the hole", got)
	}
	used[netip.MustParseAddr("10.0.2.201")] = true
	if got := pick(); got != "none" {
		t.Fatalf("full range: %s", got)
	}
}

func TestIsGnbInstance(t *testing.T) {
	for target, want := range map[string]bool{
		"gnb-3f2a9c1e5b7d": true,
		"gnb-slice1":       false,
		"gnb":              false,
		"gnb-3F2A9C1E5B7D": false,
		"gnb-../../etc":    false,
	} {
		if IsGnbInstance(target) != want {
			t.Errorf("%s: want %v", target, want)
		}
	}
}

// A lab-core profile gNB is materialized into its own dir with its own
// container name and fixed addresses on both lab networks.
func TestMaterializeLabGnbInstance(t *testing.T) {
	c := newTestCompose(t, &fakeCompose{})
	p := DefaultGnbProfile()
	p.ID, p.N2Ip = "aaaaaaaaaaaa", "10.0.1.30"
	target := GnbInstanceTarget(p.ID)
	d := &model.GnbDeployment{ProfileID: p.ID, ProfileName: p.Name, Core: p.Core, GnbID: p.GnbID, Sd: p.Sd, N2Ip: p.N2Ip, RanIp: "10.0.2.200"}
	if err := c.materializeGnbInstance(target, &p, d, []gnbNet{{"cn-ran", CnRanNetwork, p.N2Ip}, {"ran-ue", RanUeNetwork, d.RanIp}}); err != nil {
		t.Fatal(err)
	}
	project, err := c.loadGnbInstanceProject(context.Background(), target)
	if err != nil {
		t.Fatal(err)
	}
	if project.Name != "frulab-gnb-aaaaaaaaaaaa" {
		t.Fatalf("project %s", project.Name)
	}
	svc := project.Services["gnb"]
	if svc.ContainerName != target {
		t.Fatalf("container %s", svc.ContainerName)
	}
	if n := svc.Networks["cn-ran"]; n == nil || n.Ipv4Address != "10.0.1.30" {
		t.Fatalf("cn-ran %+v", svc.Networks["cn-ran"])
	}
	if n := svc.Networks["ran-ue"]; n == nil || n.Ipv4Address != "10.0.2.200" {
		t.Fatalf("ran-ue %+v", svc.Networks["ran-ue"])
	}
	if project.Networks["cn-ran"].Name != CnRanNetwork || project.Networks["ran-ue"].Name != RanUeNetwork {
		t.Fatalf("networks %+v", project.Networks)
	}
	var cfg fru.GnbConfig
	if err := util.LoadFromYaml(filepath.Join(c.workDir, target, "config", "gnbcfg.yaml"), &cfg); err != nil || cfg.Gnb.RanControlPlaneIp != "10.0.2.200" {
		t.Fatalf("gnbcfg.yaml %+v (%v)", cfg.Gnb, err)
	}
	if got := c.GnbInstanceDeployment(p.ID); got == nil || got.RanIp != "10.0.2.200" {
		t.Fatalf("deployment %+v", got)
	}
}

// An external-core profile gNB has its own N2 / N3 addresses on macvlan
// networks over the core's host interfaces, its API / Xn on the core's xn
// network and UEs on ran-ue; it is listed while deployed and gone (working
// dir and unused macvlan networks included) once stopped.
func TestExternalGnbInstanceLifecycle(t *testing.T) {
	fake := &fakeCompose{}
	c := newTestCompose(t, fake)
	var macvlans []macvlanNetwork
	c.createMacvlanFn = func(_ context.Context, n macvlanNetwork) error { macvlans = append(macvlans, n); return nil }
	var created []string
	c.createNetworkFn = func(_ context.Context, n sharedNetwork) error { created = append(created, n.name); return nil }
	defer func(f func(...netip.Prefix) error) { checkNotHostAddr = f }(checkNotHostAddr)
	checkNotHostAddr = func(...netip.Prefix) error { return nil }

	p := DefaultGnbProfile()
	p.ID, p.Core, p.N2Ip, p.CoreNetwork = "bbbbbbbbbbbb", model.GnbCoreExternal, "", "e00000000001"
	p.AmfIp, p.AmfPort, p.UpfIp, p.UpfPort, p.HostInterface, p.HostN3Interface = "192.168.1.10", 38412, "192.168.1.11", 2152, "eth0", "eth1"
	p.LocalN2Ip, p.LocalN3Ip = "192.168.1.50/24", "10.30.0.5/24"
	xn := ExternalXnOf("e00000000001", 4)

	d, err := c.UpGnbInstance(context.Background(), &p, &xn)
	if err != nil {
		t.Fatal(err)
	}
	if d.N2Ip != "192.168.1.50" || d.N3Ip != "10.30.0.5" || d.ApiIp != "10.0.134.20" || d.RanIp != "10.0.2.200" || d.HostInterface != "eth0" || d.HostN3Interface != "eth1" {
		t.Fatalf("deployment %+v", d)
	}
	if len(macvlans) != 2 || macvlans[0].parent != "eth0" || macvlans[0].subnet.String() != "192.168.1.0/24" || macvlans[1].parent != "eth1" {
		t.Fatalf("macvlans %+v", macvlans)
	}
	if len(created) != 1 || created[0] != "frulab-xn-4" {
		t.Fatalf("networks created %v", created)
	}
	nets := fake.upped.Services["gnb"].Networks
	for key, ip := range map[string]string{"n2": "192.168.1.50", "n3": "10.30.0.5", "xn": "10.0.134.20", "ran-ue": "10.0.2.200"} {
		if n := nets[key]; n == nil || n.Ipv4Address != ip {
			t.Fatalf("network %s: %+v", key, nets[key])
		}
	}
	if fake.upped.Networks["n2"].Name != "frulab-mv-eth0-192-168-1-0-24" || fake.upped.Networks["xn"].Name != "frulab-xn-4" {
		t.Fatalf("networks %+v", fake.upped.Networks)
	}
	var cfg fru.GnbConfig
	if err := util.LoadFromYaml(filepath.Join(c.workDir, "gnb-bbbbbbbbbbbb", "config", "gnbcfg.yaml"), &cfg); err != nil {
		t.Fatal(err)
	}
	if g := cfg.Gnb; g.RanN2Ip != "192.168.1.50" || g.RanN3Ip != "10.30.0.5" || g.RanControlPlaneIp != "10.0.2.200" || g.Api.Ip != "10.0.134.20" || g.XnInterface.XnListenIp != "10.0.134.20" {
		t.Fatalf("gnbcfg %+v", g)
	}
	if ids, _ := c.ListGnbInstances(); len(ids) != 1 || ids[0] != p.ID {
		t.Fatalf("list %v", ids)
	}

	if err := c.DownGnbInstance(context.Background(), p.ID); err != nil {
		t.Fatal(err)
	}
	if len(fake.downs) != 1 || fake.downs[0] != "frulab-gnb-bbbbbbbbbbbb" {
		t.Fatalf("downs %v", fake.downs)
	}
	if ids, _ := c.ListGnbInstances(); len(ids) != 0 {
		t.Fatalf("still listed after stop: %v", ids)
	}
	if _, err := os.Stat(filepath.Join(c.workDir, "gnb-bbbbbbbbbbbb")); !os.IsNotExist(err) {
		t.Fatalf("working dir left behind: %v", err)
	}
}

// N2 and N3 on one interface and subnet share the macvlan network: a
// different N3 address there cannot be given; no prefix length is refused.
func TestExternalGnbAddressRules(t *testing.T) {
	c := newTestCompose(t, &fakeCompose{})
	c.createMacvlanFn = func(context.Context, macvlanNetwork) error { return nil }
	c.createNetworkFn = func(context.Context, sharedNetwork) error { return nil }
	defer func(f func(...netip.Prefix) error) { checkNotHostAddr = f }(checkNotHostAddr)
	checkNotHostAddr = func(...netip.Prefix) error { return nil }
	xn := ExternalXnOf("e00000000001", 4)
	for name, tc := range map[string]struct{ n2, n3, want string }{
		"two addresses on one network": {"192.168.1.50/24", "192.168.1.51/24", "on one network"},
		"no prefix length":             {"192.168.1.50", "", "prefix length"},
	} {
		p := DefaultGnbProfile()
		p.ID, p.Core, p.HostInterface, p.LocalN2Ip, p.LocalN3Ip = "dddddddddddd", model.GnbCoreExternal, "eth0", tc.n2, tc.n3
		if _, err := c.UpGnbInstance(context.Background(), &p, &xn); err == nil || !strings.Contains(err.Error(), tc.want) {
			t.Errorf("%s: %v, want %q", name, err, tc.want)
		}
	}
}

// A failed deploy leaves no working dir, so the gNB is not listed.
func TestGnbInstanceFailedUpLeavesNothing(t *testing.T) {
	fake := &fakeCompose{upFn: func(context.Context, *types.Project) error { return errors.New("image pull failed") }}
	c := newTestCompose(t, fake)
	p := DefaultGnbProfile()
	c.createMacvlanFn = func(context.Context, macvlanNetwork) error { return nil }
	c.createNetworkFn = func(context.Context, sharedNetwork) error { return nil }
	p.ID, p.Core, p.N2Ip, p.AmfIp, p.UpfIp, p.HostInterface, p.LocalN2Ip = "cccccccccccc", model.GnbCoreExternal, "", "1.1.1.1", "1.1.1.2", "eth0", "1.1.1.3/24"
	xn := ExternalXnOf("e00000000001", 4)
	if _, err := c.UpGnbInstance(context.Background(), &p, &xn); err == nil {
		t.Fatal("want an error")
	}
	if ids, _ := c.ListGnbInstances(); len(ids) != 0 {
		t.Fatalf("listed after a failed deploy: %v", ids)
	}
}

func TestProfilesRoundTrip(t *testing.T) {
	db, err := newBboltDb(filepath.Join(t.TempDir(), "p.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = db.Release() }()
	d := &dbContext{db: db}

	p := DefaultGnbProfile()
	if err := d.SaveGnbProfile(&p); err != nil || p.ID == "" {
		t.Fatalf("save: %v, id %q", err, p.ID)
	}
	got, err := d.GetGnbProfile(p.ID)
	if err != nil || got == nil || got.GnbID != "000314" || got.N2Ip != "" {
		t.Fatalf("get: %+v %v", got, err)
	}
	u := model.UeProfile{Name: "u", Msin: "0000000001"}
	if err := d.SaveUeProfile(&u); err != nil {
		t.Fatal(err)
	}
	if list, _ := d.ListUeProfiles(); len(list) != 1 || list[0].Msin != "0000000001" {
		t.Fatalf("list: %+v", list)
	}
	if err := d.DeleteGnbProfile(p.ID); err != nil {
		t.Fatal(err)
	}
	if got, _ := d.GetGnbProfile(p.ID); got != nil {
		t.Fatal("still there after delete")
	}
}

// A UE profile saved when profiles had msinStart + count reads as one UE
// with msin = msinStart.
func TestLegacyUeProfileReadsMsinStart(t *testing.T) {
	db, err := newBboltDb(filepath.Join(t.TempDir(), "p.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = db.Release() }()
	d := &dbContext{db: db}
	if err := db.Put(ueProfileBucket, "aaaaaaaaaaaa", []byte(`{"id":"aaaaaaaaaaaa","name":"old","mcc":"208","mnc":"93","msinStart":"0000000007","count":5}`)); err != nil {
		t.Fatal(err)
	}
	got, err := d.GetUeProfile("aaaaaaaaaaaa")
	if err != nil || got == nil || got.Msin != "0000000007" || got.Name != "old" {
		t.Fatalf("got %+v %v", got, err)
	}
	out, _ := json.Marshal(got)
	if strings.Contains(string(out), "msinStart") || strings.Contains(string(out), "count") {
		t.Fatalf("legacy fields written back: %s", out)
	}
}
