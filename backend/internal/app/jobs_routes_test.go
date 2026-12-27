//go:build jobs_embedded && !no_jobs

package app

import (
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/admin/clienterror"
	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
	"github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio"
	"github.com/LinearBits/linear-bits/internal/domains/career/resume"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
)

// jobsMux registers every Learn route and the whole Jobs surface on one mux.
// ServeMux panics when two patterns conflict, so building it is the conflict
// check; the optional handlers are present so their routes take part too.
func jobsMux(t *testing.T) *http.ServeMux {
	t.Helper()
	mux := http.NewServeMux()
	(&Service{
		clientError:     clienterror.NewHandler(nil, nil),
		reminders:       reminders.NewReminderHandler(nil, nil),
		engagementEmail: &reminders.EngagementEmailHandler{},
		dripUnsubscribe: &reminders.DripUnsubscribeHandler{},
		collab:          &collab.Handler{},
		platform:        &admin.Handler{},
		engagement:      &engagement.Handler{},
		youtubeStudio:   &youtubestudio.Handler{},
		resume:          &resume.Handler{},
		jobs:            newInventoryJobsBridge(),
	}).Register(mux)
	return mux
}

func TestJobsRoutesMountBesideLearnWithoutConflict(t *testing.T) {
	mux := jobsMux(t)
	for _, tc := range []struct{ method, path string }{
		{http.MethodPost, "/api/jobs/applications/manual"},
		{http.MethodGet, "/api/jobs/private-workspace/access"},
		{http.MethodGet, "/api/jobs/private-workspace"},
		{http.MethodGet, "/api/jobs/private-workspace/follow-ups"},
		{http.MethodPost, "/api/jobs/private-workspace/follow-ups"},
		{http.MethodGet, "/api/jobs/private-workspace/reminders"},
		{http.MethodGet, "/api/jobs/private-workspace/files/123456789abcdef0123456789abcdef0"},
		{http.MethodPost, "/api/jobs/private-workspace/tracker/123456789abcdef0123456789abcdef0/seal"},
		{http.MethodPost, "/api/jobs/private-workspace/tracker/123456789abcdef0123456789abcdef0/open"},
		{http.MethodPut, "/api/jobs/apply-preferences"},
		{http.MethodPost, "/api/jobs/11111111-1111-4111-8111-111111111111/apply"},
		{http.MethodGet, "/api/jobs/credits"},
		{http.MethodGet, "/api/jobs/postings/11111111-1111-4111-8111-111111111111"},
		{http.MethodGet, "/api/jobs/notifications/preferences"},
		{http.MethodPut, "/api/jobs/notifications/preferences"},
		{http.MethodGet, "/api/jobs/notifications/stream"},
		{http.MethodGet, "/api/resumes"},
		{http.MethodGet, "/api/resumes/11111111-1111-4111-8111-111111111111/export"},
		{http.MethodGet, "/api/employer/organizations"},
		{http.MethodGet, "/api/employer/notifications/stream"},
		{http.MethodPost, "/api/extension/v1/tokens"},
		{http.MethodGet, "/api/extension/v1/bootstrap"},
		{http.MethodPost, "/api/mail/inbound/webhook"},
	} {
		if got := mountedPattern(t, mux, tc.method, tc.path); got == "" {
			t.Errorf("%s %s is not mounted", tc.method, tc.path)
		}
	}
}

// Pad keeps serving the namespaces the standalone service also answered, and
// the standalone's service-token and SPA-compat routes are not ported.
func TestJobsDoesNotTakeOverPadNamespaces(t *testing.T) {
	mux := jobsMux(t)
	for _, tc := range []struct{ method, path, want string }{
		{http.MethodGet, "/api/profiles/me/export", "GET /api/profiles/me/export"},
		{http.MethodPost, "/api/profiles/me/delete", "POST /api/profiles/me/delete"},
		{http.MethodGet, "/api/billing/credits/packs", "GET /api/billing/credits/packs"},
		{http.MethodGet, "/api/jobs/admin/kpis", "GET /api/jobs/admin/kpis"},
		{http.MethodGet, "/api/resume/formats", "GET /api/resume/formats"},
	} {
		if got := mountedPattern(t, mux, tc.method, tc.path); got != tc.want {
			t.Errorf("%s %s routes to %q, want Pad's %q", tc.method, tc.path, got, tc.want)
		}
	}
	for _, tc := range []struct{ method, path string }{
		{http.MethodPost, "/api/jobs/admin/poll"},
		{http.MethodGet, "/api/jobs/jobs"},
		{http.MethodGet, "/api/jobs/jobs/11111111-1111-4111-8111-111111111111"},
		{http.MethodPost, "/api/service/admin/poll"},
		{http.MethodPost, "/api/service/privacy/erase"},
		{http.MethodGet, "/api/notifications/preferences"},
		{http.MethodGet, "/api/notifications/stream"},
		{http.MethodGet, "/api/learning/job-gap"},
		{http.MethodPost, "/api/admin/jobs/poll"},
	} {
		if got := mountedPattern(t, mux, tc.method, tc.path); got != "" {
			t.Errorf("%s %s is mounted as %q; it belongs to the retired standalone service", tc.method, tc.path, got)
		}
	}
}
