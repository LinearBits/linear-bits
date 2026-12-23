package content

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type publicPreviewTestStore struct {
	*stubStore
	records []publicProblemPreviewRecord
	calls   int
}

func (s *publicPreviewTestStore) PublicProblemPreviewRecords(
	context.Context,
	[]string,
) ([]publicProblemPreviewRecord, error) {
	s.calls++
	return slices.Clone(s.records), nil
}

func completePublicPreviewRecords() []publicProblemPreviewRecord {
	ids := canonicalPublicProblemItemIDs()
	records := make([]publicProblemPreviewRecord, 0, len(ids))
	for i, id := range ids {
		record := publicProblemPreviewRecord{Preview: PublicProblemPreview{
			ItemID: id, Title: "Problem " + id, Summary: "Safe summary",
			Difficulty: "Easy", Pattern: "Pattern",
			Course: PublicProblemPreviewCourse{ID: "course", Title: "Course"},
			Room: PublicProblemPreviewRoom{
				Caption: "An approved room caption", Cue: "move the right pointer inward",
			},
			Recall: PublicProblemPreviewRecall{
				Prompt: "What move is encoded?", Answer: "move high inward", Feedback: "Use the sorted order",
			},
		}}
		record.ProblemID = id
		if i == 0 {
			record.RelatedItemIDs = []string{ids[2], ids[1]}
		}
		records = append(records, record)
	}
	return records
}

func publicPreviewMux(store Store, auth identitykit.Authenticator) http.Handler {
	mux := http.NewServeMux()
	NewHandler(store, auth).Register(mux)
	return mux
}

// publicPreviewTieredMux serves previews with a paywall registry, the only
// state in which a room is ever shown.
func publicPreviewTieredMux(store Store, paywalls ...entitlement.Paywall) http.Handler {
	h := NewHandler(store, stubAuth{})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine(paywalls, nil, nil))
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestPublicProblemPreviewListIsExactCacheableAndRedacted(t *testing.T) {
	records := completePublicPreviewRecords()
	const decoderCanary = "DECODER_PROBE_MEANS_MUST_NOT_SERIALIZE"
	const proseCanary = "PRIVATE_SOLUTION_PROSE_MUST_NOT_SERIALIZE"
	records[0].Preview.Summary = proseCanary
	records[0].Preview.Pattern = proseCanary
	records[0].Preview.Room.Caption = proseCanary
	records[0].Preview.Room.Cue = proseCanary
	records[0].Preview.Recall = PublicProblemPreviewRecall{
		Prompt: decoderCanary, Answer: decoderCanary, Feedback: decoderCanary,
	}
	store := &publicPreviewTestStore{stubStore: &stubStore{}, records: records}
	rec := httptest.NewRecorder()
	publicPreviewTieredMux(store).ServeHTTP(
		rec,
		httptest.NewRequest(http.MethodGet, "/api/content/public-previews", nil),
	)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "public, max-age=300, s-maxage=300, stale-while-revalidate=60" {
		// The CDN may not outlive a paywall change by hours.
		t.Fatalf("Cache-Control=%q", got)
	}
	if got := rec.Header().Get("Vary"); strings.Contains(strings.ToLower(got), "cookie") {
		t.Fatalf("public projection varies by Cookie: %q", got)
	}
	if rec.Header().Get("ETag") == "" {
		t.Fatal("public projection omitted ETag")
	}
	var payload publicProblemPreviewCollection
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	wantIDs := canonicalPublicProblemItemIDs()
	gotIDs := make([]string, len(payload.Items))
	for i := range payload.Items {
		gotIDs[i] = payload.Items[i].ItemID
	}
	if payload.Version != PublicProblemPreviewVersion || !slices.Equal(gotIDs, wantIDs) {
		t.Fatalf("version=%q ids=%v", payload.Version, gotIDs)
	}
	if !strings.HasPrefix(payload.Items[0].Room.ImageURL, "/catalog/") || payload.Items[0].Recall.Answer == "" || len(payload.Items[0].RelatedProblems) != 3 {
		t.Fatalf("first preview missing public experience: %+v", payload.Items[0])
	}
	if payload.Items[0].Recall.Answer != payload.Items[0].Pattern ||
		payload.Items[0].Recall.Feedback != payload.Items[0].Room.Cue+" The pattern is "+payload.Items[0].Pattern+"." ||
		strings.Contains(rec.Body.String(), decoderCanary) ||
		strings.Contains(rec.Body.String(), proseCanary) {
		t.Fatalf("public recall was not rebuilt from safe pattern/cue fields: %+v", payload.Items[0].Recall)
	}

	var raw map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &raw); err != nil {
		t.Fatal(err)
	}
	items := raw["items"].([]any)
	allowed := map[string]bool{
		"version": true, "itemId": true, "title": true, "summary": true,
		"difficulty": true, "pattern": true, "course": true, "room": true,
		"recall": true, "relatedProblems": true, "locked": true,
	}
	for _, item := range items {
		itemFields := item.(map[string]any)
		for key := range itemFields {
			if !allowed[key] {
				t.Fatalf("public preview leaked unexpected field %q", key)
			}
		}
		for field, nestedAllowed := range map[string]map[string]bool{
			"course": {"id": true, "title": true},
			"room":   {"imageUrl": true, "caption": true, "cue": true},
			"recall": {"prompt": true, "answer": true, "feedback": true},
		} {
			for key := range itemFields[field].(map[string]any) {
				if !nestedAllowed[key] {
					t.Fatalf("public preview %s leaked unexpected field %q", field, key)
				}
			}
		}
	}
	for _, forbidden := range []string{
		`"solutions"`, `"code"`, `"quiz"`, `"runnerCases"`, `"hiddenTests"`,
		`"extra"`, `"decoder"`, `"narrative"`, `"animations"`,
	} {
		if strings.Contains(rec.Body.String(), forbidden) {
			t.Fatalf("public preview leaked forbidden field %s", forbidden)
		}
	}
}

func TestPublicProblemPreviewImageManifestExactlyCoversFreeSet(t *testing.T) {
	ids := canonicalPublicProblemItemIDs()
	// A content-hashed plate: the registry's selected room, which is the
	// extended plate for the plan steps and the parent plate for the hash-map
	// Two Sum.
	canonicalURL := regexp.MustCompile(`^/catalog/memory-scenes/problems/.+[.][0-9a-f]{12}[.]webp$`)
	if len(canonicalPublicProblemImageURLs) != len(ids) {
		t.Fatalf("image manifest has %d items, want %d", len(canonicalPublicProblemImageURLs), len(ids))
	}
	if len(canonicalPublicProblemCopyByID) != len(ids) {
		t.Fatalf("copy manifest has %d items, want %d", len(canonicalPublicProblemCopyByID), len(ids))
	}
	seen := make(map[string]bool, len(ids))
	for _, id := range ids {
		url := canonicalPublicProblemImageURLs[id]
		if !canonicalURL.MatchString(url) {
			t.Fatalf("item %q has non-canonical image URL %q", id, url)
		}
		if seen[url] {
			t.Fatalf("item %q reuses image URL %q", id, url)
		}
		seen[url] = true
	}
	if got := canonicalPublicProblemImageURLs["two-sum-sorted"]; got != "/catalog/memory-scenes/problems/arrays/two-sum-sorted/alternate/visual-cue-edit-1.91e792979d78.webp" {
		t.Fatalf("two-sum-sorted image URL = %q", got)
	}
}

// The gallery tours 25 featured problems: 8 open Easy rooms and 17 locked
// Medium/Hard teaser rooms backed by bespoke preview art and copy.
func TestPublicProblemTourCoversFeaturedGalleryAndPreservesFreePracticePlan(t *testing.T) {
	tour := canonicalPublicProblemItemIDs()
	plan := database.CanonicalFreePracticeItemIDs()
	if len(tour) != 25 || tour[0] != "two-sum-sorted" || tour[1] != "prep-arrays-two-sum" {
		t.Fatalf("tour = %v", tour)
	}
	if !isCanonicalPublicProblemItemID("prep-arrays-two-sum") {
		t.Fatal("the hash-map Two Sum has no public preview route")
	}
	// The Free Practice Plan has 24 curated Easy steps starting with prep-arrays-two-sum.
	if len(plan) != 24 || plan[0] != "prep-arrays-two-sum" {
		t.Fatalf("free practice plan changed: %v", plan)
	}
}

// servedPreviewIDs is the item ids a 200 list response carries.
func servedPreviewIDs(t *testing.T, rec *httptest.ResponseRecorder) []string {
	t.Helper()
	var payload publicProblemPreviewCollection
	if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &payload) != nil {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	ids := make([]string, 0, len(payload.Items))
	for _, preview := range payload.Items {
		ids = append(ids, preview.ItemID)
	}
	return ids
}

// An incomplete item is left out on its own: it is never served, and it no
// longer takes every other landing teaser down with it.
func TestPublicProblemPreviewSkipsAnIncompleteItem(t *testing.T) {
	records := completePublicPreviewRecords()
	broken := records[0].Preview.ItemID
	records[0].Preview.Title = ""
	store := &publicPreviewTestStore{stubStore: &stubStore{}, records: records}
	mux := publicPreviewMux(store, stubAuth{})
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/public-previews", nil))
	ids := servedPreviewIDs(t, rec)
	if slices.Contains(ids, broken) || len(ids) != len(records)-1 {
		t.Fatalf("served %d previews %v; want all but %q", len(ids), ids, broken)
	}
	detail := httptest.NewRecorder()
	mux.ServeHTTP(detail, httptest.NewRequest(http.MethodGet, "/api/content/public-previews/"+broken, nil))
	if detail.Code != http.StatusNotFound {
		t.Fatalf("incomplete item detail status=%d body=%s", detail.Code, detail.Body.String())
	}
}

func TestPublicProblemPreviewFailsClosedWhenNothingResolves(t *testing.T) {
	records := completePublicPreviewRecords()
	for i := range records {
		records[i].Preview.Title = ""
	}
	store := &publicPreviewTestStore{stubStore: &stubStore{}, records: records}
	rec := httptest.NewRecorder()
	publicPreviewMux(store, stubAuth{}).ServeHTTP(
		rec,
		httptest.NewRequest(http.MethodGet, "/api/content/public-previews", nil),
	)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestPublicProblemPreviewDetailRejectsNonManifestIDsWithoutQuery(t *testing.T) {
	store := &publicPreviewTestStore{stubStore: &stubStore{}, records: completePublicPreviewRecords()}
	rec := httptest.NewRecorder()
	publicPreviewMux(store, stubAuth{}).ServeHTTP(
		rec,
		httptest.NewRequest(http.MethodGet, "/api/content/public-previews/premium-problem", nil),
	)
	if rec.Code != http.StatusNotFound || store.calls != 0 {
		t.Fatalf("status=%d storeCalls=%d body=%s", rec.Code, store.calls, rec.Body.String())
	}
}

// An archived or unpublished manifest item (the store no longer returns it) and
// a stray non-manifest row are both left out; the rest still serve.
func TestPublicProblemPreviewSkipsManifestDrift(t *testing.T) {
	records := completePublicPreviewRecords()
	archived := records[len(records)-1].Preview.ItemID
	stray := records[0]
	stray.Preview.ItemID = "premium-problem"
	served := append(slices.Clone(records[:len(records)-1]), stray)
	store := &publicPreviewTestStore{stubStore: &stubStore{}, records: served}
	rec := httptest.NewRecorder()
	publicPreviewMux(store, stubAuth{}).ServeHTTP(
		rec,
		httptest.NewRequest(http.MethodGet, "/api/content/public-previews", nil),
	)
	ids := servedPreviewIDs(t, rec)
	if slices.Contains(ids, archived) || slices.Contains(ids, "premium-problem") || len(ids) != len(records)-1 {
		t.Fatalf("served %d previews %v; want all but %q and no stray", len(ids), ids, archived)
	}
}

func TestPublicProblemPreviewDetailSupportsConditionalCaching(t *testing.T) {
	store := &publicPreviewTestStore{stubStore: &stubStore{}, records: completePublicPreviewRecords()}
	h := publicPreviewMux(store, stubAuth{})
	path := "/api/content/public-previews/" + canonicalPublicProblemItemIDs()[0]
	first := httptest.NewRecorder()
	h.ServeHTTP(first, httptest.NewRequest(http.MethodGet, path, nil))
	if first.Code != http.StatusOK || first.Header().Get("ETag") == "" {
		t.Fatalf("first status=%d headers=%v body=%s", first.Code, first.Header(), first.Body.String())
	}
	secondReq := httptest.NewRequest(http.MethodGet, path, nil)
	secondReq.Header.Set("If-None-Match", first.Header().Get("ETag"))
	second := httptest.NewRecorder()
	h.ServeHTTP(second, secondReq)
	if second.Code != http.StatusNotModified || second.Body.Len() != 0 {
		t.Fatalf("conditional status=%d body=%s", second.Code, second.Body.String())
	}
}

type fullProblemProbeStore struct {
	*stubStore
	calls int
}

func (s *fullProblemProbeStore) ContentProblemByID(ctx context.Context, id string) (*ContentProblem, error) {
	s.calls++
	return s.stubStore.ContentProblemByID(ctx, id)
}

// A handler with no entitlement engine cannot evaluate a single paywall. It
// used to be shielded by the "sign in required" check on the problem GET;
// serving anonymous viewers removed that shield, so the engine-less path must
// fail to the read tier on its own rather than answering with a full body.
func TestFullProblemWithoutEntitlementEngineFallsBackToReadTier(t *testing.T) {
	problem := func() *ContentProblem {
		return &ContentProblem{
			ID: "two-sum", Title: "Two Sum",
			Narrative:      "secret narrative",
			TimeComplexity: "O(n)",
			Solutions:      []ContentSolution{{Language: "go", Code: "func(){}", IsPrimary: true}},
			Quiz:           []ContentQuestion{{ID: "q1", Prompt: "p"}},
		}
	}

	store := &fullProblemProbeStore{stubStore: &stubStore{problem: problem()}}
	rec := httptest.NewRecorder()
	publicPreviewMux(store, stubAuth{}).ServeHTTP(
		rec,
		httptest.NewRequest(http.MethodGet, "/api/content/problems/two-sum", nil),
	)
	if rec.Code != http.StatusOK || store.calls != 1 {
		t.Fatalf("anonymous status=%d repositoryCalls=%d body=%s", rec.Code, store.calls, rec.Body.String())
	}
	var got ContentProblem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	assertProblemReadTier(t, got, "engine-less anonymous")
	if !got.Unlock.RequiresAuth {
		t.Fatalf("an anonymous engine-less denial must point at sign-in: %+v", got.Unlock)
	}

	// A signed-in account is not the fail-open case: with no engine there is
	// nothing to gate it on, so it keeps the behaviour it always had.
	signedIn := stubAuth{profile: &identitykit.Profile{ID: "free-user", PlanID: "free"}}
	rec = httptest.NewRecorder()
	publicPreviewMux(store, signedIn).ServeHTTP(
		rec,
		httptest.NewRequest(http.MethodGet, "/api/content/problems/two-sum", nil),
	)
	if rec.Code != http.StatusOK || store.calls != 2 {
		t.Fatalf("signed-in status=%d repositoryCalls=%d body=%s", rec.Code, store.calls, rec.Body.String())
	}
}

// Five plan steps are Pro since migration 330. The anonymous projection keeps
// their title, summary and pattern but never their room: only a Free problem's
// image, caption and cue are public.
func TestPublicProblemPreviewsShowRoomsOnlyForFreeProblems(t *testing.T) {
	ids := canonicalPublicProblemItemIDs()
	planWalled, offerWalled, itemWalled := ids[3], ids[5], ids[7]
	store := &publicPreviewTestStore{stubStore: &stubStore{}, records: completePublicPreviewRecords()}
	rec := httptest.NewRecorder()
	publicPreviewTieredMux(store,
		entitlement.Paywall{RefType: "problem", RefID: planWalled, RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true},
		entitlement.Paywall{RefType: "problem", RefID: offerWalled, RequiredOfferID: "offer-1"},
		entitlement.Paywall{RefType: "item", RefID: itemWalled, RequiredEntitlement: entitlementkit.FlagPremiumContent},
	).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/public-previews", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var payload publicProblemPreviewCollection
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	locked := map[string]bool{planWalled: true, offerWalled: true, itemWalled: true}
	for _, preview := range payload.Items {
		if !locked[preview.ItemID] {
			if preview.Locked || preview.Room.ImageURL == "" || preview.Room.Cue == "" || preview.Room.Caption == "" {
				t.Fatalf("free preview %s lost its room: %+v", preview.ItemID, preview)
			}
			continue
		}
		if !preview.Locked || preview.Room != (PublicProblemPreviewRoom{}) {
			t.Fatalf("pro preview %s kept its room: %+v", preview.ItemID, preview)
		}
		if preview.Title == "" || preview.Summary == "" || preview.Pattern == "" ||
			preview.Recall.Feedback != "The pattern is "+preview.Pattern+"." ||
			strings.Contains(preview.Recall.Feedback, "pointer") {
			t.Fatalf("pro teaser %s is incomplete or leaks the cue: %+v", preview.ItemID, preview)
		}
		if strings.Contains(rec.Body.String(), canonicalPublicProblemImageURLs[preview.ItemID]) {
			t.Fatalf("pro preview %s image URL is still in the body", preview.ItemID)
		}
	}

	detail := httptest.NewRecorder()
	publicPreviewTieredMux(store,
		entitlement.Paywall{RefType: "problem", RefID: planWalled, RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true},
	).ServeHTTP(detail, httptest.NewRequest(http.MethodGet, "/api/content/public-previews/"+planWalled, nil))
	var single PublicProblemPreview
	if detail.Code != http.StatusOK || json.Unmarshal(detail.Body.Bytes(), &single) != nil ||
		!single.Locked || single.Room.ImageURL != "" {
		t.Fatalf("detail status=%d body=%s", detail.Code, detail.Body.String())
	}
}

// Without a readable registry there is no way to tell Free from Pro, so
// nothing is shown rather than everything.
func TestPublicProblemPreviewRoomsFailClosedWithoutTiers(t *testing.T) {
	store := &publicPreviewTestStore{stubStore: &stubStore{}, records: completePublicPreviewRecords()}
	rec := httptest.NewRecorder()
	publicPreviewMux(store, stubAuth{}).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/public-previews", nil))
	var payload publicProblemPreviewCollection
	if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &payload) != nil {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	for _, preview := range payload.Items {
		if !preview.Locked || preview.Room.ImageURL != "" {
			t.Fatalf("engine-less preview %s showed its room", preview.ItemID)
		}
	}

	h := NewHandler(store, stubAuth{})
	h.SetEntitlementEngine(entitlement.NewUnavailableEngine()) // registry with no database
	mux := http.NewServeMux()
	h.Register(mux)
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/public-previews", nil))
	if rec.Code != http.StatusServiceUnavailable || rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("unreadable registry status=%d cache=%q", rec.Code, rec.Header().Get("Cache-Control"))
	}
}
