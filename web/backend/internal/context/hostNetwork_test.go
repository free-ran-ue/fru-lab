package context

import (
	"net/netip"
	"testing"
)

// a host: loopback, a NIC with a /22, Docker's bridge, a NIC that is down,
// and routes the way /proc/net/route gives them
var testHost = hostNet{
	ifaces: []hostIface{
		{Name: "lo", Up: true, Loopback: true, Addrs: []netip.Prefix{netip.MustParsePrefix("127.0.0.1/8")}},
		{Name: "ens18", Up: true, Addrs: []netip.Prefix{netip.MustParsePrefix("192.168.19.197/22")}},
		{Name: "docker0", Up: true, Addrs: []netip.Prefix{netip.MustParsePrefix("172.17.0.1/16")}},
		{Name: "eth1", Addrs: []netip.Prefix{netip.MustParsePrefix("10.9.0.2/24")}},
	},
	routes: []namedPrefix{{What: "host route via ens18", Prefix: netip.MustParsePrefix("10.200.0.0/16")}},
}

// The interface list has only what a gNB can listen on, with its address.
func TestUsableHostInterfaces(t *testing.T) {
	got := usableHostInterfaces(testHost)
	if len(got) != 1 || got[0].Name != "ens18" || len(got[0].Addresses) != 1 || got[0].Addresses[0] != "192.168.19.197" {
		t.Errorf("got %+v", got)
	}
}

// An external-core gNB may listen on an interface that is up, not
// loopback and not one of Docker's.
func TestUsableHostInterface(t *testing.T) {
	for _, tc := range []struct {
		h    hostIface
		want bool
	}{
		{hostIface{Name: "eth0", Up: true}, true},
		{hostIface{Name: "enp3s0", Up: true}, true},
		{hostIface{Name: "eth1"}, false},
		{hostIface{Name: "lo", Up: true, Loopback: true}, false},
		{hostIface{Name: "docker0", Up: true}, false},
		{hostIface{Name: "br-1234", Up: true}, false},
		{hostIface{Name: "veth99", Up: true}, false},
	} {
		if usableHostInterface(tc.h) != tc.want {
			t.Errorf("%s: want %v", tc.h.Name, tc.want)
		}
	}
}

// The overlap check sees interface networks (not loopback or Docker's)
// and routes.
func TestHostNetPrefixes(t *testing.T) {
	got := map[string]bool{}
	for _, p := range hostNetPrefixes(testHost) {
		got[p.Prefix.String()] = true
	}
	for _, want := range []string{"192.168.16.0/22", "10.9.0.0/24", "10.200.0.0/16"} {
		if !got[want] {
			t.Errorf("missing %s in %v", want, got)
		}
	}
	for _, not := range []string{"127.0.0.0/8", "172.17.0.0/16"} {
		if got[not] {
			t.Errorf("%s must be left out", not)
		}
	}
}
