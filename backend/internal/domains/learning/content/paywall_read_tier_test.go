package content

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// fullyPopulatedProblem sets every field the wire type carries so a redaction
// test fails loudly when a new paid field is added to ContentProblem without a
// decision about which tier may see it.
func fullyPopulatedProblem() *ContentProblem {
	return &ContentProblem{
		ID:              "two-sum",
		Title:           "Two Sum",
		Difficulty:      "easy",
		Summary:         "Find the pair that sums to target.",
		Pattern:         "two-pointers",
		Visual:          "converging rails",
		TimeComplexity:  "O(n)",
		SpaceComplexity: "O(1)",
		SourceURL:       "https://example.test/two-sum",
		Narrative:       "the long authored story",
		RegionID:        "region-1",
		RegionTitle:     "Arrays District",
		Svg:             "<svg/>",
		Icon:            "list",
		Gist:            "Return the two indices.",
		PluginID:        "two-sum-anim",
		Extra:           json.RawMessage(`{"pieces":["secret code piece"]}`),
		Tags:            []string{"arrays"},
		Solutions: []ContentSolution{
			{Language: "java", File: "Solution.java", Code: "class Solution {}", IsPrimary: true},
			{Language: "java", File: "variants/brute.java", Code: "class Solution {}"},
		},
		Quiz:       []ContentQuestion{{ID: "q1", Prompt: "why?"}},
		Animations: []ProblemAnimation{{AnimationID: "two-sum", IsDefault: true}},
	}
}

func readTierHandler(t *testing.T, auth stubAuth) *Handler {
	t.Helper()
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&stubStore{
		courses:       positionalTestCourses(),
		problem:       fullyPopulatedProblem(),
		itemIDsByProb: map[string][]string{"two-sum": {"p6"}},
	}, auth)
	h.SetEntitlementEngine(premiumMemoryEngine(nil))
	h.SetFreeSet(curatedSet())
	return h
}

// The product rule this whole tier exists for: a visitor with no account can
// open any problem and read it. Anonymous used to get 401 "sign in required",
// which left nothing to decide about.
func TestAnonymousProblemGetServesReadTier(t *testing.T) {
	got := fetchProblem(t, readTierHandler(t, freeSetGuest), "/api/content/problems/two-sum")

	assertProblemReadTier(t, got, "anonymous")
	if got.Narrative != "the long authored story" || got.Summary == "" || got.Gist == "" {
		t.Fatalf("the statement and story must survive: %+v", got)
	}
	// The chosen contract keeps the pattern name: it is the hook that makes the
	// rest worth paying for.
	if got.Pattern != "two-pointers" {
		t.Fatalf("read tier must keep the pattern name: %+v", got)
	}
	if got.Svg == "" || got.Icon == "" || got.PluginID == "" || got.Animations == nil {
		t.Fatalf("the front illustration must survive: %+v", got)
	}
	if got.Tags == nil || got.Difficulty == "" || got.SourceURL == "" {
		t.Fatalf("card metadata must survive: %+v", got)
	}
	// Signing in clears the uncurated p6 problem too.
	if got.Unlock.MinPlan != "free" || !got.Unlock.RequiresAuth {
		t.Fatalf("an uncurated problem must prompt sign-in: %+v", got.Unlock)
	}
}

// Every guest read-tier denial points to sign-in, regardless of curation.
func TestReadTierHintAlwaysPromptsSignIn(t *testing.T) {
	for _, tc := range []struct {
		name          string
		placement     string
		wantMinPlan   string
		wantSignInAsk bool
	}{
		// p1 is curated but past the guest taste window of 1, so an account
		// alone clears it.
		{name: "curated past the taste window", placement: "p1", wantMinPlan: "free", wantSignInAsk: true},
		// p6 is outside the curated list entirely.
		{name: "uncurated", placement: "p6", wantMinPlan: "free", wantSignInAsk: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Cleanup(invalidateCatalogCache)
			invalidateCatalogCache()
			h := NewHandler(&stubStore{
				courses:       positionalTestCourses(),
				problem:       fullyPopulatedProblem(),
				itemIDsByProb: map[string][]string{"two-sum": {tc.placement}},
			}, freeSetGuest)
			h.SetEntitlementEngine(premiumMemoryEngine(nil))
			h.SetFreeSet(curatedSet())

			got := fetchProblem(t, h, "/api/content/problems/two-sum")
			assertProblemReadTier(t, got, tc.name)
			if got.Unlock.MinPlan != tc.wantMinPlan || got.Unlock.RequiresAuth != tc.wantSignInAsk {
				t.Fatalf("%s: unlock=%+v want min_plan=%q requires_auth=%v",
					tc.name, got.Unlock, tc.wantMinPlan, tc.wantSignInAsk)
			}
		})
	}
}

// The leak assertion. Every field the read tier withholds, checked in one
// place, against a problem where all of them are set.
func TestReadTierWithholdsEveryPaidField(t *testing.T) {
	for _, tc := range []struct {
		name string
		auth stubAuth
	}{
		{name: "anonymous visitor", auth: freeSetGuest},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := fetchProblem(t, readTierHandler(t, tc.auth), "/api/content/problems/two-sum")
			if !got.Locked {
				t.Fatalf("%s: problem must stay locked", tc.name)
			}
			if got.Solutions != nil {
				t.Fatalf("%s: solutions leaked: %+v", tc.name, got.Solutions)
			}
			if got.Quiz != nil {
				t.Fatalf("%s: quiz leaked: %+v", tc.name, got.Quiz)
			}
			if got.Extra != nil {
				t.Fatalf("%s: extra leaked the assemble code pieces: %s", tc.name, got.Extra)
			}
			if got.TimeComplexity != "" || got.SpaceComplexity != "" {
				t.Fatalf("%s: complexity analysis leaked: time=%q space=%q",
					tc.name, got.TimeComplexity, got.SpaceComplexity)
			}
		})
	}
}

// Reading is free; the hidden tests a submission is graded against are not.
func TestReadTierWithholdsSecrets(t *testing.T) {
	for _, tc := range []struct {
		name string
		auth stubAuth
	}{
		{name: "anonymous visitor", auth: freeSetGuest},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := readTierHandler(t, tc.auth)
			access := h.evaluateProblemAccess(context.Background(), tc.auth.profile, "two-sum", "")
			if !access.locked || !access.readable {
				t.Fatalf("%s: expected a read-tier denial, got %+v", tc.name, access)
			}
			if access.includeSecrets {
				t.Fatalf("%s: read tier must not load problem secrets", tc.name)
			}
		})
	}
}

// Reading a problem does not extend a guest's curated practice allowance.
func TestReadTierStillBlocksWritePaths(t *testing.T) {
	for _, tc := range []struct {
		name    string
		auth    stubAuth
		profile *identitykit.Profile
	}{
		{name: "anonymous visitor", auth: freeSetGuest},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := readTierHandler(t, tc.auth)
			if !h.ProblemLockedForProfile(context.Background(), tc.profile, "two-sum") {
				t.Fatalf("%s: read access must not open the write paths", tc.name)
			}
			batch := h.ProblemsLockedForProfile(context.Background(), tc.profile, []string{"two-sum"})
			if !batch["two-sum"] {
				t.Fatalf("%s: batch gate disagrees with the single gate: %+v", tc.name, batch)
			}
		})
	}
}

// Authored rows retain their existing guest redaction until the visitor signs in.
func TestAuthoredPaywallRowStaysAFullWall(t *testing.T) {
	for _, tc := range []struct {
		name string
		auth stubAuth
	}{
		{name: "anonymous visitor", auth: freeSetGuest},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Cleanup(invalidateCatalogCache)
			invalidateCatalogCache()
			h := NewHandler(&stubStore{
				courses:       positionalTestCourses(),
				problem:       fullyPopulatedProblem(),
				itemIDsByProb: map[string][]string{"two-sum": {"p6"}},
			}, tc.auth)
			h.SetEntitlementEngine(premiumMemoryEngine([]entitlement.Paywall{{
				RefType: "item", RefID: "p6",
				RequiredEntitlement: entitlementkit.FlagPremiumContent,
			}}))

			got := fetchProblem(t, h, "/api/content/problems/two-sum")
			assertProblemLockedStripped(t, got, tc.name)
		})
	}
}

// readTierFields is the authored partition of ContentProblem: every wire field,
// sorted into what a visitor may read and what the tier withholds. It exists so
// the decision is written down somewhere a reviewer can check against the
// product rule, rather than being implied by which lines a redaction function
// happens to touch.
var readTierFields = struct {
	readable []string
	withheld []string
}{
	readable: []string{
		"animations", "archived", "difficulty", "gist", "icon", "id", "locked",
		"narrative", "pattern", "pluginId", "regionId", "regionTitle",
		"sourceUrl", "summary", "svg", "tags", "title", "unlock", "visual",
	},
	withheld: []string{
		"extra", "proSolutionLanguages", "quiz", "solutionMeta", "solutions", "spaceComplexity", "timeComplexity",
		// Admin revision token: only admin reads set it.
		"updatedAt",
	},
}

// The guard behind stripProblemForRead's whitelist form.
//
// A field authored onto ContentProblem is withheld by default, which is the
// safe direction but a silent one — a new readable field would go missing with
// no error. This fails instead, naming the field and forcing whoever added it
// to say which side of the paywall it belongs on.
func TestReadTierKeepsOnlyTheFieldsItNames(t *testing.T) {
	decided := map[string]bool{}
	for _, name := range readTierFields.readable {
		decided[name] = true
	}
	for _, name := range readTierFields.withheld {
		decided[name] = true
	}

	typ := reflect.TypeOf(ContentProblem{})
	for i := 0; i < typ.NumField(); i++ {
		name := strings.Split(typ.Field(i).Tag.Get("json"), ",")[0]
		if name == "" || name == "-" {
			continue
		}
		if !decided[name] {
			t.Fatalf("ContentProblem.%s (json %q) is new: add it to readTierFields "+
				"and, if a visitor may read it, to stripProblemForRead", typ.Field(i).Name, name)
		}
		delete(decided, name)
	}
	for name := range decided {
		t.Fatalf("readTierFields names %q, which ContentProblem no longer carries", name)
	}
}

// The partition above, enforced against what the handler actually serves. The
// reflection test proves every field was CLASSIFIED; this one proves the
// classification is what redaction does.
func TestReadTierServesExactlyTheReadableFields(t *testing.T) {
	// Read as a raw object rather than into ContentProblem: decoding into the
	// struct would hide the difference between a field that was withheld and a
	// field that arrived carrying its zero value.
	mux := http.NewServeMux()
	readTierHandler(t, freeSetGuest).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/problems/two-sum", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("read tier must answer 200, got %d body=%s", rec.Code, rec.Body.String())
	}

	var body map[string]json.RawMessage
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	for _, name := range readTierFields.withheld {
		// Present-but-null is acceptable for the slice fields, which have no
		// omitempty; carrying a value is not.
		if raw, ok := body[name]; ok && string(raw) != "null" {
			t.Fatalf("withheld field %q reached a visitor: %s", name, raw)
		}
	}
	// Every field on the readable side that the fixture populated must survive,
	// so tightening redaction cannot quietly empty the page it is selling.
	for _, name := range []string{
		"summary", "narrative", "pattern", "visual", "gist", "svg", "icon",
		"pluginId", "regionId", "regionTitle", "sourceUrl", "tags", "animations",
	} {
		raw, ok := body[name]
		if !ok || string(raw) == "null" || string(raw) == `""` {
			t.Fatalf("readable field %q was lost: %s", name, raw)
		}
	}
}

// Opening up reading must not change what a subscriber gets.
func TestReadTierLeavesEntitledViewersUntouched(t *testing.T) {
	for _, tc := range []struct {
		name string
		auth stubAuth
	}{
		{name: "active pro", auth: freeSetPro},
		{name: "admin", auth: freeSetAdmin},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := fetchProblem(t, readTierHandler(t, tc.auth), "/api/content/problems/two-sum")
			if got.Locked || got.Unlock.Access != "" {
				t.Fatalf("%s: entitled viewer must not be gated: %+v", tc.name, got.Unlock)
			}
			if got.Solutions == nil || got.Quiz == nil || got.TimeComplexity == "" || got.Extra == nil {
				t.Fatalf("%s: entitled viewer lost paid content: %+v", tc.name, got)
			}
		})
	}
}
