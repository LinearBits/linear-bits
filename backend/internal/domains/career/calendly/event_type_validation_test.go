package calendly

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestOwnerTimezoneRefusesNamesTheBookingPageCannotUse(t *testing.T) {
	for _, tz := range []string{"Local", "Mars/Olympus_Mons", "../etc/passwd"} {
		if _, ok := ownerTimezone(tz); ok {
			t.Errorf("ownerTimezone(%q) accepted", tz)
		}
		if got := sanitizeTimezone(tz); got != "UTC" {
			t.Errorf("sanitizeTimezone(%q) = %q, want UTC", tz, got)
		}
	}
	if got, ok := ownerTimezone("  "); !ok || got != "UTC" {
		t.Errorf("blank timezone = %q, %v; want UTC default", got, ok)
	}
	if got, ok := ownerTimezone(" America/New_York "); !ok || got != "America/New_York" {
		t.Errorf("valid timezone = %q, %v", got, ok)
	}
}

func TestEventTypePatchRejectsInvalidTimezoneAndColor(t *testing.T) {
	tz := "Local"
	if _, msg := (eventTypePatchBody{Timezone: &tz}).patch(); msg != "invalid timezone" {
		t.Fatalf("timezone msg = %q", msg)
	}
	for _, color := range []string{"red;background:url(//x)", "#12345", "rgb(1,2,3)", "Blue"} {
		c := color
		if _, msg := (eventTypePatchBody{Color: &c}).patch(); msg != "invalid color" {
			t.Errorf("color %q msg = %q", color, msg)
		}
	}
	for _, color := range []string{"", "#3b82f6", "#FFF", "#11223344", "accent-2"} {
		c := color
		patch, msg := (eventTypePatchBody{Color: &c}).patch()
		if msg != "" || patch.Color == nil || *patch.Color != color {
			t.Errorf("color %q rejected: %q", color, msg)
		}
	}
}

func TestCreateEventTypeRejectsInvalidColor(t *testing.T) {
	store, bk := bookingContractFixture()
	mux := bookingContractMux(store, bk.OwnerProfileID)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/calendly/event-types",
		strings.NewReader(`{"title":"Intro","color":"red;background:url(//x)"}`)))
	if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), "invalid color") {
		t.Fatalf("status=%d body=%s; want 400 invalid color", rec.Code, rec.Body.String())
	}
}

type analyticsZoneStore struct {
	bookingContractStore
	gotTZ string
}

func (s *analyticsZoneStore) BookingStats(context.Context, string) (*Stats, error) {
	return &Stats{}, nil
}

func (s *analyticsZoneStore) BookingsDaily(_ context.Context, _ string, tz string) ([]DayCount, error) {
	s.gotTZ = tz
	return []DayCount{}, nil
}

func TestAnalyticsBucketsTrendInTheViewerZone(t *testing.T) {
	for _, tc := range []struct{ query, want string }{
		{"?tz=America%2FLos_Angeles", "America/Los_Angeles"},
		{"?tz=Local", "UTC"},
		{"", "UTC"},
	} {
		store := &analyticsZoneStore{}
		h := NewHandler(store, bookingContractAuth{ownerID: "owner-1"}, nil, nil)
		mux := http.NewServeMux()
		h.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/calendly/analytics"+tc.query, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("%q: status=%d body=%s", tc.query, rec.Code, rec.Body.String())
		}
		if store.gotTZ != tc.want {
			t.Errorf("%q: tz = %q, want %q", tc.query, store.gotTZ, tc.want)
		}
	}
}

func TestAdminWriteErrorNamesAnUnavailableSlot(t *testing.T) {
	rec := httptest.NewRecorder()
	adminWriteError(rec, ErrSlotTaken)
	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "that time is not available") {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}
