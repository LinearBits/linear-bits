package feedback

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// --- test doubles ---

type stubStore struct {
	created    normalizedSubmission
	createdBy  *string
	createdUA  string
	createdIP  string
	createErr  error
	item       Item
	updated    Patch
	updateItem *Item
	deleted    bool
	// shotMime / shotData stand in for the product_feedback_screenshots row.
	shotMime string
	shotData []byte
	shotErr  error
	// listed records the filter the inbox handler built from the query string.
	listed ListFilter
}

func (s *stubStore) Create(_ context.Context, in normalizedSubmission, profileID *string, ua, ip string) (Item, error) {
	s.created, s.createdBy, s.createdUA, s.createdIP = in, profileID, ua, ip
	if s.createErr != nil {
		return Item{}, s.createErr
	}
	return Item{
		ID: "11111111-1111-1111-1111-111111111111", Reference: "FB-ABC234",
		Kind: in.Kind, App: in.App, Route: in.Route, Message: in.Message,
		Status: "new", Priority: "normal", CreatedAt: time.Unix(0, 0).UTC(),
		ProfileID: profileID, HasScreenshot: in.screenshot != nil,
		// Echoed so a handler test can assert on what the row became, not just
		// on what was handed to the store.
		IsInternal: in.Internal,
	}, nil
}

func (s *stubStore) Screenshot(context.Context, string) (string, []byte, error) {
	return s.shotMime, s.shotData, s.shotErr
}

func (s *stubStore) ListForProfile(context.Context, string, int) ([]Item, error) {
	return []Item{s.item}, nil
}
func (s *stubStore) List(_ context.Context, f ListFilter) ([]Item, int, error) {
	s.listed = f
	return []Item{s.item}, 1, nil
}
func (s *stubStore) Get(context.Context, string) (*Item, error) { return &s.item, nil }
func (s *stubStore) Update(_ context.Context, _ string, patch Patch, _ string) (*Item, error) {
	s.updated = patch
	return s.updateItem, nil
}
func (s *stubStore) Delete(context.Context, string) (bool, error) { return s.deleted, nil }
func (s *stubStore) Stats(context.Context) (Stats, error)         { return Stats{Total: 3, Open: 2}, nil }

type stubAuth struct{ p *identitykit.Profile }

func (s stubAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if s.p == nil {
		return nil, http.StatusUnauthorized, "missing session"
	}
	return s.p, 0, ""
}

// Notify runs on the handler's background goroutines, so overlapping
// submissions write item concurrently; readers wait on h.notifications first.
type capturingNotifier struct {
	mu   sync.Mutex
	item Item
	err  error
}

func (c *capturingNotifier) Notify(_ context.Context, item Item) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.item = item
	return c.err
}

func serve(t *testing.T, h *Handler, req *http.Request) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)
	return rr
}

func postFeedback(t *testing.T, body any) *http.Request {
	t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/feedback", bytes.NewReader(raw))
	req.Header.Set("User-Agent", "TestAgent/1.0")
	return req
}

// --- public capture ---

func TestSubmitAcceptsAnonymousVisitorAndCapturesPageContext(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{}, &capturingNotifier{})

	rr := serve(t, h, postFeedback(t, SubmitInput{
		Kind:      "bug",
		Severity:  "high",
		Message:   "Running the snippet spins forever on the Two Sum lesson.",
		App:       "pad",
		Route:     "workspace",
		Path:      "/learn/two-sum",
		PageTitle: "Two Sum — Linear Pad",
		Context:   json.RawMessage(`{"viewport":"1440x900","locale":"en-GB"}`),
	}))

	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 body=%s", rr.Code, rr.Body.String())
	}
	var out struct {
		OK        bool   `json:"ok"`
		Reference string `json:"reference"`
	}
	if err := json.NewDecoder(rr.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if !out.OK || out.Reference == "" {
		t.Fatalf("response missing ok/reference: %+v", out)
	}
	if store.createdBy != nil {
		t.Fatalf("anonymous submission recorded profile id %v", *store.createdBy)
	}
	if store.created.Route != "workspace" || store.created.Path != "/learn/two-sum" {
		t.Fatalf("page context lost: route=%q path=%q", store.created.Route, store.created.Path)
	}
	if store.createdUA != "TestAgent/1.0" {
		t.Fatalf("userAgent=%q want the request agent", store.createdUA)
	}
	if string(store.created.context) == "{}" {
		t.Fatal("diagnostics envelope was dropped")
	}
}

func TestSubmitAttributesSignedInReporterAndBackfillsEmail(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "22222222-2222-2222-2222-222222222222", Email: "ada@example.com"}}, &capturingNotifier{})

	rr := serve(t, h, postFeedback(t, SubmitInput{Kind: "idea", Message: "Add a keyboard shortcut for the run button."}))

	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 body=%s", rr.Code, rr.Body.String())
	}
	if store.createdBy == nil || *store.createdBy != "22222222-2222-2222-2222-222222222222" {
		t.Fatalf("profile id not attributed: %v", store.createdBy)
	}
	if store.created.ContactEmail != "ada@example.com" {
		t.Fatalf("contactEmail=%q want the account address", store.created.ContactEmail)
	}
}

func TestSubmitDoesNotAttributeAnonymousGuestProfiles(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "guest", IsAnonymous: true}}, &capturingNotifier{})

	serve(t, h, postFeedback(t, SubmitInput{Kind: "bug", Message: "The lesson panel is blank."}))

	if store.createdBy != nil {
		t.Fatalf("guest profile attributed as a reporter: %v", *store.createdBy)
	}
}

func TestSubmitRejectsInvalidPayloadWithAReadableMessage(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{}, &capturingNotifier{})
	rr := serve(t, h, postFeedback(t, SubmitInput{Kind: "not-a-kind", Message: "hm"}))
	if rr.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400", rr.Code)
	}
	var out struct {
		Error string `json:"error"`
	}
	_ = json.NewDecoder(rr.Body).Decode(&out)
	if out.Error == "" {
		t.Fatal("400 response carried no message for the reporter")
	}
}

func TestSubmitAnswersAnOversizedBodyWith413(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{}, &capturingNotifier{})
	req := postFeedback(t, SubmitInput{Kind: "bug", Message: strings.Repeat("x", 4<<10)})
	rr := httptest.NewRecorder()
	// The transport layer wraps every body in the route's MaxBytesReader.
	req.Body = http.MaxBytesReader(rr, req.Body, 1<<10)
	mux := http.NewServeMux()
	h.Register(mux)
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status=%d want 413 body=%s", rr.Code, rr.Body.String())
	}
	var out struct {
		Error string `json:"error"`
	}
	_ = json.NewDecoder(rr.Body).Decode(&out)
	if !strings.Contains(out.Error, "screenshot") {
		t.Fatalf("error=%q want copy that tells the reporter what to drop", out.Error)
	}
	if store.created.Message != "" {
		t.Fatal("an oversized report was stored")
	}
}

func TestSubmitAllowsEmptyMessage(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{}, &capturingNotifier{})
	rr := serve(t, h, postFeedback(t, SubmitInput{Kind: "bug", Route: "workspace", PageTitle: "Two Sum"}))
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 for an empty message", rr.Code)
	}
	if store.created.Message != "" {
		t.Fatalf("message=%q want empty", store.created.Message)
	}
}

func TestSubmitRejectsEmptyRefundRequest(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{}, &capturingNotifier{})
	rr := serve(t, h, postFeedback(t, SubmitInput{Kind: "refund", Route: "help", PageTitle: "Help"}))
	if rr.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400", rr.Code)
	}
	if !strings.Contains(rr.Body.String(), "refund request needs a charge date") {
		t.Fatalf("unexpected response: %s", rr.Body.String())
	}
}

func TestSubmitAcceptsRefundSubjectWithoutMessage(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{}, &capturingNotifier{})
	rr := serve(t, h, postFeedback(t, SubmitInput{
		Kind: "refund", Subject: "October 12 charge for $79", Route: "help",
	}))
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201", rr.Code)
	}
	if store.created.Subject != "October 12 charge for $79" {
		t.Fatalf("subject=%q", store.created.Subject)
	}
}

func TestSubmitSucceedsWhenNotificationDeliveryFails(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{}, &capturingNotifier{err: errors.New("smtp down")})
	rr := serve(t, h, postFeedback(t, SubmitInput{Kind: "bug", Message: "Editor loses my cursor on save."}))
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 — a mail outage must not fail a durable report", rr.Code)
	}
}

func TestSubmitFailsWhenPersistenceFails(t *testing.T) {
	h := NewHandler(&stubStore{createErr: errors.New("db down")}, stubAuth{}, &capturingNotifier{})
	rr := serve(t, h, postFeedback(t, SubmitInput{Kind: "bug", Message: "Editor loses my cursor on save."}))
	if rr.Code != http.StatusInternalServerError {
		t.Fatalf("status=%d want 500", rr.Code)
	}
}

func TestListMineRequiresASession(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{}, &capturingNotifier{})
	rr := serve(t, h, httptest.NewRequest(http.MethodGet, "/api/feedback/mine", nil))
	if rr.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d want 401", rr.Code)
	}
}

func TestListMineHidesOperatorOnlyFields(t *testing.T) {
	store := &stubStore{item: Item{
		ID: "1", Reference: "FB-ABC234", Message: "Broken", Status: "triaged",
		ClientIP: "203.0.113.9", AdminNote: "internal only", ContactEmail: "ada@example.com",
		UserAgent: "TestAgent/1.0",
	}}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "u1"}}, &capturingNotifier{})

	rr := serve(t, h, httptest.NewRequest(http.MethodGet, "/api/feedback/mine", nil))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200", rr.Code)
	}
	body := rr.Body.String()
	for _, leaked := range []string{"203.0.113.9", "internal only", "TestAgent/1.0"} {
		if bytes.Contains([]byte(body), []byte(leaked)) {
			t.Fatalf("reporter-facing response leaked %q: %s", leaked, body)
		}
	}
}

// --- admin triage ---

func adminHandler(store Store, role string) *Handler {
	return NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "33333333-3333-3333-3333-333333333333", AdminRole: role}}, &capturingNotifier{})
}

func TestAdminRoutesRejectNonAdmins(t *testing.T) {
	h := adminHandler(&stubStore{}, "editor")
	for _, path := range []string{"/api/admin/feedback", "/api/admin/feedback/stats"} {
		rr := serve(t, h, httptest.NewRequest(http.MethodGet, path, nil))
		if rr.Code != http.StatusForbidden {
			t.Fatalf("%s status=%d want 403", path, rr.Code)
		}
	}
}

func TestAdminListReturnsRowsAndTotalHeader(t *testing.T) {
	h := adminHandler(&stubStore{item: Item{ID: "1", Reference: "FB-ABC234"}}, "support")
	rr := serve(t, h, httptest.NewRequest(http.MethodGet, "/api/admin/feedback?status=new&unresolved=true", nil))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rr.Code, rr.Body.String())
	}
	if got := rr.Header().Get("X-Total-Count"); got != "1" {
		t.Fatalf("X-Total-Count=%q want 1", got)
	}
}

func TestAdminPatchValidatesEnums(t *testing.T) {
	h := adminHandler(&stubStore{}, "owner")
	req := httptest.NewRequest(http.MethodPatch, "/api/admin/feedback/abc",
		bytes.NewReader([]byte(`{"status":"exploded"}`)))
	rr := serve(t, h, req)
	if rr.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400", rr.Code)
	}
}

func TestAdminPatchNormalizesAndForwardsTheStatus(t *testing.T) {
	store := &stubStore{updateItem: &Item{ID: "1", Status: "resolved"}}
	h := adminHandler(store, "owner")
	req := httptest.NewRequest(http.MethodPatch, "/api/admin/feedback/abc",
		bytes.NewReader([]byte(`{"status":" Resolved ","priority":"HIGH"}`)))
	rr := serve(t, h, req)
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rr.Code, rr.Body.String())
	}
	if store.updated.Status == nil || *store.updated.Status != "resolved" {
		t.Fatalf("status not normalized: %v", store.updated.Status)
	}
	if store.updated.Priority == nil || *store.updated.Priority != "high" {
		t.Fatalf("priority not normalized: %v", store.updated.Priority)
	}
}

func TestAdminDeleteIsFullAdminOnly(t *testing.T) {
	h := adminHandler(&stubStore{deleted: true}, "support")
	rr := serve(t, h, httptest.NewRequest(http.MethodDelete, "/api/admin/feedback/abc", nil))
	if rr.Code != http.StatusForbidden {
		t.Fatalf("status=%d want 403 for a support role", rr.Code)
	}

	h = adminHandler(&stubStore{deleted: true}, "owner")
	rr = serve(t, h, httptest.NewRequest(http.MethodDelete, "/api/admin/feedback/abc", nil))
	if rr.Code != http.StatusNoContent {
		t.Fatalf("status=%d want 204 for a full admin", rr.Code)
	}
}

func TestFilterValueIgnoresUnknownValues(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/api/admin/feedback?status=nonsense&kind=BUG", nil)
	if got := filterValue(req, "status", statuses); got != "" {
		t.Fatalf("status filter=%q want empty for an unknown value", got)
	}
	if got := filterValue(req, "kind", kinds); got != "bug" {
		t.Fatalf("kind filter=%q want lowercased bug", got)
	}
}

type gatedNotifier struct{ release chan struct{} }

func (n gatedNotifier) Notify(context.Context, Item) error {
	<-n.release
	return nil
}

// Shutdown waits on WaitNotifications so an operator mail in flight is not cut
// off when the process exits.
func TestWaitNotificationsBlocksUntilInFlightNotifyReturns(t *testing.T) {
	notifier := gatedNotifier{release: make(chan struct{})}
	h := NewHandler(&stubStore{}, nil, notifier)
	h.notifyInBackground(context.Background(), Item{Reference: "FB-1"}, "notify failed")

	done := make(chan struct{})
	go func() { h.WaitNotifications(); close(done) }()
	select {
	case <-done:
		t.Fatal("WaitNotifications returned while a notification was still in flight")
	case <-time.After(50 * time.Millisecond):
	}
	close(notifier.release)
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("WaitNotifications did not return after the notification finished")
	}

	var nilHandler *Handler
	nilHandler.WaitNotifications()
}
