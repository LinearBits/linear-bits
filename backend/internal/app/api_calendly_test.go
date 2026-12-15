package app

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Integration test for the calendly scheduling domain — skipped unless
// DATABASE_URL is set. Exercises owner CRUD, the public token booking flow,
// double-book rejection, reschedule/cancel, owner isolation, and token rotation.
func TestCalendlyBookingFlow(t *testing.T) {
	dbURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if dbURL == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", dbURL)
	t.Setenv("RUN_MIGRATIONS", "true")

	ctx := context.Background()
	svc, err := Open(ctx, config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled service")
	}
	defer svc.Close()

	mux := http.NewServeMux()
	svc.Register(mux)
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	owner, _ := newSignedInClient(t, ts.URL,
		fmt.Sprintf("calendly-%d@example.com", time.Now().UnixNano()),
		"Calendly Owner",
	)

	// No session → owner routes require auth.
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/event-types", nil, ""); r.status != http.StatusUnauthorized {
		t.Fatalf("event-types without session: %d (want 401)", r.status)
	}

	// Create an event type.
	create := doJSON(t, ts.URL, http.MethodPost, "/api/calendly/event-types", owner,
		`{"title":"Intro Call","durationMinutes":30,"minNoticeMin":0,"maxAdvanceDays":30,"location":"https://meet.google.com/private-room"}`)
	if create.status != http.StatusCreated {
		t.Fatalf("create event type: %d", create.status)
	}
	et, _ := create.body["eventType"].(map[string]any)
	id, _ := et["id"].(string)
	token, _ := et["publicToken"].(string)
	if id == "" || token == "" {
		t.Fatalf("create: missing id/token in %v", create.body)
	}
	defer func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		if _, err := svc.db.Pool().Exec(cleanupCtx, `delete from crm_ops.calendly_event_types where id = $1::uuid`, id); err != nil {
			t.Errorf("cleanup event type: %v", err)
		}
	}()
	if et["title"] != "Intro Call" || et["durationMinutes"].(float64) != 30 {
		t.Fatalf("create: unexpected event type %v", et)
	}

	// Set a 7-day weekly availability (09:00–17:00 every day).
	rules := `{"rules":[`
	for d := 0; d <= 6; d++ {
		if d > 0 {
			rules += ","
		}
		rules += `{"dayOfWeek":` + itoa(d) + `,"startMinute":540,"endMinute":1020}`
	}
	rules += `]}`
	if r := doJSON(t, ts.URL, http.MethodPut, "/api/calendly/availability/rules", owner, rules); r.status != http.StatusOK {
		t.Fatalf("set rules: %d", r.status)
	}

	// Public projection — sanitized, no owner/id leakage.
	pub := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/book/"+token, nil, "")
	if pub.status != http.StatusOK {
		t.Fatalf("public event type: %d", pub.status)
	}
	pet, _ := pub.body["eventType"].(map[string]any)
	if pet["title"] != "Intro Call" {
		t.Fatalf("public: title = %v", pet["title"])
	}
	if pet["location"] != "Google Meet" {
		t.Fatalf("public: location = %v, want provider label without private URL", pet["location"])
	}
	for _, leaked := range []string{"ownerProfileId", "id", "publicToken"} {
		if _, ok := pet[leaked]; ok {
			t.Fatalf("public: leaked field %q", leaked)
		}
	}

	// Slots for a mid-week window.
	from := time.Now().UTC().Add(24 * time.Hour).Format("2006-01-02")
	to := time.Now().UTC().Add(4 * 24 * time.Hour).Format("2006-01-02")
	slotsRes := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/book/"+token+"/slots?from="+from+"&to="+to, nil, "")
	if slotsRes.status != http.StatusOK {
		t.Fatalf("slots: %d", slotsRes.status)
	}
	slot0 := firstSlotStart(t, slotsRes)

	// Reserve it.
	reserve := doJSON(t, ts.URL, http.MethodPost, "/api/calendly/book/"+token+"/reserve", nil,
		`{"startsAt":"`+slot0+`","name":"Ada Lovelace","email":"ada@example.com","phone":"+15550000000"}`)
	if reserve.status != http.StatusCreated {
		t.Fatalf("reserve: %d body %v", reserve.status, reserve.body)
	}
	booking, _ := reserve.body["booking"].(map[string]any)
	manageToken, _ := booking["manageToken"].(string)
	if manageToken == "" {
		t.Fatalf("reserve: missing manageToken in %v", reserve.body)
	}
	if booking["location"] != "https://meet.google.com/private-room" {
		t.Fatalf("reserve: private location not revealed after booking: %v", booking["location"])
	}

	// Double-book the same slot → 409.
	if r := doJSON(t, ts.URL, http.MethodPost, "/api/calendly/book/"+token+"/reserve", nil,
		`{"startsAt":"`+slot0+`","name":"Grace","email":"grace@example.com"}`); r.status != http.StatusConflict {
		t.Fatalf("double book: %d (want 409)", r.status)
	}

	// Owner sees the booking.
	bookings := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/bookings", owner, "")
	if bookings.status != http.StatusOK {
		t.Fatalf("list bookings: %d", bookings.status)
	}
	list, _ := bookings.body["bookings"].([]any)
	if !bookingsContainEmail(list, "ada@example.com") {
		t.Fatalf("owner bookings missing reservation: %v", bookings.body)
	}

	// Manage view resolves via manage token.
	mg := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/manage/"+manageToken, nil, "")
	if mg.status != http.StatusOK {
		t.Fatalf("manage get: %d", mg.status)
	}
	mgBooking, _ := mg.body["booking"].(map[string]any)
	if mgBooking["status"] != "confirmed" {
		t.Fatalf("manage: status = %v", mgBooking["status"])
	}
	mgEvent, _ := mg.body["eventType"].(map[string]any)
	if mgEvent["location"] != "https://meet.google.com/private-room" {
		t.Fatalf("manage: private location missing behind capability token: %v", mgEvent["location"])
	}

	// Reschedule to a different free slot.
	mgSlots := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/manage/"+manageToken+"/slots?from="+from+"&to="+to, nil, "")
	if mgSlots.status != http.StatusOK {
		t.Fatalf("manage slots: %d", mgSlots.status)
	}
	slot1 := pickDifferentSlot(t, mgSlots, slot0)
	resched := doJSON(t, ts.URL, http.MethodPost, "/api/calendly/manage/"+manageToken+"/reschedule", nil,
		`{"startsAt":"`+slot1+`"}`)
	if resched.status != http.StatusOK {
		t.Fatalf("reschedule: %d body %v", resched.status, resched.body)
	}

	// Owner isolation — a different account cannot mutate the event type.
	other, _ := newSignedInClient(t, ts.URL,
		fmt.Sprintf("calendly-other-%d@example.com", time.Now().UnixNano()),
		"Other Calendly Owner",
	)
	otherList := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/event-types", other, "")
	if items, _ := otherList.body["eventTypes"].([]any); len(items) != 0 {
		t.Fatalf("other guest sees %d event types (want 0)", len(items))
	}
	if r := doJSON(t, ts.URL, http.MethodPatch, "/api/calendly/event-types/"+id, other, `{"title":"Hijack"}`); r.status != http.StatusNotFound {
		t.Fatalf("patch by other: %d (want 404)", r.status)
	}

	// Rotate the token — the old link stops resolving.
	rot := doJSON(t, ts.URL, http.MethodPost, "/api/calendly/event-types/"+id+"/rotate-token", owner, "")
	rotEt, _ := rot.body["eventType"].(map[string]any)
	newToken, _ := rotEt["publicToken"].(string)
	if rot.status != http.StatusOK || newToken == "" || newToken == token {
		t.Fatalf("rotate: status %d token %q", rot.status, newToken)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/book/"+token, nil, ""); r.status != http.StatusNotFound {
		t.Fatalf("public with old token after rotate: %d (want 404)", r.status)
	}

	// Disable the link — public GET 404s.
	if r := doJSON(t, ts.URL, http.MethodPatch, "/api/calendly/event-types/"+id, owner, `{"linkEnabled":false}`); r.status != http.StatusOK {
		t.Fatalf("disable link: %d", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/book/"+newToken, nil, ""); r.status != http.StatusNotFound {
		t.Fatalf("public after disable: %d (want 404)", r.status)
	}

	// Archiving stops new bookings and rescheduling without destroying an
	// invitee's private manage, calendar, or cancellation capabilities.
	if r := doJSON(t, ts.URL, http.MethodPatch, "/api/calendly/event-types/"+id, owner, `{"linkEnabled":true}`); r.status != http.StatusOK {
		t.Fatalf("re-enable link before archive: %d", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodDelete, "/api/calendly/event-types/"+id, owner, ""); r.status != http.StatusOK || r.body["deleted"] != true {
		t.Fatalf("archive event type: %d body %v", r.status, r.body)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/book/"+newToken, nil, ""); r.status != http.StatusNotFound {
		t.Fatalf("public after archive: %d (want 404)", r.status)
	}
	archivedManage := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/manage/"+manageToken, nil, "")
	if archivedManage.status != http.StatusOK || archivedManage.body["canReschedule"] != false {
		t.Fatalf("manage after archive: %d body %v", archivedManage.status, archivedManage.body)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/manage/"+manageToken+"/slots?from="+from+"&to="+to, nil, ""); r.status != http.StatusNotFound {
		t.Fatalf("manage slots after archive: %d (want 404)", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/calendly/manage/"+manageToken+"/calendar.ics", nil, ""); r.status != http.StatusOK {
		t.Fatalf("calendar after archive: %d", r.status)
	}
	cancel := doJSON(t, ts.URL, http.MethodPost, "/api/calendly/manage/"+manageToken+"/cancel", nil, "")
	if cancel.status != http.StatusOK || cancel.body["canceled"] != true {
		t.Fatalf("cancel after archive: %d body %v", cancel.status, cancel.body)
	}
}

// TestCalendlyBookingInheritsJob verifies a booking on a job-linked event type
// carries the event type's job_id through the public reserve path.
func TestCalendlyRejectsDetachedJobLink(t *testing.T) {
	dbURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if dbURL == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", dbURL)
	t.Setenv("RUN_MIGRATIONS", "true")

	ctx := context.Background()
	svc, err := Open(ctx, config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled service")
	}
	defer svc.Close()

	mux := http.NewServeMux()
	svc.Register(mux)
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	owner, _ := newSignedInClient(t, ts.URL,
		fmt.Sprintf("calendly-job-%d@example.com", time.Now().UnixNano()),
		"Calendly Job Owner",
	)
	jobID := insertTestJob(t, svc)

	create := doJSON(t, ts.URL, http.MethodPost, "/api/calendly/event-types", owner,
		`{"title":"Onsite","durationMinutes":30,"minNoticeMin":0,"maxAdvanceDays":30,"jobId":"`+jobID+`","jobTitle":"Staff Engineer","jobCompany":"Acme"}`)
	if create.status != http.StatusForbidden || create.body["error"] != "job not found" {
		t.Fatalf("detached Jobs link: %d body %v", create.status, create.body)
	}
}

// insertTestJob returns an opaque UUID for Calendly job-link fields. Job catalog
// rows live on linear-pad-jobs now; Calendly only stores the id as metadata.
func insertTestJob(t *testing.T, _ *Service) string {
	t.Helper()
	return fmt.Sprintf("00000000-0000-4000-8000-%012d", time.Now().UnixNano()%1_000_000_000_000)
}

func itoa(i int) string {
	return string(rune('0' + i))
}

func firstSlotStart(t *testing.T, res jsonResult) string {
	t.Helper()
	slots, _ := res.body["slots"].([]any)
	if len(slots) == 0 {
		t.Fatalf("expected slots, got %v", res.body)
	}
	m, _ := slots[0].(map[string]any)
	s, _ := m["startUtc"].(string)
	if s == "" {
		t.Fatalf("slot missing startUtc: %v", slots[0])
	}
	return s
}

func pickDifferentSlot(t *testing.T, res jsonResult, exclude string) string {
	t.Helper()
	slots, _ := res.body["slots"].([]any)
	for _, s := range slots {
		m, _ := s.(map[string]any)
		v, _ := m["startUtc"].(string)
		if v != "" && v != exclude {
			return v
		}
	}
	t.Fatalf("no alternative slot found (excluding %s): %v", exclude, res.body)
	return ""
}

func bookingsContainEmail(list []any, email string) bool {
	for _, b := range list {
		m, _ := b.(map[string]any)
		if m["inviteeEmail"] == email {
			return true
		}
	}
	return false
}
