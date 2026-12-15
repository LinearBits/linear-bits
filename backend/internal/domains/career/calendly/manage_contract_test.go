package calendly

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type manageViewStore struct {
	Store
	booking      Booking
	eventType    *EventType
	eventTypeErr error
}

func (s *manageViewStore) GetBookingByToken(context.Context, string) (*Booking, error) {
	booking := s.booking
	return &booking, nil
}

func (s *manageViewStore) GetEventTypeByID(context.Context, string) (*EventType, error) {
	if s.eventTypeErr != nil {
		return nil, s.eventTypeErr
	}
	if s.eventType == nil {
		return nil, nil
	}
	eventType := *s.eventType
	return &eventType, nil
}

func TestManageViewReportsWhetherReschedulingIsAvailable(t *testing.T) {
	now := time.Now().UTC()
	tests := []struct {
		name             string
		bookingStatus    string
		endsAt           time.Time
		eventStatus      string
		linkEnabled      bool
		ownerID          string
		interviewEnabled bool
		want             bool
	}{
		{name: "future confirmed booking", bookingStatus: "confirmed", endsAt: now.Add(time.Hour), eventStatus: "active", linkEnabled: true, ownerID: "owner-1", interviewEnabled: true, want: true},
		{name: "archived event type", bookingStatus: "confirmed", endsAt: now.Add(time.Hour), eventStatus: "archived", linkEnabled: true, ownerID: "owner-1", interviewEnabled: true},
		{name: "disabled link", bookingStatus: "confirmed", endsAt: now.Add(time.Hour), eventStatus: "active", ownerID: "owner-1", interviewEnabled: true},
		{name: "ended booking", bookingStatus: "confirmed", endsAt: now.Add(-time.Minute), eventStatus: "active", linkEnabled: true, ownerID: "owner-1", interviewEnabled: true},
		{name: "non-confirmed booking", bookingStatus: "canceled", endsAt: now.Add(time.Hour), eventStatus: "active", linkEnabled: true, ownerID: "owner-1", interviewEnabled: true},
		{name: "event type without owner", bookingStatus: "confirmed", endsAt: now.Add(time.Hour), eventStatus: "active", linkEnabled: true, interviewEnabled: true},
		{name: "feature disabled", bookingStatus: "confirmed", endsAt: now.Add(time.Hour), eventStatus: "active", linkEnabled: true, ownerID: "owner-1"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			store := &manageViewStore{
				booking:   Booking{ID: "booking-1", EventTypeID: "event-1", Status: tt.bookingStatus, StartsAt: tt.endsAt.Add(-30 * time.Minute), EndsAt: tt.endsAt},
				eventType: &EventType{ID: "event-1", OwnerProfileID: tt.ownerID, Status: tt.eventStatus, LinkEnabled: tt.linkEnabled},
			}
			h := NewHandler(store, nil, nil, nil)
			h.SetFeatureGate(featureflags.StaticGate{featureflags.Interview: tt.interviewEnabled})
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/calendly/manage/private-token", nil))
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusOK, rec.Body.String())
			}
			var response struct {
				CanReschedule *bool `json:"canReschedule"`
			}
			if err := json.NewDecoder(rec.Body).Decode(&response); err != nil {
				t.Fatalf("decode response: %v", err)
			}
			if response.CanReschedule == nil {
				t.Fatal("canReschedule is missing")
			}
			if *response.CanReschedule != tt.want {
				t.Fatalf("canReschedule=%v want %v", *response.CanReschedule, tt.want)
			}
		})
	}
}

func TestManageViewFailsWhenEventTypeLookupErrors(t *testing.T) {
	now := time.Now().UTC()
	store := &manageViewStore{
		booking:      Booking{ID: "booking-1", EventTypeID: "event-1", Status: "confirmed", StartsAt: now, EndsAt: now.Add(time.Hour)},
		eventTypeErr: errors.New("db down"),
	}
	h := NewHandler(store, nil, nil, nil)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Interview: true})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/calendly/manage/private-token", nil))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusInternalServerError, rec.Body.String())
	}
}

func TestManageViewOmitsMissingEventTypeWithoutFailing(t *testing.T) {
	now := time.Now().UTC()
	store := &manageViewStore{
		booking: Booking{ID: "booking-1", EventTypeID: "event-1", Status: "confirmed", StartsAt: now, EndsAt: now.Add(time.Hour)},
	}
	h := NewHandler(store, nil, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/calendly/manage/private-token", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	var response map[string]json.RawMessage
	if err := json.NewDecoder(rec.Body).Decode(&response); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if _, ok := response["eventType"]; ok {
		t.Fatal("a missing event type should be omitted, not invented")
	}
}

type suspendedProfileLookup struct {
	suspendedAt *time.Time
}

func (l suspendedProfileLookup) ProfileByID(_ context.Context, id string) (*identitykit.Profile, error) {
	status := "active"
	if l.suspendedAt != nil {
		status = "suspended"
	}
	return &identitykit.Profile{ID: id, AccountStatus: status, SuspendedAt: l.suspendedAt}, nil
}

type stubAdminSchedulingStore struct {
	adminSchedulingStore
	booking *AdminBooking
}

func (s stubAdminSchedulingStore) GetAdminBooking(_ context.Context, _ string) (*AdminBooking, error) {
	return s.booking, nil
}

func TestManageViewAndAdminRescheduleHonorOwnerSuspension(t *testing.T) {
	now := time.Now().UTC()
	suspendedAt := now.Add(-time.Hour)
	store := &manageViewStore{
		booking: Booking{
			ID: "booking-1", EventTypeID: "event-1", Status: "confirmed",
			StartsAt: now.Add(time.Hour), EndsAt: now.Add(2 * time.Hour),
		},
		eventType: &EventType{
			ID: "event-1", OwnerProfileID: "owner-1", Status: "active",
			LinkEnabled: true, Location: "https://meet.example.com/secret-room",
		},
	}
	h := NewHandler(store, nil, suspendedProfileLookup{suspendedAt: &suspendedAt}, nil)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Interview: true})
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/calendly/manage/private-token", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "secret-room") {
		t.Fatalf("suspended owner leaked private meeting location: %s", rec.Body.String())
	}
	var resp struct {
		CanReschedule bool `json:"canReschedule"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	if resp.CanReschedule {
		t.Fatal("suspended owner manage view reported canReschedule=true")
	}

	adminStore := stubAdminSchedulingStore{
		booking: &AdminBooking{
			ID: "booking-1", EventTypeID: "event-1", Status: "confirmed",
			StartsAt: store.booking.StartsAt, EndsAt: store.booking.EndsAt,
		},
	}
	req := httptest.NewRequest(http.MethodPost, "/api/admin/scheduling/bookings/booking-1/reschedule", nil)
	if _, err := h.adminReschedule(req, adminStore, &identitykit.Profile{ID: "admin-1"}, audit.RequestMetaFromRequest(req), "booking-1", now.Add(3*time.Hour).Format(time.RFC3339), "move"); !errors.Is(err, errAdminNotFound) {
		t.Fatalf("adminReschedule on suspended owner err = %v, want errAdminNotFound", err)
	}
}

// The owner and manage routes refuse to move a meeting that already ended; the
// admin action did not, and mailed the invitee a new time for it.
func TestAdminRescheduleRefusesAnEndedBooking(t *testing.T) {
	now := time.Now().UTC()
	h := NewHandler(&manageViewStore{}, nil, nil, nil)
	adminStore := stubAdminSchedulingStore{
		booking: &AdminBooking{
			ID: "booking-1", EventTypeID: "event-1", Status: "confirmed",
			StartsAt: now.Add(-2 * time.Hour), EndsAt: now.Add(-time.Hour),
		},
	}
	req := httptest.NewRequest(http.MethodPost, "/api/admin/scheduling/bookings/booking-1/reschedule", nil)
	if _, err := h.adminReschedule(req, adminStore, &identitykit.Profile{ID: "admin-1"}, audit.RequestMetaFromRequest(req), "booking-1", now.Add(3*time.Hour).Format(time.RFC3339), "move"); !errors.Is(err, errAdminConflict) {
		t.Fatalf("adminReschedule on an ended booking err = %v, want errAdminConflict", err)
	}
}
