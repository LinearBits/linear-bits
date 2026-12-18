// Package clientip resolves the caller IP used to key rate limits.
package clientip

import (
	"crypto/subtle"
	"net"
	"net/http"
	"net/netip"
	"os"
	"strings"

	"github.com/LinearBits/linear-bits/shared/config"
)

// Resolver evaluates client IP rules against a snapshotted deployment config
// so hot HTTP middleware avoids repeated os.Getenv lookups (and syscall.envLock
// contention) on every request.
type Resolver struct {
	trustProxyHeaders bool
	isProduction      bool
	edgeProxySecret   string
}

// NewResolver constructs an immutable Resolver from resolved config values.
func NewResolver(trustProxyHeaders, isProduction bool, edgeProxySecret string) Resolver {
	return Resolver{
		trustProxyHeaders: trustProxyHeaders,
		isProduction:      isProduction,
		edgeProxySecret:   strings.TrimSpace(edgeProxySecret),
	}
}

// ResolverFromEnv snapshots the current process environment into a Resolver.
func ResolverFromEnv() Resolver {
	return NewResolver(
		config.Enabled("TRUST_PROXY_HEADERS"),
		config.IsProduction(),
		edgeProxySecret(),
	)
}

func (res Resolver) trustedEdgeProxy(r *http.Request) bool {
	actual := strings.TrimSpace(r.Header.Get("X-LinearBits-Edge-Secret"))
	if actual == "" || res.edgeProxySecret == "" || len(res.edgeProxySecret) != len(actual) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(res.edgeProxySecret), []byte(actual)) == 1
}

// From returns the client IP for r using the snapshotted configuration.
func (res Resolver) From(r *http.Request) string {
	if res.trustProxyHeaders {
		trusted := res.trustedEdgeProxy(r)
		if trusted {
			if cf := strings.TrimSpace(r.Header.Get("CF-Connecting-IP")); cf != "" && net.ParseIP(cf) != nil {
				return cf
			}
		}
		if !res.isProduction || trusted || res.edgeProxySecret == "" {
			if hop := rightmostForwardedHop(r.Header); hop != "" {
				return hop
			}
		}
	}
	return remoteAddrIP(r.RemoteAddr)
}

// LimitKey returns From(r) normalized as a rate-limit key (IPv6 /64 prefix).
func (res Resolver) LimitKey(r *http.Request) string {
	return limitKeyForIP(res.From(r))
}

func remoteAddrIP(remoteAddr string) string {
	if host, _, err := net.SplitHostPort(remoteAddr); err == nil {
		return host
	}
	if bare := strings.Trim(remoteAddr, "[]"); net.ParseIP(bare) != nil {
		return bare
	}
	return remoteAddr
}

func limitKeyForIP(ip string) string {
	addr, err := netip.ParseAddr(ip)
	if err != nil {
		return ip
	}
	addr = addr.Unmap()
	if addr.Is4() {
		return addr.String()
	}
	prefix, err := addr.WithZone("").Prefix(64)
	if err != nil {
		return ip
	}
	return prefix.String()
}

// From returns the client IP for r. Production actually chains TWO appending
// proxies — a Cloudflare Worker's own outbound fetch, then Railway's own
// ingress in front of the container — so the rightmost X-Forwarded-For hop
// resolves to the Worker's egress address, not the end user; every IP-keyed
// rate limit would collapse onto that one shared bucket. Cloudflare sets
// CF-Connecting-IP at its edge from the real client's socket and overwrites
// any value an external caller tries to spoof. The public Railway origin is
// directly reachable, though, so CF-Connecting-IP is accepted only when the
// Worker also supplies EDGE_PROXY_SECRET. Otherwise the safe rightmost
// X-Forwarded-For hop (single-proxy deployments) or socket peer wins.
func From(r *http.Request) string {
	return ResolverFromEnv().From(r)
}

// rightmostForwardedHop is the one X-Forwarded-For entry the trusted proxy
// appended: the last one across every header line, since some proxies add a
// line of their own instead of extending the client's. Everything left of it is
// caller-supplied, so an entry that does not parse falls back to the socket
// peer rather than to the next one leftward, which the caller chose.
func rightmostForwardedHop(h http.Header) string {
	values := h.Values("X-Forwarded-For")
	if len(values) == 0 {
		return ""
	}
	joined := strings.Join(values, ",")
	hop := strings.TrimSpace(joined[strings.LastIndexByte(joined, ',')+1:])
	if net.ParseIP(hop) != nil {
		return hop
	}
	if addrPort, err := netip.ParseAddrPort(hop); err == nil {
		return addrPort.Addr().String()
	}
	if bare := strings.TrimSuffix(strings.TrimPrefix(hop, "["), "]"); bare != hop && net.ParseIP(bare) != nil {
		return bare
	}
	return ""
}

// LimitKey is From(r) as a rate-limit key. An IPv6 subscriber is routinely
// handed a whole /64 and can source every request from a fresh address in it,
// so keying per address gave one host an unlimited number of budgets. IPv6 is
// keyed by its /64; IPv4, including IPv4-mapped IPv6, stays per address.
func LimitKey(r *http.Request) string {
	return limitKeyForIP(From(r))
}

// TrustedCountry returns the normalized country forwarded by the trusted edge.
func TrustedCountry(r *http.Request) (string, bool) {
	if !trustedEdgeProxy(r) {
		return "", false
	}
	country := strings.ToUpper(strings.TrimSpace(r.Header.Get("X-LinearBits-Country")))
	if len(country) != 2 || country == "XX" {
		return "", false
	}
	for i := range len(country) {
		if country[i] < 'A' || country[i] > 'Z' {
			return "", false
		}
	}
	if _, ok := assignedISO3166Alpha2[country]; !ok {
		return "", false
	}
	return country, true
}

var assignedISO3166Alpha2 = func() map[string]struct{} {
	codes := strings.Fields(`
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ
BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ
DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY
HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP
KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY
MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY
QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ
TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ
VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW`)
	out := make(map[string]struct{}, len(codes))
	for _, code := range codes {
		out[code] = struct{}{}
	}
	return out
}()

func edgeProxySecret() string {
	return strings.TrimSpace(os.Getenv("EDGE_PROXY_SECRET"))
}

func trustedEdgeProxy(r *http.Request) bool {
	return Resolver{edgeProxySecret: edgeProxySecret()}.trustedEdgeProxy(r)
}
