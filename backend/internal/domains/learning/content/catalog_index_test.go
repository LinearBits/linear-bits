package content

import (
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func fullyPopulatedCatalogItem() ContentItem {
	published := time.Date(2026, 7, 23, 21, 16, 37, 0, time.UTC)
	return ContentItem{
		Locked: true,
		Unlock: entitlementkit.UnlockHint{
			Locked: true, RequiredEntitlement: entitlementkit.FlagPremiumContent, MinPlan: "pro",
			Preview: true, RequiresAuth: true, Access: entitlementkit.AccessRead,
		},
		AccessTier: "pro", ID: "two-sum-sorted", CourseID: "arrays", TopicID: "searching",
		Kind: problemItemKind, ProblemID: ptr("two-sum-sorted"), Title: "Two sum II (sorted)",
		Summary: "Two pointers.", Difficulty: ptr("Easy"), EstimatedMinutes: indexIntPtr(15),
		Prereqs: []string{"arrays-two-pointer-sorted"}, CurriculumRole: "practice",
		RequiredForCompletion: true, SkillIDs: []string{"arrays"},
		LearningObjectives: []string{"solve it"}, ContentVersion: "1.2.0", PassPct: indexIntPtr(80),
		Published: true, PublishedAt: &published, SortOrder: 3, Svg: "<svg/>", Icon: "i",
		Gist: "g", PluginID: "two-sum-sorted", Archived: true,
	}
}

func indexIntPtr(n int) *int { return &n }

func jsonFields(t *testing.T, v any) map[string]json.RawMessage {
	t.Helper()
	raw, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	var out map[string]json.RawMessage
	if err := json.Unmarshal(raw, &out); err != nil {
		t.Fatal(err)
	}
	return out
}

// The fields linear-learn's courseDefsFromApi reads from a catalog item. The
// index view may drop one only where the client resolves the same value
// without it (problemId behind pluginId, a default contentVersion).
var learnerCatalogItemFields = []string{
	"id", "kind", "title", "summary", "difficulty", "estimatedMinutes", "prereqs", "svg",
	"icon", "gist", "lessonBody", "curriculumRole", "requiredForCompletion", "skillIds",
	"learningObjectives", "contentVersion", "passPct", "locked", "unlock", "accessTier",
	"pluginId",
}

func TestCatalogIndexItemKeepsEveryFieldTheLearnerReads(t *testing.T) {
	item := fullyPopulatedCatalogItem()
	item.LessonBody = json.RawMessage(`{"passPct":80}`)
	full := jsonFields(t, item)
	index := jsonFields(t, catalogIndexItemOf(item))

	for _, key := range learnerCatalogItemFields {
		if string(index[key]) != string(full[key]) {
			t.Errorf("index %s = %s, want the full view's %s", key, index[key], full[key])
		}
	}
	dropped := []string{}
	for key := range full {
		if _, ok := index[key]; !ok {
			dropped = append(dropped, key)
		}
	}
	slices.Sort(dropped)
	want := []string{"archived", "courseId", "problemId", "published", "publishedAt", "sortOrder", "topicId"}
	if !slices.Equal(dropped, want) {
		t.Fatalf("index view dropped %v, want exactly %v", dropped, want)
	}
	for key := range index {
		if _, ok := full[key]; !ok {
			t.Fatalf("index view invented field %q", key)
		}
	}
}

func TestCatalogIndexItemOmitsOnlyRedundantValues(t *testing.T) {
	item := fullyPopulatedCatalogItem()
	item.PluginID = ""
	item.ContentVersion = "1"
	index := jsonFields(t, catalogIndexItemOf(item))
	// Without a pluginId the client names the problem by problemId.
	if string(index["problemId"]) != `"two-sum-sorted"` {
		t.Fatalf("problemId = %s, want it kept when pluginId is empty", index["problemId"])
	}
	// "1" is the client's own default (normalizeContentVersion → 1.0.0).
	if _, ok := index["contentVersion"]; ok {
		t.Fatalf("default contentVersion shipped: %s", index["contentVersion"])
	}
	// A body can carry its own version, which the client reads only when the
	// item names none, so the item's default stays when a body rides along.
	item.LessonBody = json.RawMessage(`{"contentVersion":"3"}`)
	if got := jsonFields(t, catalogIndexItemOf(item))["contentVersion"]; string(got) != `"1"` {
		t.Fatalf("contentVersion with a lesson body = %s, want \"1\"", got)
	}
}

func serveCatalogPath(h *Handler, path, ifNoneMatch string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodGet, path, nil)
	if ifNoneMatch != "" {
		req.Header.Set("If-None-Match", ifNoneMatch)
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func indexTestCourses() []ContentCourse {
	published := time.Date(2026, 7, 23, 21, 16, 37, 0, time.UTC)
	return []ContentCourse{{
		ID: "arrays", Title: "Arrays", Group: "core", Family: "dsa", ProblemCount: 2,
		Topics: []ContentTopic{{ID: "searching", Title: "Searching", Items: []ContentItem{
			{
				ID: "free-problem", CourseID: "arrays", TopicID: "searching", Kind: problemItemKind,
				ProblemID: ptr("free-problem"), PluginID: "free-problem", Title: "Free",
				Summary: "An open problem with a long enough summary to matter.", ContentVersion: "1",
				CurriculumRole: "practice", RequiredForCompletion: true, SkillIDs: []string{"arrays"},
				LearningObjectives: []string{"solve it"}, Published: true, PublishedAt: &published, SortOrder: 1,
			},
			{
				ID: "pro-problem", CourseID: "arrays", TopicID: "searching", Kind: problemItemKind,
				ProblemID: ptr("pro-problem"), PluginID: "pro-problem", Title: "Pro",
				Summary: "A walled problem.", ContentVersion: "1.0.0",
				CurriculumRole: "practice", RequiredForCompletion: true, SkillIDs: []string{"arrays"},
				LearningObjectives: []string{"solve it"}, Published: true, PublishedAt: &published, SortOrder: 2,
			},
		}}},
	}}
}

// The learner app's catalog view: smaller, separately validated, gated per
// viewer exactly like the full body, and cached with the same headers.
func TestCatalogIndexViewServesTheGatedProjection(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	h := NewHandler(&stubStore{courses: indexTestCourses()}, stubAuth{})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine([]entitlement.Paywall{
		{RefType: "problem", RefID: "pro-problem", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true},
	}, nil, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
	}))

	full := serveCatalogPath(h, "/api/content/catalog", "")
	index := serveCatalogPath(h, "/api/content/catalog?view=index", "")
	if full.Code != http.StatusOK || index.Code != http.StatusOK {
		t.Fatalf("status full=%d index=%d", full.Code, index.Code)
	}
	if index.Body.Len() >= full.Body.Len() {
		t.Fatalf("index body %d bytes, full %d: the projection saved nothing", index.Body.Len(), full.Body.Len())
	}
	for _, header := range []string{"Cache-Control", "Vary", "Content-Type"} {
		if index.Header().Get(header) != full.Header().Get(header) {
			t.Fatalf("%s: index %q, full %q", header, index.Header().Get(header), full.Header().Get(header))
		}
	}
	etag := index.Header().Get("ETag")
	if etag == "" || etag == full.Header().Get("ETag") {
		t.Fatalf("index ETag %q must name its own representation (full %q)", etag, full.Header().Get("ETag"))
	}
	if again := serveCatalogPath(h, "/api/content/catalog?view=index", etag); again.Code != http.StatusNotModified {
		t.Fatalf("revalidation = %d, want 304", again.Code)
	}
	if other := serveCatalogPath(h, "/api/content/catalog?view=bogus", ""); other.Body.String() != full.Body.String() {
		t.Fatal("an unknown view must serve the full catalog")
	}

	var fullCourses, indexCourses []struct {
		Topics []struct {
			Items []map[string]json.RawMessage `json:"items"`
		} `json:"topics"`
	}
	if err := json.Unmarshal(full.Body.Bytes(), &fullCourses); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(index.Body.Bytes(), &indexCourses); err != nil {
		t.Fatal(err)
	}
	fullItems := fullCourses[0].Topics[0].Items
	indexItems := indexCourses[0].Topics[0].Items
	if len(indexItems) != len(fullItems) {
		t.Fatalf("index has %d items, full %d", len(indexItems), len(fullItems))
	}
	for i := range fullItems {
		for _, key := range []string{"id", "locked", "unlock", "accessTier", "title", "summary", "pluginId"} {
			if string(indexItems[i][key]) != string(fullItems[i][key]) {
				t.Fatalf("item %d %s: index %s, full %s", i, key, indexItems[i][key], fullItems[i][key])
			}
		}
	}
	if string(indexItems[1]["locked"]) != "true" || string(indexItems[1]["accessTier"]) != `"pro"` {
		t.Fatalf("the walled problem lost its gate in the index view: %v", indexItems[1])
	}
}

// The catalog is compressed once per build and served as is: the same bytes
// as the identity body, the same validator, and never for a range or HEAD.
func TestCatalogServesItsPrecompressedBody(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	h := NewHandler(&stubStore{courses: indexTestCourses()}, stubAuth{})
	mux := http.NewServeMux()
	h.Register(mux)
	serve := func(method, encoding, rangeHeader string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, "/api/content/catalog?view=index", nil)
		if encoding != "" {
			req.Header.Set("Accept-Encoding", encoding)
		}
		if rangeHeader != "" {
			req.Header.Set("Range", rangeHeader)
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}

	identity := serve(http.MethodGet, "", "")
	zipped := serve(http.MethodGet, "gzip, deflate, br", "")
	if zipped.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("Content-Encoding = %q, want gzip", zipped.Header().Get("Content-Encoding"))
	}
	if !strings.Contains(strings.Join(zipped.Header().Values("Vary"), ","), "Accept-Encoding") {
		t.Fatalf("Vary = %v, want Accept-Encoding", zipped.Header().Values("Vary"))
	}
	if zipped.Header().Get("ETag") != identity.Header().Get("ETag") {
		t.Fatal("both codings must answer to the representation's validator")
	}
	zr, err := gzip.NewReader(bytes.NewReader(zipped.Body.Bytes()))
	if err != nil {
		t.Fatal(err)
	}
	plain, err := io.ReadAll(zr)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(plain, identity.Body.Bytes()) {
		t.Fatal("the compressed body does not decode to the identity body")
	}
	if got := zipped.Header().Get("Content-Length"); got != strconv.Itoa(zipped.Body.Len()) {
		t.Fatalf("Content-Length = %s, body %d", got, zipped.Body.Len())
	}
	for name, rec := range map[string]*httptest.ResponseRecorder{
		"range": serve(http.MethodGet, "gzip", "bytes=0-10"),
		"head":  serve(http.MethodHead, "gzip", ""),
	} {
		if rec.Header().Get("Content-Encoding") != "" {
			t.Fatalf("%s request got a gzip body", name)
		}
	}
}

// viewerAuth answers as whichever viewer the test points it at, so one handler
// (one response cache) serves a subscriber and a guest in turn.
type viewerAuth struct{ viewer **identitykit.Profile }

func (a viewerAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return *a.viewer, 0, ""
}

// The precompressed index body is cached per viewer like the full one: a
// subscriber's unlocked projection never reaches a guest, whether the guest
// asks fresh, gzipped, or revalidates with the subscriber's validator.
func TestCatalogIndexCacheNeverServesOneViewersGateToAnother(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	var viewer *identitykit.Profile
	h := NewHandler(&stubStore{courses: indexTestCourses()}, viewerAuth{viewer: &viewer})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine([]entitlement.Paywall{
		{RefType: "problem", RefID: "pro-problem", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true},
	}, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
	}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
	}))
	mux := http.NewServeMux()
	h.Register(mux)
	serve := func(ifNoneMatch string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodGet, "/api/content/catalog?view=index", nil)
		req.Header.Set("Accept-Encoding", "gzip")
		if ifNoneMatch != "" {
			req.Header.Set("If-None-Match", ifNoneMatch)
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}
	proItem := func(rec *httptest.ResponseRecorder) catalogIndexItem {
		t.Helper()
		if rec.Code != http.StatusOK || rec.Header().Get("Content-Encoding") != "gzip" {
			t.Fatalf("status %d, encoding %q", rec.Code, rec.Header().Get("Content-Encoding"))
		}
		zr, err := gzip.NewReader(bytes.NewReader(rec.Body.Bytes()))
		if err != nil {
			t.Fatal(err)
		}
		var courses []catalogIndexCourse
		if err := json.NewDecoder(zr).Decode(&courses); err != nil {
			t.Fatal(err)
		}
		for _, item := range courses[0].Topics[0].Items {
			if item.ID == "pro-problem" {
				return item
			}
		}
		t.Fatal("pro-problem missing from the index")
		return catalogIndexItem{}
	}

	for round := range 2 {
		viewer = &identitykit.Profile{ID: "subscriber", PlanID: "pro", SubscriptionStatus: "active"}
		subscriber := serve("")
		if item := proItem(subscriber); item.Locked || item.AccessTier != accessTierPro {
			t.Fatalf("round %d: subscriber's Pro problem = %+v, want open and stamped pro", round, item)
		}
		if got := subscriber.Header().Get("Cache-Control"); got != "private, no-cache" {
			t.Fatalf("round %d: subscriber Cache-Control = %q", round, got)
		}

		viewer = nil
		if again := serve(subscriber.Header().Get("ETag")); again.Code == http.StatusNotModified {
			t.Fatalf("round %d: a guest revalidated against the subscriber's index", round)
		}
		guest := serve("")
		if item := proItem(guest); !item.Locked || item.AccessTier != accessTierPro {
			t.Fatalf("round %d: guest's Pro problem = %+v, want locked", round, item)
		}
		if guest.Header().Get("ETag") == subscriber.Header().Get("ETag") {
			t.Fatalf("round %d: guest and subscriber share an index validator", round)
		}
	}
}
