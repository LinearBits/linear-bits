package calendly

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type schedulingAdminAuth struct{ role string }

func (a schedulingAdminAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: "actor-1", AdminRole: a.role}, 0, ""
}

type schedulingAdminStore struct {
	Store
	bookingFilter     AdminBookingFilter
	bookingCalls      int
	cancelCalls       int
	cancelReason      string
	availabilityCalls int
	overrideCalls     int
	setStatus         string
}

func (s *schedulingAdminStore) ListAdminBookings(_ context.Context, filter AdminBookingFilter) ([]AdminBooking, int, error) {
	s.bookingCalls++
	s.bookingFilter = filter
	return []AdminBooking{{ID: "booking-1", Status: "confirmed"}}, 1, nil
}

func (s *schedulingAdminStore) GetAdminBooking(context.Context, string) (*AdminBooking, error) {
	return &AdminBooking{ID: "booking-1", EventTypeID: "event-1", OwnerProfileID: "owner-1", Status: "confirmed"}, nil
}

func (s *schedulingAdminStore) GetEventTypeByID(context.Context, string) (*EventType, error) {
	return &EventType{ID: "event-1", OwnerProfileID: "owner-1"}, nil
}

func (s *schedulingAdminStore) ListAdminEventTypes(context.Context, AdminEventTypeFilter) ([]AdminEventType, int, error) {
	return []AdminEventType{}, 0, nil
}

func (s *schedulingAdminStore) AdminCreateEventType(context.Context, *identitykit.Profile, audit.RequestMeta, string, EventTypeInput, *bool, *string, string) (*AdminEventType, error) {
	return &AdminEventType{}, nil
}

func (s *schedulingAdminStore) AdminUpdateEventType(context.Context, *identitykit.Profile, audit.RequestMeta, string, EventTypePatch, string) (*AdminEventType, error) {
	return &AdminEventType{}, nil
}

func (s *schedulingAdminStore) GetAdminAvailability(context.Context, string) (*Availability, error) {
	return &Availability{}, nil
}

func (s *schedulingAdminStore) AdminReplaceRules(context.Context, *identitykit.Profile, audit.RequestMeta, string, []RuleInput, *[]RuleInput, string) (*Availability, error) {
	s.availabilityCalls++
	return &Availability{}, nil
}

func (s *schedulingAdminStore) AdminUpsertOverride(context.Context, *identitykit.Profile, audit.RequestMeta, string, OverrideInput, string) (*Availability, error) {
	s.overrideCalls++
	return &Availability{}, nil
}

func (s *schedulingAdminStore) AdminDeleteOverride(context.Context, *identitykit.Profile, audit.RequestMeta, string, string, string) (*Availability, error) {
	return &Availability{}, nil
}

func (s *schedulingAdminStore) AdminCancelBooking(_ context.Context, _ *identitykit.Profile, _ audit.RequestMeta, _ string, reason string) (*AdminBooking, error) {
	s.cancelCalls++
	s.cancelReason = reason
	return &AdminBooking{ID: "booking-1", OwnerProfileID: "owner-1", Status: "canceled"}, nil
}

func (s *schedulingAdminStore) AdminCancelBookingWithEffects(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id, reason string, _ bookingEffects) (*AdminBooking, error) {
	return s.AdminCancelBooking(ctx, actor, meta, id, reason)
}

func (s *schedulingAdminStore) AdminSetBookingStatus(_ context.Context, _ *identitykit.Profile, _ audit.RequestMeta, _, status, _ string) (*AdminBooking, error) {
	s.setStatus = status
	return &AdminBooking{}, nil
}

func (s *schedulingAdminStore) AdminRescheduleBooking(context.Context, *identitykit.Profile, audit.RequestMeta, string, time.Time, time.Time, time.Time, time.Time, string) (*AdminBooking, error) {
	return &AdminBooking{}, nil
}

func (s *schedulingAdminStore) AdminRescheduleBookingWithEffects(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id string, startsAt, endsAt, guardStart, guardEnd time.Time, reason string, _ bookingEffects) (*AdminBooking, error) {
	return s.AdminRescheduleBooking(ctx, actor, meta, id, startsAt, endsAt, guardStart, guardEnd, reason)
}

func (s *schedulingAdminStore) GetBooking(context.Context, string, string) (*Booking, error) {
	return nil, nil
}

func schedulingAdminMux(store *schedulingAdminStore, role string) *http.ServeMux {
	h := NewHandler(store, schedulingAdminAuth{role: role}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestSchedulingAdminRequiresFullAdmin(t *testing.T) {
	store := &schedulingAdminStore{}
	rec := httptest.NewRecorder()
	schedulingAdminMux(store, "support").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/scheduling/bookings", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusForbidden, rec.Body.String())
	}
	if store.bookingCalls != 0 {
		t.Fatal("store should not be called for support role")
	}
}

func TestSchedulingAdminRejectsPastAvailabilityOverride(t *testing.T) {
	store := &schedulingAdminStore{}
	rec := httptest.NewRecorder()
	schedulingAdminMux(store, "owner").ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/admin/scheduling/availability/overrides",
		strings.NewReader(`{"ownerProfileId":"owner-1","reason":"Correcting availability","onDate":"2000-01-01","available":false}`),
	))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusBadRequest, rec.Body.String())
	}
	if store.overrideCalls != 0 {
		t.Fatalf("override writes=%d want 0", store.overrideCalls)
	}
	if !strings.Contains(rec.Body.String(), errPastAvailabilityOverride.Error()) {
		t.Fatalf("body=%s want past-date error", rec.Body.String())
	}
}

func TestSchedulingAdminBookingFiltersArePurposeScoped(t *testing.T) {
	store := &schedulingAdminStore{}
	rec := httptest.NewRecorder()
	url := "/api/admin/scheduling/bookings?q=ada&status=confirmed&_start=25&_end=50&from=2026-08-01T00:00:00Z&to=2026-09-01T00:00:00Z"
	schedulingAdminMux(store, "owner").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, url, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.bookingFilter.Query != "ada" || store.bookingFilter.Status != "confirmed" || store.bookingFilter.Offset != 25 || store.bookingFilter.Limit != 25 {
		t.Fatalf("unexpected filter: %+v", store.bookingFilter)
	}
	if store.bookingFilter.From == nil || store.bookingFilter.To == nil {
		t.Fatalf("date bounds were not parsed: %+v", store.bookingFilter)
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control=%q want no-store", got)
	}
	if strings.Contains(rec.Body.String(), "manageToken") {
		t.Fatalf("admin projection leaked capability token: %s", rec.Body.String())
	}
}

func TestSchedulingAdminMutationRequiresReason(t *testing.T) {
	store := &schedulingAdminStore{}
	mux := schedulingAdminMux(store, "owner")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/admin/scheduling/bookings/booking-1/actions", strings.NewReader(`{"action":"cancel"}`)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusBadRequest, rec.Body.String())
	}
	if store.cancelCalls != 0 {
		t.Fatal("cancel should not run without an operator reason")
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/admin/scheduling/bookings/booking-1/actions", strings.NewReader(`{"action":"cancel","reason":"Duplicate customer booking"}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.cancelCalls != 1 || store.cancelReason != "Duplicate customer booking" {
		t.Fatalf("cancel calls=%d reason=%q", store.cancelCalls, store.cancelReason)
	}
}

func TestSchedulingAdminRejectsInvalidFiltersBeforeStore(t *testing.T) {
	store := &schedulingAdminStore{}
	rec := httptest.NewRecorder()
	schedulingAdminMux(store, "owner").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/scheduling/bookings?status=deleted", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want %d", rec.Code, http.StatusBadRequest)
	}
	if store.bookingCalls != 0 {
		t.Fatal("invalid status reached store")
	}
}

func TestAdminSearchFilterReusesOneBoundArgument(t *testing.T) {
	where := []string{"true"}
	args := []any{}
	addAdminFilter(&where, &args, "(title ilike '%%' || $%d || '%%' or email ilike '%%' || $%d || '%%')", "ada")
	if len(args) != 1 || args[0] != "ada" {
		t.Fatalf("args=%v want one shared search argument", args)
	}
	want := "(title ilike '%' || $1 || '%' or email ilike '%' || $1 || '%')"
	if where[1] != want {
		t.Fatalf("where=%q want %q", where[1], want)
	}
}

func TestSchedulingAdminRejectsOverlappingAvailabilityRules(t *testing.T) {
	tests := []struct {
		name  string
		rules string
	}{
		{
			name: "duplicate",
			rules: `[
				{"DayOfWeek":1,"StartMinute":540,"EndMinute":600},
				{"DayOfWeek":1,"StartMinute":540,"EndMinute":600}
			]`,
		},
		{
			name: "overlap",
			rules: `[
				{"DayOfWeek":1,"StartMinute":540,"EndMinute":630},
				{"DayOfWeek":1,"StartMinute":600,"EndMinute":660}
			]`,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			store := &schedulingAdminStore{}
			body := `{"ownerProfileId":"owner-1","reason":"Correct overlapping hours","rules":` + tt.rules + `}`
			rec := httptest.NewRecorder()
			schedulingAdminMux(store, "owner").ServeHTTP(rec, httptest.NewRequest(
				http.MethodPut,
				"/api/admin/scheduling/availability",
				strings.NewReader(body),
			))
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusBadRequest, rec.Body.String())
			}
			if store.availabilityCalls != 0 {
				t.Fatalf("availability writes=%d want 0", store.availabilityCalls)
			}
			if !strings.Contains(rec.Body.String(), errOverlappingRules.Error()) {
				t.Fatalf("body=%s want overlap error", rec.Body.String())
			}
		})
	}
}

type schedulingGrantAuth struct{ grants map[string]string }

func (a schedulingGrantAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: "actor-1", AdminRole: identitykit.RoleAdmin, AdminModules: a.grants}, 0, ""
}

// The scheduling panel is a tab of Interview Ops, so that module's grant has to
// open it: view reads the calendar, only manage changes it. Site Config keeps
// the access it had before the panel moved, and an unrelated grant opens nothing.
func TestSchedulingAdminFollowsTheInterviewGrant(t *testing.T) {
	const (
		read  = "/api/admin/scheduling/bookings"
		write = "/api/admin/scheduling/bookings/booking-1/actions"
		body  = `{"action":"cancel","reason":"Duplicate customer booking"}`
	)
	for name, tc := range map[string]struct {
		grants              map[string]string
		wantRead, wantWrite int
	}{
		"interview view":     {map[string]string{identitykit.ModuleInterview: identitykit.GrantView}, http.StatusOK, http.StatusForbidden},
		"interview manage":   {map[string]string{identitykit.ModuleInterview: identitykit.GrantManage}, http.StatusOK, http.StatusOK},
		"site config manage": {map[string]string{identitykit.ModuleConfig: identitykit.GrantManage}, http.StatusOK, http.StatusOK},
		"site config view":   {map[string]string{identitykit.ModuleConfig: identitykit.GrantView}, http.StatusForbidden, http.StatusForbidden},
		"database manage":    {map[string]string{identitykit.ModuleDatabase: identitykit.GrantManage}, http.StatusForbidden, http.StatusForbidden},
		"no grants":          {nil, http.StatusForbidden, http.StatusForbidden},
	} {
		t.Run(name, func(t *testing.T) {
			store := &schedulingAdminStore{}
			mux := http.NewServeMux()
			NewHandler(store, schedulingGrantAuth{grants: tc.grants}, nil, nil).Register(mux)

			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, read, nil))
			if rec.Code != tc.wantRead {
				t.Errorf("GET bookings = %d, want %d: %s", rec.Code, tc.wantRead, rec.Body.String())
			}
			rec = httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, write, strings.NewReader(body)))
			if rec.Code != tc.wantWrite {
				t.Errorf("POST booking action = %d, want %d: %s", rec.Code, tc.wantWrite, rec.Body.String())
			}
			if wantCancels := map[bool]int{true: 1}[tc.wantWrite == http.StatusOK]; store.cancelCalls != wantCancels {
				t.Errorf("cancel calls = %d, want %d", store.cancelCalls, wantCancels)
			}
		})
	}
}

func TestSchedulingAdminNoShowKeepsItsStatusWhenPadded(t *testing.T) {
	store := &schedulingAdminStore{}
	rec := httptest.NewRecorder()
	schedulingAdminMux(store, "owner").ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/admin/scheduling/bookings/booking-1/actions",
		strings.NewReader(`{"action":"no_show ","reason":"Invitee did not join"}`),
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.setStatus != "no_show" {
		t.Fatalf("recorded status %q, want no_show", store.setStatus)
	}
}
