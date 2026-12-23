package calendly

import (
	"bytes"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestDeleteEventTypeQuerySoftArchives(t *testing.T) {
	raw, err := os.ReadFile("../../../../db/queries/calendly/calendly.sql")
	if err != nil {
		t.Fatal(err)
	}
	const marker = "-- name: DeleteCalendlyEventType :execrows"
	start := strings.Index(string(raw), marker)
	if start < 0 {
		t.Fatalf("missing %q query", marker)
	}
	block := string(raw)[start:]
	if next := strings.Index(block[1:], "\n-- name:"); next >= 0 {
		block = block[:next+1]
	}
	normalized := strings.Join(strings.Fields(strings.ToLower(block)), " ")
	for _, required := range []string{
		"update crm_ops.calendly_event_types",
		"link_enabled = false",
		"status = 'archived'",
	} {
		if !strings.Contains(normalized, required) {
			t.Fatalf("soft-archive query missing %q: %s", required, block)
		}
	}
	if strings.Contains(normalized, "delete from") {
		t.Fatalf("event-type removal must preserve bookings: %s", block)
	}
}

func TestManageTokenResponsesArePrivateNoStore(t *testing.T) {
	store, booking := bookingContractFixture()
	mux := bookingContractMux(store, booking.OwnerProfileID)
	for _, path := range []string{
		"/api/calendly/manage/" + booking.ManageToken,
		"/api/calendly/manage/" + booking.ManageToken + "/calendar.ics",
	} {
		t.Run(path, func(t *testing.T) {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			cacheControl := rec.Header().Get("Cache-Control")
			if !strings.Contains(cacheControl, "private") || !strings.Contains(cacheControl, "no-store") {
				t.Fatalf("Cache-Control=%q want private and no-store", cacheControl)
			}
			if got := rec.Header().Get("Pragma"); got != "no-cache" {
				t.Fatalf("Pragma=%q want no-cache", got)
			}
		})
	}
}

func TestLogNotifierRedactsInviteeEmail(t *testing.T) {
	var output bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&output, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	logNotifier{}.Notify(t.Context(), NotificationEvent{
		Kind:      NotifyCreated,
		Booking:   Booking{ID: "booking-1", InviteeEmail: "private@example.com"},
		EventType: EventType{Title: "Intro Call"},
	})
	if strings.Contains(output.String(), "private@example.com") {
		t.Fatalf("notification log leaked invitee email: %s", output.String())
	}
	if !strings.Contains(output.String(), "booking-1") {
		t.Fatalf("notification log lost non-sensitive booking identifier: %s", output.String())
	}
}
