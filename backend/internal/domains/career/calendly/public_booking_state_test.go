package calendly

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const privateRoom = "https://zoom.us/j/123456789?pwd=secret"

func manageMux(t *testing.T, store Store, profiles ProfileLookup) *http.ServeMux {
	t.Helper()
	h := NewHandler(store, nil, profiles, nil, WithFeatureGate(featureflags.StaticGate{featureflags.Interview: true}))
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestManageViewRevealsTheMeetingURLOnlyForAnUpcomingBooking(t *testing.T) {
	now := time.Now().UTC()
	for _, tc := range []struct {
		name   string
		status string
		endsAt time.Time
		reveal bool
	}{
		{"upcoming", "confirmed", now.Add(time.Hour), true},
		{"canceled", "canceled", now.Add(time.Hour), false},
		{"ended", "confirmed", now.Add(-time.Minute), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &manageViewStore{
				booking:   Booking{ID: "b", EventTypeID: "e", Status: tc.status, StartsAt: tc.endsAt.Add(-30 * time.Minute), EndsAt: tc.endsAt},
				eventType: &EventType{ID: "e", OwnerProfileID: "owner-1", Status: "active", LinkEnabled: true, Location: privateRoom},
			}
			rec := httptest.NewRecorder()
			manageMux(t, store, nil).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/calendly/manage/tok", nil))
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			if got := strings.Contains(rec.Body.String(), "pwd=secret"); got != tc.reveal {
				t.Fatalf("meeting URL revealed=%v want %v: %s", got, tc.reveal, rec.Body.String())
			}
		})
	}
}

func TestManageICSRevealsTheMeetingURLOnlyForAnUpcomingBooking(t *testing.T) {
	now := time.Now().UTC()
	for _, tc := range []struct {
		name   string
		status string
		endsAt time.Time
		reveal bool
	}{
		{"upcoming", "confirmed", now.Add(time.Hour), true},
		{"canceled", "canceled", now.Add(time.Hour), false},
		{"ended", "confirmed", now.Add(-time.Minute), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &manageViewStore{
				booking:   Booking{ID: "b", EventTypeID: "e", Status: tc.status, StartsAt: tc.endsAt.Add(-30 * time.Minute), EndsAt: tc.endsAt},
				eventType: &EventType{ID: "e", OwnerProfileID: "owner-1", Status: "active", LinkEnabled: true, Location: privateRoom},
			}
			rec := httptest.NewRecorder()
			manageMux(t, store, nil).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/calendly/manage/tok/calendar.ics", nil))
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			body := strings.ReplaceAll(rec.Body.String(), "\r\n ", "")
			if got := strings.Contains(body, "pwd=secret"); got != tc.reveal {
				t.Fatalf("meeting URL revealed=%v want %v: %s", got, tc.reveal, body)
			}
			if !tc.reveal && !strings.Contains(body, "LOCATION:Zoom") {
				t.Fatalf("masked ICS lost the location label: %s", body)
			}
		})
	}
}

func TestManageWritesOnACanceledBookingAnswerConflict(t *testing.T) {
	now := time.Now().UTC()
	store := &manageViewStore{
		booking:   Booking{ID: "b", EventTypeID: "e", Status: "canceled", StartsAt: now.Add(time.Hour), EndsAt: now.Add(2 * time.Hour)},
		eventType: &EventType{ID: "e", OwnerProfileID: "owner-1", Status: "active", LinkEnabled: true},
	}
	mux := manageMux(t, store, nil)
	for _, req := range []*http.Request{
		httptest.NewRequest(http.MethodGet, "/api/calendly/manage/tok/slots", nil),
		httptest.NewRequest(http.MethodPost, "/api/calendly/manage/tok/cancel", nil),
		httptest.NewRequest(http.MethodPost, "/api/calendly/manage/tok/reschedule", strings.NewReader(`{"startsAt":"2030-01-01T00:00:00Z"}`)),
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "already canceled") {
			t.Errorf("%s %s: status=%d body=%s; want 409 already canceled", req.Method, req.URL.Path, rec.Code, rec.Body.String())
		}
	}
}

func TestManageSlotsRefuseAnEndedBooking(t *testing.T) {
	now := time.Now().UTC()
	store := &manageViewStore{
		booking:   Booking{ID: "b", EventTypeID: "e", Status: "confirmed", StartsAt: now.Add(-time.Hour), EndsAt: now.Add(-time.Minute)},
		eventType: &EventType{ID: "e", OwnerProfileID: "owner-1", Status: "active", LinkEnabled: true},
	}
	rec := httptest.NewRecorder()
	manageMux(t, store, nil).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/calendly/manage/tok/slots", nil))
	if rec.Code != http.StatusConflict {
		t.Fatalf("status=%d body=%s; want 409", rec.Code, rec.Body.String())
	}
}

type publicLinkStore struct {
	Store
	eventType EventType
}

func (s *publicLinkStore) GetEventTypeByToken(context.Context, string) (*EventType, error) {
	et := s.eventType
	return &et, nil
}

type ownerProfiles struct{ owner *identitykit.Profile }

func (p ownerProfiles) ProfileByID(context.Context, string) (*identitykit.Profile, error) {
	return p.owner, nil
}

func TestPublicLinkIsClosedForOwnerlessAndSuspendedOwners(t *testing.T) {
	live := EventType{ID: "e", OwnerProfileID: "owner-1", Status: "active", LinkEnabled: true}
	ownerless := live
	ownerless.OwnerProfileID = ""
	for _, tc := range []struct {
		name     string
		et       EventType
		profiles ProfileLookup
	}{
		{"ownerless", ownerless, nil},
		{"suspended owner", live, ownerProfiles{owner: &identitykit.Profile{ID: "owner-1", AccountStatus: "suspended"}}},
		{"deleted owner", live, ownerProfiles{}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			mux := manageMux(t, &publicLinkStore{eventType: tc.et}, tc.profiles)
			for _, req := range []*http.Request{
				httptest.NewRequest(http.MethodGet, "/api/calendly/book/tok", nil),
				httptest.NewRequest(http.MethodGet, "/api/calendly/book/tok/slots", nil),
				httptest.NewRequest(http.MethodPost, "/api/calendly/book/tok/reserve", strings.NewReader(`{}`)),
			} {
				rec := httptest.NewRecorder()
				mux.ServeHTTP(rec, req)
				if rec.Code != http.StatusNotFound {
					t.Errorf("%s %s: status=%d body=%s; want 404", req.Method, req.URL.Path, rec.Code, rec.Body.String())
				}
			}
		})
	}
}

func TestPublicLinkStaysOpenForAnActiveOwner(t *testing.T) {
	live := EventType{ID: "e", OwnerProfileID: "owner-1", Status: "active", LinkEnabled: true, Title: "Intro"}
	mux := manageMux(t, &publicLinkStore{eventType: live}, ownerProfiles{owner: &identitykit.Profile{ID: "owner-1", AccountStatus: "active", DisplayName: "Host"}})
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/calendly/book/tok", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestOwnerCancelOfACanceledBookingAnswersConflict(t *testing.T) {
	store, bk := bookingContractFixture()
	store.booking.Status = "canceled"
	store.booking.EndsAt = time.Now().UTC().Add(time.Hour)
	rec := httptest.NewRecorder()
	bookingContractMux(store, bk.OwnerProfileID).ServeHTTP(rec, httptest.NewRequest(
		http.MethodPatch, "/api/calendly/bookings/"+bk.ID, strings.NewReader(`{"action":"cancel"}`)))
	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "already canceled") {
		t.Fatalf("status=%d body=%s; want 409 already canceled", rec.Code, rec.Body.String())
	}
}

type racingBookingStore struct {
	*bookingContractStore
	calls int
}

func (s *racingBookingStore) GetBooking(_ context.Context, id, ownerID string) (*Booking, error) {
	s.calls++
	bk := s.booking
	if s.calls > 1 {
		bk.Status = "canceled"
	}
	return &bk, nil
}

func (s *racingBookingStore) GetBookingByToken(_ context.Context, _ string) (*Booking, error) {
	s.calls++
	bk := s.booking
	if s.calls > 1 {
		bk.Status = "canceled"
	}
	return &bk, nil
}

func (s *racingBookingStore) CreateBookingWithEffects(context.Context, BookingInput, bookingEffects) (*Booking, error) {
	return nil, nil
}

func (s *racingBookingStore) CancelBookingWithEffects(context.Context, string, string, bookingEffects) (*Booking, bool, error) {
	return nil, false, nil
}

func (s *racingBookingStore) CancelBookingByTokenWithEffects(context.Context, string, bookingEffects) (*Booking, bool, error) {
	return nil, false, nil
}

func (s *racingBookingStore) RescheduleBookingByTokenWithEffects(context.Context, string, string, string, time.Time, time.Time, time.Time, time.Time, bookingEffects) (*Booking, error) {
	return nil, nil
}

func (s *racingBookingStore) RulesForOwner(context.Context, string) ([]AvailabilityRule, error) {
	return []AvailabilityRule{
		{DayOfWeek: 0, StartMinute: 0, EndMinute: 1440},
		{DayOfWeek: 1, StartMinute: 0, EndMinute: 1440},
		{DayOfWeek: 2, StartMinute: 0, EndMinute: 1440},
		{DayOfWeek: 3, StartMinute: 0, EndMinute: 1440},
		{DayOfWeek: 4, StartMinute: 0, EndMinute: 1440},
		{DayOfWeek: 5, StartMinute: 0, EndMinute: 1440},
		{DayOfWeek: 6, StartMinute: 0, EndMinute: 1440},
	}, nil
}

func (s *racingBookingStore) OverridesForOwner(context.Context, string) ([]Override, error) {
	return nil, nil
}

func (s *racingBookingStore) ConfirmedBookingsInRange(context.Context, string, time.Time, time.Time) ([]Slot, error) {
	return nil, nil
}

func TestConcurrentCancelAndRescheduleReturnConflictNotNotFound(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Hour)
	newSlot := now.Add(48 * time.Hour).Format(time.RFC3339)

	t.Run("owner cancel race", func(t *testing.T) {
		base, bk := bookingContractFixture()
		base.booking.StartsAt = now.Add(24 * time.Hour)
		base.booking.EndsAt = now.Add(24*time.Hour + 30*time.Minute)
		store := &racingBookingStore{bookingContractStore: base}
		h := NewHandler(store, bookingContractAuth{ownerID: bk.OwnerProfileID}, nil, nil)
		mux := http.NewServeMux()
		h.Register(mux)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPatch, "/api/calendly/bookings/"+bk.ID, strings.NewReader(`{"action":"cancel"}`)))
		if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "already canceled") {
			t.Fatalf("status=%d body=%s; want 409 already canceled", rec.Code, rec.Body.String())
		}
	})

	t.Run("manage cancel race", func(t *testing.T) {
		base, bk := bookingContractFixture()
		base.booking.StartsAt = now.Add(24 * time.Hour)
		base.booking.EndsAt = now.Add(24*time.Hour + 30*time.Minute)
		store := &racingBookingStore{bookingContractStore: base}
		rec := httptest.NewRecorder()
		manageMux(t, store, nil).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/calendly/manage/"+bk.ManageToken+"/cancel", nil))
		if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "already canceled") {
			t.Fatalf("status=%d body=%s; want 409 already canceled", rec.Code, rec.Body.String())
		}
	})

	t.Run("manage reschedule race", func(t *testing.T) {
		base, bk := bookingContractFixture()
		base.booking.StartsAt = now.Add(24 * time.Hour)
		base.booking.EndsAt = now.Add(24*time.Hour + 30*time.Minute)
		base.eventType.Status = "active"
		base.eventType.LinkEnabled = true
		base.eventType.DurationMinutes = 30
		base.eventType.MaxAdvanceDays = 30
		base.eventType.Timezone = "UTC"
		store := &racingBookingStore{bookingContractStore: base}
		rec := httptest.NewRecorder()
		manageMux(t, store, nil).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/calendly/manage/"+bk.ManageToken+"/reschedule", strings.NewReader(`{"startsAt":"`+newSlot+`"}`)))
		if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "already canceled") {
			t.Fatalf("status=%d body=%s; want 409 already canceled", rec.Code, rec.Body.String())
		}
	})
}
