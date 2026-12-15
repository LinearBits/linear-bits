package feedback

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The access grid tells the owner what each level hands over: `view` is "Read
// submitted feedback, including reporter contact details" and `manage` is
// "Triage, respond to, and delete feedback". These tests hold the handlers to
// that text, because a grantee reads it before deciding whether to tick the box.

const grantTicketID = "11111111-1111-4111-8111-111111111111"

// adminWithFeedbackGrant is a granted `admin` whose only tick is Feedback.
func adminWithFeedbackGrant(level string) *identitykit.Profile {
	return &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "ops@linearbits.com",
		AdminRole:    identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleFeedback: level},
	}
}

func TestFeedbackViewGrantReadsTheInbox(t *testing.T) {
	store := &stubStore{item: Item{ID: grantTicketID, Reference: "FB-ABC234"}}
	h := NewHandler(store, stubAuth{p: adminWithFeedbackGrant(identitykit.GrantView)}, &capturingNotifier{})
	for _, path := range []string{
		"/api/admin/feedback",
		"/api/admin/feedback/stats",
		"/api/admin/feedback/assignees",
		"/api/admin/feedback/" + grantTicketID,
	} {
		if rr := serve(t, h, httptest.NewRequest(http.MethodGet, path, nil)); rr.Code != http.StatusOK {
			t.Errorf("GET %s = %d, want 200 for a view grant; body=%s", path, rr.Code, rr.Body.String())
		}
	}
}

func TestFeedbackViewGrantCannotTriage(t *testing.T) {
	store := &stubStore{updateItem: &Item{ID: grantTicketID, Reference: "FB-ABC234", Status: "resolved"}}
	h := NewHandler(store, stubAuth{p: adminWithFeedbackGrant(identitykit.GrantView)}, &capturingNotifier{})

	for _, body := range []string{
		`{"status":"resolved"}`,
		`{"priority":"urgent"}`,
		`{"assigneeProfileId":"22222222-2222-4222-8222-222222222222"}`,
	} {
		req := httptest.NewRequest(http.MethodPatch, "/api/admin/feedback/"+grantTicketID, strings.NewReader(body))
		if rr := serve(t, h, req); rr.Code != http.StatusForbidden {
			t.Errorf("PATCH %s = %d, want 403 for a view grant; body=%s", body, rr.Code, rr.Body.String())
		}
	}
	if store.updated.Status != nil || store.updated.Priority != nil || store.updated.AssigneeID != nil {
		t.Fatalf("a view-only grant changed a ticket: %+v", store.updated)
	}
}

// Replying emails the reporter in the company's name, so it is the sharpest of
// the write actions behind this gate.
func TestFeedbackViewGrantCannotEmailTheReporter(t *testing.T) {
	_, replies, mailer, mux := replyHandler(t, adminWithFeedbackGrant(identitykit.GrantView), ownedItem("ada"))

	rec := postReply(mux, "/api/admin/feedback/ticket-1/reply", `{"body":"we shipped a fix"}`)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("got %d, want 403 for a view grant; body=%s", rec.Code, rec.Body.String())
	}
	if len(replies.added) != 0 || len(mailer.sentTo) != 0 {
		t.Fatalf("a view-only grant wrote %d replies and sent %d emails", len(replies.added), len(mailer.sentTo))
	}
}

func TestFeedbackDeleteMatchesModuleGrant(t *testing.T) {
	actors := []struct {
		name   string
		actor  *identitykit.Profile
		status int
	}{
		{"owner", &identitykit.Profile{AdminRole: identitykit.RoleOwner}, http.StatusNoContent},
		{"admin with feedback:manage", adminWithFeedbackGrant(identitykit.GrantManage), http.StatusNoContent},
		{"admin with feedback:view", adminWithFeedbackGrant(identitykit.GrantView), http.StatusForbidden},
		{"support", &identitykit.Profile{AdminRole: identitykit.RoleSupport}, http.StatusForbidden},
	}
	for _, tc := range actors {
		t.Run(tc.name, func(t *testing.T) {
			store := &stubStore{item: Item{ID: grantTicketID}, deleted: true}
			h := NewHandler(store, stubAuth{p: tc.actor}, &capturingNotifier{})
			req := httptest.NewRequest(http.MethodDelete, "/api/admin/feedback/"+grantTicketID, nil)
			if rr := serve(t, h, req); rr.Code != tc.status {
				t.Errorf("DELETE = %d, want %d; body=%s", rr.Code, tc.status, rr.Body.String())
			}
		})
	}
}

// Closing the gap must not close it on the people who do the triaging: a
// `manage` tick, the legacy support role and the owner all keep working the inbox.
func TestFeedbackManagersAndSupportStillTriageAndReply(t *testing.T) {
	actors := map[string]*identitykit.Profile{
		"admin with feedback:manage": adminWithFeedbackGrant(identitykit.GrantManage),
		"legacy support":             {ID: "33333333-3333-4333-8333-333333333333", AdminRole: identitykit.RoleSupport},
		"owner":                      {ID: "44444444-4444-4444-8444-444444444444", AdminRole: identitykit.RoleOwner},
	}
	for name, actor := range actors {
		t.Run(name, func(t *testing.T) {
			store := &stubStore{updateItem: &Item{ID: grantTicketID, Status: "resolved"}}
			h := NewHandler(store, stubAuth{p: actor}, &capturingNotifier{})
			req := httptest.NewRequest(http.MethodPatch, "/api/admin/feedback/"+grantTicketID,
				strings.NewReader(`{"status":"resolved"}`))
			if rr := serve(t, h, req); rr.Code != http.StatusOK {
				t.Errorf("PATCH = %d, want 200; body=%s", rr.Code, rr.Body.String())
			}

			_, replies, _, mux := replyHandler(t, actor, ownedItem("ada"))
			if rec := postReply(mux, "/api/admin/feedback/ticket-1/reply", `{"body":"fixed"}`); rec.Code != http.StatusCreated {
				t.Errorf("reply = %d, want 201; body=%s", rec.Code, rec.Body.String())
			}
			if len(replies.added) != 1 {
				t.Errorf("stored %d replies, want 1", len(replies.added))
			}
		})
	}
}

// The capture form honours operator fields "for, and only for, a profile that
// could set the same values by hand in the triage console a second later". A
// view grant cannot, so it must not be able to set them at capture time either.
func TestFeedbackViewGrantCaptureFilesAsOrdinaryFeedback(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{p: adminWithFeedbackGrant(identitykit.GrantView)}, &capturingNotifier{})

	rr := serve(t, h, postFeedback(t, operatorTask()))
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 body=%s", rr.Code, rr.Body.String())
	}
	got := store.created
	if got.Status != "" || got.Priority != "" || got.AssigneeID != nil || got.AdminNote != "" || got.Internal {
		t.Fatalf("a view grant filed with triage state: %+v", got)
	}
}
