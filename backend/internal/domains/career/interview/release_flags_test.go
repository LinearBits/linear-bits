package interview

import (
	"context"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// This file pins the `interview` release policy over every route Register
// mounts. Two tables split the surface between them:
//
//   - interviewDrainAllowList — routes that MUST stay reachable while the flag
//     is off, each with the reason it survives the drain.
//   - interviewClosedRoutes — routes that MUST answer the drain refusal (503 +
//     Retry-After: 60) while the flag is off, and must work when it is on.
//
// Every registered route has to appear in exactly one of them, and their
// combined size has to equal the number of routes Register mounts, so a
// fourteenth route cannot ship without a recorded decision. The predecessor of
// this test asserted only the three routes that happened to be gated, which is
// why reopen/rotate-token/PATCH went ungated for as long as they did.
//
// Drain reasons: this package's README.md, "Worked example: the `interview`
// drain policy" (the `internal/domains/career/interview` table in that section).

// interviewRouteCount pins the count this package's README.md states ("Register
// mounts fifteen routes today"). It is asserted against what the parser finds,
// so adding or deleting a route breaks the doc's claim here rather than in
// production.
const interviewRouteCount = 15

// drainProof asserts that a route reached real handler behaviour — a status the
// handler itself chose plus the store effect that proves the work happened.
// "not 503" is not evidence: under a store that answers nothing, every route
// 404s and a purely negative assertion passes while nothing is reachable.
type drainProof func(t *testing.T, rec *httptest.ResponseRecorder, store *drainStore)

// mustOK is the floor every proof builds on: HTTP 200 plus the substrings the
// handler's own response body must carry.
func mustOK(want ...string) drainProof {
	return func(t *testing.T, rec *httptest.ResponseRecorder, _ *drainStore) {
		t.Helper()
		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, want 200; body = %s", rec.Code, rec.Body.String())
		}
		for _, sub := range want {
			if !strings.Contains(rec.Body.String(), sub) {
				t.Fatalf("body %s does not contain %q — the route answered 200 without doing the work",
					rec.Body.String(), sub)
			}
		}
	}
}

func proofWithStore(want []string, check func(t *testing.T, store *drainStore)) drainProof {
	return func(t *testing.T, rec *httptest.ResponseRecorder, store *drainStore) {
		t.Helper()
		mustOK(want...)(t, rec, store)
		check(t, store)
	}
}

type drainRoute struct {
	// reason records why the route is open (allow-list) or closed.
	reason string
	// proof is what "reachable" means for this route, asserted against a real
	// store: for allow-listed routes with the flag OFF, and for every route
	// with the flag ON.
	proof drainProof
}

// interviewDrainAllowList is the policy, not a description of today's coverage.
// Every route listed here must stay reachable — and demonstrably do its job —
// so an in-flight session can be wound down. Anything not listed here must
// answer the drain refusal while the `interview` release flag is off.
var interviewDrainAllowList = map[string]drainRoute{
	"GET /api/interviews": {
		reason: "read: the owner must still see the sessions they already have",
		proof:  mustOK(`"id":"session-1"`),
	},
	"GET /api/interviews/token/{token}": {
		reason: "read: an invited guest must still learn whether their link is live",
		// The guest gate response is deliberately a projection, not the row:
		// asserting roomCode pins that the guest still gets what they need to
		// join, and that we are not looking at some other route's 200.
		proof: mustOK(`"id":"session-1"`, `"roomCode":"PERSONALROOM1"`),
	},
	"GET /api/interviews/{id}": {
		reason: "read: the owner must still open a session to copy notes out of it",
		proof:  mustOK(`"id":"session-1"`, `"guestToken":"invite"`),
	},
	"GET /api/interviews/sessions/{id}/participants": {
		reason: "read: the host must still see who is in the room",
		proof:  mustOK(`"profileId":"guest-1"`),
	},
	"POST /api/interviews/{id}/end": {
		reason: "end IS the drain operation — closing it would strand live sessions open",
		proof: proofWithStore([]string{`"id":"session-1"`}, func(t *testing.T, s *drainStore) {
			t.Helper()
			if s.ended != 1 {
				t.Fatalf("EndInterviewSession calls = %d, want 1 — the drain operation answered "+
					"200 without ending anything", s.ended)
			}
		}),
	},
	// Admission changes resolve requests that predate the flip: join-request is
	// closed, so no new pending guest can appear while the flag is off. The host
	// keeps control of who occupies a live room until it ends.
	"DELETE /api/interviews/{id}": {
		reason: "cleanup: deleting the owner's own draft or ended session removes state rather than adding any",
		// The drain store's session is live with a bound room, so the real
		// handler answers its own 409 — and must not have deleted anything.
		proof: func(t *testing.T, rec *httptest.ResponseRecorder, s *drainStore) {
			t.Helper()
			if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "end the session") {
				t.Fatalf("status = %d body = %s, want the live-room 409", rec.Code, rec.Body.String())
			}
			if s.deleted != 0 {
				t.Fatalf("DeleteInterviewSession calls = %d, want 0 for a live room", s.deleted)
			}
		},
	},
	"POST /api/interviews/{id}/archive": {
		reason: "housekeeping: hiding an owned board from the working list adds no state and ends nothing",
		proof: proofWithStore([]string{`"archived":true`}, func(t *testing.T, s *drainStore) {
			t.Helper()
			if got := fmt.Sprint(s.archiveCalls); got != "[true]" {
				t.Fatalf("UpdateInterviewSessionArchived calls = %s, want [true]", got)
			}
			if s.ended != 0 {
				t.Fatalf("archive ended the session (%d end calls)", s.ended)
			}
		}),
	},
	"POST /api/interviews/{id}/restore": {
		reason: "housekeeping: un-hiding a board the owner already has adds no state",
		proof: proofWithStore([]string{`"archived":false`}, func(t *testing.T, s *drainStore) {
			t.Helper()
			if got := fmt.Sprint(s.archiveCalls); got != "[false]" {
				t.Fatalf("UpdateInterviewSessionArchived calls = %s, want [false]", got)
			}
		}),
	},
	"POST /api/interviews/sessions/{id}/participants/{profileId}/approve": {
		reason: "drain: admits a guest who asked before the flip",
		proof: proofWithStore([]string{`"admissionStatus":"approved"`}, func(t *testing.T, s *drainStore) {
			t.Helper()
			if got := strings.Join(s.admissions, ","); got != "guest-1:approved" {
				t.Fatalf("admission writes = %q, want %q", got, "guest-1:approved")
			}
		}),
	},
	"POST /api/interviews/sessions/{id}/participants/{profileId}/kick": {
		reason: "drain: the host must be able to remove someone from a live room",
		proof: proofWithStore([]string{`"admissionStatus":"kicked"`}, func(t *testing.T, s *drainStore) {
			t.Helper()
			if got := strings.Join(s.admissions, ","); got != "guest-1:kicked" {
				t.Fatalf("admission writes = %q, want %q", got, "guest-1:kicked")
			}
		}),
	},
}

// interviewClosedRoutes is the other half of the same policy: these must refuse
// while the flag is off, and their proofs are what the ON test uses to show the
// gate is a release control rather than a permanent refusal.
var interviewClosedRoutes = map[string]drainRoute{
	"POST /api/interviews": {
		reason: "create: a switched-off product must stop handing out new sessions",
		proof: proofWithStore([]string{`"id":"session-1"`}, func(t *testing.T, s *drainStore) {
			t.Helper()
			if s.created != 1 {
				t.Fatalf("CreateInterviewSession calls = %d, want 1", s.created)
			}
		}),
	},
	"POST /api/interviews/token/{token}/join-request": {
		reason: "create: a new pending guest must not appear while the product drains",
		// The requester owns this session, so the handler answers the host
		// short-circuit without touching the roster — that response is still
		// real handler behaviour and is unique to this route.
		proof: mustOK(`"role":"host"`, `"profileId":"owner"`),
	},
	"PATCH /api/interviews/{id}": {
		reason: "durable board/brief/rubric write: a drained product accepts no new state",
		proof: proofWithStore([]string{`"id":"session-1"`}, func(t *testing.T, s *drainStore) {
			t.Helper()
			if s.updated != 1 {
				t.Fatalf("UpdateInterviewSession calls = %d, want 1", s.updated)
			}
			if s.lastPatch.Title == nil || *s.lastPatch.Title != "x" {
				t.Fatalf("patch title = %v, want \"x\"", s.lastPatch.Title)
			}
		}),
	},
	"POST /api/interviews/{id}/reopen": {
		reason: "restarts an ended session — the opposite of draining",
		proof: proofWithStore([]string{`"id":"session-1"`}, func(t *testing.T, s *drainStore) {
			t.Helper()
			if s.reopened != 1 {
				t.Fatalf("ReopenInterviewSession calls = %d, want 1", s.reopened)
			}
		}),
	},
	"POST /api/interviews/{id}/rotate-token": {
		reason: "mints a fresh invite: a new way in, while the way in is being closed",
		proof: proofWithStore([]string{`"id":"session-1"`}, func(t *testing.T, s *drainStore) {
			t.Helper()
			if s.rotated != 1 {
				t.Fatalf("RotateInterviewToken calls = %d, want 1", s.rotated)
			}
		}),
	},
}

var routeWildcardRE = regexp.MustCompile(`\{[^}]*\}`)

// registeredInterviewRoutes reads the patterns straight out of Register's
// source. Go's ServeMux does not expose what was registered, and a hand-copied
// list in a test is exactly the thing that drifts.
//
// It refuses to guess. A non-literal pattern, a registration shape it does not
// understand, the mux escaping into a helper, or a route mounted from anywhere
// else in api.go all fail loudly rather than contributing nothing — silent
// under-discovery is the exact failure this file exists to prevent.
func registeredInterviewRoutes(t *testing.T) []string {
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
		if !ok {
			continue
		}
		if fn.Name.Name != "Register" || fn.Recv == nil {
			// Nothing outside Register may mount a route: a helper doing it
			// would be invisible to this table.
			assertNoRouteRegistration(t, fn)
			continue
		}
		found = true
		muxName := routerParamName(t, fn)
		// Access-level routers: `user := httproute.With(mux, ...)` registers on
		// the same mux, so routes registered on them are read like mux's own.
		routers := map[string]bool{muxName: true}
		ast.Inspect(fn.Body, func(n ast.Node) bool {
			if assign, ok := n.(*ast.AssignStmt); ok && len(assign.Lhs) == 1 && len(assign.Rhs) == 1 {
				if with, ok := assign.Rhs[0].(*ast.CallExpr); ok && exprString(with.Fun) == "httproute.With" &&
					len(with.Args) > 0 {
					if base, ok := with.Args[0].(*ast.Ident); ok && routers[base.Name] {
						if name, ok := assign.Lhs[0].(*ast.Ident); ok {
							routers[name.Name] = true
						}
					}
				}
			}
			call, ok := n.(*ast.CallExpr)
			if !ok {
				return true
			}
			if exprString(call.Fun) == "httproute.With" {
				return true
			}
			// The mux must never escape into another call: a helper such as
			// h.registerAdmission(mux) would register routes this table cannot
			// see.
			for _, arg := range call.Args {
				if ident, ok := arg.(*ast.Ident); ok && ident.Name == muxName {
					t.Fatalf("Register passes %s to another call (%s); routes registered there are "+
						"invisible to this table — register them inline or teach this parser about them",
						muxName, exprString(call.Fun))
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

// assertNoRouteRegistration fails when any function other than Register mounts
// a route, which is the blind spot a Register-only parser has.
func assertNoRouteRegistration(t *testing.T, fn *ast.FuncDecl) {
	t.Helper()
	if fn.Body == nil {
		return
	}
	ast.Inspect(fn.Body, func(n ast.Node) bool {
		call, ok := n.(*ast.CallExpr)
		if !ok {
			return true
		}
		sel, ok := call.Fun.(*ast.SelectorExpr)
		if !ok {
			return true
		}
		if sel.Sel.Name == "HandleFunc" || sel.Sel.Name == "Handle" {
			t.Fatalf("%s mounts a route (%s.%s) outside Register; this table only reads Register, "+
				"so that route would ship with no release decision",
				fn.Name.Name, exprString(sel.X), sel.Sel.Name)
		}
		return true
	})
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

// concreteRoute turns "POST /api/interviews/{id}/end" into a method and a real
// path the mux will match.
func concreteRoute(pattern string) (method, path string) {
	method, path, ok := strings.Cut(pattern, " ")
	if !ok {
		method, path = http.MethodGet, pattern
	}
	return method, routeWildcardRE.ReplaceAllStringFunc(path, func(w string) string {
		switch w {
		case "{id}":
			return "session-1"
		case "{token}":
			return "invite"
		case "{profileId}":
			return "guest-1"
		default:
			return "x"
		}
	})
}

// isDrainRefusal recognises the drain refusal specifically, so an unrelated 503
// is never mistaken for the release gate firing — or for it not firing.
func isDrainRefusal(rec *httptest.ResponseRecorder) bool {
	return rec.Code == http.StatusServiceUnavailable &&
		rec.Header().Get("Retry-After") == "60" &&
		strings.Contains(rec.Body.String(), "feature temporarily unavailable")
}

// drainStore answers every gated route with a real session, a real participant
// and a per-method write counter, so the tests can assert both that a closed
// route wrote nothing and that an open route actually did its work. Any Store
// method it does not implement nil-panics through the embedded interface, which
// is the point: an unexpected code path is louder than a satisfied stub.
type drainStore struct {
	Store
	session      InterviewSession
	created      int
	updated      int
	lastPatch    InterviewPatch
	ended        int
	reopened     int
	rotated      int
	deleted      int
	joinRequests int
	admissions   []string
	archiveCalls []bool
}

func newDrainStore() *drainStore {
	owner := drainOwnerID
	room := drainRoomCode
	return &drainStore{session: InterviewSession{
		ID:               "session-1",
		OwnerProfileID:   &owner,
		RoomCode:         &room,
		Title:            "Loop invariants",
		Status:           "active",
		GuestToken:       "invite",
		GuestLinkEnabled: true,
	}}
}

const (
	drainOwnerID  = "owner"
	drainRoomCode = "PERSONALROOM1"
)

// writes counts every mutation the store was asked to perform, of any kind. A
// closed route must leave this at zero: a status-only assertion would still
// pass if the refusal were written AFTER the write.
func (s *drainStore) writes() int {
	return s.created + s.updated + s.ended +
		s.reopened + s.rotated + s.deleted + s.joinRequests + len(s.admissions) + len(s.archiveCalls)
}

// writeSummary names the writes that landed, so a failure says which mutation
// escaped the gate rather than only how many did.
func (s *drainStore) writeSummary() string {
	parts := []string{}
	for _, w := range []struct {
		name string
		n    int
	}{
		{"create", s.created}, {"update", s.updated},
		{"end", s.ended}, {"reopen", s.reopened}, {"rotate-token", s.rotated},
		{"delete", s.deleted}, {"join-request", s.joinRequests}, {"admission", len(s.admissions)},
		{"archive", len(s.archiveCalls)},
	} {
		if w.n > 0 {
			parts = append(parts, fmt.Sprintf("%s=%d", w.name, w.n))
		}
	}
	return strings.Join(parts, " ")
}

func (s *drainStore) copySession() *InterviewSession {
	sess := s.session
	return &sess
}

func (s *drainStore) ListInterviewSessions(
	context.Context, string, bool, int, int,
) ([]InterviewSummary, int, error) {
	return []InterviewSummary{{
		ID:               s.session.ID,
		Title:            s.session.Title,
		Status:           s.session.Status,
		RoomCode:         s.session.RoomCode,
		GuestLinkEnabled: true,
	}}, 1, nil
}

func (s *drainStore) CreateInterviewSession(context.Context, string, string, string) (*InterviewSession, error) {
	s.created++
	return s.copySession(), nil
}

func (s *drainStore) GetInterviewSessionByToken(_ context.Context, token string) (*InterviewSession, error) {
	if token != s.session.GuestToken {
		return nil, nil
	}
	return s.copySession(), nil
}

func (s *drainStore) GetInterviewSession(_ context.Context, id string) (*InterviewSession, error) {
	if id != s.session.ID {
		return nil, nil
	}
	return s.copySession(), nil
}

func (s *drainStore) UpdateInterviewSession(
	_ context.Context, _, _ string, patch InterviewPatch,
) (*InterviewSession, bool, error) {
	s.updated++
	s.lastPatch = patch
	return s.copySession(), true, nil
}

func (s *drainStore) EndInterviewSession(context.Context, string, string) (*InterviewSession, bool, error) {
	s.ended++
	return s.copySession(), true, nil
}

func (s *drainStore) ReopenInterviewSession(context.Context, string, string) (*InterviewSession, bool, error) {
	s.reopened++
	return s.copySession(), true, nil
}

func (s *drainStore) RotateInterviewToken(context.Context, string, string) (*InterviewSession, bool, error) {
	s.rotated++
	return s.copySession(), true, nil
}

func (s *drainStore) DeleteInterviewSession(context.Context, string, string) (bool, error) {
	s.deleted++
	return true, nil
}

func (s *drainStore) UpdateInterviewSessionArchived(
	_ context.Context, id, _ string, archived bool,
) (*time.Time, bool, error) {
	s.archiveCalls = append(s.archiveCalls, archived)
	if id != s.session.ID {
		return nil, false, nil
	}
	if !archived {
		return nil, true, nil
	}
	at := time.Unix(1_700_000_000, 0).UTC()
	return &at, true, nil
}

func (s *drainStore) ListParticipants(context.Context, string) ([]InterviewParticipant, error) {
	return []InterviewParticipant{{
		ProfileID:       "guest-1",
		Role:            "guest",
		AdmissionStatus: AdmissionPending,
		DisplayName:     "Guest",
	}}, nil
}

func (s *drainStore) UpsertJoinRequest(
	_ context.Context, _, profileID, displayName string,
) (*InterviewParticipant, error) {
	s.joinRequests++
	return &InterviewParticipant{
		ProfileID:       profileID,
		Role:            "guest",
		AdmissionStatus: AdmissionPending,
		DisplayName:     displayName,
	}, nil
}

func (s *drainStore) UpdateParticipantAdmission(
	_ context.Context, _, profileID, status string,
) (*InterviewParticipant, bool, error) {
	s.admissions = append(s.admissions, profileID+":"+status)
	return &InterviewParticipant{
		ProfileID:       profileID,
		Role:            "guest",
		AdmissionStatus: status,
		DisplayName:     "Guest",
	}, true, nil
}

// drainHandler is a signed-in owner over a real store, so an allow-listed route
// is let through by the release check and then reaches real handler behaviour —
// not merely fails earlier for some unrelated reason.
func drainHandler(interviewOn bool) (*Handler, *drainStore) {
	store := newDrainStore()
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{
		ID:               drainOwnerID,
		DisplayName:      "Owner",
		PersonalRoomCode: drainRoomCode,
	}})
	WithFeatureGate(featureflags.StaticGate{featureflags.Interview: interviewOn})(h)
	return h, store
}

func callRoute(h *Handler, pattern string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	method, path := concreteRoute(pattern)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(`{"title":"x"}`)))
	return rec
}

// The discovery half: every registered route carries a decision, and the two
// tables together account for exactly the routes Register mounts.
func TestInterviewReleaseTablesCoverEveryRegisteredRoute(t *testing.T) {
	routes := registeredInterviewRoutes(t)

	if len(routes) != interviewRouteCount {
		t.Fatalf("Register mounts %d routes, but this file (and this package's README.md) expects %d — "+
			"update interviewRouteCount and the tables together with a release decision for the new route",
			len(routes), interviewRouteCount)
	}
	if n := len(interviewDrainAllowList) + len(interviewClosedRoutes); n != len(routes) {
		t.Fatalf("the release tables hold %d routes but Register mounts %d", n, len(routes))
	}

	seen := map[string]bool{}
	for _, pattern := range routes {
		if seen[pattern] {
			t.Fatalf("%s registered twice", pattern)
		}
		seen[pattern] = true

		open, isOpen := interviewDrainAllowList[pattern]
		closed, isClosed := interviewClosedRoutes[pattern]
		switch {
		case isOpen && isClosed:
			t.Fatalf("%s is in both release tables", pattern)
		case !isOpen && !isClosed:
			t.Fatalf("%s is registered but appears in neither interviewDrainAllowList nor "+
				"interviewClosedRoutes — decide whether it survives the drain before it ships", pattern)
		}
		route := open
		if isClosed {
			route = closed
		}
		if route.reason == "" {
			t.Fatalf("%s has a table entry with no reason", pattern)
		}
		if route.proof == nil {
			t.Fatalf("%s has a table entry with no proof of reachability", pattern)
		}
	}

	for pattern := range interviewDrainAllowList {
		if !seen[pattern] {
			t.Errorf("interviewDrainAllowList names %q, which Register no longer registers", pattern)
		}
	}
	for pattern := range interviewClosedRoutes {
		if !seen[pattern] {
			t.Errorf("interviewClosedRoutes names %q, which Register no longer registers", pattern)
		}
	}
}

// The behavioural half, flag OFF: closed routes answer the drain refusal AND
// leave the store untouched; allow-listed routes reach real handler behaviour.
func TestInterviewReleaseFlagOffDrainsWithoutLockingOut(t *testing.T) {
	for _, pattern := range registeredInterviewRoutes(t) {
		t.Run(pattern, func(t *testing.T) {
			h, store := drainHandler(false)
			rec := callRoute(h, pattern)

			if open, ok := interviewDrainAllowList[pattern]; ok {
				if isDrainRefusal(rec) {
					t.Fatalf("%s must stay open while draining (%s), got the drain refusal",
						pattern, open.reason)
				}
				// Not-503 is not reachability: prove the route did its job.
				open.proof(t, rec, store)
				return
			}

			closed := interviewClosedRoutes[pattern]
			if !isDrainRefusal(rec) {
				t.Fatalf("%s is closed (%s) so it must answer the drain refusal (503 + "+
					"Retry-After: 60) while the interview flag is off; got %d retry-after=%q body=%s",
					pattern, closed.reason, rec.Code, rec.Header().Get("Retry-After"), rec.Body.String())
			}
			if n := store.writes(); n != 0 {
				t.Fatalf("%s refused with 503 but %d write(s) had already landed (%s) — "+
					"the gate runs after the write", pattern, n, store.writeSummary())
			}
		})
	}
}

// The allow-list must not swallow the flag entirely: with the gate on, every
// route — closed ones included — reaches real handler behaviour.
func TestInterviewRoutesReopenWhenFlagIsOn(t *testing.T) {
	for _, pattern := range registeredInterviewRoutes(t) {
		t.Run(pattern, func(t *testing.T) {
			h, store := drainHandler(true)
			rec := callRoute(h, pattern)
			if isDrainRefusal(rec) {
				t.Fatalf("%s answered the drain refusal with the interview flag ON", pattern)
			}
			route, ok := interviewDrainAllowList[pattern]
			if !ok {
				route = interviewClosedRoutes[pattern]
			}
			route.proof(t, rec, store)
		})
	}
}

// interviewPatchFieldSamples is every field PATCH /api/interviews/{id} reads,
// with a value, and whether a draining server still writes it on its own.
// Only the debrief and turning the invite link off survive the drain; locking
// the canvas does not (collab's authz comment and the console's batch splitter
// both rely on exactly this list).
var interviewPatchFieldSamples = []struct {
	field     string
	value     string
	drainSafe bool
}{
	{"notes", `"strong on graphs"`, true},
	{"rubric", `[{"id":"algo","score":4}]`, true},
	{"recommendation", `"hire"`, true},
	{"guestLinkEnabled", `false`, true},
	{"guestLinkEnabled", `true`, false},
	{"canvasLocked", `true`, false},
	{"canvasLocked", `false`, false},
	{"timeline", `[]`, false},
	{"title", `"x"`, false},
	{"brief", `{"role":"SWE"}`, false},
	{"canvas", `{}`, false},
	{"questions", `[]`, false},
	{"settings", `{}`, false},
	{"roomCode", `""`, false},
}

// The drain contract for PATCH, field by field: a drain-safe field lands on its
// own, and any refused field takes the whole request (debrief included) down
// with it — which is why the console splits its batch on a drain refusal.
func TestInterviewPatchDrainSafeFieldsArePinned(t *testing.T) {
	for _, sample := range interviewPatchFieldSamples {
		name := sample.field + "=" + sample.value
		t.Run(name, func(t *testing.T) {
			h, store := drainHandler(false)
			rec := patchSession(h, `{"`+sample.field+`":`+sample.value+`}`)
			if sample.drainSafe {
				if rec.Code != http.StatusOK || store.updated != 1 {
					t.Fatalf("drain-safe %s: status=%d updates=%d body=%s", name, rec.Code, store.updated, rec.Body.String())
				}
				return
			}
			if !isDrainRefusal(rec) || store.updated != 0 {
				t.Fatalf("%s must be refused while draining: status=%d updates=%d", name, rec.Code, store.updated)
			}
			// Mixed with the debrief, the refused field still refuses it all.
			h, store = drainHandler(false)
			rec = patchSession(h, `{"notes":"n","`+sample.field+`":`+sample.value+`}`)
			if !isDrainRefusal(rec) || store.updated != 0 {
				t.Fatalf("notes + %s: status=%d updates=%d; want the whole PATCH refused", name, rec.Code, store.updated)
			}
		})
	}

	// The console's splitter must name the same always-safe fields.
	src, err := os.ReadFile(filepath.Join("..", "..", "..", "..", "..", "web", "src", "surfaces", "career", "interview", "console", "drainSafePatch.ts"))
	if err != nil {
		t.Skipf("console splitter not in this checkout: %v", err)
	}
	m := regexp.MustCompile(`DRAIN_SAFE_PATCH_FIELDS = \[([^\]]*)\]`).FindSubmatch(src)
	if m == nil {
		t.Fatal("drainSafePatch.ts no longer declares DRAIN_SAFE_PATCH_FIELDS")
	}
	var client []string
	for _, f := range strings.Split(string(m[1]), ",") {
		if f = strings.Trim(strings.TrimSpace(f), `'"`); f != "" {
			client = append(client, f)
		}
	}
	var server []string
	for _, sample := range interviewPatchFieldSamples {
		// guestLinkEnabled is safe only as false; the splitter special-cases it.
		if sample.drainSafe && sample.field != "guestLinkEnabled" {
			server = append(server, sample.field)
		}
	}
	if strings.Join(client, ",") != strings.Join(server, ",") {
		t.Fatalf("console drain-safe fields %v != server's %v — the console would keep a refused field "+
			"in the debrief batch, or hold back one the server accepts", client, server)
	}
}
