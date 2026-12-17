package content

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type stubAuth struct {
	profile *identitykit.Profile
	code    int
	msg     string
}

func (s stubAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return s.profile, s.code, s.msg
}

type stubStore struct {
	courses                []ContentCourse
	summary                ContentCatalogSummary
	catalogCalls           int
	summaryCalls           int
	exists                 bool
	item                   *ContentItem
	problem                *ContentProblem
	itemIDsByProb          map[string][]string
	lastItemInput          ItemInput
	createdItemWithProblem bool
	published              *bool
	publishErr             error
	revisions              []ContentItemRevision
	questionErr            error
}

func publishedContentItemForTest(item *ContentItem) *ContentItem {
	publishedAt := time.Date(2026, time.July, 23, 12, 0, 0, 0, time.UTC)
	item.Published = true
	item.PublishedAt = &publishedAt
	return item
}

func (s *stubStore) RowExists(context.Context, string, string) (bool, error) {
	return s.exists, nil
}

func (s *stubStore) ContentCatalog(context.Context) ([]ContentCourse, error) {
	return s.courses, nil
}

type slowCatalogStore struct {
	*stubStore
	calls atomic.Int32
}

func (s *slowCatalogStore) ContentCatalog(ctx context.Context) ([]ContentCourse, error) {
	s.calls.Add(1)
	select {
	case <-time.After(25 * time.Millisecond):
		return s.courses, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}
func (s *stubStore) AdminContentCatalog(context.Context) ([]ContentCourse, error) {
	s.catalogCalls++
	return s.courses, nil
}
func (s *stubStore) AdminContentCatalogSummary(context.Context) (*ContentCatalogSummary, error) {
	s.summaryCalls++
	return &s.summary, nil
}
func (s *stubStore) ExtensionPackOwner(_ context.Context, _ string, id string) (string, error) {
	if id == "ext-math" || strings.HasPrefix(id, "ext-math-") {
		return "math", nil
	}
	return "", nil
}
func (s *stubStore) AdminCourseSources(context.Context) (*AdminCourseSources, error) {
	return &AdminCourseSources{Courses: []AdminCourseSource{}}, nil
}
func (s *stubStore) PublicContentItemByID(context.Context, string) (*ContentItem, error) {
	return s.item, nil
}
func (s *stubStore) AdminContentItemByID(context.Context, string) (*ContentItem, error) {
	return s.item, nil
}
func (s *stubStore) PublicItemKindsByIDs(_ context.Context, ids []string) (map[string]string, error) {
	out := make(map[string]string, len(ids))
	if s.item == nil {
		return out, nil
	}
	for _, id := range ids {
		out[id] = s.item.Kind
	}
	return out, nil
}
func (s *stubStore) ContentProblemByID(context.Context, string) (*ContentProblem, error) {
	if s.problem == nil {
		return nil, nil
	}
	cloned := *s.problem
	if s.problem.Solutions != nil {
		cloned.Solutions = append([]ContentSolution(nil), s.problem.Solutions...)
	}
	if s.problem.Quiz != nil {
		cloned.Quiz = append([]ContentQuestion(nil), s.problem.Quiz...)
		for i := range cloned.Quiz {
			if cloned.Quiz[i].Choices != nil {
				cloned.Quiz[i].Choices = append([]ContentChoice(nil), cloned.Quiz[i].Choices...)
			}
		}
	}
	if s.problem.Tags != nil {
		cloned.Tags = append([]string(nil), s.problem.Tags...)
	}
	if s.problem.Animations != nil {
		cloned.Animations = append([]ProblemAnimation(nil), s.problem.Animations...)
	}
	return &cloned, nil
}
func (s *stubStore) ContentProblemBriefByCanonicalID(context.Context, string) (*ContentProblem, error) {
	if s.problem == nil {
		return nil, nil
	}
	brief := *s.problem
	brief.Solutions = nil
	brief.Quiz = nil
	brief.Tags = nil
	brief.Animations = nil
	brief.Extra = nil
	brief.Svg = ""
	return &brief, nil
}
func (s *stubStore) AdminContentProblemByID(context.Context, string) (*ContentProblem, error) {
	return s.problem, nil
}
func (s *stubStore) PublicItemIDsByProblemID(_ context.Context, problemID string) ([]string, error) {
	if s.itemIDsByProb == nil {
		return nil, nil
	}
	return append([]string(nil), s.itemIDsByProb[problemID]...), nil
}
func (s *stubStore) PublicItemIDsByProblemIDs(_ context.Context, problemIDs []string) (map[string][]string, error) {
	out := make(map[string][]string, len(problemIDs))
	for _, id := range problemIDs {
		if s.itemIDsByProb == nil {
			out[id] = []string{}
			continue
		}
		out[id] = append([]string(nil), s.itemIDsByProb[id]...)
	}
	return out, nil
}
func (s *stubStore) UpsertCourse(context.Context, CourseInput) (*ContentCourse, error) {
	return &ContentCourse{ID: "c1", Title: "T", Topics: []ContentTopic{}}, nil
}
func (s *stubStore) UpdateCourse(context.Context, string, CourseInput) (*ContentCourse, error) {
	return &ContentCourse{ID: "c1", Title: "T", Topics: []ContentTopic{}}, nil
}
func (s *stubStore) ArchiveCourse(context.Context, string) (bool, error)   { return true, nil }
func (s *stubStore) UnarchiveCourse(context.Context, string) (bool, error) { return true, nil }
func (s *stubStore) DeleteCourse(context.Context, string) (bool, error)    { return true, nil }

func (s *stubStore) UpsertTopic(context.Context, TopicInput) (*ContentTopic, error) {
	return &ContentTopic{ID: "t1", Title: "T", Items: []ContentItem{}}, nil
}
func (s *stubStore) UpdateTopic(context.Context, string, TopicInput) (*ContentTopic, error) {
	return &ContentTopic{ID: "t1", Title: "T", Items: []ContentItem{}}, nil
}
func (s *stubStore) ArchiveTopic(context.Context, string) (bool, error)   { return true, nil }
func (s *stubStore) UnarchiveTopic(context.Context, string) (bool, error) { return true, nil }
func (s *stubStore) DeleteTopic(context.Context, string) (bool, error)    { return true, nil }

func (s *stubStore) UpsertItem(_ context.Context, in ItemInput) (*ContentItem, error) {
	s.lastItemInput = in
	return &ContentItem{ID: "i1", Kind: "problem", Title: "T"}, nil
}
func (s *stubStore) CreateItemWithProblem(_ context.Context, in ItemInput) (*ContentItem, error) {
	s.lastItemInput = in
	s.createdItemWithProblem = true
	return &ContentItem{ID: in.ID, Kind: "problem"}, nil
}
func (s *stubStore) UpdateItem(_ context.Context, _ string, in ItemInput) (*ContentItem, error) {
	s.lastItemInput = in
	return &ContentItem{ID: "i1", Kind: "problem", Title: "T"}, nil
}
func (s *stubStore) ReorderItem(context.Context, string, int) (*ContentItem, error) {
	return &ContentItem{ID: "i1", Kind: "problem", Title: "T", SortOrder: 1}, nil
}
func (s *stubStore) ArchiveItem(context.Context, string) (bool, error)   { return true, nil }
func (s *stubStore) UnarchiveItem(context.Context, string) (bool, error) { return true, nil }
func (s *stubStore) DeleteItem(context.Context, string) (bool, error)    { return true, nil }
func (s *stubStore) SetItemPublished(
	_ context.Context,
	_ string,
	published bool,
) (*ContentItem, error) {
	if s.publishErr != nil {
		return nil, s.publishErr
	}
	s.published = &published
	return &ContentItem{ID: "i1", Title: "Item", Published: published}, nil
}
func (s *stubStore) ListItemRevisions(
	context.Context,
	string,
	int,
) ([]ContentItemRevision, error) {
	return s.revisions, nil
}

func (s *stubStore) UpsertProblem(context.Context, ProblemInput) (*ContentProblem, error) {
	return &ContentProblem{ID: "p1", Title: "T", Difficulty: "Medium", Tags: []string{}, Solutions: []ContentSolution{}, Quiz: []ContentQuestion{}}, nil
}
func (s *stubStore) UpdateProblem(context.Context, string, ProblemInput) (*ContentProblem, error) {
	return &ContentProblem{ID: "p1", Title: "T", Difficulty: "Medium", Tags: []string{}, Solutions: []ContentSolution{}, Quiz: []ContentQuestion{}}, nil
}
func (s *stubStore) ArchiveProblem(context.Context, string) (bool, error)   { return true, nil }
func (s *stubStore) UnarchiveProblem(context.Context, string) (bool, error) { return true, nil }
func (s *stubStore) DeleteProblem(context.Context, string) (bool, error)    { return true, nil }

func (s *stubStore) UpsertQuestion(context.Context, QuestionInput) (*ContentQuestion, error) {
	if s.questionErr != nil {
		return nil, s.questionErr
	}
	return &ContentQuestion{ID: "q1", Prompt: "P", Choices: []ContentChoice{}}, nil
}
func (s *stubStore) UpdateQuestion(context.Context, string, QuestionInput) (*ContentQuestion, error) {
	if s.questionErr != nil {
		return nil, s.questionErr
	}
	return &ContentQuestion{ID: "q1", Prompt: "P", Choices: []ContentChoice{}}, nil
}
func (s *stubStore) ArchiveQuestion(context.Context, string) (bool, error)   { return true, nil }
func (s *stubStore) UnarchiveQuestion(context.Context, string) (bool, error) { return true, nil }
func (s *stubStore) DeleteQuestion(context.Context, string) (bool, error)    { return true, nil }

func (s *stubStore) BrowseTaxonomy(context.Context) (*BrowseTaxonomy, error) { return nil, nil }
func (s *stubStore) AdminBrowseTaxonomy(context.Context) (*BrowseTaxonomy, error) {
	return &BrowseTaxonomy{}, nil
}
func (s *stubStore) UpsertBrowseTrack(_ context.Context, in BrowseTrackInput) (*BrowseTrack, error) {
	return &BrowseTrack{ID: in.ID, Title: in.Title, CategoryIDs: []string{}}, nil
}
func (s *stubStore) UpdateBrowseTrack(_ context.Context, id string, in BrowseTrackInput) (*BrowseTrack, error) {
	return &BrowseTrack{ID: id, Title: in.Title, CategoryIDs: []string{}}, nil
}
func (s *stubStore) DeleteBrowseTrack(context.Context, string) (bool, error) { return true, nil }
func (s *stubStore) UpsertBrowseCategory(_ context.Context, in BrowseCategoryInput) (*BrowseCategory, error) {
	return &BrowseCategory{ID: in.ID, Title: in.Title, Sources: []BrowseCategorySource{}}, nil
}
func (s *stubStore) UpdateBrowseCategory(_ context.Context, id string, in BrowseCategoryInput) (*BrowseCategory, error) {
	return &BrowseCategory{ID: id, Title: in.Title, Sources: []BrowseCategorySource{}}, nil
}
func (s *stubStore) ArchiveBrowseCategory(context.Context, string) (bool, error)   { return true, nil }
func (s *stubStore) UnarchiveBrowseCategory(context.Context, string) (bool, error) { return true, nil }
func (s *stubStore) DeleteBrowseCategory(context.Context, string) (bool, error)    { return true, nil }

func (s *stubStore) ListPatternQuests(context.Context) ([]ContentPatternQuest, error) {
	if s.item != nil && strings.HasSuffix(s.item.ID, "-pattern-quest") {
		version := s.item.ContentVersion
		if version == "" {
			version = "1"
		}
		return []ContentPatternQuest{{
			ID: s.item.ID, CourseID: s.item.CourseID, Title: s.item.Title,
			QuestKind: "pattern", QuestionCount: 1, PassPct: 70, ContentVersion: version,
		}}, nil
	}
	return []ContentPatternQuest{}, nil
}
func (s *stubStore) ListPatternCards(context.Context, bool) ([]PatternCard, error) {
	return []PatternCard{}, nil
}
func (s *stubStore) UpsertPatternCard(_ context.Context, in PatternCardInput) (*PatternCard, error) {
	return &PatternCard{ID: in.ID, Title: in.Title, Idea: in.Idea}, nil
}
func (s *stubStore) UpdatePatternCard(_ context.Context, id string, in PatternCardInput) (*PatternCard, error) {
	return &PatternCard{ID: id, Title: in.Title, Idea: in.Idea}, nil
}
func (s *stubStore) ArchivePatternCard(context.Context, string) (bool, error)   { return true, nil }
func (s *stubStore) UnarchivePatternCard(context.Context, string) (bool, error) { return true, nil }
func (s *stubStore) DeletePatternCard(context.Context, string) (bool, error)    { return true, nil }

func TestRegister(t *testing.T) {
	mux := http.NewServeMux()
	h := &Handler{repo: &stubStore{}}
	h.Register(mux)
}

func TestAdminWriteRequiresSignIn(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{profile: &identitykit.Profile{ID: "g", IsAnonymous: true}})
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/content/courses", strings.NewReader(`{"id":"c","title":"C"}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

func TestAdminWriteRequiresAdmin(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{
		profile: &identitykit.Profile{ID: "u", IsAnonymous: false, IsAdmin: false},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/content/courses", strings.NewReader(`{"id":"c","title":"C"}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", rec.Code)
	}
}

func TestAdminCreateCourseOK(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{
		profile: &identitykit.Profile{ID: "a", IsAnonymous: false, IsAdmin: true, AdminRole: identitykit.RoleOwner},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/content/courses", strings.NewReader(`{"id":"c1","title":"Course"}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	var body ContentCourse
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if body.ID != "c1" {
		t.Fatalf("id = %q", body.ID)
	}
}

func TestAdminCreateCourseConflict(t *testing.T) {
	h := NewHandler(&stubStore{exists: true}, stubAuth{
		profile: &identitykit.Profile{ID: "a", IsAnonymous: false, IsAdmin: true, AdminRole: identitykit.RoleOwner},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/content/courses", strings.NewReader(`{"id":"c1","title":"Course"}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusConflict {
		t.Fatalf("status = %d, want 409 (create must not clobber an existing id) body=%s", rec.Code, rec.Body.String())
	}
}

func TestAdminWriteRejectsTrailingJSON(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{
		profile: &identitykit.Profile{ID: "a", IsAdmin: true, AdminRole: identitykit.RoleOwner},
	})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/content/courses",
		strings.NewReader(`{"id":"c1","title":"Course"}{"id":"c2"}`),
	))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}

func TestCreateQuestionRejectsInvalidDifficulty(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{
		profile: &identitykit.Profile{ID: "a", IsAdmin: true, AdminRole: identitykit.RoleOwner},
	})
	mux := http.NewServeMux()
	h.Register(mux)
	body := `{
		"id":"q1","problemId":"p1","prompt":"Prompt","difficulty":"Impossible",
		"choices":[{"label":"A","isCorrect":true},{"label":"B"}]
	}`
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost, "/api/content/questions", strings.NewReader(body),
	))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}

func TestCreateQuestionRejectsGeneratedChoiceIDCollision(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{
		profile: &identitykit.Profile{ID: "a", IsAdmin: true, AdminRole: identitykit.RoleOwner},
	})
	mux := http.NewServeMux()
	h.Register(mux)
	body := `{
		"id":"q1","problemId":"p1","prompt":"Prompt",
		"choices":[
			{"label":"A","isCorrect":true},
			{"id":"q1#0","label":"B"}
		]
	}`
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost, "/api/content/questions", strings.NewReader(body),
	))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400 body=%s", rec.Code, rec.Body.String())
	}
}

func TestCreateQuestionMapsCrossQuestionChoiceIDConflict(t *testing.T) {
	h := NewHandler(&stubStore{questionErr: errQuizChoiceIDConflict}, stubAuth{
		profile: &identitykit.Profile{ID: "a", IsAdmin: true, AdminRole: identitykit.RoleOwner},
	})
	mux := http.NewServeMux()
	h.Register(mux)
	body := `{
		"id":"q1","problemId":"p1","prompt":"Prompt",
		"choices":[
			{"id":"owned-elsewhere","label":"A","isCorrect":true},
			{"label":"B"}
		]
	}`
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost, "/api/content/questions", strings.NewReader(body),
	))
	if rec.Code != http.StatusConflict {
		t.Fatalf("status = %d, want 409 body=%s", rec.Code, rec.Body.String())
	}
}

func TestPublicProblemRejectsBlankPathID(t *testing.T) {
	h := NewHandler(&stubStore{problem: &ContentProblem{ID: "unexpected"}}, stubAuth{})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/problems/%20", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}

func TestCreateItemRejectsBadKind(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{
		profile: &identitykit.Profile{ID: "a", IsAnonymous: false, IsAdmin: true, AdminRole: identitykit.RoleOwner},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	body := `{"id":"i1","courseId":"c1","topicId":"t1","kind":"video","title":"X"}`
	req := httptest.NewRequest(http.MethodPost, "/api/content/items", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}

func TestCreateItemRequiresTopicID(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{
		profile: &identitykit.Profile{ID: "a", IsAnonymous: false, IsAdmin: true, AdminRole: identitykit.RoleOwner},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	body := `{"id":"i1","courseId":"c1","title":"X"}`
	req := httptest.NewRequest(http.MethodPost, "/api/content/items", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}

func TestCreateItemPersistsLearningMetadata(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{
		profile: &identitykit.Profile{ID: "a", IsAnonymous: false, IsAdmin: true, AdminRole: identitykit.RoleOwner},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	body := `{
		"id":"arrays-checkpoint",
		"courseId":"arrays",
		"topicId":"arrays-foundation",
		"kind":"quiz",
		"title":"Arrays checkpoint",
		"curriculumRole":"assessment",
		"requiredForCompletion":true,
		"skillIds":["arrays.invariants"," arrays.invariants ","arrays.traversal"],
		"learningObjectives":["Explain the traversal invariant."],
		"contentVersion":" arrays-v2 ",
		"passPct":100
	}`
	req := httptest.NewRequest(http.MethodPost, "/api/content/items", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	got := store.lastItemInput
	if got.CurriculumRole == nil || *got.CurriculumRole != "assessment" {
		t.Fatalf("curriculum role = %#v", got.CurriculumRole)
	}
	if got.RequiredForCompletion == nil || !*got.RequiredForCompletion {
		t.Fatalf("requiredForCompletion = %#v", got.RequiredForCompletion)
	}
	if len(got.SkillIDs) != 2 || got.SkillIDs[0] != "arrays.invariants" {
		t.Fatalf("skillIds = %#v", got.SkillIDs)
	}
	if got.ContentVersion == nil || *got.ContentVersion != "arrays-v2" {
		t.Fatalf("contentVersion = %#v", got.ContentVersion)
	}
	if got.PassPct == nil || *got.PassPct != 100 {
		t.Fatalf("passPct = %#v", got.PassPct)
	}
}

func TestCreateItemWithProblemUsesAtomicStoreWrite(t *testing.T) {
	store := &stubStore{}
	mux := editorHandler(store)
	request := httptest.NewRequest(http.MethodPost, "/api/content/items", strings.NewReader(
		`{"id":"new-problem","courseId":"course","topicId":"topic","kind":"problem","title":"New Problem","problemId":"new-problem","createProblem":true}`,
	))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, request)
	if rec.Code != http.StatusOK || !store.createdItemWithProblem {
		t.Fatalf("status=%d atomic=%v body=%s", rec.Code, store.createdItemWithProblem, rec.Body.String())
	}
	if store.lastItemInput.ProblemID == nil || *store.lastItemInput.ProblemID != "new-problem" {
		t.Fatalf("problemId=%v", store.lastItemInput.ProblemID)
	}
}

func TestCreateItemWithProblemRejectsMismatchedInput(t *testing.T) {
	for _, body := range []string{
		`{"id":"new-problem","courseId":"course","topicId":"topic","kind":"reading","problemId":"new-problem","createProblem":true}`,
		`{"id":"new-problem","courseId":"course","topicId":"topic","kind":"problem","problemId":"other-problem","createProblem":true}`,
		`{"id":"new-problem","courseId":"course","topicId":"topic","kind":"problem","createProblem":true}`,
	} {
		store := &stubStore{}
		rec := httptest.NewRecorder()
		editorHandler(store).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/content/items", strings.NewReader(body)))
		if rec.Code != http.StatusBadRequest || store.createdItemWithProblem {
			t.Fatalf("status=%d atomic=%v body=%s", rec.Code, store.createdItemWithProblem, rec.Body.String())
		}
	}
}

func TestCreateQuizDefaultsPassPctToHundred(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{
		profile: &identitykit.Profile{ID: "a", IsAnonymous: false, IsAdmin: true, AdminRole: identitykit.RoleOwner},
	})
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(
		http.MethodPost,
		"/api/content/items",
		strings.NewReader(`{"id":"quiz","courseId":"course","topicId":"topic","kind":"quiz"}`),
	)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.lastItemInput.PassPct == nil || *store.lastItemInput.PassPct != 100 {
		t.Fatalf("passPct=%v", store.lastItemInput.PassPct)
	}
}

func TestCreateItemRejectsInvalidLearningMetadata(t *testing.T) {
	tests := []string{
		`{"id":"i1","courseId":"c1","topicId":"t1","kind":"quiz","curriculumRole":"bonus"}`,
		`{"id":"i1","courseId":"c1","topicId":"t1","kind":"quiz","passPct":101}`,
		`{"id":"i1","courseId":"c1","topicId":"t1","kind":"quiz","passPct":80}`,
		`{"id":"i1","courseId":"c1","topicId":"t1","kind":"quiz","contentVersion":"  "}`,
		`{"id":"i1","courseId":"c1","topicId":"t1","kind":"quiz","skillIds":[""]}`,
	}
	for _, body := range tests {
		h := NewHandler(&stubStore{}, stubAuth{
			profile: &identitykit.Profile{ID: "a", IsAnonymous: false, IsAdmin: true, AdminRole: identitykit.RoleOwner},
		})
		mux := http.NewServeMux()
		h.Register(mux)
		req := httptest.NewRequest(http.MethodPost, "/api/content/items", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("body=%s status = %d, want 400", body, rec.Code)
		}
	}
}

func TestAdminCanPublishAndInspectItemHistory(t *testing.T) {
	store := &stubStore{revisions: []ContentItemRevision{{
		ID: 1, ItemID: "i1", ContentVersion: "v2", Action: "updated",
	}}}
	h := NewHandler(store, stubAuth{
		profile: &identitykit.Profile{ID: "editor", IsAnonymous: false, AdminRole: "editor"},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	publish := httptest.NewRecorder()
	mux.ServeHTTP(publish, httptest.NewRequest(
		http.MethodPost, "/api/content/items/i1/publish", nil,
	))
	if publish.Code != http.StatusOK || store.published == nil || !*store.published {
		t.Fatalf("publish status=%d flag=%v body=%s", publish.Code, store.published, publish.Body.String())
	}

	history := httptest.NewRecorder()
	mux.ServeHTTP(history, httptest.NewRequest(
		http.MethodGet, "/api/content/admin/items/i1/revisions", nil,
	))
	if history.Code != http.StatusOK {
		t.Fatalf("history status=%d body=%s", history.Code, history.Body.String())
	}
	var body struct {
		Revisions []ContentItemRevision `json:"revisions"`
	}
	if err := json.NewDecoder(history.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if len(body.Revisions) != 1 || body.Revisions[0].ContentVersion != "v2" {
		t.Fatalf("revisions=%+v", body.Revisions)
	}
}

func TestPublishReturnsActionableValidationError(t *testing.T) {
	store := &stubStore{publishErr: &PublishValidationError{
		Issues: []string{"add at least one skill", "add a valid lesson body"},
	}}
	h := NewHandler(store, stubAuth{
		profile: &identitykit.Profile{ID: "a", IsAnonymous: false, IsAdmin: true, AdminRole: identitykit.RoleOwner},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(
		rec,
		httptest.NewRequest(http.MethodPost, "/api/content/items/i1/publish", nil),
	)
	if rec.Code != http.StatusBadRequest ||
		!strings.Contains(rec.Body.String(), "add at least one skill") {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestItemPublishContractProtectsRequiredAndAssessmentSemantics(t *testing.T) {
	item := &ContentItem{
		ID: "reference-bank", Kind: "problem", Title: "Reference bank",
		CurriculumRole: "reference", RequiredForCompletion: true,
	}
	err := validateItemPublishContract(item)
	if err == nil || !strings.Contains(err.Error(), "reference items must remain optional") {
		t.Fatalf("error=%v", err)
	}

	pass := 80
	item = &ContentItem{
		ID: "checkpoint", Kind: "quiz", Title: "Checkpoint",
		CurriculumRole: "assessment", RequiredForCompletion: true,
		SkillIDs: []string{"arrays"}, LearningObjectives: []string{"Explain the invariant"},
		PassPct: &pass,
		LessonBody: json.RawMessage(`{
			"questions":[{
				"id":"q1","prompt":"Which invariant?",
				"choices":[
					{"label":"A","isCorrect":true},
					{"label":"B","isCorrect":false}
				]
			}]
		}`),
	}
	if err := validateItemPublishContract(item); err != nil {
		t.Fatalf("valid checkpoint blocked: %v", err)
	}
}

func TestValidateHelpers(t *testing.T) {
	if err := validateItemKind("problem"); err != nil {
		t.Fatal(err)
	}
	if err := validateItemKind("video"); err == nil {
		t.Fatal("expected error")
	}
	if err := validateDifficulty("Hard"); err != nil {
		t.Fatal(err)
	}
	if err := validateDifficulty("brutal"); err == nil {
		t.Fatal("expected error")
	}
	if err := validateQuestionChoices([]ContentChoice{
		{Label: "a", IsCorrect: true},
		{Label: "b", IsCorrect: false},
	}); err != nil {
		t.Fatal(err)
	}
	if err := validateQuestionChoices([]ContentChoice{{Label: "a", IsCorrect: false}}); err == nil {
		t.Fatal("expected error for single choice")
	}
}

func TestPublicCatalogNoAuth(t *testing.T) {
	h := NewHandler(&stubStore{courses: []ContentCourse{}}, stubAuth{})
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
}

func TestAdminCatalogSummaryDoesNotLoadCatalogTree(t *testing.T) {
	store := &stubStore{summary: ContentCatalogSummary{Courses: 3, Problems: 42}}
	h := NewHandler(store, stubAuth{profile: &identitykit.Profile{ID: "admin", IsAdmin: true, AdminRole: identitykit.RoleOwner}})
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/admin/catalog-summary", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	var got ContentCatalogSummary
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if got != store.summary {
		t.Fatalf("summary = %+v want %+v", got, store.summary)
	}
	if store.summaryCalls != 1 || store.catalogCalls != 0 {
		t.Fatalf("summary calls=%d catalog calls=%d", store.summaryCalls, store.catalogCalls)
	}
}

func TestPublicBrowseNoAuth(t *testing.T) {
	h := NewHandler(nil, stubAuth{})
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/content/browse", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control=%q want no-store", got)
	}
	var body BrowseTaxonomy
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(body.Tracks) == 0 {
		t.Fatal("expected tracks")
	}
	if len(body.Categories) == 0 {
		t.Fatal("expected categories")
	}
	found := false
	for _, tr := range body.Tracks {
		if tr.ID == "data-structures" && len(tr.CategoryIDs) > 0 {
			found = true
			break
		}
	}
	if !found {
		t.Fatal("expected data-structures track with category ids")
	}
}

type browseDBTaxonomyStore struct {
	*stubStore
	calls int
}

func (s *browseDBTaxonomyStore) BrowseTaxonomy(context.Context) (*BrowseTaxonomy, error) {
	s.calls++
	title := "Track"
	if s.calls > 1 {
		title = "Track updated"
	}
	return &BrowseTaxonomy{
		Tracks:     []BrowseTrack{{ID: "tr-1", Title: title, CategoryIDs: []string{"cat-1"}}},
		Categories: []BrowseCategory{{ID: "cat-1", Title: "Category", Sources: []BrowseCategorySource{}}},
	}, nil
}

func TestPublicBrowseRefetchesEditedTaxonomy(t *testing.T) {
	store := &browseDBTaxonomyStore{stubStore: &stubStore{}}
	h := NewHandler(store, stubAuth{})
	mux := http.NewServeMux()
	h.Register(mux)

	for _, title := range []string{"Track", "Track updated"} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/browse", nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
		if got := rec.Header().Get("Cache-Control"); got != "no-store" {
			t.Fatalf("Cache-Control=%q want no-store", got)
		}
		if !strings.Contains(rec.Body.String(), title) {
			t.Fatalf("body=%s missing %q", rec.Body.String(), title)
		}
	}
	if store.calls != 2 {
		t.Fatalf("browse reads=%d want 2", store.calls)
	}
}

type emptyBrowseStore struct{ *stubStore }

func (s *emptyBrowseStore) BrowseTaxonomy(context.Context) (*BrowseTaxonomy, error) {
	return &BrowseTaxonomy{}, nil
}

func TestPublicBrowseKeepsEmptyEditedTaxonomy(t *testing.T) {
	h := NewHandler(&emptyBrowseStore{stubStore: &stubStore{}}, stubAuth{})
	rec := httptest.NewRecorder()
	h.handleContentBrowse(rec, httptest.NewRequest(http.MethodGet, "/api/content/browse", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body BrowseTaxonomy
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if body.Tracks == nil || len(body.Tracks) != 0 || body.Categories == nil || len(body.Categories) != 0 {
		t.Fatalf("expected authoritative empty taxonomy, got %+v", body)
	}
}

func TestBrowseCategoryRejectsUnknownLearningMode(t *testing.T) {
	mode := "unknown"
	rec := httptest.NewRecorder()
	if validateBrowseCategoryMode(rec, BrowseCategoryInput{ItemMode: &mode}) {
		t.Fatal("unknown item mode accepted")
	}
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400", rec.Code)
	}
	contract := "unknown"
	rec = httptest.NewRecorder()
	if validateBrowseCategoryMode(rec, BrowseCategoryInput{CurriculumContract: &contract}) {
		t.Fatal("unknown curriculum contract accepted")
	}
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400", rec.Code)
	}
}

func TestPublicItemRejectsNonPublicStoreResults(t *testing.T) {
	publishedAt := time.Date(2026, time.July, 23, 12, 0, 0, 0, time.UTC)
	tests := []struct {
		name string
		item *ContentItem
		code int
	}{
		{name: "missing", item: nil, code: http.StatusNotFound},
		{name: "unpublished", item: &ContentItem{ID: "draft"}, code: http.StatusNotFound},
		{name: "missing published timestamp", item: &ContentItem{
			ID: "draft", Published: true,
		}, code: http.StatusNotFound},
		{name: "archived", item: &ContentItem{
			ID: "archived", Published: true, PublishedAt: &publishedAt, Archived: true,
		}, code: http.StatusNotFound},
		{name: "published", item: &ContentItem{
			ID: "published", Published: true, PublishedAt: &publishedAt,
		}, code: http.StatusOK},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h := NewHandler(&stubStore{item: tt.item}, stubAuth{})
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(
				http.MethodGet, "/api/content/items/test-item", nil,
			))
			if rec.Code != tt.code {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestPublicCheckpointReturnsPublishedLessonBodyWithAnswerKey(t *testing.T) {
	body := json.RawMessage(`{
		"passPct": 80,
		"contentVersion": "arrays-v2",
		"questKind": "pattern",
		"questions": [{
			"id": "q1",
			"prompt": "Which invariant matters?",
			"explain": "Keep the window valid.",
			"highlights": ["invariant", "window"],
			"choices": [
				{"label": "Window validity", "correct": true, "icon": "sliding-window"},
				{"label": "Random order", "correct": false, "icon": "sorting"}
			]
		}]
	}`)
	h := withOpenCatalogEngine(NewHandler(&stubStore{item: publishedContentItemForTest(&ContentItem{
		ID: "arrays-checkpoint", CourseID: "arrays", Kind: "quiz",
		Title: "Arrays checkpoint", LessonBody: body,
	})}, stubAuth{}))
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/content/checkpoints/arrays-checkpoint", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	rawBody := rec.Body.Bytes()
	var got ContentCheckpoint
	if err := json.Unmarshal(rawBody, &got); err != nil {
		t.Fatal(err)
	}
	if got.ID != "arrays-checkpoint" || got.CourseID != "arrays" || got.PassPct != 100 {
		t.Fatalf("unexpected checkpoint: %+v", got)
	}
	if got.QuestKind != "pattern" {
		t.Fatalf("questKind = %q", got.QuestKind)
	}
	if len(got.Questions) != 1 || len(got.Questions[0].Choices) != 2 {
		t.Fatalf("unexpected questions: %+v", got.Questions)
	}
	if got.Questions[0].Choices[0].IsCorrect || got.Questions[0].Choices[1].IsCorrect {
		t.Fatalf("checkpoint answer key was leaked: %+v", got.Questions[0].Choices)
	}
	// Choices without an authored id get opaque ids; where a choice is listed
	// is not part of its identity, so look each one up by its text.
	choicesByLabel := map[string]ContentChoice{}
	for _, c := range got.Questions[0].Choices {
		choicesByLabel[c.Label] = c
	}
	valid, wrong := choicesByLabel["Window validity"], choicesByLabel["Random order"]
	if valid.ID == "" || wrong.ID == "" || valid.ID == wrong.ID ||
		positionalChoiceID.MatchString(valid.ID) || positionalChoiceID.MatchString(wrong.ID) {
		t.Fatalf("checkpoint choice ids are missing, shared or positional: %+v", got.Questions[0].Choices)
	}
	// Verify it's actually stripped from the raw JSON
	var raw map[string]any
	if err := json.Unmarshal(rawBody, &raw); err != nil {
		t.Fatal(err)
	}
	qs, _ := raw["questions"].([]any)
	q0, _ := qs[0].(map[string]any)
	chs, _ := q0["choices"].([]any)
	correctChoice, _ := chs[0].(map[string]any)
	if isCorrect, exists := correctChoice["isCorrect"]; exists && isCorrect.(bool) {
		t.Fatalf("isCorrect leaked in JSON output: %#v", correctChoice)
	}
	wrongChoice, _ := chs[1].(map[string]any)
	if isCorrect, exists := wrongChoice["isCorrect"]; exists && isCorrect.(bool) {
		t.Fatalf("isCorrect leaked in JSON output: %#v", wrongChoice)
	}
	if got.Questions[0].Explain != "" {
		t.Fatalf("explanation = %q", got.Questions[0].Explain)
	}
	if len(got.Questions[0].Highlights) != 2 || valid.Icon != "sliding-window" || wrong.Icon != "sorting" {
		t.Fatalf("highlights/icon = %+v / %+v", got.Questions[0].Highlights, got.Questions[0].Choices)
	}
}

func TestPublicCheckpointRejectsUnpublishedOrMalformedPayload(t *testing.T) {
	tests := []struct {
		name string
		item *ContentItem
	}{
		{name: "missing", item: nil},
		{name: "not quiz", item: publishedContentItemForTest(&ContentItem{
			ID: "lesson", Kind: "reading",
		})},
		{name: "archived", item: publishedContentItemForTest(&ContentItem{
			ID: "quiz", Kind: "quiz", Archived: true,
		})},
		{name: "malformed", item: publishedContentItemForTest(&ContentItem{
			ID: "quiz", Kind: "quiz",
			LessonBody: json.RawMessage(`{"passPct":80,"questions":[]}`),
		})},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h := withOpenCatalogEngine(NewHandler(&stubStore{item: tt.item}, stubAuth{}))
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/checkpoints/quiz", nil))
			if rec.Code != http.StatusNotFound {
				t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestPublicCheckpointRequiresHundredPercentAndUsesItemVersion(t *testing.T) {
	passPct := 100
	h := withOpenCatalogEngine(NewHandler(&stubStore{item: publishedContentItemForTest(&ContentItem{
		ID: "arrays-checkpoint", CourseID: "arrays", Kind: "quiz",
		Title: "Arrays checkpoint", PassPct: &passPct, ContentVersion: "arrays-v3",
		LessonBody: json.RawMessage(`{
			"questions": [{
				"id": "q1",
				"prompt": "Which invariant matters?",
				"choices": [
					{"label": "Window validity", "isCorrect": true},
					{"label": "Random order", "isCorrect": false}
				]
			}]
		}`),
	})}, stubAuth{}))
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodGet, "/api/content/checkpoints/arrays-checkpoint", nil,
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	var got ContentCheckpoint
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatal(err)
	}
	// The served version is the item's own plus the choice-id scheme marker.
	if got.PassPct != 100 || got.ContentVersion != checkpointContentVersion("arrays-v3") ||
		!strings.HasPrefix(got.ContentVersion, "arrays-v3+") {
		t.Fatalf("threshold/version = %d/%q", got.PassPct, got.ContentVersion)
	}
}

func TestListPatternQuests(t *testing.T) {
	invalidatePatternQuestCache()
	t.Cleanup(invalidatePatternQuestCache)
	h := NewHandler(&stubStore{item: publishedContentItemForTest(&ContentItem{
		ID: "graphs-pattern-quest", CourseID: "graphs", Kind: "quiz", Title: "Graphs Pattern Quest",
	})}, stubAuth{})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/pattern-quests", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	var got []ContentPatternQuest
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].ID != "graphs-pattern-quest" || got[0].QuestKind != "pattern" || got[0].PassPct != 100 {
		t.Fatalf("unexpected: %+v", got)
	}
}

func TestCatalogPaywallDoesNotCorruptSharedCache(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	body := json.RawMessage(`{"secret":"lesson"}`)
	courses := []ContentCourse{{
		ID: "course-1", Title: "Paid Course",
		Topics: []ContentTopic{{
			ID: "topic-1", Title: "Topic",
			Items: []ContentItem{{
				ID: "item-1", Kind: "reading", Title: "Lesson", LessonBody: body,
			}},
		}},
	}}
	store := &stubStore{courses: courses}
	h := NewHandler(store, stubAuth{})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine([]entitlement.Paywall{{
		RefType: "item", RefID: "item-1", RequiredEntitlement: entitlementkit.FlagLearn, Preview: false,
	}}, nil, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagLearn: {Key: entitlementkit.FlagLearn, Kind: "flag"},
	}))

	mux := http.NewServeMux()
	h.Register(mux)

	// Free-tier (anonymous) request locks the item and strips LessonBody.
	freeRec := httptest.NewRecorder()
	mux.ServeHTTP(freeRec, httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil))
	if freeRec.Code != http.StatusOK {
		t.Fatalf("free status=%d body=%s", freeRec.Code, freeRec.Body.String())
	}
	var freeCourses []ContentCourse
	if err := json.Unmarshal(freeRec.Body.Bytes(), &freeCourses); err != nil {
		t.Fatal(err)
	}
	if len(freeCourses) != 1 || len(freeCourses[0].Topics) != 1 || len(freeCourses[0].Topics[0].Items) != 1 {
		t.Fatalf("unexpected free catalog shape: %+v", freeCourses)
	}
	freeItem := freeCourses[0].Topics[0].Items[0]
	if !freeItem.Locked || freeItem.LessonBody != nil {
		t.Fatalf("free item should be locked without body: locked=%v body=%s", freeItem.Locked, freeItem.LessonBody)
	}

	// Peek the shared cache entry directly (loadPublicCatalog returns a clone).
	snap := catalogSnapshotCache.Load()
	if snap == nil || len(snap.catalog) == 0 {
		t.Fatal("expected catalog cache to be populated")
	}
	cachedItem := snap.catalog[0].Topics[0].Items[0]
	if cachedItem.Locked {
		t.Fatal("shared cache was corrupted: item Locked=true after free paywall")
	}
	if string(cachedItem.LessonBody) != string(body) {
		t.Fatalf("shared cache LessonBody corrupted: got %s want %s", cachedItem.LessonBody, body)
	}

	adminAuth := stubAuth{profile: &identitykit.Profile{ID: "admin", IsAdmin: true, PlanID: "pro", SubscriptionStatus: "active"}}
	hAdmin := NewHandler(store, adminAuth)
	hAdmin.SetEntitlementEngine(h.engine)
	adminMux := http.NewServeMux()
	hAdmin.Register(adminMux)
	adminRec := httptest.NewRecorder()
	adminMux.ServeHTTP(adminRec, httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil))
	if adminRec.Code != http.StatusOK {
		t.Fatalf("admin status=%d body=%s", adminRec.Code, adminRec.Body.String())
	}
	var adminCourses []ContentCourse
	if err := json.Unmarshal(adminRec.Body.Bytes(), &adminCourses); err != nil {
		t.Fatal(err)
	}
	adminItem := adminCourses[0].Topics[0].Items[0]
	if adminItem.Locked {
		t.Fatal("admin catalog item unexpectedly locked")
	}
	if string(adminItem.LessonBody) != string(body) {
		t.Fatalf("admin LessonBody=%s want %s", adminItem.LessonBody, body)
	}
}

func TestConcurrentCatalogMissesShareOneDatabaseLoad(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	store := &slowCatalogStore{stubStore: &stubStore{courses: []ContentCourse{{ID: "course-1"}}}}
	h := NewHandler(store, stubAuth{})
	mux := http.NewServeMux()
	h.Register(mux)

	var wg sync.WaitGroup
	statuses := make(chan int, 16)
	for range 16 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			recorder := httptest.NewRecorder()
			mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil))
			statuses <- recorder.Code
		}()
	}
	wg.Wait()
	close(statuses)
	for status := range statuses {
		if status != http.StatusOK {
			t.Fatalf("status = %d", status)
		}
	}
	if calls := store.calls.Load(); calls != 1 {
		t.Fatalf("ContentCatalog calls = %d, want 1", calls)
	}
}

func TestPublicProblemStripsQuizAnswerKeys(t *testing.T) {
	h := NewHandler(&stubStore{itemIDsByProb: map[string][]string{"two-sum": {"p1"}}, problem: &ContentProblem{
		ID: "two-sum", Title: "Two Sum", Difficulty: "Easy",
		Quiz: []ContentQuestion{{
			ID: "q1", Prompt: "Best approach?",
			Choices: []ContentChoice{
				{ID: "a", Label: "Hash map", IsCorrect: true},
				{ID: "b", Label: "Bubble sort", IsCorrect: false},
			},
		}},
	}}, freeSetFree)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/problems/two-sum", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var raw map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &raw); err != nil {
		t.Fatal(err)
	}
	quiz, _ := raw["quiz"].([]any)
	if len(quiz) != 1 {
		t.Fatalf("quiz=%v", quiz)
	}
	q0, _ := quiz[0].(map[string]any)
	for _, c := range q0["choices"].([]any) {
		cm := c.(map[string]any)
		if _, ok := cm["isCorrect"]; ok {
			t.Fatalf("public problem leaked isCorrect: %#v", cm)
		}
	}
}

func TestGateProblemAppliesDiscoverableItemPaywallWithoutItemID(t *testing.T) {
	store := &stubStore{
		problem: &ContentProblem{
			ID: "two-sum", Title: "Two Sum", Difficulty: "Easy",
			Narrative: "secret narrative",
			Solutions: []ContentSolution{{Language: "go", Code: "func(){}"}},
			Quiz:      []ContentQuestion{{ID: "q1", Prompt: "p", Choices: []ContentChoice{{Label: "a", IsCorrect: true}}}},
		},
		itemIDsByProb: map[string][]string{"two-sum": {"item-locked"}},
	}
	h := NewHandler(store, freeSetGuest)
	h.SetEntitlementEngine(entitlement.NewMemoryEngine([]entitlement.Paywall{{
		RefType: "item", RefID: "item-locked", RequiredEntitlement: entitlementkit.FlagLearn, Preview: false,
	}}, nil, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagLearn: {Key: entitlementkit.FlagLearn, Kind: "flag"},
	}))
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/problems/two-sum", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got ContentProblem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if !got.Locked {
		t.Fatal("expected problem locked via discoverable item paywall")
	}
	if got.Narrative != "" || got.Solutions != nil || got.Quiz != nil {
		t.Fatalf("expected gated fields cleared, got narrative=%q solutions=%v quiz=%v", got.Narrative, got.Solutions, got.Quiz)
	}
}

func TestBriefViewOmitsSolutionsAndQuiz(t *testing.T) {
	h := NewHandler(&stubStore{itemIDsByProb: map[string][]string{"two-sum": {"p1"}}, problem: &ContentProblem{
		ID: "two-sum", Title: "Two Sum", Difficulty: "Easy",
		Summary:   "Find a pair.",
		Narrative: "Walk the array once.",
		Pattern:   "Hash map",
		Svg:       "<svg>diagram</svg>",
		Extra:     []byte(`{"pieces":["secret"]}`),
		Solutions: []ContentSolution{{Language: "go", Code: "func(){}"}},
		Quiz:      []ContentQuestion{{ID: "q1", Prompt: "Best approach?"}},
		Tags:      []string{"array"},
	}}, freeSetFree)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/problems/two-sum?view=brief", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got ContentProblem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Summary != "Find a pair." || got.Narrative != "Walk the array once." || got.Pattern != "Hash map" {
		t.Fatalf("brief lost statement fields: %+v", got)
	}
	if len(got.Solutions) != 0 || len(got.Quiz) != 0 || len(got.Tags) != 0 || got.Svg != "" || len(got.Extra) != 0 {
		t.Fatalf("brief leaked paid or heavy fields: solutions=%v quiz=%v tags=%v svg=%q extra=%s", got.Solutions, got.Quiz, got.Tags, got.Svg, got.Extra)
	}
}

func TestAdminWriteOverBodyLimitIs413(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{
		profile: &identitykit.Profile{ID: "a", IsAdmin: true, AdminRole: identitykit.RoleOwner},
	})
	mux := http.NewServeMux()
	h.Register(mux)
	body := `{"id":"c1","title":"` + strings.Repeat("x", 4096) + `"}`
	req := httptest.NewRequest(http.MethodPost, "/api/content/courses", strings.NewReader(body))
	rec := httptest.NewRecorder()
	// Mirrors the server-wide maxBytes middleware with a small cap.
	req.Body = http.MaxBytesReader(rec, req.Body, 1024)
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status = %d, want 413 body=%s", rec.Code, rec.Body.String())
	}
}

// Course-pack rows come from the pack's catalog; Content Studio may read them
// but not change them, so the next catalog apply neither overwrites an edit nor
// refuses to start on one.
func TestContentStudioRefusesWritesToPackRows(t *testing.T) {
	owner := &identitykit.Profile{ID: "a", IsAdmin: true, AdminRole: identitykit.RoleOwner}
	mux := http.NewServeMux()
	NewHandler(&stubStore{}, stubAuth{profile: owner}).Register(mux)
	for _, req := range []struct{ method, path string }{
		{http.MethodPut, "/api/content/items/ext-math-limits-intuition"},
		{http.MethodPost, "/api/content/items/ext-math-capstone-checkpoint/publish"},
		{http.MethodDelete, "/api/content/courses/ext-math-calculus"},
		{http.MethodPost, "/api/content/topics/ext-math-limits/archive"},
		{http.MethodPut, "/api/content/browse/tracks/ext-math"},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(req.method, req.path, strings.NewReader("{}")))
		if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), `math\" course pack`) {
			t.Errorf("%s %s status=%d body=%s, want 409 naming the pack", req.method, req.path, rec.Code, rec.Body.String())
		}
	}
	anonymous := http.NewServeMux()
	NewHandler(&stubStore{}, stubAuth{profile: &identitykit.Profile{ID: "g", IsAnonymous: true}}).Register(anonymous)
	rec := httptest.NewRecorder()
	anonymous.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/content/items/ext-math-limits-intuition", strings.NewReader("{}")))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous write status=%d, want 401 before any pack lookup", rec.Code)
	}
	strict := http.NewServeMux()
	NewHandler(&textStrictPackStore{}, stubAuth{profile: owner}).Register(strict)
	for _, path := range []string{"/api/content/items/a%00b", "/api/content/items/a%FFb"} {
		rec := httptest.NewRecorder()
		strict.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, path, strings.NewReader("{}")))
		if rec.Code != http.StatusNotFound {
			t.Errorf("PUT %s status=%d body=%s, want 404 for an id no row can carry", path, rec.Code, rec.Body.String())
		}
	}
}

// textStrictPackStore refuses what Postgres refuses as a text parameter.
type textStrictPackStore struct{ stubStore }

func (s *textStrictPackStore) ExtensionPackOwner(ctx context.Context, table, id string) (string, error) {
	if !storableID(id) {
		return "", errors.New("SQLSTATE 22021")
	}
	return s.stubStore.ExtensionPackOwner(ctx, table, id)
}
