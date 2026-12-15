package learning

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func sceneAllowanceEngine() *entitlement.Engine {
	return entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
		EntitlementKey: entitlementkit.FlagProblemScenes,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagProblemScenes: {Key: entitlementkit.FlagProblemScenes, Kind: "flag"},
	})
}

var (
	sceneGuestAuth = memoryRoomBookAuth{
		code: http.StatusUnauthorized, message: "sign in required",
	}
	sceneFreeAuth = memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
	}}
	sceneProAuth = memoryRoomBookAuth{profile: &identitykit.Profile{
		ID:     "22222222-2222-4222-8222-222222222222",
		PlanID: "pro", SubscriptionStatus: "active",
	}}
)

type sceneTopicPlate struct {
	ID       string          `json:"id"`
	Title    string          `json:"title"`
	Locked   bool            `json:"locked"`
	Trigger  string          `json:"trigger"`
	Story    string          `json:"story"`
	Art      json.RawMessage `json:"art"`
	MotifIDs []string        `json:"motifIds"`
}

type sceneTopicNotes struct {
	ID              string   `json:"id"`
	Family          string   `json:"family"`
	Title           string   `json:"title"`
	Locked          bool     `json:"locked"`
	Invariant       string   `json:"invariant"`
	Steps           []string `json:"steps"`
	Mnemonic        string   `json:"mnemonic"`
	Pitfall         string   `json:"pitfall"`
	EdgeCases       []string `json:"edgeCases"`
	TimeComplexity  string   `json:"timeComplexity"`
	SpaceComplexity string   `json:"spaceComplexity"`
}

type sceneTopicEntry struct {
	Problem sceneTopicNotes   `json:"problem"`
	Method  string            `json:"method"`
	Samples []sceneTopicPlate `json:"samples"`
}

type sceneTopicResponse struct {
	ID             string            `json:"id"`
	SceneAllowance int               `json:"sceneAllowance"`
	Entries        []sceneTopicEntry `json:"entries"`
}

func sceneAllowanceMux(auth memoryRoomBookAuth, scenesOn bool) *http.ServeMux {
	h := NewHandler(&sceneAdminTestStore{}, auth)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Scenes: scenesOn})
	h.SetEntitlementEngine(sceneAllowanceEngine())
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func fetchSceneTopic(t *testing.T, auth memoryRoomBookAuth) sceneTopicResponse {
	t.Helper()
	mux := sceneAllowanceMux(auth, true)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learn/scenes/arrays", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got sceneTopicResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if len(got.Entries) == 0 {
		t.Fatal("scene topic returned no entries")
	}
	return got
}

func TestSceneBookIsOpenAtEveryTier(t *testing.T) {
	for _, tc := range []struct {
		name string
		auth memoryRoomBookAuth
	}{
		{name: "visitor", auth: sceneGuestAuth},
		{name: "member", auth: sceneFreeAuth},
		{name: "pro", auth: sceneProAuth},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := fetchSceneTopic(t, tc.auth)
			if got.SceneAllowance != int(sceneAllowanceUnlimited) {
				t.Fatalf("sceneAllowance=%d want %d", got.SceneAllowance, sceneAllowanceUnlimited)
			}
			for _, entry := range got.Entries {
				for i, plate := range entry.Samples {
					if plate.Locked {
						t.Fatalf("problem %s: plate %d is locked", entry.Problem.ID, i)
					}
					if plate.ID == "" || plate.Title == "" {
						t.Fatalf("problem %s: plate %d missing identity: %+v",
							entry.Problem.ID, i, plate)
					}
					if plate.Story == "" || plate.Trigger == "" || plate.Art == nil {
						t.Fatalf("problem %s: plate %q missing art or prose: %+v",
							entry.Problem.ID, plate.ID, plate)
					}
				}
			}
		})
	}
}

func TestSceneNotesAreOpenAtEveryTier(t *testing.T) {
	for _, tc := range []struct {
		name string
		auth memoryRoomBookAuth
	}{
		{name: "visitor", auth: sceneGuestAuth},
		{name: "member", auth: sceneFreeAuth},
		{name: "pro", auth: sceneProAuth},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := fetchSceneTopic(t, tc.auth)
			for _, entry := range got.Entries {
				if entry.Problem.Locked {
					t.Fatalf("problem %s: notes are locked", entry.Problem.ID)
				}
				if entry.Problem.Mnemonic == "" || entry.Problem.Steps == nil {
					t.Fatalf("problem %s: notes arrived empty: %+v",
						entry.Problem.ID, entry.Problem)
				}
			}
		})
	}
}

func TestSceneTopicIndexIsServedAtEveryTier(t *testing.T) {
	for _, tc := range []struct {
		name string
		auth memoryRoomBookAuth
	}{
		{name: "visitor", auth: sceneGuestAuth},
		{name: "member", auth: sceneFreeAuth},
		{name: "pro", auth: sceneProAuth},
	} {
		t.Run(tc.name, func(t *testing.T) {
			mux := sceneAllowanceMux(tc.auth, true)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learn/scenes", nil))
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			var got struct {
				Topics []sceneTopicSummary `json:"topics"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
				t.Fatal(err)
			}
			if len(got.Topics) == 0 || got.Topics[0].Scenes == 0 {
				t.Fatalf("index must carry topics and visible problem counts: %+v", got.Topics)
			}
			requirePrivateMemoryRoomResponse(t, rec)
		})
	}
}

func TestSceneTopicIndexHidesProblemsWithoutPublishedScenes(t *testing.T) {
	if err := loadSceneBook(); err != nil {
		t.Fatal(err)
	}
	topic := sceneTopicByID["arrays"]
	var entry sceneEntryMetadata
	for _, raw := range topic.Entries {
		var candidate sceneEntryMetadata
		if err := json.Unmarshal(raw, &candidate); err != nil {
			t.Fatal(err)
		}
		if len(candidate.Samples) > 0 {
			if entry.Problem.ID == "" {
				entry = candidate
			}
		}
	}
	if entry.Problem.ID == "" {
		t.Fatal("arrays need a published sample fixture")
	}
	store := &sceneAdminTestStore{}
	for _, sample := range entry.Samples {
		store.retirements = append(store.retirements, memorySceneRetirement{
			TopicID: "arrays", ProblemID: entry.Problem.ID, SceneID: sample.ID,
		})
	}
	h := NewHandler(store, sceneGuestAuth)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Scenes: true})
	h.SetEntitlementEngine(sceneAllowanceEngine())
	mux := http.NewServeMux()
	h.Register(mux)

	index := httptest.NewRecorder()
	mux.ServeHTTP(index, httptest.NewRequest(http.MethodGet, "/api/learn/scenes", nil))
	if index.Code != http.StatusOK {
		t.Fatalf("index status=%d body=%s", index.Code, index.Body.String())
	}
	var summary struct {
		Topics []sceneTopicSummary `json:"topics"`
	}
	if err := json.Unmarshal(index.Body.Bytes(), &summary); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, item := range summary.Topics {
		if item.ID != "arrays" {
			continue
		}
		found = true
		if item.Scenes != len(topic.Entries) {
			t.Fatalf("arrays index scenes=%d want %d", item.Scenes, len(topic.Entries))
		}
	}
	if !found {
		t.Fatal("arrays missing from scene index")
	}

	detail := httptest.NewRecorder()
	mux.ServeHTTP(detail, httptest.NewRequest(http.MethodGet, "/api/learn/scenes/arrays", nil))
	if detail.Code != http.StatusOK {
		t.Fatalf("detail status=%d body=%s", detail.Code, detail.Body.String())
	}
	var book sceneTopicResponse
	if err := json.Unmarshal(detail.Body.Bytes(), &book); err != nil {
		t.Fatal(err)
	}
	if len(book.Entries) != len(topic.Entries) {
		t.Fatalf("arrays detail entries=%d want %d", len(book.Entries), len(topic.Entries))
	}
}

func TestSceneBookStopsWhenScenesFlagIsOff(t *testing.T) {
	rec := httptest.NewRecorder()
	sceneAllowanceMux(sceneGuestAuth, false).ServeHTTP(
		rec, httptest.NewRequest(http.MethodGet, "/api/learn/scenes/arrays", nil),
	)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Fatal("disabled response omitted Retry-After")
	}
}

func TestApplySceneAllowanceStillRedactsAFiniteBudget(t *testing.T) {
	entry := json.RawMessage(`{
		"problem": {
			"id": "two-sum",
			"family": "arrays",
			"title": "Two Sum",
			"invariant": "the window never widens",
			"steps": ["sort", "walk inward"],
			"mnemonic": "two ends, one meeting"
		},
		"method": "two pointers",
		"samples": [
			{
				"id": "scene-1",
				"title": "The open rail",
				"trigger": "two ends closing",
				"story": "The rail narrows.",
				"art": {"kind": "drawn", "spec": {"archetype": "rail"}},
				"motifIds": ["pointer"]
			},
			{
				"id": "scene-2",
				"title": "The collapsing rail",
				"trigger": "the pair meets",
				"story": "The meeting is the answer.",
				"art": {"kind": "drawn", "spec": {"archetype": "rail"}},
				"motifIds": ["pointer"]
			}
		]
	}`)

	got, err := applySceneAllowance([]json.RawMessage{entry}, 1)
	if err != nil {
		t.Fatal(err)
	}
	var fields struct {
		Problem sceneTopicNotes   `json:"problem"`
		Samples []sceneTopicPlate `json:"samples"`
	}
	if err := json.Unmarshal(got[0], &fields); err != nil {
		t.Fatal(err)
	}
	if fields.Problem.Locked || fields.Problem.Mnemonic == "" {
		t.Fatalf("a one-plate budget keeps the notes: %+v", fields.Problem)
	}
	if fields.Samples[0].Locked || fields.Samples[0].Story == "" {
		t.Fatalf("plate 0 must stay open: %+v", fields.Samples[0])
	}
	if !fields.Samples[1].Locked {
		t.Fatal("plate 1 past the budget must be locked")
	}
	if fields.Samples[1].Story != "" || fields.Samples[1].Trigger != "" ||
		fields.Samples[1].Art != nil || fields.Samples[1].MotifIDs != nil {
		t.Fatalf("locked plate leaked payload: %+v", fields.Samples[1])
	}

	none, err := applySceneAllowance([]json.RawMessage{entry}, 0)
	if err != nil {
		t.Fatal(err)
	}
	var zeroBudget struct {
		Problem sceneTopicNotes   `json:"problem"`
		Samples []sceneTopicPlate `json:"samples"`
	}
	if err := json.Unmarshal(none[0], &zeroBudget); err != nil {
		t.Fatal(err)
	}
	if !zeroBudget.Problem.Locked || zeroBudget.Problem.Mnemonic != "" {
		t.Fatalf("a zero budget withholds notes: %+v", zeroBudget.Problem)
	}
	withoutArt := json.RawMessage(`{"problem":{"id":"two-sum","title":"Two Sum","mnemonic":"two ends, one meeting"},"samples":[]}`)
	textOnly, err := applySceneAllowance([]json.RawMessage{withoutArt}, 0)
	if err != nil {
		t.Fatal(err)
	}
	var notesOnly struct {
		Problem sceneTopicNotes `json:"problem"`
	}
	if err := json.Unmarshal(textOnly[0], &notesOnly); err != nil {
		t.Fatal(err)
	}
	if notesOnly.Problem.Locked || notesOnly.Problem.Mnemonic != "two ends, one meeting" {
		t.Fatalf("a page without illustrations keeps its notes: %+v", notesOnly.Problem)
	}
}
