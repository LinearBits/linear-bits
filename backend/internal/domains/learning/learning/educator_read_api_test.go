package learning

// Coverage for the educator/ML read handlers that had none: calibration,
// misconceptions, mastery, and the learner-facing coaching reads.
//
// Two of these carry a real gate. Calibration and misconceptions expose model
// diagnostics and other learners' wrong answers, so they are content-editor
// only; nothing asserted that. The rest carry degradation contracts — an
// unconfigured pad ML service or a store without the optional surface must
// produce a well-formed "nothing here" payload rather than a 500 — which is
// exactly the kind of branch that rots unnoticed.

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type stubPadMLInfo struct{ stubPadMLEchoes }

func (s stubPadMLInfo) ModelInfo(context.Context, string) (map[string]any, error) {
	panic("retired calibration contacted the gateway")
}

type mistakeStore struct {
	Store

	seenItemID string
	samples    []MistakeSample
	err        error
}

func (s *mistakeStore) ProblemMistakes(
	_ context.Context, problemID string, _ int,
) ([]MistakeSample, error) {
	s.seenItemID = problemID
	return s.samples, s.err
}

type masteryStore struct {
	Store

	calls  int
	skills []SkillMasteryStat
	err    error
}

func (s *masteryStore) SkillMastery(
	_ context.Context, _ string, _ int,
) ([]SkillMasteryStat, error) {
	s.calls++
	return s.skills, s.err
}

func educatorMux(store Store, pad PadMLClient, p *identitykit.Profile) *http.ServeMux {
	handler := NewHandler(store, coachingTestAuth{profile: p})
	if pad != nil {
		handler.ConfigurePadML(pad)
	}
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func editorProfile() *identitykit.Profile {
	return &identitykit.Profile{ID: "editor-1", AdminRole: "editor"}
}

func learnerProfile() *identitykit.Profile {
	return &identitykit.Profile{ID: "learner-1"}
}

func getEducator(t *testing.T, mux http.Handler, target string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, target, nil))
	return rec
}

func TestCalibrationAndMisconceptionsAreEditorOnly(t *testing.T) {
	// Calibration publishes model diagnostics and misconceptions publishes the
	// wrong answers other learners gave — neither is learner-visible.
	mux := educatorMux(&mistakeStore{}, nil, learnerProfile())
	for _, path := range []string{
		"/api/learning/calibration",
		"/api/learning/misconceptions?itemId=two-sum",
	} {
		if rec := getEducator(t, mux, path); rec.Code != http.StatusForbidden {
			t.Errorf("%s status=%d want 403 body=%s", path, rec.Code, rec.Body.String())
		}
	}

	anon := educatorMux(&mistakeStore{}, nil, &identitykit.Profile{ID: "anon", IsAnonymous: true})
	for _, path := range []string{
		"/api/learning/calibration",
		"/api/learning/misconceptions?itemId=two-sum",
	} {
		if rec := getEducator(t, anon, path); rec.Code != http.StatusUnauthorized {
			t.Errorf("%s anon status=%d want 401 body=%s", path, rec.Code, rec.Body.String())
		}
	}
}

func TestCalibrationReportsRetirementWithAnOlderGateway(t *testing.T) {
	pad := stubPadMLInfo{stubPadMLEchoes{available: true}}
	rec := getEducator(t, educatorMux(&mistakeStore{}, pad, editorProfile()), "/api/learning/calibration")
	var body struct {
		Available bool   `json:"available"`
		Reason    string `json:"reason"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusOK || body.Available || body.Reason != "local model capability retired" {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body)
	}
}

func TestMisconceptionsRequireAnItemID(t *testing.T) {
	store := &mistakeStore{}
	mux := educatorMux(store, nil, editorProfile())
	for _, path := range []string{
		"/api/learning/misconceptions",
		"/api/learning/misconceptions?itemId=",
		"/api/learning/misconceptions?itemId=%20%20",
	} {
		if rec := getEducator(t, mux, path); rec.Code != http.StatusBadRequest {
			t.Errorf("%s status=%d want 400 body=%s", path, rec.Code, rec.Body.String())
		}
	}
	if store.seenItemID != "" {
		t.Fatalf("a rejected itemId must not reach the store, saw %q", store.seenItemID)
	}
}

type misconceptionsBody struct {
	ContractVersion int                    `json:"contractVersion"`
	ItemID          string                 `json:"itemId"`
	PolicyVersion   string                 `json:"policyVersion"`
	Clusters        []MisconceptionCluster `json:"clusters"`
}

func repeatedMistakes(picked string, n int) []MistakeSample {
	out := make([]MistakeSample, 0, n)
	for range n {
		out = append(out, MistakeSample{Picked: picked})
	}
	return out
}

func readMisconceptions(t *testing.T, store Store) misconceptionsBody {
	t.Helper()
	mux := educatorMux(store, nil, editorProfile())
	rec := getEducator(t, mux, "/api/learning/misconceptions?itemId=two-sum")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body misconceptionsBody
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v (%s)", err, rec.Body.String())
	}
	return body
}

func TestMisconceptionsMineTheStoredMistakes(t *testing.T) {
	store := &mistakeStore{samples: repeatedMistakes("off-by-one", 6)}
	body := readMisconceptions(t, store)

	if store.seenItemID != "two-sum" {
		t.Fatalf("itemId not forwarded, store saw %q", store.seenItemID)
	}
	if body.ContractVersion != LearningContractVersion || body.ItemID != "two-sum" {
		t.Fatalf("envelope=%+v", body)
	}
	if len(body.Clusters) != 1 || body.Clusters[0].Count != 6 {
		t.Fatalf("a repeated wrong answer must mine one cluster of 6: %+v", body.Clusters)
	}
	if body.Clusters[0].Label != "off-by-one" {
		t.Fatalf("cluster label=%q want the wrong answer itself", body.Clusters[0].Label)
	}
	if body.PolicyVersion != "misconception-frequency-v2" {
		t.Fatalf("policyVersion=%q want the padML-free miner", body.PolicyVersion)
	}
}

func TestMisconceptionsSuppressClustersBelowTheKAnonymityFloor(t *testing.T) {
	// A wrong answer only a handful of learners gave can identify them to the
	// educator reading this. The miner drops any bucket under five.
	store := &mistakeStore{samples: append(
		repeatedMistakes("off-by-one", 5),
		repeatedMistakes("wrong pivot", 4)...,
	)}
	body := readMisconceptions(t, store)

	if len(body.Clusters) != 1 {
		t.Fatalf("only the 5-strong bucket may surface, got %+v", body.Clusters)
	}
	if body.Clusters[0].Label != "off-by-one" {
		t.Fatalf("surfaced cluster=%q want off-by-one", body.Clusters[0].Label)
	}
	for _, cluster := range body.Clusters {
		for _, example := range cluster.Examples {
			if example == "wrong pivot" {
				t.Fatalf("a suppressed answer leaked as an example: %+v", cluster)
			}
		}
	}
}

func TestMisconceptionsEmptyReportKeepsArrayContract(t *testing.T) {
	body := readMisconceptions(t, &mistakeStore{})
	if body.PolicyVersion != "misconception-frequency-v2" || body.Clusters == nil || len(body.Clusters) != 0 {
		t.Fatalf("empty misconception report=%+v", body)
	}
}

func TestMisconceptionsReportMissingStoreSurface(t *testing.T) {
	mux := educatorMux(&learnerReadStore{}, nil, editorProfile())
	rec := getEducator(t, mux, "/api/learning/misconceptions?itemId=two-sum")
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("missing store status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestMisconceptionsSurfaceStoreFailures(t *testing.T) {
	mux := educatorMux(&mistakeStore{err: errors.New("boom")}, nil, editorProfile())
	rec := getEducator(t, mux, "/api/learning/misconceptions?itemId=two-sum")
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status=%d want 500 body=%s", rec.Code, rec.Body.String())
	}
}

func TestMasteryServesTheContractEnvelopeAndCachesPerOwner(t *testing.T) {
	store := &masteryStore{skills: []SkillMasteryStat{
		{SkillID: "arrays", MasteryPct: 70, EvidenceCount: 9},
	}}
	mux := educatorMux(store, nil, learnerProfile())

	for i := range 3 {
		rec := getEducator(t, mux, "/api/learning/mastery")
		if rec.Code != http.StatusOK {
			t.Fatalf("call %d status=%d body=%s", i, rec.Code, rec.Body.String())
		}
		var body struct {
			ContractVersion int               `json:"contractVersion"`
			PolicyVersion   string            `json:"policyVersion"`
			Skills          []SkillMasteryDTO `json:"skills"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatalf("decode: %v (%s)", err, rec.Body.String())
		}
		if body.ContractVersion != LearningContractVersion || body.PolicyVersion == "" {
			t.Fatalf("envelope=%+v", body)
		}
		if len(body.Skills) != 1 || body.Skills[0].SkillID != "arrays" {
			t.Fatalf("skills=%+v", body.Skills)
		}
	}
	// Mastery is an aggregate query behind a per-owner cache; repeating the read
	// must not repeat the query.
	if store.calls != 1 {
		t.Fatalf("store queried %d times, want 1 (cached)", store.calls)
	}
}

func TestMasteryDegradesToEmptySkillsWithoutTheStoreSurface(t *testing.T) {
	mux := educatorMux(&learnerReadStore{}, nil, learnerProfile())
	rec := getEducator(t, mux, "/api/learning/mastery")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Skills []SkillMasteryDTO `json:"skills"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	// `[]`, never `null`: the client maps over this.
	if body.Skills == nil {
		t.Fatalf("skills must serialize as an empty array: %s", rec.Body.String())
	}
}

func TestMasterySurfacesStoreFailures(t *testing.T) {
	mux := educatorMux(&masteryStore{err: errors.New("boom")}, nil, learnerProfile())
	if rec := getEducator(t, mux, "/api/learning/mastery"); rec.Code != http.StatusInternalServerError {
		t.Fatalf("status=%d want 500 body=%s", rec.Code, rec.Body.String())
	}
}

func TestCoachingSharesReadIsScopedToTheCaller(t *testing.T) {
	store := &coachingTestStore{}
	mux := educatorMux(store, nil, learnerProfile())

	rec := getEducator(t, mux, "/api/coaching/sharing")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Shares []LearnerSharing `json:"shares"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v (%s)", err, rec.Body.String())
	}
	if body.Shares == nil {
		t.Fatalf("shares must serialize as an array: %s", rec.Body.String())
	}

	rec = getEducator(t, mux, "/api/assignments")
	if rec.Code != http.StatusOK {
		t.Fatalf("assignments status=%d body=%s", rec.Code, rec.Body.String())
	}
	var assigned struct {
		Assignments []Assignment `json:"assignments"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &assigned); err != nil {
		t.Fatalf("decode assignments: %v (%s)", err, rec.Body.String())
	}
	if assigned.Assignments == nil {
		t.Fatalf("assignments must serialize as an array: %s", rec.Body.String())
	}
}

func TestCoachingReadsRefuseAStoreWithoutTheSurface(t *testing.T) {
	mux := educatorMux(&learnerReadStore{}, nil, learnerProfile())
	for _, path := range []string{"/api/coaching/sharing", "/api/assignments"} {
		if rec := getEducator(t, mux, path); rec.Code != http.StatusServiceUnavailable {
			t.Errorf("%s status=%d want 503 body=%s", path, rec.Code, rec.Body.String())
		}
	}
}

func TestDeleteCoachingShareRevokesEveryScope(t *testing.T) {
	store := &coachingTestStore{}
	mux := educatorMux(store, nil, learnerProfile())

	educatorID := "6f1c2f5e-6a1a-4c9a-9b39-2f1e0a8c4d77"
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodDelete, "/api/coaching/sharing/"+educatorID, nil,
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.shareLearnerID != "learner-1" || store.shareEducatorID != educatorID {
		t.Fatalf("revoke not scoped: learner=%q educator=%q",
			store.shareLearnerID, store.shareEducatorID)
	}
	// Revocation is "set the scope list to empty" — a nil list would read as
	// "leave unchanged" at the SQL layer and the educator would keep access.
	if store.shareScopes == nil || len(store.shareScopes) != 0 {
		t.Fatalf("revoke must pass an empty (not nil) scope list, got %#v", store.shareScopes)
	}
}

func TestDeleteCoachingShareRejectsANonUUIDEducator(t *testing.T) {
	store := &coachingTestStore{}
	mux := educatorMux(store, nil, learnerProfile())

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodDelete, "/api/coaching/sharing/not-a-uuid", nil,
	))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if store.shareEducatorID != "" {
		t.Fatalf("a rejected id must not reach the store, saw %q", store.shareEducatorID)
	}
}
