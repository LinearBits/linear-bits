package calendly

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const releaseOwnerID = "44444444-4444-4444-8444-444444444444"

type releaseAuth struct{}

func (releaseAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: releaseOwnerID}, 0, ""
}

// releaseInterviewCreator stands in for the interview repository so the test can
// prove no interview_sessions row is provisioned behind a closed kill switch.
// maybeCreateInterview provisions on a detached goroutine, so the signal is a
// channel rather than a plain counter.
type releaseInterviewCreator struct {
	created chan string
	calls   atomic.Int64
}

func (c *releaseInterviewCreator) CreateInterviewSessionForBooking(_ context.Context, _, _, title string) (string, error) {
	return c.CreateInterviewSession(context.Background(), releaseOwnerID, title)
}

func (c *releaseInterviewCreator) CreateInterviewSession(_ context.Context, _, title string) (string, error) {
	c.calls.Add(1)
	select {
	case c.created <- title:
	default:
	}
	return "sess-created", nil
}

// releaseStore implements only the reads and writes the gated routes touch; any
// other Store call nil-panics, which is the point — an unexpected code path is
// louder than a silently satisfied stub.
type releaseStore struct {
	Store
	eventType  EventType
	booking    Booking
	created    atomic.Int64
	rescheduls atomic.Int64
	canceled   atomic.Int64
	newTypes   atomic.Int64
	patched    atomic.Int64
	effects    bookingEffects
}

func (s *releaseStore) GetEventTypeByToken(context.Context, string) (*EventType, error) {
	et := s.eventType
	return &et, nil
}

func (s *releaseStore) GetEventTypeByID(context.Context, string) (*EventType, error) {
	et := s.eventType
	return &et, nil
}

func (s *releaseStore) RulesForOwner(context.Context, string) ([]AvailabilityRule, error) {
	return nil, nil
}

func (s *releaseStore) OverridesForOwner(context.Context, string) ([]Override, error) {
	start, end := openWindow()
	return []Override{{
		OnDate:      bookableStart().Format("2006-01-02"),
		Available:   true,
		StartMinute: &start,
		EndMinute:   &end,
	}}, nil
}

func (s *releaseStore) ConfirmedBookingsInRange(context.Context, string, time.Time, time.Time) ([]Slot, error) {
	return nil, nil
}

func (s *releaseStore) CreateBooking(_ context.Context, in BookingInput) (*Booking, error) {
	s.created.Add(1)
	bk := s.booking
	bk.StartsAt = in.StartsAt
	bk.EndsAt = in.EndsAt
	return &bk, nil
}

func (s *releaseStore) CreateBookingWithEffects(ctx context.Context, in BookingInput, effects bookingEffects) (*Booking, error) {
	s.effects = effects
	return s.CreateBooking(ctx, in)
}

func (s *releaseStore) GetBookingByToken(context.Context, string) (*Booking, error) {
	bk := s.booking
	return &bk, nil
}

func (s *releaseStore) CancelBookingByToken(context.Context, string) (bool, error) {
	s.canceled.Add(1)
	return true, nil
}

func (s *releaseStore) CancelBookingByTokenWithEffects(_ context.Context, _ string, effects bookingEffects) (*Booking, bool, error) {
	s.effects = effects
	s.canceled.Add(1)
	bk := s.booking
	bk.Status = "canceled"
	bk.UpdatedAt = time.Now().UTC()
	return &bk, true, nil
}

func (s *releaseStore) CancelBookingWithEffects(_ context.Context, _, _ string, effects bookingEffects) (*Booking, bool, error) {
	s.effects = effects
	s.canceled.Add(1)
	bk := s.booking
	bk.Status = "canceled"
	bk.UpdatedAt = time.Now().UTC()
	return &bk, true, nil
}

func (s *releaseStore) RescheduleBookingByToken(
	_ context.Context, _, _, _ string, startsAt, endsAt, _, _ time.Time,
) (*Booking, error) {
	s.rescheduls.Add(1)
	bk := s.booking
	bk.StartsAt = startsAt
	bk.EndsAt = endsAt
	return &bk, nil
}

func (s *releaseStore) RescheduleBookingByTokenWithEffects(
	ctx context.Context, token, ownerID, excludeID string, startsAt, endsAt, guardStart, guardEnd time.Time, effects bookingEffects,
) (*Booking, error) {
	s.effects = effects
	return s.RescheduleBookingByToken(ctx, token, ownerID, excludeID, startsAt, endsAt, guardStart, guardEnd)
}

func (s *releaseStore) LinkBookingInterview(
	_ context.Context, _, _, interviewSessionID string,
) (*Booking, bool, error) {
	bk := s.booking
	bk.InterviewSessionID = interviewSessionID
	return &bk, true, nil
}

func (s *releaseStore) CreateEventType(context.Context, string, EventTypeInput) (*EventType, error) {
	s.newTypes.Add(1)
	et := s.eventType
	return &et, nil
}

// bookableStart is a slot two days out, on the hour, so min-notice and
// max-advance both pass and the start lands exactly on the duration grid.
func bookableStart() time.Time {
	return time.Now().UTC().Add(48 * time.Hour).Truncate(time.Hour)
}

func openWindow() (int, int) {
	start := bookableStart()
	minute := start.Hour()*60 + start.Minute()
	return minute, minute + 60
}

func releaseHandler(t *testing.T, interviewOn bool) (*Handler, *releaseStore, *releaseInterviewCreator) {
	t.Helper()
	store := &releaseStore{
		eventType: EventType{
			ID:              "et-1",
			OwnerProfileID:  releaseOwnerID,
			PublicToken:     "public-token",
			LinkEnabled:     true,
			Status:          "active",
			Title:           "Screen",
			DurationMinutes: 30,
			MaxAdvanceDays:  60,
			Timezone:        "UTC",
			Kind:            "interview",
		},
		booking: Booking{
			ID:             "bk-1",
			EventTypeID:    "et-1",
			OwnerProfileID: releaseOwnerID,
			Status:         "confirmed",
			ManageToken:    "manage-token",
			StartsAt:       bookableStart().Add(-24 * time.Hour),
			EndsAt:         bookableStart().Add(-24*time.Hour + 30*time.Minute),
		},
	}
	creator := &releaseInterviewCreator{created: make(chan string, 1)}
	h := NewHandler(store, releaseAuth{}, nil, nil,
		WithInterviewCreator(creator),
		WithFeatureGate(featureflags.StaticGate{featureflags.Interview: interviewOn}),
	)
	return h, store, creator
}

func releaseCall(t *testing.T, h *Handler, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	return rec
}

// The booking funnel is the invitee-facing half of the interview product: when
// the operator switches `interview` off, a link already sitting in an inbox must
// stop taking reservations. The token is the credential, so the SPA route guard
// is not a control — only this one is.
func TestInterviewOffRefusesPublicReserve(t *testing.T) {
	h, store, creator := releaseHandler(t, false)
	body := `{"startsAt":"` + bookableStart().Format(time.RFC3339) + `","name":"Ada","email":"ada@example.com"}`

	rec := releaseCall(t, h, http.MethodPost, "/api/calendly/book/public-token/reserve", body)

	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("reserve status = %d, want 503; body = %s", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Retry-After"); got != "60" {
		t.Fatalf("Retry-After = %q, want %q", got, "60")
	}
	if n := store.created.Load(); n != 0 {
		t.Fatalf("reserve wrote %d booking rows behind a closed kill switch", n)
	}
	// The reserve path provisions the very interview_sessions row that
	// POST /api/interviews refuses, on a detached goroutine — so wait for it
	// rather than racing it.
	select {
	case title := <-creator.created:
		t.Fatalf("interview session %q was provisioned while `interview` is off", title)
	case <-time.After(250 * time.Millisecond):
	}
}

func TestInterviewReserveQueuesDurableEffects(t *testing.T) {
	h, store, creator := releaseHandler(t, true)
	body := `{"startsAt":"` + bookableStart().Format(time.RFC3339) + `","name":"Ada","email":"ada@example.com"}`
	rec := releaseCall(t, h, http.MethodPost, "/api/calendly/book/public-token/reserve", body)
	if rec.Code != http.StatusCreated {
		t.Fatalf("reserve status = %d, want 201; body = %s", rec.Code, rec.Body.String())
	}
	if store.effects.Notification != NotifyCreated || !store.effects.ProvisionInterview {
		t.Fatalf("queued effects = %+v, want created notification plus interview", store.effects)
	}
	if calls := creator.calls.Load(); calls != 0 {
		t.Fatalf("request path provisioned %d interviews; worker must own delivery", calls)
	}
}

func TestInterviewOffRefusesRescheduleAndEventTypeCreate(t *testing.T) {
	for name, tc := range map[string]struct{ method, path, body string }{
		"reschedule": {
			http.MethodPost, "/api/calendly/manage/manage-token/reschedule",
			`{"startsAt":"` + bookableStart().Format(time.RFC3339) + `"}`,
		},
		"event type create": {http.MethodPost, "/api/calendly/event-types", `{"title":"Screen"}`},
	} {
		t.Run(name, func(t *testing.T) {
			h, store, _ := releaseHandler(t, false)
			rec := releaseCall(t, h, tc.method, tc.path, tc.body)
			if rec.Code != http.StatusServiceUnavailable {
				t.Fatalf("status = %d, want 503; body = %s", rec.Code, rec.Body.String())
			}
			if n := store.rescheduls.Load() + store.newTypes.Load(); n != 0 {
				t.Fatalf("%d writes landed behind a closed kill switch", n)
			}
		})
	}
}

// Drain, not lockout: a person holding a manage link must always be able to see
// and cancel the booking they already have, exactly like the review-digest
// unsubscribe route. If this ever starts returning 503 the switch has stopped
// being a release control and become a hostage situation.
func TestInterviewOffStillLetsAnInviteeCancel(t *testing.T) {
	h, store, _ := releaseHandler(t, false)

	if rec := releaseCall(t, h, http.MethodGet, "/api/calendly/manage/manage-token", ""); rec.Code != http.StatusOK {
		t.Fatalf("manage GET status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
	rec := releaseCall(t, h, http.MethodPost, "/api/calendly/manage/manage-token/cancel", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("cancel status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
	if n := store.canceled.Load(); n != 1 {
		t.Fatalf("cancel calls = %d, want 1", n)
	}
}

// ---------------------------------------------------------------------------
// Admin half of the same funnel.
//
// The public gate closed /api/calendly/book/... but /api/admin/scheduling/...
// is the surface that MANUFACTURES those links: an operator who can still
// create an event type and publish availability behind a closed kill switch
// has simply moved the funnel one file over. Same drain policy, same 503 +
// Retry-After, asserted per route AND on the store so a refusal that still
// wrote a row cannot pass.
// ---------------------------------------------------------------------------

// releaseAdminStore counts every admin write that reaches the store. Reads are
// counted separately so an "open" assertion can prove the handler really ran
// instead of 200-ing on some earlier short circuit. Store is embedded nil on
// purpose: an unexpected repository call panics rather than being absorbed.
type releaseAdminStore struct {
	Store
	writes atomic.Int64
	reads  atomic.Int64
}

func (s *releaseAdminStore) ListAdminBookings(context.Context, AdminBookingFilter) ([]AdminBooking, int, error) {
	s.reads.Add(1)
	return []AdminBooking{{ID: "bk-1", Status: "confirmed"}}, 1, nil
}

func (s *releaseAdminStore) GetAdminBooking(context.Context, string) (*AdminBooking, error) {
	s.reads.Add(1)
	return &AdminBooking{ID: "bk-1", EventTypeID: "et-1", OwnerProfileID: releaseOwnerID, Status: "confirmed"}, nil
}

func (s *releaseAdminStore) GetEventTypeByID(context.Context, string) (*EventType, error) {
	return &EventType{ID: "et-1", OwnerProfileID: releaseOwnerID}, nil
}

func (s *releaseAdminStore) ListAdminEventTypes(context.Context, AdminEventTypeFilter) ([]AdminEventType, int, error) {
	s.reads.Add(1)
	return []AdminEventType{}, 0, nil
}

func (s *releaseAdminStore) GetAdminAvailability(context.Context, string) (*Availability, error) {
	s.reads.Add(1)
	return &Availability{}, nil
}

func (s *releaseAdminStore) AdminCreateEventType(context.Context, *identitykit.Profile, audit.RequestMeta, string, EventTypeInput, *bool, *string, string) (*AdminEventType, error) {
	s.writes.Add(1)
	return &AdminEventType{ID: "et-1"}, nil
}

func (s *releaseAdminStore) AdminUpdateEventType(context.Context, *identitykit.Profile, audit.RequestMeta, string, EventTypePatch, string) (*AdminEventType, error) {
	s.writes.Add(1)
	return &AdminEventType{ID: "et-1"}, nil
}

func (s *releaseAdminStore) AdminReplaceRules(context.Context, *identitykit.Profile, audit.RequestMeta, string, []RuleInput, *[]RuleInput, string) (*Availability, error) {
	s.writes.Add(1)
	return &Availability{}, nil
}

func (s *releaseAdminStore) AdminUpsertOverride(context.Context, *identitykit.Profile, audit.RequestMeta, string, OverrideInput, string) (*Availability, error) {
	s.writes.Add(1)
	return &Availability{}, nil
}

func (s *releaseAdminStore) AdminDeleteOverride(context.Context, *identitykit.Profile, audit.RequestMeta, string, string, string) (*Availability, error) {
	s.writes.Add(1)
	return &Availability{}, nil
}

func (s *releaseAdminStore) AdminCancelBooking(context.Context, *identitykit.Profile, audit.RequestMeta, string, string) (*AdminBooking, error) {
	s.writes.Add(1)
	return &AdminBooking{ID: "bk-1", OwnerProfileID: releaseOwnerID, Status: "canceled"}, nil
}

func (s *releaseAdminStore) AdminCancelBookingWithEffects(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id, reason string, _ bookingEffects) (*AdminBooking, error) {
	return s.AdminCancelBooking(ctx, actor, meta, id, reason)
}

func (s *releaseAdminStore) AdminSetBookingStatus(context.Context, *identitykit.Profile, audit.RequestMeta, string, string, string) (*AdminBooking, error) {
	s.writes.Add(1)
	return &AdminBooking{ID: "bk-1", Status: "completed"}, nil
}

func (s *releaseAdminStore) AdminRescheduleBooking(context.Context, *identitykit.Profile, audit.RequestMeta, string, time.Time, time.Time, time.Time, time.Time, string) (*AdminBooking, error) {
	s.writes.Add(1)
	return &AdminBooking{ID: "bk-1", Status: "confirmed"}, nil
}

func (s *releaseAdminStore) AdminRescheduleBookingWithEffects(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id string, startsAt, endsAt, guardStart, guardEnd time.Time, reason string, _ bookingEffects) (*AdminBooking, error) {
	return s.AdminRescheduleBooking(ctx, actor, meta, id, startsAt, endsAt, guardStart, guardEnd, reason)
}

func releaseAdminHandler(t *testing.T, interviewOn bool) (*Handler, *releaseAdminStore) {
	t.Helper()
	store := &releaseAdminStore{}
	// role "owner" is what clears fullAdmin's CanManageSiteConfig check, so a
	// 503 here can only have come from the release gate, never from authz.
	h := NewHandler(store, schedulingAdminAuth{role: "owner"}, nil, nil,
		WithFeatureGate(featureflags.StaticGate{featureflags.Interview: interviewOn}),
	)
	return h, store
}

const releaseAdminReason = `"reason":"Release freeze: interview product is off"`

func TestInterviewOffClosesSchedulingAdminWrites(t *testing.T) {
	for name, tc := range map[string]struct{ method, path, body string }{
		"create event type": {
			http.MethodPost, "/api/admin/scheduling/event-types",
			`{` + releaseAdminReason + `,"ownerProfileId":"` + releaseOwnerID + `","title":"Screen"}`,
		},
		"re-enable a disabled link": {
			http.MethodPatch, "/api/admin/scheduling/event-types/et-1",
			`{` + releaseAdminReason + `,"linkEnabled":true}`,
		},
		"un-archive an event type": {
			http.MethodPatch, "/api/admin/scheduling/event-types/et-1",
			`{` + releaseAdminReason + `,"status":"active"}`,
		},
		"edit event type fields": {
			http.MethodPatch, "/api/admin/scheduling/event-types/et-1",
			`{` + releaseAdminReason + `,"title":"Screen","durationMinutes":45}`,
		},
		"disable the link but retitle in the same patch": {
			http.MethodPatch, "/api/admin/scheduling/event-types/et-1",
			`{` + releaseAdminReason + `,"linkEnabled":false,"title":"Screen"}`,
		},
		"replace availability rules": {
			http.MethodPut, "/api/admin/scheduling/availability",
			`{` + releaseAdminReason + `,"ownerProfileId":"` + releaseOwnerID + `","rules":[{"DayOfWeek":1,"StartMinute":540,"EndMinute":1020}]}`,
		},
		"publish an availability override": {
			http.MethodPost, "/api/admin/scheduling/availability/overrides",
			`{` + releaseAdminReason + `,"ownerProfileId":"` + releaseOwnerID + `","onDate":"2030-01-07","available":true,"startMinute":540,"endMinute":1020}`,
		},
		"delete an availability override": {
			http.MethodDelete, "/api/admin/scheduling/availability/overrides/ov-1",
			`{` + releaseAdminReason + `,"ownerProfileId":"` + releaseOwnerID + `"}`,
		},
		"reschedule a booking into a new slot": {
			http.MethodPost, "/api/admin/scheduling/bookings/bk-1/actions",
			`{` + releaseAdminReason + `,"action":"reschedule","startsAt":"` + bookableStart().Format(time.RFC3339) + `"}`,
		},
	} {
		t.Run(name, func(t *testing.T) {
			h, store := releaseAdminHandler(t, false)
			rec := releaseCall(t, h, tc.method, tc.path, tc.body)
			if rec.Code != http.StatusServiceUnavailable {
				t.Fatalf("status = %d, want 503; body = %s", rec.Code, rec.Body.String())
			}
			if got := rec.Header().Get("Retry-After"); got != "60" {
				t.Fatalf("Retry-After = %q, want %q", got, "60")
			}
			if n := store.writes.Load(); n != 0 {
				t.Fatalf("%d admin write(s) landed behind a closed kill switch", n)
			}
		})
	}
}

// Drain, not lockout — the admin console keeps every read, the cancel that
// empties the calendar, the terminal bookkeeping on bookings that already
// happened, and the de-escalation patch that takes a link OFF the air. Losing
// that last one would be the worst possible failure: the operator declares a
// freeze and is then locked out of the one write the freeze is for.
func TestInterviewOffKeepsSchedulingAdminReadsAndDeEscalationOpen(t *testing.T) {
	for name, tc := range map[string]struct {
		method, path, body string
		wantWrites         int64
	}{
		"list bookings":     {http.MethodGet, "/api/admin/scheduling/bookings", "", 0},
		"list event types":  {http.MethodGet, "/api/admin/scheduling/event-types", "", 0},
		"read availability": {http.MethodGet, "/api/admin/scheduling/availability?owner_profile_id=" + releaseOwnerID, "", 0},
		"cancel a booking": {
			http.MethodPost, "/api/admin/scheduling/bookings/bk-1/actions",
			`{` + releaseAdminReason + `,"action":"cancel"}`, 1,
		},
		"mark a past booking no-show": {
			http.MethodPost, "/api/admin/scheduling/bookings/bk-1/actions",
			`{` + releaseAdminReason + `,"action":"no_show"}`, 1,
		},
		"disable a public link": {
			http.MethodPatch, "/api/admin/scheduling/event-types/et-1",
			`{` + releaseAdminReason + `,"linkEnabled":false}`, 1,
		},
		"archive an event type": {
			http.MethodPatch, "/api/admin/scheduling/event-types/et-1",
			`{` + releaseAdminReason + `,"status":"archived"}`, 1,
		},
		"archive and unpublish together": {
			http.MethodPatch, "/api/admin/scheduling/event-types/et-1",
			`{` + releaseAdminReason + `,"linkEnabled":false,"status":"archived"}`, 1,
		},
	} {
		t.Run(name, func(t *testing.T) {
			h, store := releaseAdminHandler(t, false)
			rec := releaseCall(t, h, tc.method, tc.path, tc.body)
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200; body = %s", rec.Code, rec.Body.String())
			}
			if n := store.writes.Load(); n != tc.wantWrites {
				t.Fatalf("store writes = %d, want %d (a 200 that never reached the store is not proof the route is open)", n, tc.wantWrites)
			}
			if tc.wantWrites == 0 && store.reads.Load() == 0 {
				t.Fatal("read route answered 200 without reaching the store")
			}
		})
	}
}

// An unknown action must still be a 400 and never a 503 — the gate lives per
// action inside the switch, so gating must not swallow input validation.
func TestSchedulingAdminUnknownActionStays400WhileInterviewOff(t *testing.T) {
	h, store := releaseAdminHandler(t, false)
	rec := releaseCall(t, h, http.MethodPost, "/api/admin/scheduling/bookings/bk-1/actions",
		`{`+releaseAdminReason+`,"action":"teleport"}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400; body = %s", rec.Code, rec.Body.String())
	}
	if n := store.writes.Load(); n != 0 {
		t.Fatalf("%d write(s) for an invalid action", n)
	}
}

// The owner-facing twin of the de-escalation split. A prior round closed the
// whole of PATCH /api/calendly/event-types/{id}, which took the host's only
// unpublish button away exactly when the freeze made them want it.
func (s *releaseStore) UpdateEventType(_ context.Context, _, _ string, p EventTypePatch) (*EventType, bool, error) {
	s.patched.Add(1)
	et := s.eventType
	if p.LinkEnabled != nil {
		et.LinkEnabled = *p.LinkEnabled
	}
	if p.Status != nil {
		et.Status = *p.Status
	}
	return &et, true, nil
}

func TestInterviewOffSplitsOwnerEventTypePatchByDirection(t *testing.T) {
	for name, tc := range map[string]struct {
		body       string
		wantStatus int
		wantWrites int64
	}{
		"unpublish stays open":               {`{"linkEnabled":false}`, http.StatusOK, 1},
		"archive stays open":                 {`{"status":"archived"}`, http.StatusOK, 1},
		"re-enabling a link closes":          {`{"linkEnabled":true}`, http.StatusServiceUnavailable, 0},
		"re-activating closes":               {`{"status":"active"}`, http.StatusServiceUnavailable, 0},
		"editing content closes":             {`{"title":"Screen"}`, http.StatusServiceUnavailable, 0},
		"unpublish smuggling an edit closes": {`{"linkEnabled":false,"title":"Screen"}`, http.StatusServiceUnavailable, 0},
	} {
		t.Run(name, func(t *testing.T) {
			h, store, _ := releaseHandler(t, false)
			rec := releaseCall(t, h, http.MethodPatch, "/api/calendly/event-types/et-1", tc.body)
			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d; body = %s", rec.Code, tc.wantStatus, rec.Body.String())
			}
			if tc.wantStatus == http.StatusServiceUnavailable && rec.Header().Get("Retry-After") != "60" {
				t.Fatalf("Retry-After = %q, want %q", rec.Header().Get("Retry-After"), "60")
			}
			if n := store.patched.Load(); n != tc.wantWrites {
				t.Fatalf("UpdateEventType calls = %d, want %d", n, tc.wantWrites)
			}
		})
	}
}
