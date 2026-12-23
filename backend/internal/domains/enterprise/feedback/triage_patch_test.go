package feedback

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Re-saving a resolved ticket with Notify ticked must not mail the reporter
// again; only an actual status transition does.
func TestStatusMailOnlyOnTransition(t *testing.T) {
	pid := "p1"
	item := &Item{ID: "a", Reference: "FB-A", Status: "resolved", PreviousStatus: "resolved", ProfileID: &pid, ProfileEmail: "a@example.com"}
	h := adminHandler(&workflowStub{stubStore: &stubStore{updateItem: item}}, identitykit.RoleOwner)
	mailer := &statusMailer{}
	WithReplyMailer(mailer)(h)
	status := "resolved"

	serve(t, h, jsonRequest(t, http.MethodPatch, "/api/admin/feedback/a", Patch{Status: &status, NotifyReporter: true}))
	serve(t, h, jsonRequest(t, http.MethodPost, "/api/admin/feedback/bulk",
		bulkInput{IDs: []string{"a"}, Patch: Patch{Status: &status, NotifyReporter: true}}))
	h.notifications.Wait()
	if len(mailer.sent) != 0 {
		t.Fatalf("unchanged status mailed the reporter: %v", mailer.sent)
	}

	item.PreviousStatus = "in_progress"
	serve(t, h, jsonRequest(t, http.MethodPatch, "/api/admin/feedback/a", Patch{Status: &status, NotifyReporter: true}))
	h.notifications.Wait()
	if len(mailer.sent) != 1 {
		t.Fatalf("transition sent %v, want one mail", mailer.sent)
	}
}

// "duplicate" without a parent strands the reporter; only merge sets it.
func TestPatchRefusesDuplicateWithoutMerge(t *testing.T) {
	store := &stubStore{updateItem: &Item{ID: "a"}}
	h := adminHandler(store, identitykit.RoleOwner)
	status := "Duplicate"
	if rr := serve(t, h, jsonRequest(t, http.MethodPatch, "/api/admin/feedback/a", Patch{Status: &status})); rr.Code != http.StatusBadRequest {
		t.Fatalf("single status=%d body=%s", rr.Code, rr.Body.String())
	}
	if rr := serve(t, h, jsonRequest(t, http.MethodPost, "/api/admin/feedback/bulk",
		bulkInput{IDs: []string{"a"}, Patch: Patch{Status: &status}})); rr.Code != http.StatusBadRequest {
		t.Fatalf("bulk status=%d body=%s", rr.Code, rr.Body.String())
	}
	if store.updated.Status != nil {
		t.Fatalf("duplicate status reached the store: %v", *store.updated.Status)
	}
}

type staleStore struct{ *stubStore }

func (s *staleStore) UpdateWithAdminAudit(context.Context, string, Patch, *identitykit.Profile, audit.RequestMeta) (*Item, error) {
	return nil, errFeedbackStale
}

func TestPatchReportsStaleRevisionAsConflict(t *testing.T) {
	h := adminHandler(&staleStore{&stubStore{}}, identitykit.RoleOwner)
	at := time.Date(2026, 11, 2, 10, 0, 0, 0, time.UTC)
	tags := []string{"billing"}
	rr := serve(t, h, jsonRequest(t, http.MethodPatch, "/api/admin/feedback/a", Patch{Tags: &tags, ExpectedUpdatedAt: &at}))
	if rr.Code != http.StatusConflict {
		t.Fatalf("stale status=%d body=%s", rr.Code, rr.Body.String())
	}
}

// An operator west of UTC filtering "today" means their day, not UTC's.
func TestListFilterDayBoundsFollowOperatorZone(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet, "/api/admin/feedback?since=2026-11-02&until=2026-11-02&tz=America/Los_Angeles", nil)
	f := listFilterFromRequest(r, &identitykit.Profile{ID: "me"})
	if f.Since == nil || f.Until == nil {
		t.Fatalf("filter %+v", f)
	}
	if got := f.Since.UTC().Format(time.RFC3339); got != "2026-11-02T08:00:00Z" {
		t.Fatalf("since=%s", got)
	}
	if got := f.Until.UTC().Format(time.RFC3339); got != "2026-11-03T08:00:00Z" {
		t.Fatalf("until=%s", got)
	}
	bad := listFilterFromRequest(httptest.NewRequest(http.MethodGet, "/x?since=2026-11-02&tz=../../etc/passwd", nil), nil)
	if bad.Since == nil || bad.Since.UTC().Format(time.RFC3339) != "2026-11-02T00:00:00Z" {
		t.Fatalf("unknown tz must fall back to UTC: %v", bad.Since)
	}
}

// inFlightMailer records how many status mails were being sent at once.
type inFlightMailer struct {
	statusMailer
	now, peak atomic.Int32
}

func (m *inFlightMailer) SendFeedbackStatus(ctx context.Context, to string, msg StatusMail) error {
	if n := m.now.Add(1); n > m.peak.Load() {
		m.peak.Store(n)
	}
	time.Sleep(5 * time.Millisecond)
	m.now.Add(-1)
	return m.statusMailer.SendFeedbackStatus(ctx, to, msg)
}

func TestBulkStatusMailGoesOutOneAtATime(t *testing.T) {
	pid := "p1"
	item := &Item{ID: "a", Reference: "FB-A", Status: "resolved", PreviousStatus: "new", ProfileID: &pid, ProfileEmail: "a@example.com"}
	h := adminHandler(&workflowStub{stubStore: &stubStore{updateItem: item}}, identitykit.RoleOwner)
	mailer := &inFlightMailer{}
	WithReplyMailer(mailer)(h)
	status := "resolved"
	ids := []string{"a", "b", "c", "d", "e", "f"}
	serve(t, h, jsonRequest(t, http.MethodPost, "/api/admin/feedback/bulk",
		bulkInput{IDs: ids, Patch: Patch{Status: &status, NotifyReporter: true}}))
	h.notifications.Wait()
	if len(mailer.sent) != len(ids) {
		t.Fatalf("sent %v, want one mail per row", mailer.sent)
	}
	if peak := mailer.peak.Load(); peak != 1 {
		t.Fatalf("%d status mails in flight at once, want 1", peak)
	}
}

// Customer reports merged into an internal task were told they would hear when
// it is resolved, but the closed task was dropped before its duplicates were read.
func TestClosingAnInternalTaskMailsItsMergedReporters(t *testing.T) {
	staff := "staff"
	task := &Item{ID: "t", Reference: "FB-T", Status: "resolved", PreviousStatus: "in_progress",
		IsInternal: true, DuplicateCount: 2, ProfileID: &staff, ProfileEmail: "staff@linearbits.com"}
	a, b := "a", "b"
	store := &workflowStub{stubStore: &stubStore{updateItem: task}, duplicates: []Item{
		{ID: "a", Reference: "FB-A", Status: "duplicate", ProfileID: &a, ProfileEmail: "a@example.com"},
		{ID: "b", Reference: "FB-B", Status: "duplicate", ProfileID: &b, ProfileEmail: "b@example.com"},
	}}
	h := adminHandler(store, identitykit.RoleOwner)
	mailer := &statusMailer{}
	WithReplyMailer(mailer)(h)
	status := "resolved"
	serve(t, h, jsonRequest(t, http.MethodPatch, "/api/admin/feedback/t", Patch{Status: &status, NotifyReporter: true}))
	h.notifications.Wait()
	want := []string{"a@example.com|FB-A|resolved", "b@example.com|FB-B|resolved"}
	if len(mailer.sent) != len(want) || mailer.sent[0] != want[0] || mailer.sent[1] != want[1] {
		t.Fatalf("sent %v, want %v (and nothing to the staff filer)", mailer.sent, want)
	}

	mailer.sent = nil
	task.DuplicateCount = 0
	task.PreviousStatus = "in_progress"
	serve(t, h, jsonRequest(t, http.MethodPatch, "/api/admin/feedback/t", Patch{Status: &status, NotifyReporter: true}))
	h.notifications.Wait()
	if len(mailer.sent) != 0 {
		t.Fatalf("an internal task without merged reports mailed %v", mailer.sent)
	}
}
