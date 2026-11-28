package model

import (
	"encoding/json"
	"fmt"
	"net/netip"
	"strings"
	"time"
)

// gNB profile core modes: "lab" dials the free5GC fru-lab deploys over the
// lab's Docker networks; "external" runs the gNB on the host network and
// dials an AMF / UPF anywhere the host can reach.
const (
	GnbCoreLab      = "lab"
	GnbCoreExternal = "external"
)

// GnbProfile is a saved gNB configuration; every profile is one gNB.
type GnbProfile struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	GnbID   string `json:"gnbId"`
	GnbName string `json:"gnbName"`
	Mcc     string `json:"mcc"`
	Mnc     string `json:"mnc"`
	Tac     string `json:"tac"`
	Sst     string `json:"sst"`
	Sd      string `json:"sd"`
	Core    string `json:"core"`
	AmfIp   string `json:"amfIp,omitempty"`
	AmfPort int    `json:"amfPort,omitempty"`
	UpfIp   string `json:"upfIp,omitempty"`
	UpfPort int    `json:"upfPort,omitempty"`
	// ignored: a lab-type gNB's N2/N3 address is assigned on deploy (old
	// profiles may still carry one)
	N2Ip string `json:"n2Ip,omitempty"`
	// external core: the gNB's own N2 and N3 addresses ("a.b.c.d" or
	// "a.b.c.d/len"; N3 empty = the N2 one), typed in. fru-lab adds each
	// to its host interface on deploy if the host does not have it yet,
	// and takes off what it added on stop.
	LocalN2Ip string `json:"localN2Ip,omitempty"`
	LocalN3Ip string `json:"localN3Ip,omitempty"`
	// the host interfaces those go on: a saved core's N2 / N3 interface
	// (N3 falls back to N2); one interface for both on a core typed in
	HostInterface   string `json:"hostInterface,omitempty"`
	HostN3Interface string `json:"hostN3Interface,omitempty"`
	// Deprecated: the address of a profile saved before localN2Ip; read as
	// localN2Ip
	HostIp string `json:"hostIp,omitempty"`
	// a saved core network this gNB deploys onto: kind free5gc keeps Core
	// lab (it joins that core's cn-ran network); kind external makes Core
	// external, with the core's AMF / UPF and N2 interface on deploy
	CoreNetwork string `json:"coreNetwork,omitempty"`
	// the simulated radio (see GnbRadio): SS/PBCH block power (dBm per
	// resource element), carrier frequency (MHz) and path-loss exponent
	SsbPower         float64 `json:"ssbPower"`
	Frequency        float64 `json:"frequency"`
	PathLossExponent float64 `json:"pathLossExponent"`
	LogLevel         string  `json:"logLevel"`

	UpdatedAt time.Time `json:"updatedAt"`
}

// UeProfile is a saved UE configuration; every profile is one UE.
type UeProfile struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Mcc          string `json:"mcc"`
	Mnc          string `json:"mnc"`
	Msin         string `json:"msin"`
	PermanentKey string `json:"permanentKey"`
	OpValue      string `json:"opValue"`
	Amf          string `json:"amf"`
	Sqn          string `json:"sqn"`
	Dnn          string `json:"dnn"`
	Sst          string `json:"sst"`
	Sd           string `json:"sd"`
	// the gNB profile this UE attaches to unless a deploy says otherwise;
	// empty picks a running gNB by SD
	GnbProfileID string `json:"gnbProfileId,omitempty"`

	UpdatedAt time.Time `json:"updatedAt"`
}

// UnmarshalJSON reads profiles saved before a profile was one UE: they
// had msinStart (and a count, which is dropped) instead of msin.
func (p *UeProfile) UnmarshalJSON(raw []byte) error {
	type plain UeProfile
	var v struct {
		plain
		MsinStart string `json:"msinStart"`
	}
	if err := json.Unmarshal(raw, &v); err != nil {
		return err
	}
	*p = UeProfile(v.plain)
	if p.Msin == "" {
		p.Msin = v.MsinStart
	}
	return nil
}

// ResponseRenderedConfig is a config file as it would be deployed.
type ResponseRenderedConfig struct {
	Yaml string `json:"yaml"`
}

// GnbDeployment is what a gNB is running with, saved next to its deployed
// files.
type GnbDeployment struct {
	ProfileID     string `json:"profileId,omitempty"`
	ProfileName   string `json:"profileName"`
	Core          string `json:"core"`
	AmfIp         string `json:"amfIp"`
	HostIp        string `json:"hostIp,omitempty"`
	HostInterface string `json:"hostInterface,omitempty"`
	GnbID         string `json:"gnbId,omitempty"`
	GnbName       string `json:"gnbName,omitempty"`
	Sd            string `json:"sd,omitempty"`
	// its N2 (and N3) address (cn-ran, or its own N2 address on an
	// external core), its N3 address when that differs (external core
	// only), and where UEs dial it (ran-ue, or its N2 address)
	N2Ip  string `json:"n2Ip,omitempty"`
	N3Ip  string `json:"n3Ip,omitempty"`
	RanIp string `json:"ranIp,omitempty"`
	// where its API and Xn listen: its N2 address on cn-ran, or its
	// address on its external core's xn network
	ApiIp string `json:"apiIp,omitempty"`
	// external core: the host interface its N3 address is on (HostInterface
	// is N2's) and the macvlan networks of its N2 / N3
	HostN3Interface string   `json:"hostN3Interface,omitempty"`
	MacvlanNetworks []string `json:"macvlanNetworks,omitempty"`
	// the core network it attached to; "" for the lab free5GC (and for an
	// external core given by address)
	CoreNetwork string `json:"coreNetwork,omitempty"`
}

// ProfileConflict is one field of a profile that another saved profile
// already uses.
type ProfileConflict struct {
	Field      string `json:"field"`
	Message    string `json:"message"`
	Suggestion string `json:"suggestion,omitempty"`
}

type ResponseProfileCheck struct {
	Conflicts []ProfileConflict `json:"conflicts"`
}

// RequestProfileBulk copies profile ProfileID Count times.
type RequestProfileBulk struct {
	ProfileID string `json:"profileId" binding:"required"`
	Count     int    `json:"count" binding:"required"`
}

// HostInterface is a host network interface and its IPv4 addresses.
type HostInterface struct {
	Name      string   `json:"name"`
	Addresses []string `json:"addresses"`
}

// ParseLocalIp reads a gNB's own address: "a.b.c.d" (a /32) or
// "a.b.c.d/len", IPv4; the address keeps its host bits.
func ParseLocalIp(s string) (netip.Prefix, error) {
	s = strings.TrimSpace(s)
	if strings.Contains(s, "/") {
		p, err := netip.ParsePrefix(s)
		if err != nil || !p.Addr().Is4() || p.Bits() < 8 {
			return netip.Prefix{}, fmt.Errorf("%q is not an IPv4 address with a prefix length of 8 to 32", s)
		}
		return p, nil
	}
	a, err := netip.ParseAddr(s)
	if err != nil || !a.Is4() {
		return netip.Prefix{}, fmt.Errorf("%q is not an IPv4 address", s)
	}
	return netip.PrefixFrom(a, 32), nil
}

// LocalN2 / LocalN3 are an external-core gNB profile's own N2 and N3
// addresses and the host interfaces they go on (N3 falls back to N2);
// ok is false when the N2 address is not set or not valid.
func (p *GnbProfile) LocalN2() (netip.Prefix, string, bool) {
	pr, err := ParseLocalIp(p.LocalN2Ip)
	return pr, p.HostInterface, err == nil
}

func (p *GnbProfile) LocalN3() (netip.Prefix, string, bool) {
	iface := p.HostN3Interface
	if iface == "" {
		iface = p.HostInterface
	}
	if strings.TrimSpace(p.LocalN3Ip) == "" {
		pr, _, ok := p.LocalN2()
		return pr, iface, ok
	}
	pr, err := ParseLocalIp(p.LocalN3Ip)
	return pr, iface, err == nil
}
