package feedback

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const (
	operatorID = "33333333-3333-4333-8333-333333333333"
	visitorID  = "44444444-4444-4444-8444-444444444444"
)

func operatorProfile() *identitykit.Profile {
	return &identitykit.Profile{
		ID:        operatorID,
		Email:     "ops@linearbits.com",
		AdminRole: identitykit.RoleOwner,
	}
}

// A full "Report a task": every operator-only field set at once.
func operatorTask() SubmitInput {
	return SubmitInput{
		Kind:       "bug",
		Severity:   "high",
		Subject:    "Access grid drops the last grant",
		Message:    "Unticking the last module leaves the row unsaved.",
		App:        "admin",
		Route:      "access",
		Priority:   "urgent",
		Status:     "in_progress",
		AssignToMe: true,
		AdminNote:  "Reproduced on staging with a fresh admin row.",
		Internal:   true,
	}
}

func TestSubmitHonoursTriageStateFromAnOperator(t *testing.T) {
	store := &stubStore{}
	notifier := &capturingNotifier{}
	h := NewHandler(store, stubAuth{p: operatorProfile()}, notifier)

	rr := serve(t, h, postFeedback(t, operatorTask()))
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 body=%s", rr.Code, rr.Body.String())
	}

	got := store.created
	if got.Priority != "urgent" {
		t.Errorf("priority=%q want urgent", got.Priority)
	}
	if got.Status != "in_progress" {
		t.Errorf("status=%q want in_progress", got.Status)
	}
	if got.AssigneeID == nil || *got.AssigneeID != operatorID {
		t.Errorf("assignee=%v want the filing operator", got.AssigneeID)
	}
	if got.AdminNote != "Reproduced on staging with a fresh admin row." {
		t.Errorf("adminNote=%q was not carried", got.AdminNote)
	}
	if !got.Internal {
		t.Error("internal flag was dropped for an operator submission")
	}
}

// The whole point of the server-side gate: the same body from someone who
// cannot manage feedback must file as ordinary, unassigned, untriaged feedback.
func TestSubmitIgnoresTriageStateFromANonOperator(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: visitorID, Email: "learner@example.com"}}, &capturingNotifier{})

	rr := serve(t, h, postFeedback(t, operatorTask()))
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 body=%s", rr.Code, rr.Body.String())
	}

	got := store.created
	if got.Priority != "" {
		t.Errorf("priority=%q — a learner named their own queue position", got.Priority)
	}
	if got.Status != "" {
		t.Errorf("status=%q — a learner filed at a status of their choosing", got.Status)
	}
	if got.AssigneeID != nil {
		t.Errorf("assignee=%v — a learner assigned a ticket", *got.AssigneeID)
	}
	if got.AdminNote != "" {
		t.Errorf("adminNote=%q — a learner wrote into the operator-only field", got.AdminNote)
	}
	if got.Internal {
		t.Error("a learner marked their own report internal")
	}
	// The embedded, untrusted copy must be blanked too, so no later reader can
	// reach one level deeper and find the value the gate rejected.
	if got.SubmitInput.Priority != "" || got.SubmitInput.Status != "" ||
		got.SubmitInput.AdminNote != "" || got.SubmitInput.Internal {
		t.Errorf("untrusted operator fields survived on the embedded input: %+v", got.SubmitInput)
	}
}

func TestSubmitIgnoresTriageStateFromAnAnonymousVisitor(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{}, &capturingNotifier{})

	rr := serve(t, h, postFeedback(t, operatorTask()))
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 body=%s", rr.Code, rr.Body.String())
	}
	if store.created.Internal || store.created.Priority != "" || store.created.AssigneeID != nil {
		t.Fatalf("anonymous submission carried triage state: %+v", store.created)
	}
}

// An operator using a form we wrote for them gets told when a value is wrong,
// rather than having it silently dropped the way an untrusted body is.
func TestSubmitRejectsAnInvalidOperatorField(t *testing.T) {
	for name, in := range map[string]SubmitInput{
		"priority": {Kind: "bug", Message: "x", Priority: "immediately"},
		// Closed statuses are excluded from the capture set: they carry a
		// resolved_at that only the update path derives.
		"closed status":  {Kind: "bug", Message: "x", Status: "resolved"},
		"unknown status": {Kind: "bug", Message: "x", Status: "pondering"},
	} {
		t.Run(name, func(t *testing.T) {
			store := &stubStore{}
			h := NewHandler(store, stubAuth{p: operatorProfile()}, &capturingNotifier{})
			rr := serve(t, h, postFeedback(t, in))
			if rr.Code != http.StatusBadRequest {
				t.Fatalf("status=%d want 400 body=%s", rr.Code, rr.Body.String())
			}
		})
	}
}

// An operator who leaves the priority alone is still placed by entitlement,
// exactly like any other signed-in reporter.
func TestSubmitFallsBackToEntitlementPriorityWhenTheOperatorNamesNone(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{p: operatorProfile()}, &capturingNotifier{},
		WithSupportTierResolver(&stubTierResolver{priority: true}),
	)

	rr := serve(t, h, postFeedback(t, SubmitInput{Kind: "idea", Message: "Ship dark mode for the console.", Internal: true}))
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 body=%s", rr.Code, rr.Body.String())
	}
	if store.created.Priority != prioritySupportPriority {
		t.Fatalf("priority=%q want the entitlement default", store.created.Priority)
	}
}

// The contact alias exists to say "a customer is waiting". A chore an operator
// filed into the queue they are already reading is not that.
func TestSubmitDoesNotEmailTheTeamAboutItsOwnTask(t *testing.T) {
	store := &stubStore{}
	notifier := &capturingNotifier{}
	h := NewHandler(store, stubAuth{p: operatorProfile()}, notifier)

	if rr := serve(t, h, postFeedback(t, operatorTask())); rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 body=%s", rr.Code, rr.Body.String())
	}
	h.notifications.Wait()
	if notifier.item.Reference != "" {
		t.Fatalf("internal task notified the contact address: %+v", notifier.item)
	}

	// The same operator filing customer-facing feedback still notifies.
	notifier.item = Item{}
	customer := operatorTask()
	customer.Internal = false
	if rr := serve(t, h, postFeedback(t, customer)); rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201", rr.Code)
	}
	h.notifications.Wait()
	if notifier.item.Reference == "" {
		t.Fatal("a non-internal report from an operator was not notified")
	}
}

// --- assignee roster ---

type rosterStore struct {
	stubStore
	rows []Assignee
	err  error
}

func (r *rosterStore) Assignees(context.Context) ([]Assignee, error) { return r.rows, r.err }

func TestAssigneeRosterIsServedToAnyFeedbackOperator(t *testing.T) {
	store := &rosterStore{rows: []Assignee{{ID: operatorID, Name: "Ops", Email: "ops@linearbits.com", Role: "owner"}}}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: operatorID, AdminRole: identitykit.RoleSupport}}, &capturingNotifier{})

	rr := serve(t, h, httptest.NewRequest(http.MethodGet, "/api/admin/feedback/assignees", nil))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rr.Code, rr.Body.String())
	}
	var out struct {
		Rows []Assignee `json:"rows"`
	}
	if err := json.NewDecoder(rr.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(out.Rows) != 1 || out.Rows[0].ID != operatorID {
		t.Fatalf("roster=%+v want the one operator", out.Rows)
	}
}

func TestAssigneeRosterRefusesANonOperator(t *testing.T) {
	store := &rosterStore{}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: visitorID}}, &capturingNotifier{})

	rr := serve(t, h, httptest.NewRequest(http.MethodGet, "/api/admin/feedback/assignees", nil))
	if rr.Code != http.StatusForbidden {
		t.Fatalf("status=%d want 403", rr.Code)
	}
}

// The literal route must win over /api/admin/feedback/{id}, or the picker would
// fetch a report whose id is the word "assignees".
func TestAssigneeRouteIsNotSwallowedByTheIdPattern(t *testing.T) {
	store := &rosterStore{rows: []Assignee{}}
	h := NewHandler(store, stubAuth{p: operatorProfile()}, &capturingNotifier{})

	rr := serve(t, h, httptest.NewRequest(http.MethodGet, "/api/admin/feedback/assignees", nil))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200", rr.Code)
	}
	if body := rr.Body.String(); !json.Valid([]byte(body)) || body == "" {
		t.Fatalf("body=%q", body)
	}
	var out struct {
		Rows []Assignee `json:"rows"`
	}
	if err := json.Unmarshal(rr.Body.Bytes(), &out); err != nil || out.Rows == nil {
		t.Fatalf("assignees route returned a report-shaped body: %s", rr.Body.String())
	}
}

// A Store double without the optional roster capability answers "nobody to
// pick" rather than failing the panel that asked.
func TestAssigneeRosterDegradesWhenTheStoreHasNoRoster(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{p: operatorProfile()}, &capturingNotifier{})

	rr := serve(t, h, httptest.NewRequest(http.MethodGet, "/api/admin/feedback/assignees", nil))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rr.Code, rr.Body.String())
	}
}

// --- re-classification ---

func TestAdminPatchAcceptsReclassificationAndRejectsNonsense(t *testing.T) {
	bug := "bug"
	store := &stubStore{updateItem: &Item{ID: "1", Kind: "bug"}}
	h := NewHandler(store, stubAuth{p: operatorProfile()}, &capturingNotifier{})

	rr := serve(t, h, patchFeedback(t, `{"kind":"bug","severity":"critical","isInternal":true}`))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rr.Code, rr.Body.String())
	}
	if store.updated.Kind == nil || *store.updated.Kind != bug {
		t.Errorf("kind patch lost: %+v", store.updated.Kind)
	}
	if store.updated.Severity == nil || *store.updated.Severity != "critical" {
		t.Errorf("severity patch lost: %+v", store.updated.Severity)
	}
	if store.updated.Internal == nil || !*store.updated.Internal {
		t.Errorf("internal patch lost: %+v", store.updated.Internal)
	}

	if rr := serve(t, h, patchFeedback(t, `{"kind":"chore"}`)); rr.Code != http.StatusBadRequest {
		t.Fatalf("unknown kind status=%d want 400", rr.Code)
	}
	if rr := serve(t, h, patchFeedback(t, `{"severity":"apocalyptic"}`)); rr.Code != http.StatusBadRequest {
		t.Fatalf("unknown severity status=%d want 400", rr.Code)
	}
}

func patchFeedback(t *testing.T, body string) *http.Request {
	t.Helper()
	return httptest.NewRequest(http.MethodPatch,
		"/api/admin/feedback/55555555-5555-4555-8555-555555555555",
		strings.NewReader(body))
}

func TestAdminPatchRejectsAnAssigneeOutsideTheRoster(t *testing.T) {
	store := &rosterStore{
		stubStore: stubStore{updateItem: &Item{ID: "1"}},
		rows:      []Assignee{{ID: operatorID, Role: "owner"}},
	}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: operatorID, AdminRole: identitykit.RoleOwner}}, &capturingNotifier{})
	for _, assignee := range []string{"not-a-uuid", "22222222-2222-2222-2222-222222222222"} {
		body := `{"assigneeProfileId":"` + assignee + `"}`
		rr := serve(t, h, httptest.NewRequest(http.MethodPatch, "/api/admin/feedback/abc", strings.NewReader(body)))
		if rr.Code != http.StatusBadRequest {
			t.Fatalf("assignee %q: status=%d want 400", assignee, rr.Code)
		}
	}
	for _, assignee := range []string{operatorID, ""} {
		body := `{"assigneeProfileId":"` + assignee + `"}`
		rr := serve(t, h, httptest.NewRequest(http.MethodPatch, "/api/admin/feedback/abc", strings.NewReader(body)))
		if rr.Code != http.StatusOK {
			t.Fatalf("assignee %q: status=%d want 200 body=%s", assignee, rr.Code, rr.Body.String())
		}
	}
}

func TestAssigneeCheckSaysWhenTheRosterCouldNotBeRead(t *testing.T) {
	h := NewHandler(&rosterStore{err: errors.New("db timeout")}, stubAuth{p: operatorProfile()}, &capturingNotifier{})
	assignee := operatorID
	msg := h.validatePatch(t.Context(), &Patch{AssigneeID: &assignee})
	if !strings.Contains(msg, "could not be loaded") {
		t.Fatalf("message = %q, want the failed roster read", msg)
	}
}
