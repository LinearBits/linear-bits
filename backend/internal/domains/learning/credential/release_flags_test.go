package credential

import (
	"go/ast"
	"go/parser"
	"go/token"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strconv"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// This file is the credential handler's half of the interview release policy.
//
// Why it exists at all: POST /api/interviews/{id}/attest is an interview write
// that is NOT registered by internal/interview. That package's route table
// discovers routes by parsing its OWN Register body, so it is structurally
// blind to this one — an operator pulling the `interview` kill switch saw six
// of seven interview writes refuse while attestation kept minting signed,
// publicly verifiable credentials. A per-package route table is only as wide as
// the package it parses, so every handler that mounts routes in another
// product's URL space needs its own.
//
// The rule this table enforces, and the reason the gap cannot silently reopen
// here: any route Register mounts under /api/interviews/ MUST carry an explicit
// interview-flag decision. A new one with no entry fails
// TestCredentialRoutesCarryAnExplicitReleaseDecision; a new one entered as
// `open` without an interview-flag owner fails the same test.

// releaseDecision is the recorded decision for one registered route.
type releaseDecision struct {
	// flag is the release flag that owns this route, or "" when no flag does.
	flag featureflags.Key
	// closed is true when the route must answer the drain refusal (503 +
	// Retry-After: 60) while flag is off.
	closed bool
	reason string
}

// credentialReleasePolicy is the policy, not a description of today's coverage.
//
// Drain reasoning for the one interview-space route: attesting is neither a
// read nor a wind-down step. It MINTS a durable, signed, publicly verifiable
// credential from interview evidence — strictly more consequential than PATCH
// /api/interviews/{id}, which internal/interview already closes. So it closes
// with `interview`, in the same shape as its siblings.
//
// The owning flag is `interview`, not `run_attestation`, despite the name:
// `run_attestation` (derived, failureMode closed, default off) covers
// trusted-judge evidence for CODE RUNS and is enforced in internal/learning.
// This route reads an ended interview session owned by the requesting host and
// binds a credential to that session, so it belongs to the interview product
// and must die with it.
//
// The credential routes proper are a drain on `credentials`: issuance
// (POST /api/credentials) closes, and everything that lets a holder or a
// verifier deal with a credential that already exists stays open — list,
// revocation, slug rotation, public verification, JWKS and the operator
// console. Public verification is deliberately never gated, so revoked or
// anchored proofs stay checkable after a takedown. CREDENTIAL_ISSUANCE_QUIESCED
// is unchanged and independent: it still pauses issuance (and certification
// claims, which mint through IssueCertification) with its own 503 when the
// flag is on.
var credentialReleasePolicy = map[string]releaseDecision{
	"POST /api/interviews/{id}/attest": {
		flag:   featureflags.Interview,
		closed: true,
		reason: "mints a durable signed credential out of interview evidence — a create, not a drain",
	},
	"POST /api/credentials": {
		flag:   featureflags.Credentials,
		closed: true,
		reason: "problem/track self-issuance mints a durable signed credential — a create, not a drain",
	},
	"GET /api/credentials": {
		reason: "read: the holder must still list what they already hold",
	},
	"POST /api/credentials/{id}/revoke": {
		reason: "revocation must never be blocked — it is the safety valve",
	},
	"POST /api/credentials/{id}/rotate-slug": {
		reason: "holder-controlled privacy action on an existing credential",
	},
	"GET /api/credentials/public/{slug}": {
		reason: "public verification outlives any product takedown, or issued proofs become unverifiable",
	},
	"GET /api/credentials/public/{slug}/metadata": {
		reason: "public verification outlives any product takedown",
	},
	"GET /.well-known/linearbits-credential-jwks.json": {
		reason: "verification keys must stay published for as long as any credential exists",
	},
	"GET /api/admin/credentials": {
		reason: "operator surface: the trust console must stay usable during an incident",
	},
	"POST /api/admin/credentials/{id}/revoke": {
		reason: "operator surface: revoking during an incident is the point",
	},
}

var credentialWildcardRE = regexp.MustCompile(`\{[^}]*\}`)

// registeredCredentialRoutes reads the patterns straight out of Register's
// source. Go's ServeMux does not expose what was registered and a hand-copied
// list drifts, so the table is derived from the code it is policing.
//
// It refuses to guess. A non-literal pattern, a registration shape it does not
// understand, or the mux being handed to a helper all fail loudly rather than
// contributing nothing — silent under-discovery is the exact failure this file
// exists to prevent.
func registeredCredentialRoutes(t *testing.T) []string {
	t.Helper()
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, "api.go", nil, 0)
	if err != nil {
		t.Fatalf("parse api.go: %v", err)
	}
	var (
		routes []string
		found  bool
	)
	for _, decl := range file.Decls {
		fn, ok := decl.(*ast.FuncDecl)
		if !ok || fn.Name.Name != "Register" || fn.Recv == nil {
			continue
		}
		found = true
		muxName := routerParamName(t, fn)
		// A route is registered on the parameter or on a router derived from
		// it by `name := httproute.With(router, ...)`, which mounts on the same
		// mux with the options it declares. That one call may take a router;
		// its result has to be named, or the routes on it would go unread.
		routers := map[string]bool{muxName: true}
		derived := map[*ast.CallExpr]bool{}
		ast.Inspect(fn.Body, func(n ast.Node) bool {
			if assign, ok := n.(*ast.AssignStmt); ok && len(assign.Lhs) == 1 && len(assign.Rhs) == 1 {
				name, named := assign.Lhs[0].(*ast.Ident)
				with, ok := assign.Rhs[0].(*ast.CallExpr)
				if named && ok && exprString(with.Fun) == "httproute.With" && len(with.Args) > 0 {
					if from, ok := with.Args[0].(*ast.Ident); ok && routers[from.Name] {
						routers[name.Name] = true
						derived[with] = true
					}
				}
				return true
			}
			call, ok := n.(*ast.CallExpr)
			if !ok {
				return true
			}
			// The mux must never escape into another call: a helper such as
			// h.registerAdmin(mux) would register routes this table cannot see.
			for _, arg := range call.Args {
				if ident, ok := arg.(*ast.Ident); ok && routers[ident.Name] && !derived[call] {
					t.Fatalf("Register passes %s to another call (%s); routes registered there are "+
						"invisible to this table — register them inline or teach this parser about them",
						ident.Name, exprString(call.Fun))
				}
			}
			sel, ok := call.Fun.(*ast.SelectorExpr)
			if !ok {
				return true
			}
			receiver, ok := sel.X.(*ast.Ident)
			if !ok || !routers[receiver.Name] {
				return true
			}
			if sel.Sel.Name != "HandleFunc" && sel.Sel.Name != "Handle" {
				t.Fatalf("Register calls %s.%s, a registration shape this table does not read",
					receiver.Name, sel.Sel.Name)
			}
			if len(call.Args) == 0 {
				t.Fatalf("%s.%s called with no pattern", receiver.Name, sel.Sel.Name)
			}
			lit, ok := call.Args[0].(*ast.BasicLit)
			if !ok || lit.Kind != token.STRING {
				t.Fatalf("Register has a non-literal route pattern; this table cannot see it")
			}
			pattern, err := strconv.Unquote(lit.Value)
			if err != nil {
				t.Fatalf("unquote %s: %v", lit.Value, err)
			}
			routes = append(routes, pattern)
			return true
		})
	}
	if !found {
		t.Fatal("no Register method found in api.go — the parser, not the handler, is broken")
	}
	if len(routes) == 0 {
		t.Fatal("no routes parsed out of Register — the parser, not the handler, is broken")
	}
	return routes
}

func routerParamName(t *testing.T, fn *ast.FuncDecl) string {
	t.Helper()
	for _, param := range fn.Type.Params.List {
		sel, ok := param.Type.(*ast.SelectorExpr)
		if !ok || sel.Sel.Name != "Router" {
			continue
		}
		if len(param.Names) == 0 {
			t.Fatal("Register takes an unnamed httproute.Router")
		}
		return param.Names[0].Name
	}
	t.Fatal("Register does not take an httproute.Router")
	return ""
}

func exprString(e ast.Expr) string {
	switch v := e.(type) {
	case *ast.Ident:
		return v.Name
	case *ast.SelectorExpr:
		return exprString(v.X) + "." + v.Sel.Name
	default:
		return "call"
	}
}

// concreteCredentialRoute turns a pattern into a method and a path the mux
// matches.
func concreteCredentialRoute(pattern string) (method, path string) {
	method, path, ok := strings.Cut(pattern, " ")
	if !ok {
		method, path = http.MethodGet, pattern
	}
	return method, credentialWildcardRE.ReplaceAllStringFunc(path, func(w string) string {
		switch w {
		case "{id}":
			return "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
		case "{slug}":
			return "abc"
		default:
			return "x"
		}
	})
}

// isReleaseRefusal recognises the drain refusal specifically, so an unrelated
// 503 (unconfigured admin store, quiesced issuance, missing signer) is never
// mistaken for the release gate firing — or for it not firing.
func isReleaseRefusal(rec *httptest.ResponseRecorder) bool {
	return rec.Code == http.StatusServiceUnavailable &&
		rec.Header().Get("Retry-After") == "60" &&
		strings.Contains(rec.Body.String(), "feature temporarily unavailable")
}

func policyHandler(t *testing.T, store Store, gate featureflags.Gate) *Handler {
	t.Helper()
	t.Setenv(issuanceQuiesceEnv, "")
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}})
	h.signer = newTestSigner(t)
	h.SetFeatureGate(gate)
	return h
}

func attestableStore() *fakeStore {
	interviewID := "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
	return &fakeStore{
		interviewOK: true,
		timeline:    []byte(`[]`),
		interview: &InterviewEvidenceInput{
			InterviewID: interviewID,
			Title:       "Loop invariants",
			ParticipantProfileIDs: []string{
				"11111111-1111-4111-8111-111111111111",
				"22222222-2222-4222-8222-222222222222",
			},
		},
	}
}

// Every route Register mounts must carry a recorded decision, and anything in
// the interview URL space must be owned by the interview flag. This is the
// discovery half: it fails when a route is added, renamed, or removed, before
// any request is made.
func TestCredentialRoutesCarryAnExplicitReleaseDecision(t *testing.T) {
	routes := registeredCredentialRoutes(t)

	seen := map[string]bool{}
	for _, pattern := range routes {
		if seen[pattern] {
			t.Fatalf("%s registered twice", pattern)
		}
		seen[pattern] = true

		decision, ok := credentialReleasePolicy[pattern]
		if !ok {
			t.Fatalf("%s is registered but has no entry in credentialReleasePolicy — "+
				"decide whether a release flag owns it before it ships", pattern)
		}
		if decision.reason == "" {
			t.Fatalf("%s has a policy entry with no reason", pattern)
		}
		_, path, _ := strings.Cut(pattern, " ")
		if strings.HasPrefix(path, "/api/interviews/") && decision.flag != featureflags.Interview {
			t.Fatalf("%s lives in the interview URL space but is not owned by the %q flag "+
				"(flag=%q). An operator pulling the interview kill switch expects every interview "+
				"write to refuse, wherever it is registered.",
				pattern, featureflags.Interview, decision.flag)
		}
		if decision.closed && decision.flag == "" {
			t.Fatalf("%s is marked closed but names no flag to close on", pattern)
		}
	}

	for pattern := range credentialReleasePolicy {
		if !seen[pattern] {
			t.Errorf("credentialReleasePolicy names %q, which Register no longer registers", pattern)
		}
	}
}

// credentialOwningFlags is every flag the policy closes a route on.
func credentialOwningFlags() []featureflags.Key {
	seen := map[featureflags.Key]bool{}
	var keys []featureflags.Key
	for _, decision := range credentialReleasePolicy {
		if decision.flag != "" && !seen[decision.flag] {
			seen[decision.flag] = true
			keys = append(keys, decision.flag)
		}
	}
	return keys
}

// The behavioural half: with one owning flag off, exactly the routes closed on
// that flag answer the drain refusal AND leave the store untouched, while
// everything else — including routes another flag owns — stays reachable.
func TestCredentialRoutesHonourTheirReleaseFlagWhenOff(t *testing.T) {
	flags := credentialOwningFlags()
	if len(flags) < 2 {
		t.Fatalf("policy names %d owning flags, want interview and credentials: %v", len(flags), flags)
	}
	for _, off := range flags {
		for _, pattern := range registeredCredentialRoutes(t) {
			t.Run(string(off)+" off/"+pattern, func(t *testing.T) {
				store := attestableStore()
				h := policyHandler(t, store, featureflags.StaticGate{off: false})
				mux := http.NewServeMux()
				h.Register(mux)

				method, path := concreteCredentialRoute(pattern)
				rec := httptest.NewRecorder()
				mux.ServeHTTP(rec, httptest.NewRequest(method, path,
					strings.NewReader(`{"subjectId":"two-sum","holderProfileId":"22222222-2222-4222-8222-222222222222"}`)))

				decision := credentialReleasePolicy[pattern]
				if !decision.closed || decision.flag != off {
					if isReleaseRefusal(rec) {
						t.Fatalf("%s must stay reachable while %q is off (%s), got the drain refusal",
							pattern, off, decision.reason)
					}
					return
				}
				if !isReleaseRefusal(rec) {
					t.Fatalf("%s must answer the drain refusal (503 + Retry-After: 60) while the %q flag "+
						"is off (%s); got %d retry-after=%q body=%s",
						pattern, decision.flag, decision.reason,
						rec.Code, rec.Header().Get("Retry-After"), rec.Body.String())
				}
				// Status alone would still pass if the refusal were written AFTER
				// the write. Nothing may be minted while the product is draining.
				if store.issued != nil {
					t.Fatalf("%s refused with 503 but had already issued a credential: %+v", pattern, store.issued)
				}
			})
		}
	}
}

// The gate must not be a permanent refusal: with every owning flag on, no
// route answers the drain refusal.
func TestCredentialRoutesReopenWhenTheirFlagsAreOn(t *testing.T) {
	on := featureflags.StaticGate{}
	for _, key := range credentialOwningFlags() {
		on[key] = true
	}
	for _, pattern := range registeredCredentialRoutes(t) {
		store := attestableStore()
		h := policyHandler(t, store, on)
		mux := http.NewServeMux()
		h.Register(mux)

		method, path := concreteCredentialRoute(pattern)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(method, path,
			strings.NewReader(`{"holderProfileId":"22222222-2222-4222-8222-222222222222"}`)))
		if isReleaseRefusal(rec) {
			t.Errorf("%s answered the drain refusal with its flags ON", pattern)
		}
	}
}

// A nil gate must not read as "open": featureflags.Enabled falls back to the
// catalog default, so this pins that the attest route follows the flag rather
// than the presence of an injected gate.
func TestAttestFollowsTheFlagNotTheGateInjection(t *testing.T) {
	store := attestableStore()
	h := policyHandler(t, store, featureflags.StaticGate{featureflags.Interview: false})
	if rec := do(h, http.MethodPost, "/api/interviews/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/attest",
		`{"holderProfileId":"22222222-2222-4222-8222-222222222222"}`); !isReleaseRefusal(rec) {
		t.Fatalf("gated off: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.issued != nil {
		t.Fatal("a credential was minted while the interview flag was off")
	}

	on := policyHandler(t, attestableStore(), featureflags.StaticGate{featureflags.Interview: true})
	if rec := do(on, http.MethodPost, "/api/interviews/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/attest",
		`{"holderProfileId":"22222222-2222-4222-8222-222222222222"}`); rec.Code != http.StatusOK {
		t.Fatalf("gated on: status=%d body=%s", rec.Code, rec.Body.String())
	}
}
