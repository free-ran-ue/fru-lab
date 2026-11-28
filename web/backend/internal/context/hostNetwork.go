package context

import (
	"backend/model"
	"bufio"
	"net"
	"net/netip"
	"os"
	"strings"
)

// The host's network: the interfaces an external-core gNB can listen on
// (it runs with network_mode: host) and the networks and routes IPAM must
// not overlap. fru-lab reads its own, so it must run on the host or, in a
// container, on the host network (docker/docker-compose.yaml does).

// hostIface is one host interface with its IPv4 networks.
type hostIface struct {
	Name     string
	Up       bool
	Loopback bool
	Addrs    []netip.Prefix
}

type hostNet struct {
	ifaces []hostIface
	// routes to a network (not the default route), with their device
	routes []namedPrefix
}

// isDockerInterface tells whether name is one of Docker's own interfaces.
func isDockerInterface(name string) bool {
	for _, prefix := range []string{"docker", "br-", "veth"} {
		if strings.HasPrefix(name, prefix) {
			return true
		}
	}
	return false
}

// localHostNet is the network of the machine fru-lab runs on.
func localHostNet() (hostNet, error) {
	ifaces, err := net.Interfaces()
	if err != nil {
		return hostNet{}, err
	}
	var out hostNet
	for _, iface := range ifaces {
		h := hostIface{Name: iface.Name, Up: iface.Flags&net.FlagUp != 0, Loopback: iface.Flags&net.FlagLoopback != 0}
		addrs, err := iface.Addrs()
		if err != nil {
			continue
		}
		for _, a := range addrs {
			n, ok := a.(*net.IPNet)
			if !ok || n.IP.To4() == nil {
				continue
			}
			ip, _ := netip.AddrFromSlice(n.IP.To4())
			ones, _ := n.Mask.Size()
			h.Addrs = append(h.Addrs, netip.PrefixFrom(ip, ones))
		}
		out.ifaces = append(out.ifaces, h)
	}
	if f, err := os.Open("/proc/net/route"); err == nil {
		defer func() { _ = f.Close() }()
		out.routes = parseProcRoutes(bufio.NewScanner(f))
	}
	return out, nil
}

// usableHostInterface tells whether an external-core gNB may listen on
// host interface h: up, not loopback, not one of Docker's.
func usableHostInterface(h hostIface) bool {
	return h.Up && !h.Loopback && !isDockerInterface(h.Name)
}

// HostInterfaces lists the host's interfaces with an IPv4 address an
// external-core gNB can listen on and an external core is reached through.
func HostInterfaces() ([]model.HostInterface, error) {
	hn, err := localHostNet()
	if err != nil {
		return nil, err
	}
	return usableHostInterfaces(hn), nil
}

func usableHostInterfaces(hn hostNet) []model.HostInterface {
	out := make([]model.HostInterface, 0, len(hn.ifaces))
	for _, h := range hn.ifaces {
		if !usableHostInterface(h) || len(h.Addrs) == 0 {
			continue
		}
		v4 := make([]string, 0, len(h.Addrs))
		for _, a := range h.Addrs {
			v4 = append(v4, a.Addr().String())
		}
		out = append(out, model.HostInterface{Name: h.Name, Addresses: v4})
	}
	return out
}

// hostNetworkPrefixes are the host's IPv4 interface networks and routes
// for IPAM's overlap check: loopback, the default route and Docker's own
// interfaces left out.
func hostNetworkPrefixes() ([]namedPrefix, error) {
	hn, err := localHostNet()
	if err != nil {
		return nil, err
	}
	return hostNetPrefixes(hn), nil
}

func hostNetPrefixes(hn hostNet) []namedPrefix {
	var out []namedPrefix
	for _, h := range hn.ifaces {
		if h.Loopback || isDockerInterface(h.Name) {
			continue
		}
		for _, a := range h.Addrs {
			out = append(out, namedPrefix{What: "host interface " + h.Name, Prefix: a.Masked()})
		}
	}
	return append(out, hn.routes...)
}
