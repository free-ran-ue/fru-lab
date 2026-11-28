package context

import (
	"bufio"
	"context"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"net/netip"
	"os"
	"strings"

	cerrdefs "github.com/containerd/errdefs"
	dockernetwork "github.com/moby/moby/api/types/network"
	dockerclient "github.com/moby/moby/client"
)

// An external-core gNB's N2 / N3 are the user's own addresses on the
// core's host interfaces: the gNB container joins a macvlan network over
// the interface (its own MAC on that LAN, like a separate machine) at
// that address. One network per interface and subnet, shared by every gNB
// with an address there; it goes when the last of them stops, and every
// one goes at shutdown. The host itself cannot reach a macvlan address
// (Linux keeps a parent and its macvlans apart); fru-lab does not need
// to: it reaches the gNB's API on the core's xn network.

const macvlanPrefix = "frulab-mv-"

// MacvlanNetwork is the name of the macvlan network over host interface
// parent for subnet: frulab-mv-<parent>-<a-b-c-d>-<len>.
func MacvlanNetwork(parent string, subnet netip.Prefix) string {
	return macvlanPrefix + parent + "-" + strings.NewReplacer(".", "-", "/", "-").Replace(subnet.Masked().String())
}

// hostGatewayOn is the gateway of the host's default route over interface
// iface, when that gateway is inside subnet: the macvlan network uses it,
// so a gNB reaches an AMF / UPF outside its own subnet the way the host
// does. Invalid when there is none (Docker then picks the gateway).
var hostGatewayOn = func(iface string, subnet netip.Prefix) netip.Addr {
	f, err := os.Open("/proc/net/route")
	if err != nil {
		return netip.Addr{}
	}
	defer func() { _ = f.Close() }()
	return defaultGatewayOn(bufio.NewScanner(f), iface, subnet)
}

// defaultGatewayOn reads /proc/net/route for hostGatewayOn.
func defaultGatewayOn(sc *bufio.Scanner, iface string, subnet netip.Prefix) netip.Addr {
	first := true
	for sc.Scan() {
		if first {
			first = false
			continue
		}
		f := strings.Fields(sc.Text())
		if len(f) < 8 || f[0] != iface || f[1] != "00000000" || f[7] != "00000000" {
			continue
		}
		gw, err := hex.DecodeString(f[2])
		if err != nil || len(gw) != 4 {
			continue
		}
		var b [4]byte
		binary.BigEndian.PutUint32(b[:], binary.LittleEndian.Uint32(gw))
		a := netip.AddrFrom4(b)
		if subnet.Contains(a) {
			return a
		}
	}
	return netip.Addr{}
}

// macvlanNetwork is what ensureMacvlan creates.
type macvlanNetwork struct {
	name, parent string
	subnet       netip.Prefix
	gateway      netip.Addr
}

// ensureMacvlan creates the macvlan network over parent for the subnet of
// addr unless it exists, and returns its name. addr must not be the host's
// own address nor the network's gateway.
func (c *composeContext) ensureMacvlan(ctx context.Context, parent string, addr netip.Prefix) (string, error) {
	n := macvlanNetwork{name: MacvlanNetwork(parent, addr), parent: parent, subnet: addr.Masked(), gateway: hostGatewayOn(parent, addr.Masked())}
	if n.gateway == addr.Addr() {
		return "", fmt.Errorf("%s is the gateway of %s on %s; use another address", addr.Addr(), n.subnet, parent)
	}
	if c.createMacvlanFn != nil {
		return n.name, c.createMacvlanFn(ctx, n)
	}
	cli := c.dockerCli.Client()
	if _, err := cli.NetworkInspect(ctx, n.name, dockerclient.NetworkInspectOptions{}); err == nil {
		return n.name, nil
	}
	cfg := dockernetwork.IPAMConfig{Subnet: n.subnet}
	if n.gateway.IsValid() {
		cfg.Gateway = n.gateway
	}
	c.CtxLog.Infof("Creating macvlan network %s over %s (%s, gateway %v)", n.name, parent, n.subnet, n.gateway)
	if _, err := cli.NetworkCreate(ctx, n.name, dockerclient.NetworkCreateOptions{
		Driver:  "macvlan",
		Options: map[string]string{"parent": parent},
		IPAM:    &dockernetwork.IPAM{Config: []dockernetwork.IPAMConfig{cfg}},
		Labels:  map[string]string{"frulab": "macvlan"},
	}); err != nil {
		return "", fmt.Errorf("cannot create the macvlan network over %s for %s: %v", parent, n.subnet, err)
	}
	return n.name, nil
}

// removeMacvlanIfUnused removes macvlan network name unless a container is
// still on it.
func (c *composeContext) removeMacvlanIfUnused(ctx context.Context, name string) {
	if c.createMacvlanFn != nil || name == "" {
		return
	}
	cli := c.dockerCli.Client()
	res, err := cli.NetworkInspect(ctx, name, dockerclient.NetworkInspectOptions{})
	if err != nil || len(res.Network.Containers) > 0 {
		return
	}
	if _, err := cli.NetworkRemove(ctx, name, dockerclient.NetworkRemoveOptions{}); err != nil && !cerrdefs.IsNotFound(err) {
		c.CtxLog.Warnf("Failed to remove macvlan network %s: %v", name, err)
		return
	}
	c.CtxLog.Infof("Removed macvlan network %s", name)
}
