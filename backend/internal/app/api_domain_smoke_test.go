package app_test

import (
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"net/http"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// contract describes what one representative route per registered domain must
// answer to an anonymous caller.
type contract int

const (
	// public: readable with no session at all.
	public contract = iota
	// authRequired: mounted, but refuses an anonymous caller with 401.
	authRequired
	// releaseGated: mounted, but intentionally unavailable while its typed
	// release flag is default-off in this isolated service.
	releaseGated
	// absent: deliberately not served by this service.
	absent
	// signed: mounted, but refuses an unsigned delivery with 400.
	signed
)

type domainProbe struct {
	domain string
	method string
	path   string
	want   contract
}

// Every domain app.Register wires gets one probe here. The point is not to
// re-test each handler's logic — the domain suites do that — but to catch a
// whole domain silently dropping off the router, losing its auth gate, or
// coming back after being moved to another service. A 404 on an authRequired
// row means the domain is unmounted; a 200 means its gate is gone.
var domainProbes = []domainProbe{
	// transport (outer mux, not /api)
	{"transport health", http.MethodGet, "/healthz", public},
	{"transport readiness", http.MethodGet, "/readyz", public},
	{"transport room code", http.MethodGet, "/new", public},

	// public reads
	{"auth providers", http.MethodGet, "/api/auth/providers", public},
	{"site config", http.MethodGet, "/api/config/site", public},
	{"company", http.MethodGet, "/api/company/overview", public},
	{"content catalog", http.MethodGet, "/api/content/catalog", public},
	{"content browse", http.MethodGet, "/api/content/browse", public},
	{"content public previews", http.MethodGet, "/api/content/public-previews", public},
	{"tech skills", http.MethodGet, "/api/tech-skills", releaseGated},
	{"tech skill categories", http.MethodGet, "/api/tech-skills/categories", releaseGated},
	{"games catalog", http.MethodGet, "/api/games", public},
	{"leaderboard global", http.MethodGet, "/api/leaderboard/global", public},
	{"leaderboard recent", http.MethodGet, "/api/leaderboard/recent?since=2020-01-01T00:00:00Z", public},
	{"public rooms", http.MethodGet, "/api/rooms/public", public},
	{"billing catalog", http.MethodGet, "/api/billing/catalog", public},
	{"credential JWKS", http.MethodGet, "/.well-known/linearbits-credential-jwks.json", public},
	{"problem stats", http.MethodGet, "/api/learning/problem-stats?problemId=two-sum", public},
	{"orbit", http.MethodGet, "/api/orbit/item/two-sum-sorted", public},

	// owner-scoped reads: mounted but gated
	{"profile settings", http.MethodGet, "/api/profiles/me/settings", authRequired},
	{"content guest starter problem", http.MethodGet, "/api/content/problems/two-sum-sorted", public},
	{"content locked problem", http.MethodGet, "/api/content/problems/max-subarray-sum-k", public},
	{"profile integrations", http.MethodGet, "/api/profiles/me/integrations", authRequired},
	{"canvas", http.MethodGet, "/api/canvases", authRequired},
	{"problem canvases", http.MethodGet, "/api/problem-canvases", authRequired},
	{"interview", http.MethodGet, "/api/interviews", authRequired},
	{"prep plans", http.MethodGet, "/api/prep-plans", authRequired},
	{"credentials", http.MethodGet, "/api/credentials", authRequired},
	{"search", http.MethodGet, "/api/search?q=test", authRequired},
	{"learning progress", http.MethodGet, "/api/progress", authRequired},
	{"learning reviews", http.MethodGet, "/api/reviews", authRequired},
	{"learning notes", http.MethodGet, "/api/notes", authRequired},
	{"learning recommendations", http.MethodGet, "/api/learning/recommendations", authRequired},
	{"learning mastery", http.MethodGet, "/api/learning/mastery", authRequired},
	{"coaching", http.MethodGet, "/api/coaching/educators", authRequired},
	{"assignments", http.MethodGet, "/api/assignments", authRequired},
	{"educator", http.MethodGet, "/api/educator/learners", authRequired},
	{"games stats", http.MethodGet, "/api/stats/me", authRequired},
	{"match history", http.MethodGet, "/api/matches/me", authRequired},
	{"billing me", http.MethodGet, "/api/billing/me", authRequired},
	{"calendly owner", http.MethodGet, "/api/calendly/event-types", authRequired},
	{"voice clone", http.MethodGet, "/api/voice/profiles", authRequired},
	{"feedback", http.MethodGet, "/api/feedback/mine", authRequired},
	{"collab token", http.MethodPost, "/api/collab/token", authRequired},
	{"admin users", http.MethodGet, "/api/admin/users", authRequired},

	// Jobs (linear-job's jobhub module): open to everyone by default (`jobs_customers`
	// ships on). The board reads publicly; the member surfaces ask for a
	// session. The admin preview is covered in linear-job.
	{"jobs board", http.MethodGet, "/api/jobs/jobs", public},
	{"resumes list", http.MethodGet, "/api/resumes", authRequired},
	{"resume upload", http.MethodPost, "/api/resumes", authRequired},
	{"resume preview", http.MethodPost, "/api/resumes/preview", authRequired},
	{"employer", http.MethodGet, "/api/employer/organizations", authRequired},
	{"extension bootstrap", http.MethodGet, "/api/extension/v1/bootstrap", authRequired},
	{"mail inbound webhook", http.MethodPost, "/api/mail/inbound/webhook", signed},

	// Enterprise notifications preferences are served under /api/notifications/preferences.
	{"notifications preferences", http.MethodGet, "/api/notifications/preferences", authRequired},

	// The retired standalone Jobs service's own surfaces were not ported.
	{"jobs service admin", http.MethodPost, "/api/service/admin/poll", absent},
}

func TestEveryRegisteredDomainAnswersItsContract(t *testing.T) {
	// Without a signing key the JWKS route answers 503 by design (covered in
	// internal/credential), which would prove nothing about it being mounted.
	seed := make([]byte, ed25519.SeedSize)
	if _, err := rand.Read(seed); err != nil {
		t.Fatalf("seed: %v", err)
	}
	t.Setenv("CREDENTIAL_SIGNING_KEY", base64.StdEncoding.EncodeToString(seed))
	t.Setenv("CREDENTIAL_SIGNING_KEY_PREVIOUS", "")
	t.Setenv("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS", "")
	t.Setenv("RESEND_WEBHOOK_SECRET", "whsec_"+base64.StdEncoding.EncodeToString(seed))

	ts := publicSurfaceServer(t)

	for _, probe := range domainProbes {
		t.Run(probe.domain, func(t *testing.T) {
			want := probe.want
			if !jobcontract.HasProvider() && (strings.HasPrefix(probe.path, "/api/jobs/") ||
				strings.HasPrefix(probe.path, "/api/resumes") ||
				strings.HasPrefix(probe.path, "/api/employer/") ||
				strings.HasPrefix(probe.path, "/api/extension/") ||
				probe.path == "/api/mail/inbound/webhook") {
				want = absent
			}
			var body *strings.Reader
			if probe.method == http.MethodPost {
				body = strings.NewReader(`{}`)
			} else {
				body = strings.NewReader("")
			}
			req, err := http.NewRequest(probe.method, ts.URL+probe.path, body)
			if err != nil {
				t.Fatalf("new request: %v", err)
			}
			req.Header.Set("Origin", "https://learn.example")
			if probe.method == http.MethodPost {
				req.Header.Set("Content-Type", "application/json")
			}
			// No cookie jar: every probe is an anonymous caller.
			res, err := http.DefaultClient.Do(req)
			if err != nil {
				t.Fatalf("%s %s: %v", probe.method, probe.path, err)
			}
			res.Body.Close()

			switch want {
			case public:
				if res.StatusCode != http.StatusOK {
					t.Fatalf("%s %s = %d, want 200 for an anonymous caller",
						probe.method, probe.path, res.StatusCode)
				}
			case authRequired:
				if res.StatusCode == http.StatusNotFound {
					t.Fatalf("%s %s is not mounted (404) — the domain fell off the router",
						probe.method, probe.path)
				}
				if res.StatusCode != http.StatusUnauthorized {
					t.Fatalf("%s %s = %d, want 401 for an anonymous caller",
						probe.method, probe.path, res.StatusCode)
				}
			case releaseGated:
				if res.StatusCode != http.StatusServiceUnavailable {
					t.Fatalf("%s %s = %d, want 503 while its release flag is off",
						probe.method, probe.path, res.StatusCode)
				}
				if res.Header.Get("Retry-After") == "" {
					t.Fatalf("%s %s omitted Retry-After", probe.method, probe.path)
				}
			case absent:
				if res.StatusCode != http.StatusNotFound {
					t.Fatalf("%s %s = %d, want 404 — that surface is not served here",
						probe.method, probe.path, res.StatusCode)
				}
			case signed:
				if res.StatusCode != http.StatusBadRequest {
					t.Fatalf("%s %s = %d, want 400 for an unsigned delivery",
						probe.method, probe.path, res.StatusCode)
				}
			}
			if res.StatusCode >= 500 && want != releaseGated {
				t.Fatalf("%s %s = %d", probe.method, probe.path, res.StatusCode)
			}
		})
	}
}
