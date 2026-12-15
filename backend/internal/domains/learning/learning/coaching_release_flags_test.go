package learning

import (
	"context"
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

// coachingDecision is the recorded `coaching` decision for one route. The
// prose version is the table above registerCoachingRoutes; this is the copy a
// test can hold the code to.
type coachingDecision struct {
	closed bool
	reason string
}

var coachingReleasePolicy = map[string]coachingDecision{
	"GET /api/coaching/educators":                   {reason: "read"},
	"GET /api/coaching/sharing":                     {reason: "read"},
	"PUT /api/coaching/sharing/{educatorId}":        {closed: true, reason: "grants an educator a view of the learner's evidence"},
	"DELETE /api/coaching/sharing/{educatorId}":     {reason: "revocation: a learner can always withdraw sharing"},
	"GET /api/assignments":                          {reason: "read"},
	"PATCH /api/assignments/{id}":                   {closed: true, reason: "learner assignment status write"},
	"GET /api/educator/learners":                    {reason: "read"},
	"GET /api/educator/learners/{learnerId}":        {reason: "read"},
	"POST /api/educator/assignments":                {closed: true, reason: "creates an assignment"},
	"PUT /api/educator/assignments/{id}":            {closed: true, reason: "edits an assignment; it cannot cancel one"},
	"POST /api/educator/learners/{learnerId}/notes": {closed: true, reason: "creates a coaching note"},
	"PUT /api/educator/notes/{id}":                  {closed: true, reason: "edits a coaching note"},
	"DELETE /api/educator/notes/{id}":               {reason: "de-escalation: an educator can always retract a note"},
}

var coachingWildcardRE = regexp.MustCompile(`\{[^}]*\}`)

// registeredCoachingRoutes reads the patterns out of registerCoachingRoutes'
// own source, so a route added there cannot ship without a decision above. It
// fails loudly on a shape it cannot read rather than contributing nothing.
func registeredCoachingRoutes(t *testing.T) []string {
	t.Helper()
	file, err := parser.ParseFile(token.NewFileSet(), "coaching_api.go", nil, 0)
	if err != nil {
		t.Fatalf("parse coaching_api.go: %v", err)
	}
	var routes []string
	found := false
	for _, decl := range file.Decls {
		fn, ok := decl.(*ast.FuncDecl)
		if !ok || fn.Recv == nil || fn.Name.Name != "registerCoachingRoutes" {
			continue
		}
		found = true
		ast.Inspect(fn.Body, func(n ast.Node) bool {
			call, ok := n.(*ast.CallExpr)
			if !ok {
				return true
			}
			sel, ok := call.Fun.(*ast.SelectorExpr)
			if !ok || (sel.Sel.Name != "HandleFunc" && sel.Sel.Name != "Handle") {
				return true
			}
			if len(call.Args) == 0 {
				t.Fatalf("%s called with no pattern", sel.Sel.Name)
			}
			lit, ok := call.Args[0].(*ast.BasicLit)
			if !ok || lit.Kind != token.STRING {
				t.Fatal("registerCoachingRoutes has a non-literal pattern; this table cannot see it")
			}
			pattern, err := strconv.Unquote(lit.Value)
			if err != nil {
				t.Fatalf("unquote %s: %v", lit.Value, err)
			}
			routes = append(routes, pattern)
			return true
		})
	}
	if !found || len(routes) == 0 {
		t.Fatal("no coaching routes parsed — the parser, not the handler, is broken")
	}
	return routes
}

func coachingConcreteRoute(pattern string) (method, path string) {
	method, path, _ = strings.Cut(pattern, " ")
	return method, coachingWildcardRE.ReplaceAllString(path, "22222222-2222-4222-8222-222222222222")
}

func isCoachingReleaseRefusal(rec *httptest.ResponseRecorder) bool {
	return rec.Code == http.StatusServiceUnavailable &&
		rec.Header().Get("Retry-After") == "60" &&
		strings.Contains(rec.Body.String(), "feature temporarily unavailable")
}

// coachingReleaseStore counts every coaching write, so a closed route is shown
// to refuse before it touches the store, not merely to answer 503.
type coachingReleaseStore struct {
	*coachingTestStore
	writes int
}

func (s *coachingReleaseStore) SetCoachingShare(ctx context.Context, learner, educator string, scopes []string) (*LearnerSharing, error) {
	s.writes++
	return s.coachingTestStore.SetCoachingShare(ctx, learner, educator, scopes)
}

func (s *coachingReleaseStore) UpdateLearnerAssignmentStatus(ctx context.Context, learner, id, status string) (*Assignment, error) {
	s.writes++
	return s.coachingTestStore.UpdateLearnerAssignmentStatus(ctx, learner, id, status)
}

func (s *coachingReleaseStore) CreateAssignment(ctx context.Context, educator string, in AssignmentInput) (*Assignment, error) {
	s.writes++
	return s.coachingTestStore.CreateAssignment(ctx, educator, in)
}

func (s *coachingReleaseStore) UpdateAssignment(ctx context.Context, educator, id string, in AssignmentInput) (*Assignment, error) {
	s.writes++
	return s.coachingTestStore.UpdateAssignment(ctx, educator, id, in)
}

func (s *coachingReleaseStore) CreateCoachingNote(ctx context.Context, educator, learner, body string) (*CoachingNote, error) {
	s.writes++
	return s.coachingTestStore.CreateCoachingNote(ctx, educator, learner, body)
}

func (s *coachingReleaseStore) UpdateCoachingNote(ctx context.Context, educator, id, body string) (*CoachingNote, error) {
	s.writes++
	return s.coachingTestStore.UpdateCoachingNote(ctx, educator, id, body)
}

func (s *coachingReleaseStore) DeleteCoachingNote(ctx context.Context, educator, id string) (bool, error) {
	s.writes++
	return s.coachingTestStore.DeleteCoachingNote(ctx, educator, id)
}

const coachingReleaseBody = `{"scopes":["progress"],"status":"in_progress",` +
	`"learnerId":"22222222-2222-4222-8222-222222222222","title":"Arrays","itemIds":["two-sum"],"body":"note"}`

func serveCoachingRoute(t *testing.T, pattern string, gate featureflags.Gate) (*httptest.ResponseRecorder, *coachingReleaseStore) {
	t.Helper()
	store := &coachingReleaseStore{coachingTestStore: &coachingTestStore{}}
	// An admin passes both the learner and the educator checks, so an open
	// route is shown reaching its handler rather than stopping at a 403.
	h := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", IsAdmin: true,
	}})
	h.SetFeatureGate(gate)
	mux := http.NewServeMux()
	h.Register(mux)
	method, path := coachingConcreteRoute(pattern)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(coachingReleaseBody)))
	return rec, store
}

func TestCoachingRoutesCarryAnExplicitReleaseDecision(t *testing.T) {
	seen := map[string]bool{}
	for _, pattern := range registeredCoachingRoutes(t) {
		if seen[pattern] {
			t.Fatalf("%s registered twice", pattern)
		}
		seen[pattern] = true
		decision, ok := coachingReleasePolicy[pattern]
		if !ok {
			t.Fatalf("%s is registered but has no coaching release decision — decide which side it is on", pattern)
		}
		if decision.reason == "" {
			t.Fatalf("%s has a decision with no reason", pattern)
		}
	}
	for pattern := range coachingReleasePolicy {
		if !seen[pattern] {
			t.Errorf("coachingReleasePolicy names %q, which registerCoachingRoutes no longer mounts", pattern)
		}
	}
}

// With `coaching` off, closed routes answer the drain refusal before any
// write; reads and withdrawals do not.
func TestCoachingFlagOffDrainsGrantsAndKeepsExits(t *testing.T) {
	for _, pattern := range registeredCoachingRoutes(t) {
		t.Run(pattern, func(t *testing.T) {
			rec, store := serveCoachingRoute(t, pattern, featureflags.StaticGate{featureflags.Coaching: false})
			decision := coachingReleasePolicy[pattern]
			if !decision.closed {
				if isCoachingReleaseRefusal(rec) {
					t.Fatalf("%s must stay open while coaching is off (%s), got the drain refusal",
						pattern, decision.reason)
				}
				return
			}
			if !isCoachingReleaseRefusal(rec) {
				t.Fatalf("%s must answer the drain refusal while coaching is off (%s); got %d retry-after=%q body=%s",
					pattern, decision.reason, rec.Code, rec.Header().Get("Retry-After"), rec.Body.String())
			}
			if store.writes != 0 {
				t.Fatalf("%s refused but had already written to the store (%d writes)", pattern, store.writes)
			}
		})
	}
}

func TestCoachingFlagOnReopensEveryRoute(t *testing.T) {
	for _, pattern := range registeredCoachingRoutes(t) {
		rec, _ := serveCoachingRoute(t, pattern, featureflags.StaticGate{featureflags.Coaching: true})
		if isCoachingReleaseRefusal(rec) {
			t.Errorf("%s answered the drain refusal with coaching ON", pattern)
		}
	}
}
