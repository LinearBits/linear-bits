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
	h := NewHandler(store, nil, profiles, nil)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Interview: true})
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
