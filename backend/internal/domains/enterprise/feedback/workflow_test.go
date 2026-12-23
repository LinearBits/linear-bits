package feedback

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// workflowStub adds the migration-302 store methods to stubStore.
var _ workflowStore = (*workflowStub)(nil)

type workflowStub struct {
	*stubStore
	rated      *Item
	rateArgs   []any
	mergeErr   error
	merged     *Item
	duplicates []Item
	exported   ListFilter
}

func (s *workflowStub) TagCounts(context.Context, int) ([]TagCount, error) {
	return []TagCount{{Tag: "runner", Count: 2}}, nil
}
func (s *workflowStub) Export(_ context.Context, f ListFilter) ([]Item, error) {
	s.exported = f
	return []Item{s.item}, nil
}
func (s *workflowStub) Duplicates(context.Context, string) ([]Item, error) { return s.duplicates, nil }
func (s *workflowStub) Merge(context.Context, string, string, *identitykit.Profile, audit.RequestMeta) (*Item, error) {
	return s.merged, s.mergeErr
}
func (s *workflowStub) Rate(_ context.Context, id, profileID string, score int, comment string) (*Item, error) {
	s.rateArgs = []any{id, profileID, score, comment}
	return s.rated, nil
}
func (s *workflowStub) Activity(context.Context, Item) ([]Activity, error) { return []Activity{}, nil }
func (s *workflowStub) SavedReplies(context.Context) ([]SavedReply, error) {
	return []SavedReply{}, nil
}
func (s *workflowStub) SaveReply(_ context.Context, id, title, body, _ string) (*SavedReply, error) {
	return &SavedReply{ID: "r1", Title: title, Body: body}, nil
}
func (s *workflowStub) DeleteSavedReply(context.Context, string) (bool, error) { return true, nil }
func (s *workflowStub) MarkSavedReplyUsed(context.Context, string) error       { return nil }

type statusMailer struct {
	mu   sync.Mutex
	sent []string
}

func (*statusMailer) Available() bool { return true }
func (*statusMailer) SendSupportReply(context.Context, string, SupportReplyMail) error {
	return nil
}
func (m *statusMailer) SendFeedbackStatus(_ context.Context, to string, msg StatusMail) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.sent = append(m.sent, to+"|"+msg.Reference+"|"+msg.Status)
	return nil
}

func jsonRequest(t *testing.T, method, path string, body any) *http.Request {
	t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	return httptest.NewRequest(method, path, bytes.NewReader(raw))
}

func TestNormalizeTagsSlugsDedupesAndCaps(t *testing.T) {
	got := normalizeTags([]string{" Copy / Wording ", "copy-wording", "", "--", "Runner", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"})
	want := []string{"copy-wording", "runner", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v want %v", got, want)
	}
}

func TestNormalizeTargetDropsMalformed(t *testing.T) {
	if normalizeTarget(&TargetInput{Type: "Problem!", ID: "two-sum"}) != nil {
		t.Fatal("bad type should drop the target")
	}
	if normalizeTarget(&TargetInput{Type: "problem", ID: "  "}) != nil {
		t.Fatal("empty id should drop the target")
	}
	got := normalizeTarget(&TargetInput{Type: " PROBLEM ", ID: "two-sum", Label: "Two\nSum"})
	if got == nil || got.Type != "problem" || got.ID != "two-sum" || strings.Contains(got.Label, "\n") {
		t.Fatalf("got %+v", got)
	}
}

func TestSubmitCarriesTargetToStore(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{}, &capturingNotifier{})
	rr := serve(t, h, postFeedback(t, SubmitInput{
		Kind: "improvement", Message: "The hint gives the answer away.", App: "pad",
		Target: &TargetInput{Type: "problem", ID: "two-sum", Label: "Two Sum"},
	}))
	h.notifications.Wait()
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
	if store.created.Target == nil || store.created.Target.ID != "two-sum" {
		t.Fatalf("target not passed through: %+v", store.created.Target)
	}
}

func TestCSVSafeNeutralisesFormulas(t *testing.T) {
	got := csvSafe([]string{"=HYPERLINK(1)", "+1", "-2", "@x", "plain", ""})
	want := []string{"'=HYPERLINK(1)", "'+1", "'-2", "'@x", "plain", ""}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v", got)
	}
}

func TestListFilterReadsWorkflowParams(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet,
		"/api/admin/feedback?tag=Runner&target=problem:ns:two-sum&since=2026-10-01&until=2026-10-07", nil)
	f := listFilterFromRequest(r, &identitykit.Profile{ID: "me"})
	if f.Tag != "runner" || f.TargetType != "problem" || f.TargetID != "ns:two-sum" {
		t.Fatalf("filter=%+v", f)
	}
	if f.Since == nil || f.Since.Format("2006-01-02") != "2026-10-01" {
		t.Fatalf("since=%v", f.Since)
	}
	if f.Until == nil || f.Until.Format("2006-01-02") != "2026-10-08" {
		t.Fatalf("until should be exclusive next day, got %v", f.Until)
	}
	bad := listFilterFromRequest(httptest.NewRequest(http.MethodGet, "/x?target=Bad%20Type:1&since=nope", nil), &identitykit.Profile{})
	if bad.TargetType != "" || bad.Since != nil {
		t.Fatalf("malformed params must be ignored: %+v", bad)
	}
}

func TestBulkValidatesAndReportsPerRow(t *testing.T) {
	updated := &Item{ID: "a", Reference: "FB-A", Status: "resolved"}
	store := &workflowStub{stubStore: &stubStore{updateItem: updated}}
	h := adminHandler(store, identitykit.RoleOwner)

	if rr := serve(t, h, jsonRequest(t, http.MethodPost, "/api/admin/feedback/bulk", bulkInput{})); rr.Code != http.StatusBadRequest {
		t.Fatalf("empty ids: %d", rr.Code)
	}
	tooMany := make([]string, maxBulkIDs+1)
	for i := range tooMany {
		tooMany[i] = strings.Repeat("x", i+1)
	}
	if rr := serve(t, h, jsonRequest(t, http.MethodPost, "/api/admin/feedback/bulk", bulkInput{IDs: tooMany})); rr.Code != http.StatusBadRequest {
		t.Fatalf("too many ids: %d", rr.Code)
	}
	bad := "nope"
	if rr := serve(t, h, jsonRequest(t, http.MethodPost, "/api/admin/feedback/bulk",
		bulkInput{IDs: []string{"a"}, Patch: Patch{Status: &bad}})); rr.Code != http.StatusBadRequest {
		t.Fatalf("bad status: %d", rr.Code)
	}

	status := "Resolved"
	rr := serve(t, h, jsonRequest(t, http.MethodPost, "/api/admin/feedback/bulk",
		bulkInput{IDs: []string{"a", "A", "b"}, Patch: Patch{Status: &status, Tags: &[]string{"Runner"}}}))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
	var out BulkResult
	if err := json.NewDecoder(rr.Body).Decode(&out); err != nil {
		t.Fatal(err)
	}
	if len(out.Updated) != 2 {
		t.Fatalf("duplicate ids must collapse: updated=%d", len(out.Updated))
	}
	if *store.updated.Status != "resolved" || !reflect.DeepEqual(*store.updated.Tags, []string{"runner"}) {
		t.Fatalf("patch not normalised: %+v", store.updated)
	}
}

func TestBulkRequiresTriage(t *testing.T) {
	h := NewHandler(&workflowStub{stubStore: &stubStore{}}, stubAuth{p: &identitykit.Profile{
		ID: "v", AdminRole: identitykit.RoleAdmin, AdminModules: map[string]string{identitykit.ModuleFeedback: "view"},
	}}, nil)
	rr := serve(t, h, jsonRequest(t, http.MethodPost, "/api/admin/feedback/bulk", bulkInput{IDs: []string{"a"}}))
	if rr.Code != http.StatusForbidden {
		t.Fatalf("view-only operator got %d", rr.Code)
	}
}

func TestMergeTargetMatchUsesOneIndex(t *testing.T) {
	if match, arg := mergeTargetMatch(" 3f2a6c1e-0b7d-4c55-9e1a-2d4b8f0c7a11 "); match != "id = $1" {
		t.Fatalf("uuid matched by %q (%v), want the primary key", match, arg)
	}
	if match, arg := mergeTargetMatch(" fb-bc23xy "); match != "reference = upper($1)" || arg != "fb-bc23xy" {
		t.Fatalf("reference matched by %q (%v), want the unique reference index", match, arg)
	}
}

func TestMergeBadTargetIs400(t *testing.T) {
	store := &workflowStub{stubStore: &stubStore{}, mergeErr: errMergeTarget}
	h := adminHandler(store, identitykit.RoleOwner)
	rr := serve(t, h, jsonRequest(t, http.MethodPost, "/api/admin/feedback/x/merge", map[string]string{"into": "FB-NOPE"}))
	if rr.Code != http.StatusBadRequest {
		t.Fatalf("status=%d", rr.Code)
	}
	rr = serve(t, h, jsonRequest(t, http.MethodPost, "/api/admin/feedback/x/merge", map[string]string{}))
	if rr.Code != http.StatusBadRequest {
		t.Fatalf("missing into: %d", rr.Code)
	}
}

func TestReporterRating(t *testing.T) {
	store := &workflowStub{stubStore: &stubStore{}}
	anon := NewHandler(store, stubAuth{}, nil)
	if rr := serve(t, anon, jsonRequest(t, http.MethodPost, "/api/feedback/f1/rating", map[string]any{"score": 5})); rr.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous: %d", rr.Code)
	}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "p1"}}, nil)
	if rr := serve(t, h, jsonRequest(t, http.MethodPost, "/api/feedback/f1/rating", map[string]any{"score": 6})); rr.Code != http.StatusBadRequest {
		t.Fatalf("score 6: %d", rr.Code)
	}
	if rr := serve(t, h, jsonRequest(t, http.MethodPost, "/api/feedback/f1/rating", map[string]any{"score": 4})); rr.Code != http.StatusNotFound {
		t.Fatalf("not rateable should 404, got %d", rr.Code)
	}
	five := 5
	store.rated = &Item{ID: "f1", Reference: "FB-1", Status: "resolved", CSAT: &five, ClientIP: "1.2.3.4", AdminNote: "secret"}
	rr := serve(t, h, jsonRequest(t, http.MethodPost, "/api/feedback/f1/rating", map[string]any{"score": 5, "comment": " great "}))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d", rr.Code)
	}
	if body := rr.Body.String(); strings.Contains(body, "secret") || strings.Contains(body, "1.2.3.4") {
		t.Fatalf("rating response leaked operator fields: %s", body)
	}
	if !reflect.DeepEqual(store.rateArgs, []any{"f1", "p1", 5, "great"}) {
		t.Fatalf("rate args %v", store.rateArgs)
	}
}

func TestStatusPatchEmailsReporterAndMergedReporters(t *testing.T) {
	pid := "p1"
	item := &Item{
		ID: "a", Reference: "FB-A", Status: "resolved", ProfileID: &pid, ProfileEmail: "a@example.com",
		DuplicateCount: 1,
	}
	dupPID := "p2"
	store := &workflowStub{
		stubStore:  &stubStore{updateItem: item},
		duplicates: []Item{{ID: "b", Reference: "FB-B", Status: "duplicate", ProfileID: &dupPID, ProfileEmail: "b@example.com"}},
	}
	h := adminHandler(store, identitykit.RoleOwner)
	mailer := &statusMailer{}
	WithReplyMailer(mailer)(h)

	status := "resolved"
	rr := serve(t, h, jsonRequest(t, http.MethodPatch, "/api/admin/feedback/a", Patch{Status: &status, NotifyReporter: true}))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d", rr.Code)
	}
	done := make(chan struct{})
	go func() { h.notifications.Wait(); close(done) }()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("notification did not finish")
	}
	want := []string{"a@example.com|FB-A|resolved", "b@example.com|FB-B|resolved"}
	if !reflect.DeepEqual(mailer.sent, want) {
		t.Fatalf("sent %v want %v", mailer.sent, want)
	}

	// Without the flag nobody is mailed; an internal task's staff filer is
	// never mailed, though the customers merged into it still hear.
	mailer.sent = nil
	serve(t, h, jsonRequest(t, http.MethodPatch, "/api/admin/feedback/a", Patch{Status: &status}))
	h.notifications.Wait()
	if len(mailer.sent) != 0 {
		t.Fatalf("unexpected mail %v", mailer.sent)
	}
	item.IsInternal = true
	serve(t, h, jsonRequest(t, http.MethodPatch, "/api/admin/feedback/a", Patch{Status: &status, NotifyReporter: true}))
	h.notifications.Wait()
	if want := []string{"b@example.com|FB-B|resolved"}; !reflect.DeepEqual(mailer.sent, want) {
		t.Fatalf("internal task sent %v want %v", mailer.sent, want)
	}
}

func TestDiffActivityReportsTrackedFieldsOnly(t *testing.T) {
	before := []byte(`{"status":"new","priority":"normal","tags":[],"updated_at":"x","is_internal":false}`)
	after := []byte(`{"status":"resolved","priority":"normal","tags":["runner","copy"],"updated_at":"y","is_internal":true}`)
	got := diffActivity(before, after)
	want := []ActivityChange{
		{Field: "Status", From: "new", To: "resolved"},
		{Field: "Tags", From: "", To: "runner, copy"},
		{Field: "Internal", From: "no", To: "yes"},
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %+v", got)
	}
}

func TestPublicViewHidesTags(t *testing.T) {
	v := Item{Tags: []string{"vip"}, TargetLabel: "Two Sum", DuplicateOfReference: "FB-X"}.publicView()
	if len(v.Tags) != 0 || v.TargetLabel != "Two Sum" || v.DuplicateOfReference != "FB-X" {
		t.Fatalf("public view %+v", v)
	}
}

func TestExportWritesCSV(t *testing.T) {
	store := &workflowStub{stubStore: &stubStore{item: Item{Reference: "FB-1", Message: "=cmd", Tags: []string{"a", "b"}}}}
	h := adminHandler(store, identitykit.RoleOwner)
	rr := serve(t, h, httptest.NewRequest(http.MethodGet, "/api/admin/feedback/export.csv?tag=a", nil))
	if rr.Code != http.StatusOK || !strings.HasPrefix(rr.Header().Get("Content-Type"), "text/csv") {
		t.Fatalf("status=%d ct=%s", rr.Code, rr.Header().Get("Content-Type"))
	}
	body := rr.Body.String()
	if !strings.HasPrefix(body, "reference,created_at") || !strings.Contains(body, "'=cmd") || !strings.Contains(body, "a b") {
		t.Fatalf("csv body %q", body)
	}
	if store.exported.Tag != "a" {
		t.Fatalf("export ignored filter: %+v", store.exported)
	}
}

// auditingWorkflowStub records the best-effort audit rows the handler asks for.
type auditingWorkflowStub struct {
	*workflowStub
	audits []string
}

func (s *auditingWorkflowStub) RecordAdminAudit(_ context.Context, _ *identitykit.Profile, _ audit.RequestMeta, action, recordID, summary string) {
	s.audits = append(s.audits, action+"|"+recordID+"|"+summary)
}

func TestSavedReplyWritesAreAudited(t *testing.T) {
	store := &auditingWorkflowStub{workflowStub: &workflowStub{stubStore: &stubStore{}}}
	h := adminHandler(store, identitykit.RoleOwner)
	reply := map[string]string{"title": "Thanks", "body": "We fixed it."}
	if rr := serve(t, h, jsonRequest(t, http.MethodPost, "/api/admin/feedback/saved-replies", reply)); rr.Code != http.StatusCreated {
		t.Fatalf("create status=%d body=%s", rr.Code, rr.Body.String())
	}
	if rr := serve(t, h, jsonRequest(t, http.MethodPatch, "/api/admin/feedback/saved-replies/r1", reply)); rr.Code != http.StatusOK {
		t.Fatalf("update status=%d body=%s", rr.Code, rr.Body.String())
	}
	if rr := serve(t, h, httptest.NewRequest(http.MethodDelete, "/api/admin/feedback/saved-replies/r1", nil)); rr.Code != http.StatusNoContent {
		t.Fatalf("delete status=%d", rr.Code)
	}
	want := []string{
		"create|r1|Created a saved feedback reply",
		"update|r1|Updated a saved feedback reply",
		"delete|r1|Deleted a saved feedback reply",
	}
	if !reflect.DeepEqual(store.audits, want) {
		t.Fatalf("audits=%v want %v", store.audits, want)
	}
}
