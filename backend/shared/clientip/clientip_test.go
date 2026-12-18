package clientip

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func request(remote, xff string) *http.Request {
	return requestWithCF(remote, xff, "")
}

func requestWithCF(remote, xff, cfConnectingIP string) *http.Request {
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.RemoteAddr = remote
	if xff != "" {
		r.Header.Set("X-Forwarded-For", xff)
	}
	if cfConnectingIP != "" {
		r.Header.Set("CF-Connecting-IP", cfConnectingIP)
	}
	return r
}

func TestFromIgnoresProxyHeaderWhenUntrusted(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "")
	if got := From(request("10.0.0.9:5555", "1.2.3.4")); got != "10.0.0.9" {
		t.Fatalf("want socket peer 10.0.0.9, got %q", got)
	}
}

func TestFromUsesRightmostForwardedHopWhenTrusted(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	t.Setenv("APP_ENV", "development")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")

	// Only the rightmost hop is appended by the edge proxy; anything to its left
	// is caller-supplied and must not pick the bucket.
	if got := From(request("10.0.0.9:5555", "9.9.9.9, 203.0.113.7")); got != "203.0.113.7" {
		t.Fatalf("want 203.0.113.7, got %q", got)
	}
	if got := From(request("10.0.0.9:5555", "not-an-ip")); got != "10.0.0.9" {
		t.Fatalf("want fallback to socket peer, got %q", got)
	}
}

func TestFromPrefersCFConnectingIPOverForwardedForRightmostHop(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	t.Setenv("EDGE_PROXY_SECRET", "edge-secret")

	// The double-proxy production chain (Cloudflare Worker fetch, then Railway
	// ingress) makes the rightmost X-Forwarded-For hop the Worker's own egress
	// address, e.g. 198.51.100.1 below — CF-Connecting-IP is the real client
	// and must win whenever it is present.
	r := requestWithCF("10.0.0.9:5555", "9.9.9.9, 198.51.100.1", "203.0.113.55")
	r.Header.Set("X-LinearBits-Edge-Secret", "edge-secret")
	if got := From(r); got != "203.0.113.55" {
		t.Fatalf("want CF-Connecting-IP 203.0.113.55, got %q", got)
	}
}

func TestFromRejectsSpoofedCFConnectingIPWithoutEdgeSecret(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	t.Setenv("APP_ENV", "development")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	t.Setenv("EDGE_PROXY_SECRET", "edge-secret")

	r := requestWithCF("10.0.0.9:5555", "9.9.9.9, 198.51.100.1", "203.0.113.55")
	r.Header.Set("X-LinearBits-Edge-Secret", "wrong-secret")
	if got := From(r); got != "198.51.100.1" {
		t.Fatalf("want safe forwarded fallback 198.51.100.1, got %q", got)
	}
}

func TestFromFallsBackToForwardedForWhenCFConnectingIPMissingOrInvalid(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	t.Setenv("APP_ENV", "development")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")

	if got := From(requestWithCF("10.0.0.9:5555", "9.9.9.9, 203.0.113.7", "")); got != "203.0.113.7" {
		t.Fatalf("want fallback to rightmost forwarded hop, got %q", got)
	}
	if got := From(requestWithCF("10.0.0.9:5555", "9.9.9.9, 203.0.113.7", "not-an-ip")); got != "203.0.113.7" {
		t.Fatalf("want fallback past an invalid CF-Connecting-IP, got %q", got)
	}
}

func TestFromIgnoresXFFInProductionWithoutEdgeSecret(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	t.Setenv("APP_ENV", "production")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	t.Setenv("EDGE_PROXY_SECRET", "edge-secret")

	if got := From(request("10.0.0.9:5555", "9.9.9.9, 203.0.113.7")); got != "10.0.0.9" {
		t.Fatalf("want socket peer without edge secret, got %q", got)
	}

	r := request("10.0.0.9:5555", "9.9.9.9, 203.0.113.7")
	r.Header.Set("X-LinearBits-Edge-Secret", "edge-secret")
	if got := From(r); got != "203.0.113.7" {
		t.Fatalf("want trusted XFF hop, got %q", got)
	}
}

func TestFromUsesRightmostXFFInProductionWhenNoEdgeSecretConfigured(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	t.Setenv("APP_ENV", "production")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "env-prod")
	t.Setenv("EDGE_PROXY_SECRET", "")

	// Direct-to-Railway single-proxy deploys have no Cloudflare Worker edge
	// secret; the rightmost X-Forwarded-For hop is appended by Railway ingress
	// and prevents collapsing all visitors onto one internal ingress IP.
	if got := From(request("10.0.0.9:5555", "9.9.9.9, 203.0.113.7")); got != "203.0.113.7" {
		t.Fatalf("want rightmost Railway XFF hop 203.0.113.7, got %q", got)
	}
}

func TestFromHandlesBareRemoteAddr(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "")
	if got := From(request("198.51.100.4", "")); got != "198.51.100.4" {
		t.Fatalf("want 198.51.100.4, got %q", got)
	}
	if got := From(request("[2001:db8::1]", "")); got != "2001:db8::1" {
		t.Fatalf("want 2001:db8::1, got %q", got)
	}
}

// Rotating the interface ID inside one /64 must not mint a fresh budget.
func TestLimitKeyGroupsIPv6ByPrefix64(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "")
	a := LimitKey(request("[2001:db8:1:2::1]:443", ""))
	b := LimitKey(request("[2001:db8:1:2:ffff:abcd:1234:5678]:443", ""))
	if a != "2001:db8:1:2::/64" || a != b {
		t.Fatalf("same /64 keyed %q and %q, want 2001:db8:1:2::/64 for both", a, b)
	}
	if other := LimitKey(request("[2001:db8:1:3::1]:443", "")); other == a {
		t.Fatalf("neighbouring /64 shared key %q", other)
	}
	for remote, want := range map[string]string{
		"198.51.100.4:80":          "198.51.100.4",
		"[::ffff:198.51.100.4]:80": "198.51.100.4",
		"not-a-host-port":          "not-a-host-port",
	} {
		if got := LimitKey(request(remote, "")); got != want {
			t.Fatalf("LimitKey(%q) = %q, want %q", remote, got, want)
		}
	}
}

func TestTrustedCountryAcceptsTrustedEdgeCountry(t *testing.T) {
	t.Setenv("EDGE_PROXY_SECRET", "edge-secret")
	r := request("10.0.0.9:5555", "")
	r.Header.Set("X-LinearBits-Edge-Secret", "edge-secret")
	r.Header.Set("X-LinearBits-Country", "in")

	got, ok := TrustedCountry(r)
	if !ok || got != "IN" {
		t.Fatalf("want trusted country IN, got %q, %v", got, ok)
	}
}

func TestTrustedCountryRejectsSpoofedOrDirectCountry(t *testing.T) {
	t.Setenv("EDGE_PROXY_SECRET", "edge-secret")
	for _, edgeSecret := range []string{"", "wrong-secret"} {
		r := request("10.0.0.9:5555", "")
		r.Header.Set("X-LinearBits-Edge-Secret", edgeSecret)
		r.Header.Set("X-LinearBits-Country", "IN")
		if got, ok := TrustedCountry(r); ok || got != "" {
			t.Fatalf("secret %q: want untrusted empty country, got %q, %v", edgeSecret, got, ok)
		}
	}
}

func TestTrustedCountryRejectsMalformedOrUnknownCountry(t *testing.T) {
	t.Setenv("EDGE_PROXY_SECRET", "edge-secret")
	for _, country := range []string{"", "I", "IND", "I1", "T1", "XX", "ZZ", "XK", "AC"} {
		r := request("10.0.0.9:5555", "")
		r.Header.Set("X-LinearBits-Edge-Secret", "edge-secret")
		r.Header.Set("X-LinearBits-Country", country)
		if got, ok := TrustedCountry(r); ok || got != "" {
			t.Fatalf("country %q: want invalid empty country, got %q, %v", country, got, ok)
		}
	}
}

// Only the entry the trusted proxy appended may pick the bucket. A proxy that
// adds its own header line (HAProxy's forwardfor) left the caller's line first,
// and Header.Get read only that one; an unparseable last hop walked left into
// caller-chosen entries.
func TestFromReadsOnlyTheProxyAppendedHop(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	t.Setenv("APP_ENV", "development")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")

	r := request("10.0.0.9:5555", "")
	r.Header.Add("X-Forwarded-For", "6.6.6.6")
	r.Header.Add("X-Forwarded-For", "203.0.113.7")
	if got := From(r); got != "203.0.113.7" {
		t.Fatalf("separate proxy line: want 203.0.113.7, got %q", got)
	}
	for xff, want := range map[string]string{
		"6.6.6.6, unknown":            "10.0.0.9",
		"6.6.6.6, ":                   "10.0.0.9",
		"6.6.6.6, 203.0.113.7:4711":   "203.0.113.7",
		"6.6.6.6, [2001:db8::7]":      "2001:db8::7",
		"6.6.6.6, [2001:db8::7]:4711": "2001:db8::7",
		"6.6.6.6,203.0.113.8":         "203.0.113.8",
		"  203.0.113.9  ":             "203.0.113.9",
	} {
		if got := From(request("10.0.0.9:5555", xff)); got != want {
			t.Fatalf("X-Forwarded-For %q: want %q, got %q", xff, want, got)
		}
	}
}

func TestResolverUsesSnapshottedConfig(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "false")
	t.Setenv("APP_ENV", "development")
	t.Setenv("EDGE_PROXY_SECRET", "other-secret")

	res := NewResolver(true, true, "edge-secret")
	req := request("10.0.0.9:5555", "203.0.113.10")
	req.Header.Set("X-LinearBits-Edge-Secret", "edge-secret")
	req.Header.Set("CF-Connecting-IP", "198.51.100.42")
	if got := res.From(req); got != "198.51.100.42" {
		t.Fatalf("snapshotted Resolver.From = %q, want 198.51.100.42", got)
	}
	// Untrusted prod request with edge secret configured ignores X-Forwarded-For.
	untrusted := request("10.0.0.9:5555", "203.0.113.10")
	if got := res.From(untrusted); got != "10.0.0.9" {
		t.Fatalf("untrusted prod Resolver.From = %q, want 10.0.0.9", got)
	}
}
