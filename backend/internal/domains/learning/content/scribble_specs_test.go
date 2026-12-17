package content

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestScribbleSpecsEmbedEveryExplainerUnderItsOwnID(t *testing.T) {
	set, err := loadScribbleSpecs()
	if err != nil {
		t.Fatal(err)
	}
	if len(set.specs) < 300 {
		t.Fatalf("only %d specs embedded", len(set.specs))
	}
	listed := map[string]bool{}
	for id, raw := range set.specs {
		var spec struct {
			ItemID  string            `json:"itemId"`
			Steps   []json.RawMessage `json:"steps"`
			Methods []struct {
				ApproachID string `json:"approachId"`
				Label      string `json:"label"`
			} `json:"methods"`
		}
		if err := json.Unmarshal(raw, &spec); err != nil {
			t.Fatalf("%s: %v", id, err)
		}
		if spec.ItemID != id || len(spec.Steps) == 0 {
			t.Fatalf("%s: itemId %q with %d steps", id, spec.ItemID, len(spec.Steps))
		}
		for i, method := range spec.Methods {
			if method.Label == "" || (i == 0) != (method.ApproachID == "") {
				t.Fatalf("%s: method %d is %+v (reference first, then alternates)", id, i, method)
			}
			if i > 0 {
				listed[id+"/"+method.ApproachID] = true
			}
		}
	}
	for key, method := range set.methods {
		var spec struct {
			Steps []json.RawMessage `json:"steps"`
		}
		if err := json.Unmarshal(method.raw, &spec); err != nil || len(spec.Steps) == 0 {
			t.Fatalf("%s: %d steps (%v)", key, len(spec.Steps), err)
		}
		if !listed[key] {
			t.Fatalf("%s is not offered by its reference explainer", key)
		}
		delete(listed, key)
	}
	if len(listed) != 0 {
		t.Fatalf("methods offered without an explainer: %v", listed)
	}
}

func TestParseScribbleSpecsRejectsAMisfiledMethod(t *testing.T) {
	doc := `{"schemaVersion":2,"count":0,"methodCount":1,"specs":{},"methodSpecs":{` +
		`"two-sum/hash-map":{"itemId":"two-sum","solution":{"approachId":"two-pass","file":"variants/two-pass.go"},"steps":[{}]}}}`
	if _, err := parseScribbleSpecs([]byte(doc)); err == nil {
		t.Fatal("a method spec filed under another approach id must not load")
	}
	doc = `{"schemaVersion":2,"count":0,"methodCount":1,"specs":{},"methodSpecs":{` +
		`"two-sum/hash-map":{"itemId":"two-sum","solution":{"approachId":"hash-map","file":"solution.go"},"steps":[{}]}}}`
	if _, err := parseScribbleSpecs([]byte(doc)); err == nil {
		t.Fatal("a method spec must end on a variants/ file, never the reference")
	}
}

func fetchDoodles(t *testing.T, h *Handler, path string) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec
}

// Doodles end on the verbatim reference solution, so they open for exactly the
// viewers the problem page shows the solution to; everyone else gets the
// problem's unlock hint and none of the explainer.
func TestProblemDoodlesFollowTheSolutionGate(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	engine := entitlement.NewMemoryEngine(
		[]entitlement.Paywall{{RefType: "course", RefID: "pro-course", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true}},
		[]entitlement.GrantRule{{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent}},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent:  {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
			entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
		},
	)
	free := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
	pro := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active"}
	handler := func(viewer *identitykit.Profile) *Handler {
		// The catalog is unreadable, so the course paywall fails closed for
		// everyone without Pro (see TestProCourseFailsClosedWhenTheCatalogIsUnreadable).
		h := NewHandler(&failingCatalogStore{&stubStore{
			problem: &ContentProblem{ID: "two-sum-sorted", Narrative: "story", Solutions: []ContentSolution{
				{Language: "go", File: "solution.go", Code: "secret", IsPrimary: true},
			}},
			itemIDsByProb: map[string][]string{"two-sum-sorted": {"p2"}},
		}}, stubAuth{profile: viewer})
		h.SetEntitlementEngine(engine)
		return h
	}

	for _, tc := range []struct {
		name   string
		viewer *identitykit.Profile
	}{{name: "guest"}, {name: "free member", viewer: free}} {
		t.Run(tc.name+" is shut out", func(t *testing.T) {
			rec := fetchDoodles(t, handler(tc.viewer), "/api/content/problems/two-sum-sorted/doodles")
			if rec.Code != http.StatusForbidden {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			var got doodlesLocked
			if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || !got.Locked {
				t.Fatalf("want a locked body, got %s (%v)", rec.Body.String(), err)
			}
			if strings.Contains(rec.Body.String(), "steps") {
				t.Fatalf("explainer leaked: %s", rec.Body.String())
			}
			if rec.Header().Get("Cache-Control") != "private, no-store" {
				t.Fatalf("cache-control=%q", rec.Header().Get("Cache-Control"))
			}
		})
	}

	t.Run("pro member gets the explainer with code scene redacted", func(t *testing.T) {
		rec := fetchDoodles(t, handler(pro), "/api/content/problems/two-sum-sorted/doodles")
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
		var got struct {
			ItemID string `json:"itemId"`
			Steps  []struct {
				Scene struct {
					Kind  string            `json:"kind"`
					Code  string            `json:"code"`
					Notes []json.RawMessage `json:"notes"`
				} `json:"scene"`
			} `json:"steps"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || got.ItemID != "two-sum-sorted" {
			t.Fatalf("itemId=%q (%v)", got.ItemID, err)
		}
		var sawCodeStep bool
		for _, step := range got.Steps {
			if step.Scene.Kind != "code" {
				continue
			}
			sawCodeStep = true
			if step.Scene.Code != "" {
				t.Fatalf("/doodles leaked reference code in code step: %q", step.Scene.Code)
			}
			if len(step.Scene.Notes) == 0 {
				t.Fatalf("/doodles dropped line notes from code step")
			}
		}
		if !sawCodeStep {
			t.Fatalf("expected a code step in %s", got.ItemID)
		}
	})

	t.Run("no explainer is 404", func(t *testing.T) {
		rec := fetchDoodles(t, handler(pro), "/api/content/problems/no-doodles/doodles")
		if rec.Code != http.StatusNotFound {
			t.Fatalf("status=%d", rec.Code)
		}
	})

	t.Run("the itemId query never picks the spec", func(t *testing.T) {
		rec := fetchDoodles(t, handler(pro), "/api/content/problems/no-doodles/doodles?itemId=binary-search")
		if rec.Code != http.StatusNotFound {
			t.Fatalf("status=%d body=%.80s", rec.Code, rec.Body.String())
		}
	})
}

// An alternate method's doodles end on that alternate's code, so they open for
// exactly the viewers the problem payload carries it to: Pro (or a problem
// token grant) normally, everyone the problem is open to when learning is free.
func TestProblemDoodleMethodsFollowTheAlternateGate(t *testing.T) {
	const path = "/api/content/problems/two-sum-sorted/doodles"
	const method = "per-index-complement-search"
	free := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
	pro := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active"}
	handler := func(viewer *identitykit.Profile, freeLearning bool, solutions ...ContentSolution) *Handler {
		t.Cleanup(invalidateCatalogCache)
		invalidateCatalogCache()
		h := NewHandler(&stubStore{
			courses: positionalTestCourses(),
			problem: &ContentProblem{ID: "two-sum-sorted", Narrative: "story", Solutions: append([]ContentSolution{
				{Language: "go", File: "solution.go", Code: "primary", IsPrimary: true},
			}, solutions...)},
			itemIDsByProb: map[string][]string{"two-sum-sorted": {"p1"}},
		}, stubAuth{profile: viewer})
		h.SetEntitlementEngine(extraSolutionsEngine(freeLearning))
		h.SetFreeSet(&stubFreeSet{active: true, ids: []string{"p1"}, tasteCount: 1})
		return h
	}
	alternate := ContentSolution{
		Language: "go", File: "variants/per-index-complement-search.go", Code: "alternate",
		ApproachID: method, ApproachLabel: "Per-index complement search",
	}
	// The same method's Java port: Free reads Java, so a free member's payload
	// keeps this copy and drops the Go one.
	javaAlternate := ContentSolution{
		Language: "java", File: "variants/per-index-complement-search.java", Code: "alternate-java",
		ApproachID: method, ApproachLabel: "Per-index complement search",
	}
	methodID := func(rec *httptest.ResponseRecorder) string {
		var got struct {
			ItemID   string `json:"itemId"`
			Solution struct {
				ApproachID string `json:"approachId"`
			} `json:"solution"`
		}
		_ = json.Unmarshal(rec.Body.Bytes(), &got)
		return got.Solution.ApproachID
	}

	t.Run("free member gets the reference but not the alternate", func(t *testing.T) {
		h := handler(free, false, alternate, javaAlternate)
		if rec := fetchDoodles(t, h, path); rec.Code != http.StatusOK || methodID(rec) != "" {
			t.Fatalf("reference status=%d body=%.120s", rec.Code, rec.Body.String())
		}
		rec := fetchDoodles(t, h, path+"?method="+method)
		if rec.Code != http.StatusForbidden || strings.Contains(rec.Body.String(), "steps") {
			t.Fatalf("status=%d body=%.120s", rec.Code, rec.Body.String())
		}
		var got doodlesLocked
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || !got.Locked ||
			got.Unlock.RequiredEntitlement != entitlementkit.FlagExtraSolutions {
			t.Fatalf("want an extra-solutions lock, got %s (%v)", rec.Body.String(), err)
		}
	})

	t.Run("pro member gets the alternate", func(t *testing.T) {
		rec := fetchDoodles(t, handler(pro, false, alternate), path+"?method="+method)
		if rec.Code != http.StatusOK || methodID(rec) != method {
			t.Fatalf("status=%d body=%.120s", rec.Code, rec.Body.String())
		}
	})

	t.Run("free learning opens the alternate to a free member", func(t *testing.T) {
		rec := fetchDoodles(t, handler(free, true, alternate, javaAlternate), path+"?method="+method)
		if rec.Code != http.StatusOK || methodID(rec) != method {
			t.Fatalf("status=%d body=%.120s", rec.Code, rec.Body.String())
		}
	})

	t.Run("a port without an approach id matches the method by file", func(t *testing.T) {
		port := ContentSolution{Language: "java", File: "variants/Per-Index-Complement-Search.java", Code: "alternate-java"}
		rec := fetchDoodles(t, handler(free, true, alternate, port), path+"?method="+method)
		if rec.Code != http.StatusOK || methodID(rec) != method {
			t.Fatalf("status=%d body=%.120s", rec.Code, rec.Body.String())
		}
	})

	t.Run("an alternate the problem no longer ships stays shut", func(t *testing.T) {
		rec := fetchDoodles(t, handler(pro, false), path+"?method="+method)
		if rec.Code != http.StatusForbidden {
			t.Fatalf("status=%d body=%.120s", rec.Code, rec.Body.String())
		}
	})

	t.Run("unknown or malformed methods are 404", func(t *testing.T) {
		h := handler(pro, false, alternate)
		for _, query := range []string{"?method=not-a-method", "?method=..%2Fx", "?method=Per-Index"} {
			if rec := fetchDoodles(t, h, path+query); rec.Code != http.StatusNotFound {
				t.Fatalf("%s: status=%d", query, rec.Code)
			}
		}
	})
}
