package calendly

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type bookingContractAuth struct {
	ownerID string
}

func (a bookingContractAuth) ProfileFromRequest(
	context.Context,
	*http.Request,
) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: a.ownerID, IsAnonymous: false}, 0, ""
}

type bookingContractLinks struct{}

func (bookingContractLinks) OwnsJob(context.Context, string, string) (bool, error) {
	return true, nil
}

func (bookingContractLinks) OwnsApplication(context.Context, string, string) (bool, error) {
	return true, nil
}

func (bookingContractLinks) OwnsInterviewSession(context.Context, string, string) (bool, error) {
	return true, nil
}

type bookingContractStore struct {
	Store
	booking     Booking
	eventType   EventType
	lastOwnerID string
	// listCopies, when set, makes ListBookings return that many copies of
	// booking — enough to reach the query's row cap.
	listCopies int
}

func (s *bookingContractStore) ListBookings(_ context.Context, ownerID string) ([]Booking, error) {
	s.lastOwnerID = ownerID
	if ownerID != s.booking.OwnerProfileID {
		return []Booking{}, nil
	}
	if s.listCopies > 0 {
		out := make([]Booking, s.listCopies)
		for i := range out {
			out[i] = s.booking
		}
		return out, nil
	}
	return []Booking{s.booking}, nil
}

func (s *bookingContractStore) GetBooking(_ context.Context, id, ownerID string) (*Booking, error) {
	s.lastOwnerID = ownerID
	if id != s.booking.ID || ownerID != s.booking.OwnerProfileID {
		return nil, nil
	}
	bk := s.booking
	return &bk, nil
}

func (s *bookingContractStore) LinkBookingJob(
	_ context.Context,
	id, ownerID, jobID, applicationID string,
) (*Booking, bool, error) {
	s.lastOwnerID = ownerID
	if id != s.booking.ID || ownerID != s.booking.OwnerProfileID {
		return nil, false, nil
	}
	bk := s.booking
	bk.JobID = jobID
	bk.ApplicationID = applicationID
	return &bk, true, nil
}

func (s *bookingContractStore) LinkBookingInterview(
	_ context.Context,
	id, ownerID, interviewSessionID string,
) (*Booking, bool, error) {
	s.lastOwnerID = ownerID
	if id != s.booking.ID || ownerID != s.booking.OwnerProfileID {
		return nil, false, nil
	}
	bk := s.booking
	bk.InterviewSessionID = interviewSessionID
	return &bk, true, nil
}

func (s *bookingContractStore) GetBookingByToken(_ context.Context, manageToken string) (*Booking, error) {
	if manageToken != s.booking.ManageToken {
		return nil, nil
	}
	bk := s.booking
	return &bk, nil
}

func (s *bookingContractStore) GetEventTypeByID(_ context.Context, id string) (*EventType, error) {
	if id != s.eventType.ID {
		return nil, nil
	}
	et := s.eventType
	return &et, nil
}

func bookingContractFixture() (*bookingContractStore, Booking) {
	bk := Booking{
		ID:              "booking-1",
		EventTypeID:     "event-1",
		OwnerProfileID:  "owner-1",
		StartsAt:        time.Date(2026, 8, 1, 15, 0, 0, 0, time.UTC),
		EndsAt:          time.Date(2026, 8, 1, 15, 30, 0, 0, time.UTC),
		InviteeName:     "Ada Lovelace",
		InviteeEmail:    "ada@example.com",
		InviteeTimezone: "America/New_York",
		Status:          "confirmed",
		ManageToken:     "secret-manage-token",
		UpdatedAt:       time.Date(2026, 7, 29, 12, 0, 0, 0, time.UTC),
	}
	return &bookingContractStore{
		booking: bk,
		eventType: EventType{
			ID:             bk.EventTypeID,
			OwnerProfileID: bk.OwnerProfileID,
			Title:          "Intro Call",
		},
	}, bk
}

func bookingContractMux(store *bookingContractStore, ownerID string) *http.ServeMux {
	h := NewHandler(store, bookingContractAuth{ownerID: ownerID}, nil, nil)
	h.SetLinkTargetVerifier(bookingContractLinks{})
	h.publicBaseURL = "https://app.example.com"
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestOwnerCannotCancelAnEndedBooking(t *testing.T) {
	store, bk := bookingContractFixture()
	store.booking.EndsAt = time.Now().UTC().Add(-time.Minute)
	mux := bookingContractMux(store, bk.OwnerProfileID)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPatch,
		"/api/calendly/bookings/"+bk.ID,
		strings.NewReader(`{"action":"cancel"}`),
	))
	if rec.Code != http.StatusConflict {
		t.Fatalf("status=%d want conflict: %s", rec.Code, rec.Body.String())
	}
}

func TestOwnerBookingListRedactsManageToken(t *testing.T) {
	store, bk := bookingContractFixture()
	mux := bookingContractMux(store, bk.OwnerProfileID)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/calendly/bookings", nil))

	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), bk.ManageToken) {
		t.Fatalf("owner booking list leaked manage token: %s", rec.Body.String())
	}
	var response struct {
		Bookings []map[string]any `json:"bookings"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if len(response.Bookings) != 1 {
		t.Fatalf("bookings=%d want 1", len(response.Bookings))
	}
	if _, exists := response.Bookings[0]["manageToken"]; exists {
		t.Fatalf("owner booking list contains manageToken field: %s", rec.Body.String())
	}
}

func TestOwnerBookingListReportsTruncation(t *testing.T) {
	for _, tc := range []struct {
		copies int
		want   bool
	}{
		{copies: 1, want: false},
		{copies: listBookingsLimit, want: false},
		{copies: listBookingsLimit + 1, want: true},
	} {
		store, bk := bookingContractFixture()
		store.listCopies = tc.copies
		mux := bookingContractMux(store, bk.OwnerProfileID)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/calendly/bookings", nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("copies=%d status=%d body=%s", tc.copies, rec.Code, rec.Body.String())
		}
		var response struct {
			Bookings []map[string]any `json:"bookings"`
			HasMore  *bool            `json:"hasMore"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
			t.Fatalf("decode response: %v", err)
		}
		if response.HasMore == nil {
			t.Fatalf("copies=%d: hasMore missing", tc.copies)
		}
		if *response.HasMore != tc.want {
			t.Fatalf("copies=%d: hasMore=%v want %v", tc.copies, *response.HasMore, tc.want)
		}
		if len(response.Bookings) > listBookingsLimit {
			t.Fatalf("copies=%d: returned %d bookings, cap is %d", tc.copies, len(response.Bookings), listBookingsLimit)
		}
	}
}

func TestOwnerBookingLinkResponsesRedactManageToken(t *testing.T) {
	tests := []struct {
		name       string
		body       string
		wantFields map[string]string
	}{
		{
			name: "link job",
			body: `{
				"action":"linkJob",
				"jobId":"job-1",
				"applicationId":"application-1"
			}`,
			wantFields: map[string]string{
				"jobId":         "job-1",
				"applicationId": "application-1",
			},
		},
		{
			name: "link interview",
			body: `{
				"action":"linkInterview",
				"interviewSessionId":"interview-1"
			}`,
			wantFields: map[string]string{
				"interviewSessionId": "interview-1",
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			store, bk := bookingContractFixture()
			mux := bookingContractMux(store, bk.OwnerProfileID)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(
				http.MethodPatch,
				"/api/calendly/bookings/"+bk.ID,
				strings.NewReader(tt.body),
			))

			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			if strings.Contains(rec.Body.String(), bk.ManageToken) {
				t.Fatalf("owner booking response leaked manage token: %s", rec.Body.String())
			}
			var response struct {
				Booking map[string]any `json:"booking"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
				t.Fatalf("decode response: %v", err)
			}
			if _, exists := response.Booking["manageToken"]; exists {
				t.Fatalf("owner booking response contains manageToken field: %s", rec.Body.String())
			}
			for field, want := range tt.wantFields {
				if got := response.Booking[field]; got != want {
					t.Errorf("%s=%v want %q", field, got, want)
				}
			}
		})
	}
}

func TestOwnerBookingICSRedactsManageCapability(t *testing.T) {
	store, bk := bookingContractFixture()
	mux := bookingContractMux(store, bk.OwnerProfileID)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodGet,
		"/api/calendly/bookings/"+bk.ID+"/calendar.ics",
		nil,
	))

	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	body := rec.Body.String()
	if !strings.Contains(body, "BEGIN:VCALENDAR") {
		t.Fatalf("response is not an ICS calendar: %s", body)
	}
	if strings.Contains(body, bk.ManageToken) || strings.Contains(body, "Reschedule or cancel:") {
		t.Fatalf("owner ICS leaked manage capability: %s", body)
	}
}

func TestOwnerBookingICSDeniesCrossOwner(t *testing.T) {
	store, bk := bookingContractFixture()
	mux := bookingContractMux(store, "other-owner")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodGet,
		"/api/calendly/bookings/"+bk.ID+"/calendar.ics",
		nil,
	))

	if rec.Code != http.StatusNotFound {
		t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusNotFound, rec.Body.String())
	}
	if store.lastOwnerID != "other-owner" {
		t.Fatalf("booking lookup owner=%q want other-owner", store.lastOwnerID)
	}
}

func TestPublicManageTokenICSRemainsAvailable(t *testing.T) {
	store, bk := bookingContractFixture()
	mux := bookingContractMux(store, "other-owner")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodGet,
		"/api/calendly/manage/"+bk.ManageToken+"/calendar.ics",
		nil,
	))

	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	body := strings.ReplaceAll(rec.Body.String(), "\r\n ", "")
	if !strings.Contains(body, "https://app.example.com/manage/"+bk.ManageToken) {
		t.Fatalf("public ICS lost manage URL: %s", rec.Body.String())
	}
}
