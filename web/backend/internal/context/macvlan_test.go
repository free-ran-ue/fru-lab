package context

import (
	"bufio"
	"net/netip"
	"strings"
	"testing"
)

// /proc/net/route of a host whose default route is via 192.168.16.1 on
// ens18 (little-endian hex), plus a connected route
const procRoutes = `Iface	Destination	Gateway 	Flags	RefCnt	Use	Metric	Mask		MTU	Window	IRTT
ens18	00000000	0110A8C0	0003	0	0	100	00000000	0	0	0
ens18	0010A8C0	00000000	0001	0	0	100	00FCFFFF	0	0	0
`

// The macvlan network uses the host's default gateway on that interface
// when it is inside the gNB's subnet.
func TestDefaultGatewayOn(t *testing.T) {
	sc := func() *bufio.Scanner { return bufio.NewScanner(strings.NewReader(procRoutes)) }
	if gw := defaultGatewayOn(sc(), "ens18", netip.MustParsePrefix("192.168.16.0/22")); gw.String() != "192.168.16.1" {
		t.Errorf("gateway %v", gw)
	}
	if gw := defaultGatewayOn(sc(), "ens18", netip.MustParsePrefix("10.30.0.0/24")); gw.IsValid() {
		t.Errorf("a gateway outside the subnet: %v", gw)
	}
	if gw := defaultGatewayOn(sc(), "eth1", netip.MustParsePrefix("192.168.16.0/22")); gw.IsValid() {
		t.Errorf("another interface's gateway: %v", gw)
	}
}

func TestMacvlanNetworkName(t *testing.T) {
	if n := MacvlanNetwork("ens18", netip.MustParsePrefix("192.168.19.50/22")); n != "frulab-mv-ens18-192-168-16-0-22" {
		t.Errorf("name %s", n)
	}
}

// A preview of an external-core gNB shows the API / Xn address it would
// get: the first of its core's xn pool, never its N2 address.
func TestXnPreview(t *testing.T) {
	xn := ExternalXnOf("e00000000001", 4)
	if xn.XnPreview() != "10.0.134.20" || xn.PoolID() != "xn-e00000000001" || xn.Network != "frulab-xn-4" {
		t.Errorf("xn %+v preview %s", xn, xn.XnPreview())
	}
}
