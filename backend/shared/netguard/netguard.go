// Package netguard provides the canonical SSRF / non-public IP blocklist
// shared across Pad (backend/internal) and embedded ERP (backend/erp).
//
// Having one shared implementation prevents blocklist drift between subsystems:
// every outbound HTTP dialer, webhook validator, S3 endpoint validator, and
// crawler URL check rejects the exact same private, loopback, link-local,
// cloud-metadata, CGNAT, NAT64, 6to4, Teredo, multicast, and IPv4-mapped IPv6
// ranges.
package netguard

import (
	"net"
	"net/netip"
)

var (
	metadataIPv4 = netip.MustParseAddr("169.254.169.254")
	metadataIPv6 = netip.MustParseAddr("fd00:ec2::254")

	// extraBlockedPrefixes covers ranges that netip.Addr's standard predicates
	// miss: "this network" (0.0.0.0/8), CGNAT / Alibaba metadata (100.64.0.0/10),
	// IETF protocol assignments (192.0.0.0/24), benchmarking (198.18.0.0/15),
	// multicast (224.0.0.0/4, ff00::/8), reserved Class E + broadcast
	// (240.0.0.0/4), NAT64 (64:ff9b::/96, 64:ff9b:1::/48), 6to4 (2002::/16),
	// and Teredo (2001::/32).
	extraBlockedPrefixes = []netip.Prefix{
		netip.MustParsePrefix("0.0.0.0/8"),
		netip.MustParsePrefix("100.64.0.0/10"),
		netip.MustParsePrefix("192.0.0.0/24"),
		netip.MustParsePrefix("192.88.99.0/24"), // deprecated 6to4 relay anycast
		netip.MustParsePrefix("198.18.0.0/15"),
		netip.MustParsePrefix("224.0.0.0/4"),
		netip.MustParsePrefix("240.0.0.0/4"),
		netip.MustParsePrefix("::/96"),    // deprecated IPv4-compatible IPv6
		netip.MustParsePrefix("100::/64"), // discard-only
		netip.MustParsePrefix("64:ff9b::/96"),
		netip.MustParsePrefix("64:ff9b:1::/48"),
		netip.MustParsePrefix("2001::/32"),
		netip.MustParsePrefix("2001:2::/48"),  // IPv6 benchmarking
		netip.MustParsePrefix("2001:10::/28"), // ORCHID
		netip.MustParsePrefix("2001:20::/28"), // ORCHIDv2
		netip.MustParsePrefix("2002::/16"),
		netip.MustParsePrefix("3fff::/20"), // RFC 9637 documentation
		netip.MustParsePrefix("5f00::/16"), // SRv6
		netip.MustParsePrefix("fec0::/10"), // deprecated site-local
		netip.MustParsePrefix("ff00::/8"),
	}

	// documentationPrefixes covers RFC 5737 / RFC 3849 non-routable documentation
	// ranges. Kept separate from IsBlockedAddr so tests that use TEST-NET IPs
	// as synthetic public hosts continue to work, while storage endpoint checks
	// can explicitly block them via IsDocumentationIP.
	documentationPrefixes = []netip.Prefix{
		netip.MustParsePrefix("192.0.2.0/24"),
		netip.MustParsePrefix("198.51.100.0/24"),
		netip.MustParsePrefix("203.0.113.0/24"),
		netip.MustParsePrefix("2001:db8::/32"),
	}
)

// IsBlockedAddr reports whether addr falls in a private, loopback, link-local,
// cloud-metadata, CGNAT, tunneling, multicast, or unspecified range. It fails
// closed for invalid addresses and unmaps IPv4-mapped IPv6 addresses so
// ::ffff:127.0.0.1 and ::ffff:169.254.169.254 cannot bypass IPv4 rules.
func IsBlockedAddr(addr netip.Addr) bool {
	if !addr.IsValid() {
		return true
	}
	addr = addr.Unmap()
	if addr == metadataIPv4 || addr == metadataIPv6 {
		return true
	}
	if !addr.IsGlobalUnicast() ||
		addr.IsPrivate() ||
		addr.IsLoopback() ||
		addr.IsLinkLocalUnicast() ||
		addr.IsLinkLocalMulticast() ||
		addr.IsInterfaceLocalMulticast() ||
		addr.IsMulticast() ||
		addr.IsUnspecified() {
		return true
	}
	for _, p := range extraBlockedPrefixes {
		if p.Contains(addr) {
			return true
		}
	}
	return false
}

// IsBlockedIP reports whether ip is non-public or blocked for outbound access.
// Fails closed for nil or malformed slices.
func IsBlockedIP(ip net.IP) bool {
	addr, ok := netip.AddrFromSlice(ip)
	if !ok {
		return true
	}
	return IsBlockedAddr(addr)
}

// IsPublicIP reports whether ip is a globally routable public address.
func IsPublicIP(ip net.IP) bool {
	return !IsBlockedIP(ip)
}

// IsDocumentationAddr reports whether addr is in an RFC 5737 / RFC 3849
// documentation range (TEST-NET-1/2/3, 2001:db8::/32).
func IsDocumentationAddr(addr netip.Addr) bool {
	if !addr.IsValid() {
		return false
	}
	addr = addr.Unmap()
	for _, p := range documentationPrefixes {
		if p.Contains(addr) {
			return true
		}
	}
	return false
}

// IsDocumentationIP reports whether ip is in an RFC 5737 / RFC 3849
// documentation range.
func IsDocumentationIP(ip net.IP) bool {
	addr, ok := netip.AddrFromSlice(ip)
	if !ok {
		return false
	}
	return IsDocumentationAddr(addr)
}
