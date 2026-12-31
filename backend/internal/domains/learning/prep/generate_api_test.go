package prep

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type generateTestGenerator struct {
	calls   int
	ownerID string
	req     GenerateSessionRequest
}

func (g *generateTestGenerator) GenerateDraft(
	_ context.Context,
	ownerID string,
	req GenerateSessionRequest,
) (*learning.SessionDraft, error) {
	g.calls++
	g.ownerID = ownerID
	g.req = req
	// Run the real pure algorithm over an empty pool: clamping and warning
	// semantics stay authentic without any store plumbing.
	draft := learning.GenerateSession(learning.SessionRequest{
		BudgetMinutes:   req.BudgetMinutes,
		FocusCategories: req.FocusCategories,
		Seed:            req.Seed,
		Now:             req.Now.UnixMilli(),
	}, learning.SessionSignals{}, nil, nil)
	return &draft, nil
}

type generateResponseBody struct {
	PolicyVersion    string                      `json:"policyVersion"`
	Seed             string                      `json:"seed"`
	BudgetMinutes    int                         `json:"budgetMinutes"`
	Warnings         []learning.SessionWarning   `json:"warnings"`
	Items            []learning.SessionDraftItem `json:"items"`
	GenerationParams struct {
		BudgetMinutes   int       `json:"budgetMinutes"`
		FocusCategories []string  `json:"focusCategories"`
		Difficulty      string    `json:"difficulty"`
		Seed            string    `json:"seed"`
		GeneratedAt     time.Time `json:"generatedAt"`
		PolicyVersion   string    `json:"policyVersion"`
	} `json:"generationParams"`
}

func newGenerateMux(gen SessionDraftGenerator, p *identitykit.Profile) *http.ServeMux {
	opts := []HandlerOption{WithItemAccessGate(prepOpenItemGate{})}
	if gen != nil {
		opts = append(opts, WithSessionGenerator(gen))
	}
	handler := NewHandler(&prepTestStore{}, prepTestAuth{profile: p}, opts...)
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func postGenerate(mux *http.ServeMux, body string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost, "/api/prep-plans/generate", strings.NewReader(body),
	))
	return rec
}

func TestGenerateRequiresSignIn(t *testing.T) {
	gen := &generateTestGenerator{}
	mux := newGenerateMux(gen, &identitykit.Profile{ID: "anon-1", IsAnonymous: true})

	rec := postGenerate(mux, `{"budgetMinutes":30,"seed":"s1"}`)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if gen.calls != 0 {
		t.Fatalf("generator called %d times", gen.calls)
	}
}

// Migration 139 moved the plans feature to the free plan: any signed-in
// account clears the entitlement gate (guests are stopped earlier by the
// sign-in check above).
func TestGenerateAllowsSignedInFreeAccounts(t *testing.T) {
	p := &identitykit.Profile{ID: "learner-free", IsAnonymous: false}
	gen := &generateTestGenerator{}
	mux := newGenerateMux(gen, p)

	rec := postGenerate(mux, `{"budgetMinutes":30,"seed":"s1"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("signed-in free account should pass the plans gate, got %d: %s", rec.Code, rec.Body.String())
	}
	if gen.calls != 1 {
		t.Fatalf("generator called %d times, want 1", gen.calls)
	}
}

func TestGenerateDoesNotConsultLegacyPlansEntitlement(t *testing.T) {
	p := &identitykit.Profile{ID: "learner-free", PlanID: "free", IsAnonymous: false}
	gen := &generateTestGenerator{}
	handler := NewHandler(&prepTestStore{}, prepTestAuth{profile: p}, WithItemAccessGate(prepOpenItemGate{}), WithSessionGenerator(gen))
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := postGenerate(mux, `{"budgetMinutes":30,"seed":"s1"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("signed-in free account was legacy-entitlement gated: %d %s", rec.Code, rec.Body.String())
	}
	if gen.calls != 1 {
		t.Fatalf("generator calls=%d want 1", gen.calls)
	}
}

func TestGenerateClampsBudgetAndEchoesParams(t *testing.T) {
	gen := &generateTestGenerator{}
	mux := newGenerateMux(gen, &identitykit.Profile{ID: "learner-1", IsAnonymous: false})

	rec := postGenerate(mux, `{
		"budgetMinutes":5,
		"focusCategories":["arrays"],
		"seed":"seed-42",
		"difficulty":"Easy"
	}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body generateResponseBody
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v body=%s", err, rec.Body.String())
	}
	if body.BudgetMinutes != 15 {
		t.Fatalf("budgetMinutes=%d", body.BudgetMinutes)
	}
	clamped := false
	for _, warning := range body.Warnings {
		if warning == learning.SessionWarningBudgetClamped {
			clamped = true
		}
	}
	if !clamped {
		t.Fatalf("warnings=%v", body.Warnings)
	}
	echo := body.GenerationParams
	if echo.BudgetMinutes != 15 || echo.Seed != "seed-42" || echo.Difficulty != "Easy" {
		t.Fatalf("echo=%+v", echo)
	}
	if len(echo.FocusCategories) != 1 || echo.FocusCategories[0] != "arrays" {
		t.Fatalf("focus=%v", echo.FocusCategories)
	}
	if echo.PolicyVersion != body.PolicyVersion || echo.PolicyVersion == "" {
		t.Fatalf("policyVersion=%q vs %q", echo.PolicyVersion, body.PolicyVersion)
	}
	if echo.GeneratedAt.IsZero() {
		t.Fatal("generatedAt missing")
	}
	if !echo.GeneratedAt.Equal(gen.req.Now) {
		t.Fatalf("generatedAt=%s generator now=%s", echo.GeneratedAt, gen.req.Now)
	}
	if gen.req.Seed != "seed-42" || gen.req.Difficulty != "Easy" || gen.req.Now.IsZero() {
		t.Fatalf("generator req=%+v", gen.req)
	}
}

func TestGenerateValidatesRequest(t *testing.T) {
	gen := &generateTestGenerator{}
	mux := newGenerateMux(gen, &identitykit.Profile{ID: "learner-1", IsAnonymous: false})

	cases := map[string]string{
		"invalid json":       `{`,
		"trailing json":      `{"budgetMinutes":30,"seed":"s1"} {}`,
		"missing seed":       `{"budgetMinutes":30}`,
		"blank seed":         `{"budgetMinutes":30,"seed":"   "}`,
		"oversize seed":      `{"budgetMinutes":30,"seed":"` + strings.Repeat("s", maxGenerateSeedLength+1) + `"}`,
		"invalid difficulty": `{"budgetMinutes":30,"seed":"s1","difficulty":"Expert"}`,
		"too many focus": `{"budgetMinutes":30,"seed":"s1","focusCategories":[` +
			strings.Repeat(`"arrays",`, maxGenerateFocusCategories) + `"strings"]}`,
	}
	for name, body := range cases {
		if rec := postGenerate(mux, body); rec.Code != http.StatusBadRequest {
			t.Fatalf("%s: status=%d body=%s", name, rec.Code, rec.Body.String())
		}
	}
	if gen.calls != 0 {
		t.Fatalf("generator called %d times", gen.calls)
	}
}

type nilDraftGenerator struct{}

func (nilDraftGenerator) GenerateDraft(context.Context, string, GenerateSessionRequest) (*learning.SessionDraft, error) {
	return nil, nil
}

func TestGenerateRejectsNilDraft(t *testing.T) {
	mux := newGenerateMux(nilDraftGenerator{}, &identitykit.Profile{ID: "learner-1"})
	rec := postGenerate(mux, `{"budgetMinutes":30,"seed":"s1"}`)
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestGenerateWithoutGeneratorIs503(t *testing.T) {
	mux := newGenerateMux(nil, &identitykit.Profile{ID: "learner-1", IsAnonymous: false})

	rec := postGenerate(mux, `{"budgetMinutes":30,"seed":"s1"}`)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

type draftWithItemsGenerator struct{}

func (draftWithItemsGenerator) GenerateDraft(context.Context, string, GenerateSessionRequest) (*learning.SessionDraft, error) {
	return &learning.SessionDraft{
		BudgetMinutes: 30,
		PolicyVersion: "v1",
		Items:         []learning.SessionDraftItem{{ItemID: "two-sum"}},
	}, nil
}

func TestGenerateReturns503OnCatalogOutage(t *testing.T) {
	p := &identitykit.Profile{ID: "learner-1", IsAnonymous: false}
	h := NewHandler(&prepTestStore{}, prepTestAuth{profile: p}, WithItemAccessGate(outagePrepGate{}), WithSessionGenerator(draftWithItemsGenerator{}))
	mux := http.NewServeMux()
	h.Register(mux)
	rec := postGenerate(mux, `{"budgetMinutes":30,"seed":"s1"}`)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s, want 503", rec.Code, rec.Body.String())
	}
}
