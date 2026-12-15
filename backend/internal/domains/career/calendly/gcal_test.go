package calendly

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"golang.org/x/oauth2"
)

// fakeGoogle stands in for Google's OAuth and Calendar endpoints.
type fakeGoogle struct {
	mu            sync.Mutex
	busy          [][2]time.Time
	failFreeBusy  bool
	revokedGrant  bool
	events        map[string]map[string]any // calendar/event -> body
	deleted       map[string]bool
	bearerSeen    []string
	refreshes     int
	revokes       []string
	exchangeScope string
	deleteStatus  int
}

func newFakeGoogle(t *testing.T) *fakeGoogle {
	t.Helper()
	g := &fakeGoogle{events: map[string]map[string]any{}, deleted: map[string]bool{}, exchangeScope: strings.Join(googleCalendarScopes, " ")}
	srv := httptest.NewServer(http.HandlerFunc(g.serve))
	t.Cleanup(srv.Close)
	prevAuth, prevToken, prevRevoke, prevAPI := googleCalendarAuthURL, googleCalendarTokenURL, googleCalendarRevokeURL, googleCalendarAPIBase
	googleCalendarAuthURL = srv.URL + "/auth"
	googleCalendarTokenURL = srv.URL + "/token"
	googleCalendarRevokeURL = srv.URL + "/revoke"
	googleCalendarAPIBase = srv.URL + "/calendar/v3"
	t.Cleanup(func() {
		googleCalendarAuthURL, googleCalendarTokenURL, googleCalendarRevokeURL, googleCalendarAPIBase = prevAuth, prevToken, prevRevoke, prevAPI
	})
	t.Setenv("API_PUBLIC_URL", "http://localhost:8070")
	t.Setenv("APP_URL", "http://localhost:4321")
	t.Setenv("COOKIE_CROSS_SITE", "")
	t.Setenv("GOOGLE_CALENDAR_CLIENT_ID", "client-id")
	t.Setenv("GOOGLE_CALENDAR_CLIENT_SECRET", "client-secret")
	t.Setenv("SECRETS_ENCRYPTION_KEY", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")
	return g
}

func (g *fakeGoogle) serve(w http.ResponseWriter, r *http.Request) {
	g.mu.Lock()
	defer g.mu.Unlock()
	writeJSON := func(status int, v any) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_ = json.NewEncoder(w).Encode(v)
	}
	if auth := r.Header.Get("Authorization"); auth != "" {
		g.bearerSeen = append(g.bearerSeen, strings.TrimPrefix(auth, "Bearer "))
	}
	path := r.URL.Path
	switch {
	case path == "/token":
		_ = r.ParseForm()
		if r.Form.Get("grant_type") == "refresh_token" {
			g.refreshes++
			if g.revokedGrant {
				writeJSON(http.StatusBadRequest, map[string]string{"error": "invalid_grant"})
				return
			}
			writeJSON(http.StatusOK, map[string]any{"access_token": "at-refreshed", "expires_in": 3600, "token_type": "Bearer"})
			return
		}
		writeJSON(http.StatusOK, map[string]any{
			"access_token": "at-new", "refresh_token": "rt-new", "expires_in": 3600,
			"token_type": "Bearer", "scope": g.exchangeScope,
		})
	case path == "/revoke":
		_ = r.ParseForm()
		g.revokes = append(g.revokes, r.Form.Get("token"))
		w.WriteHeader(http.StatusOK)
	case path == "/calendar/v3/users/me/calendarList/primary":
		writeJSON(http.StatusOK, map[string]any{"id": "owner@example.com", "primary": true, "accessRole": "owner"})
	case path == "/calendar/v3/users/me/calendarList":
		writeJSON(http.StatusOK, map[string]any{"items": []map[string]any{
			{"id": "team@group.calendar.google.com", "summary": "Team", "accessRole": "reader"},
			{"id": "owner@example.com", "summary": "Me", "primary": true, "accessRole": "owner"},
		}})
	case path == "/calendar/v3/freeBusy":
		if g.failFreeBusy {
			writeJSON(http.StatusInternalServerError, map[string]string{"error": "backend"})
			return
		}
		busy := []map[string]string{}
		for _, b := range g.busy {
			busy = append(busy, map[string]string{"start": b[0].Format(time.RFC3339), "end": b[1].Format(time.RFC3339)})
		}
		writeJSON(http.StatusOK, map[string]any{"calendars": map[string]any{"primary": map[string]any{"busy": busy}}})
	case strings.HasPrefix(path, "/calendar/v3/calendars/"):
		rest := strings.TrimPrefix(path, "/calendar/v3/calendars/")
		parts := strings.Split(rest, "/")
		cal, _ := url.PathUnescape(parts[0])
		var body map[string]any
		raw, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(raw, &body)
		if r.Method == http.MethodPost && len(parts) == 2 {
			id, _ := body["id"].(string)
			key := cal + "/" + id
			if _, exists := g.events[key]; exists || g.deleted[key] {
				writeJSON(http.StatusConflict, map[string]string{"error": "duplicate"})
				return
			}
			g.events[key] = body
			writeJSON(http.StatusOK, body)
			return
		}
		key := cal + "/" + parts[2]
		switch r.Method {
		case http.MethodPatch:
			existing, ok := g.events[key]
			if !ok && !g.deleted[key] {
				writeJSON(http.StatusNotFound, map[string]string{"error": "notFound"})
				return
			}
			if existing == nil {
				existing = map[string]any{}
			}
			for k, v := range body {
				existing[k] = v
			}
			delete(g.deleted, key)
			g.events[key] = existing
			writeJSON(http.StatusOK, existing)
		case http.MethodDelete:
			if g.deleteStatus != 0 {
				writeJSON(g.deleteStatus, map[string]string{"error": "delete failed"})
				return
			}
			if _, ok := g.events[key]; !ok {
				writeJSON(http.StatusGone, map[string]string{"error": "deleted"})
				return
			}
			delete(g.events, key)
			g.deleted[key] = true
			w.WriteHeader(http.StatusNoContent)
		}
	default:
		http.NotFound(w, r)
	}
}

// gcalStore is an in-memory googleCalendarStore over the all-day schedule.
type gcalStore struct {
	allDayStore
	mu         sync.Mutex
	conn       *googleCalendarConnection
	states     map[string]googleCalendarOAuthState
	mapping    map[string]bookingCalendarEvent
	bookings   map[string]Booking
	eventTypes map[string]EventType
	booked     []Slot
	enqueued   int
	reauth     string
}

func newGCalStore() *gcalStore {
	return &gcalStore{
		states: map[string]googleCalendarOAuthState{}, mapping: map[string]bookingCalendarEvent{},
		bookings: map[string]Booking{}, eventTypes: map[string]EventType{},
	}
}

func (s *gcalStore) ConfirmedBookingsInRange(context.Context, string, time.Time, time.Time) ([]Slot, error) {
	return s.booked, nil
}

func (s *gcalStore) GetBooking(_ context.Context, id, owner string) (*Booking, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	bk, ok := s.bookings[id]
	if !ok || bk.OwnerProfileID != owner {
		return nil, nil
	}
	return &bk, nil
}

func (s *gcalStore) GetEventTypeByID(_ context.Context, id string) (*EventType, error) {
	et, ok := s.eventTypes[id]
	if !ok {
		return nil, nil
	}
	return &et, nil
}

func (s *gcalStore) GoogleCalendarConnection(_ context.Context, profileID string) (*googleCalendarConnection, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.conn == nil || s.conn.ProfileID != profileID {
		return nil, nil
	}
	c := *s.conn
	return &c, nil
}

func (s *gcalStore) SaveGoogleCalendarConnection(_ context.Context, c googleCalendarConnection) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	c.Status, c.CheckConflicts, c.AddBookings = googleCalendarStatusActive, true, true
	c.ConflictCalendarIDs, c.WriteCalendarID, c.ConnectedAt = []string{"primary"}, "primary", time.Now()
	s.conn = &c
	return nil
}

func (s *gcalStore) UpdateGoogleCalendarCredential(_ context.Context, _ string, previous, next []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.conn != nil && string(s.conn.CredentialsEnc) == string(previous) {
		s.conn.CredentialsEnc = next
	}
	return nil
}

func (s *gcalStore) MarkGoogleCalendarReauth(_ context.Context, _ string, message string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.reauth = message
	if s.conn != nil {
		s.conn.Status = googleCalendarStatusReauth
	}
	return nil
}

func (s *gcalStore) UpdateGoogleCalendarSettings(_ context.Context, _ string, p googleCalendarSettingsPatch) (*googleCalendarConnection, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.conn == nil {
		return nil, nil
	}
	if p.CheckConflicts != nil {
		s.conn.CheckConflicts = *p.CheckConflicts
	}
	if p.ConflictCalendarIDs != nil {
		s.conn.ConflictCalendarIDs = *p.ConflictCalendarIDs
	}
	if p.AddBookings != nil {
		s.conn.AddBookings = *p.AddBookings
	}
	if p.WriteCalendarID != nil {
		s.conn.WriteCalendarID = *p.WriteCalendarID
	}
	c := *s.conn
	return &c, nil
}

func (s *gcalStore) DeleteGoogleCalendarConnection(context.Context, string) (*googleCalendarConnection, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	c := s.conn
	s.conn = nil
	return c, nil
}

func (s *gcalStore) SaveGoogleCalendarOAuthState(_ context.Context, hash []byte, st googleCalendarOAuthState) error {
	s.states[string(hash)] = st
	return nil
}

func (s *gcalStore) ConsumeGoogleCalendarOAuthState(_ context.Context, hash []byte) (*googleCalendarOAuthState, error) {
	st, ok := s.states[string(hash)]
	if !ok {
		return nil, nil
	}
	delete(s.states, string(hash))
	return &st, nil
}

func (s *gcalStore) BookingCalendarEvent(_ context.Context, id string) (*bookingCalendarEvent, error) {
	ev, ok := s.mapping[id]
	if !ok {
		return nil, nil
	}
	return &ev, nil
}

func (s *gcalStore) SaveBookingCalendarEvent(_ context.Context, ev bookingCalendarEvent) error {
	s.mapping[ev.BookingID] = ev
	return nil
}

func (s *gcalStore) DeleteBookingCalendarEvent(_ context.Context, id string) error {
	delete(s.mapping, id)
	return nil
}

func (s *gcalStore) EnqueueUpcomingCalendarSync(context.Context, string, time.Time) (int64, error) {
	s.enqueued++
	return 1, nil
}

func connectOwner(t *testing.T, s *gcalStore, cred googleCalendarCredential) {
	t.Helper()
	enc, err := encryptGoogleCalendarCredential("owner-1", cred)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.SaveGoogleCalendarConnection(context.Background(), googleCalendarConnection{
		ProfileID: "owner-1", AccountEmail: "owner@example.com", CredentialsEnc: enc,
	}); err != nil {
		t.Fatal(err)
	}
}

func validCred() googleCalendarCredential {
	return googleCalendarCredential{AccessToken: "at-live", RefreshToken: "rt-live", Expiry: time.Now().Add(time.Hour)}
}

func slotStartSet(slots []Slot) map[time.Time]bool {
	out := make(map[time.Time]bool, len(slots))
	for _, s := range slots {
		out[s.StartUTC] = true
	}
	return out
}

// tomorrowAt is a UTC instant on tomorrow's date, far enough out for the
// minimum-notice bound never to matter.
func tomorrowAt(hour, minute int) time.Time {
	d := time.Now().UTC().AddDate(0, 0, 2)
	return time.Date(d.Year(), d.Month(), d.Day(), hour, minute, 0, 0, time.UTC)
}

func TestGoogleBusyTimeBlocksSlotsWithTheCandidatesBuffers(t *testing.T) {
	g := newFakeGoogle(t)
	g.busy = [][2]time.Time{{tomorrowAt(10, 0), tomorrowAt(11, 0)}}
	store := newGCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	et := EventType{OwnerProfileID: "owner-1", DurationMinutes: 30, MaxAdvanceDays: 30, Timezone: "UTC", BufferAfterMin: 15}
	day := tomorrowAt(0, 0).Format("2006-01-02")
	slots, _, err := h.computeSlots(context.Background(), &et, day, day, nil)
	if err != nil {
		t.Fatal(err)
	}
	starts := slotStartSet(slots)
	for _, blocked := range []time.Time{tomorrowAt(9, 30), tomorrowAt(10, 0), tomorrowAt(10, 30)} {
		if starts[blocked] {
			t.Errorf("slot %s offered inside Google busy time (or its 15m after-buffer)", blocked.Format(time.Kitchen))
		}
	}
	for _, open := range []time.Time{tomorrowAt(9, 0), tomorrowAt(11, 0)} {
		if !starts[open] {
			t.Errorf("slot %s missing; a Google meeting must not be padded with this event's buffers", open.Format(time.Kitchen))
		}
	}
	if len(g.bearerSeen) == 0 || g.bearerSeen[0] != "at-live" {
		t.Fatalf("freeBusy bearer = %v, want the stored access token", g.bearerSeen)
	}
}

func TestGoogleBusyFailsOpenWhenGoogleIsDown(t *testing.T) {
	g := newFakeGoogle(t)
	g.busy = [][2]time.Time{{tomorrowAt(10, 0), tomorrowAt(11, 0)}}
	g.failFreeBusy = true
	store := newGCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	et := EventType{OwnerProfileID: "owner-1", DurationMinutes: 30, MaxAdvanceDays: 30, Timezone: "UTC"}
	day := tomorrowAt(0, 0).Format("2006-01-02")
	slots, _, err := h.computeSlots(context.Background(), &et, day, day, nil)
	if err != nil {
		t.Fatal(err)
	}
	if !slotStartSet(slots)[tomorrowAt(10, 0)] {
		t.Fatal("a Google outage hid slots; busy lookups must fail open")
	}
}

func TestGoogleBusyRefreshesAnExpiredTokenAndKeepsIt(t *testing.T) {
	g := newFakeGoogle(t)
	store := newGCalStore()
	connectOwner(t, store, googleCalendarCredential{AccessToken: "at-old", RefreshToken: "rt-live", Expiry: time.Now().Add(-time.Minute)})
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	h.googleBusy(context.Background(), "owner-1", tomorrowAt(0, 0), tomorrowAt(23, 0), true)
	if g.refreshes != 1 {
		t.Fatalf("refreshes = %d, want 1", g.refreshes)
	}
	cred, err := decryptGoogleCalendarCredential("owner-1", store.conn.CredentialsEnc)
	if err != nil {
		t.Fatal(err)
	}
	if cred.AccessToken != "at-refreshed" || cred.RefreshToken != "rt-live" {
		t.Fatalf("stored credential = %+v, want the refreshed access token and the original refresh token", cred)
	}
}

func TestGoogleBusyMarksARevokedGrantForReconnect(t *testing.T) {
	g := newFakeGoogle(t)
	g.revokedGrant = true
	store := newGCalStore()
	connectOwner(t, store, googleCalendarCredential{AccessToken: "at-old", RefreshToken: "rt-dead", Expiry: time.Now().Add(-time.Minute)})
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	if busy := h.googleBusy(context.Background(), "owner-1", tomorrowAt(0, 0), tomorrowAt(23, 0), true); busy != nil {
		t.Fatalf("busy = %v, want none (fail open)", busy)
	}
	if store.conn.Status != googleCalendarStatusReauth || store.reauth == "" {
		t.Fatalf("connection status = %q, want %q with a message", store.conn.Status, googleCalendarStatusReauth)
	}
}

func TestGoogleRefreshRevokedOnlyForTheOwnersGrant(t *testing.T) {
	unauthorized := &http.Response{StatusCode: http.StatusUnauthorized}
	for _, tc := range []struct {
		re   *oauth2.RetrieveError
		want bool
	}{
		{&oauth2.RetrieveError{ErrorCode: "invalid_grant", Response: &http.Response{StatusCode: http.StatusBadRequest}}, true},
		{&oauth2.RetrieveError{Response: unauthorized}, true},
		{&oauth2.RetrieveError{ErrorCode: "invalid_client", Response: unauthorized}, false},
		{&oauth2.RetrieveError{ErrorCode: "unauthorized_client", Response: unauthorized}, false},
		{&oauth2.RetrieveError{Response: &http.Response{StatusCode: http.StatusInternalServerError}}, false},
	} {
		if got := googleRefreshRevoked(tc.re); got != tc.want {
			t.Errorf("googleRefreshRevoked(%q, %d) = %v, want %v", tc.re.ErrorCode, tc.re.Response.StatusCode, got, tc.want)
		}
	}
}

func TestRescheduleFreesTheBookingsOwnGoogleEvent(t *testing.T) {
	g := newFakeGoogle(t)
	// The booking's mirrored event (10:00-10:30) merged with a meeting right after it.
	g.busy = [][2]time.Time{{tomorrowAt(10, 0), tomorrowAt(11, 0)}}
	store := newGCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	moving := &Booking{StartsAt: tomorrowAt(10, 0), EndsAt: tomorrowAt(10, 30)}
	busy, err := h.busyBetween(context.Background(), "owner-1", tomorrowAt(0, 0), tomorrowAt(23, 0), moving, true)
	if err != nil {
		t.Fatal(err)
	}
	if len(busy) != 1 || !busy[0].StartUTC.Equal(tomorrowAt(10, 30)) || !busy[0].EndUTC.Equal(tomorrowAt(11, 0)) {
		t.Fatalf("busy = %+v, want only 10:30-11:00 left", busy)
	}
}

func TestSyncBookingToGoogleFollowsTheBookingLifecycle(t *testing.T) {
	g := newFakeGoogle(t)
	store := newGCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	const id = "0b6f2c1e-1111-4a2b-9c3d-123456789abc"
	store.eventTypes["et-1"] = EventType{ID: "et-1", Title: "Intro call", Location: "https://meet.example/x"}
	store.bookings[id] = Booking{
		ID: id, EventTypeID: "et-1", OwnerProfileID: "owner-1", Status: "confirmed",
		StartsAt: tomorrowAt(9, 0), EndsAt: tomorrowAt(9, 30), InviteeName: "Ada", InviteeEmail: "ada@example.com",
	}
	ctx := context.Background()
	if err := h.syncBookingToGoogle(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	key := "primary/" + googleEventID(id)
	ev, ok := g.events[key]
	if !ok {
		t.Fatalf("no event created; events = %v", g.events)
	}
	if ev["summary"] != "Intro call with Ada" || ev["location"] != "https://meet.example/x" {
		t.Fatalf("event = %v", ev)
	}
	if store.mapping[id].EventID != googleEventID(id) {
		t.Fatalf("mapping = %+v", store.mapping[id])
	}

	// A retry after a lost mapping write must not duplicate: 409 → patch.
	delete(store.mapping, id)
	if err := h.syncBookingToGoogle(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	if len(g.events) != 1 {
		t.Fatalf("events = %d after retry, want 1", len(g.events))
	}

	// Reschedule moves the event.
	bk := store.bookings[id]
	bk.StartsAt, bk.EndsAt = tomorrowAt(14, 0), tomorrowAt(14, 30)
	store.bookings[id] = bk
	if err := h.syncBookingToGoogle(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	start := g.events[key]["start"].(map[string]any)["dateTime"]
	if start != tomorrowAt(14, 0).Format(time.RFC3339) {
		t.Fatalf("event start = %v after reschedule", start)
	}

	// Cancel removes it.
	bk.Status = "canceled"
	store.bookings[id] = bk
	if err := h.syncBookingToGoogle(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	if _, ok := g.events[key]; ok {
		t.Fatal("event still in Google after cancel")
	}
	if _, ok := store.mapping[id]; ok {
		t.Fatal("mapping kept after cancel")
	}
}

// The event id is deterministic, so a cancel finds the event even when the
// create's mapping write was lost; before, the event stayed in Google and kept
// blocking the slot in free/busy.
func TestCancelRemovesAGoogleEventWhoseMappingWasLost(t *testing.T) {
	g := newFakeGoogle(t)
	store := newGCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	const id = "0b6f2c1e-3333-4a2b-9c3d-123456789abc"
	store.bookings[id] = Booking{ID: id, OwnerProfileID: "owner-1", Status: "confirmed", StartsAt: tomorrowAt(9, 0), EndsAt: tomorrowAt(9, 30)}
	ctx := context.Background()
	if err := h.syncBookingToGoogle(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	delete(store.mapping, id)
	bk := store.bookings[id]
	bk.Status = "canceled"
	store.bookings[id] = bk
	if err := h.syncBookingToGoogle(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	if _, ok := g.events["primary/"+googleEventID(id)]; ok {
		t.Fatal("event still in Google after cancel")
	}
	// Canceling a booking that was never mirrored is not an error.
	const never = "0b6f2c1e-4444-4a2b-9c3d-123456789abc"
	store.bookings[never] = Booking{ID: never, OwnerProfileID: "owner-1", Status: "canceled", StartsAt: tomorrowAt(11, 0), EndsAt: tomorrowAt(11, 30)}
	if err := h.syncBookingToGoogle(ctx, never, "owner-1"); err != nil {
		t.Fatalf("cancel of an unmirrored booking: %v", err)
	}
}

// A cancel that lands while the create is in flight finds no mapping; the
// create re-reads the booking once its mapping is saved and removes the event.
type cancelDuringCreateStore struct{ *gcalStore }

func (s cancelDuringCreateStore) SaveBookingCalendarEvent(ctx context.Context, ev bookingCalendarEvent) error {
	s.mu.Lock()
	bk := s.bookings[ev.BookingID]
	bk.Status = "canceled"
	s.bookings[ev.BookingID] = bk
	s.mu.Unlock()
	return s.gcalStore.SaveBookingCalendarEvent(ctx, ev)
}

func TestCreateRacingACancelDoesNotLeaveTheGoogleEvent(t *testing.T) {
	g := newFakeGoogle(t)
	inner := newGCalStore()
	connectOwner(t, inner, validCred())
	h := NewHandler(cancelDuringCreateStore{inner}, availabilityValidationAuth{}, nil, nil)
	const id = "0b6f2c1e-5555-4a2b-9c3d-123456789abc"
	inner.bookings[id] = Booking{ID: id, OwnerProfileID: "owner-1", Status: "confirmed", StartsAt: tomorrowAt(9, 0), EndsAt: tomorrowAt(9, 30)}
	if err := h.syncBookingToGoogle(context.Background(), id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	if _, ok := g.events["primary/"+googleEventID(id)]; ok {
		t.Fatal("event left in Google for a booking canceled during the create")
	}
	if _, ok := inner.mapping[id]; ok {
		t.Fatal("mapping kept for a canceled booking")
	}
}

func TestSyncBookingToGoogleRespectsAddBookingsOff(t *testing.T) {
	g := newFakeGoogle(t)
	store := newGCalStore()
	connectOwner(t, store, validCred())
	store.conn.AddBookings = false
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	const id = "0b6f2c1e-2222-4a2b-9c3d-123456789abc"
	store.bookings[id] = Booking{ID: id, OwnerProfileID: "owner-1", Status: "confirmed", StartsAt: tomorrowAt(9, 0), EndsAt: tomorrowAt(9, 30)}
	if err := h.syncBookingToGoogle(context.Background(), id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	if len(g.events) != 0 {
		t.Fatalf("events = %v, want none while adding bookings is off", g.events)
	}
}

type sessionAuth struct{}

func (sessionAuth) ProfileFromRequest(_ context.Context, r *http.Request) (*identitykit.Profile, int, string) {
	id := r.Header.Get("X-Test-Profile")
	if id == "" {
		return nil, http.StatusUnauthorized, "sign in required"
	}
	return &identitykit.Profile{ID: id, Email: id + "@example.com"}, 0, ""
}

func startConnect(t *testing.T, mux *http.ServeMux, profileID, returnTo string) string {
	t.Helper()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/calendly/google-calendar/connect", strings.NewReader(`{"returnTo":"`+returnTo+`"}`))
	req.Header.Set("X-Test-Profile", profileID)
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("connect: %d %s", rec.Code, rec.Body.String())
	}
	var body struct {
		AuthorizationURL string `json:"authorizationUrl"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	auth, err := url.Parse(body.AuthorizationURL)
	if err != nil {
		t.Fatal(err)
	}
	q := auth.Query()
	if q.Get("access_type") != "offline" || q.Get("code_challenge_method") != "S256" ||
		q.Get("redirect_uri") != "http://localhost:8070/api/calendly/google-calendar/callback" {
		t.Fatalf("authorization url = %s", body.AuthorizationURL)
	}
	return q.Get("state")
}

func callback(mux *http.ServeMux, profileID, query string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/calendly/google-calendar/callback?"+query, nil)
	if profileID != "" {
		req.Header.Set("X-Test-Profile", profileID)
	}
	mux.ServeHTTP(rec, req)
	return rec
}

func TestGoogleCalendarConnectRoundTrip(t *testing.T) {
	g := newFakeGoogle(t)
	store := newGCalStore()
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	state := startConnect(t, mux, "owner-1", "/jobs/pipeline/scheduler#availability")
	rec := callback(mux, "owner-1", url.Values{"state": {state}, "code": {"auth-code"}}.Encode())
	if rec.Code != http.StatusSeeOther {
		t.Fatalf("callback: %d %s", rec.Code, rec.Body.String())
	}
	if loc := rec.Header().Get("Location"); loc != "http://localhost:4321/jobs/pipeline/scheduler?googleCalendar=connected#availability" {
		t.Fatalf("redirect = %s", loc)
	}
	if store.conn == nil || store.conn.AccountEmail != "owner@example.com" {
		t.Fatalf("connection = %+v", store.conn)
	}
	cred, err := decryptGoogleCalendarCredential("owner-1", store.conn.CredentialsEnc)
	if err != nil || cred.RefreshToken != "rt-new" {
		t.Fatalf("stored credential = %+v, %v", cred, err)
	}
	if store.enqueued != 1 {
		t.Fatalf("upcoming bookings queued %d times, want 1", store.enqueued)
	}
	if len(g.revokes) != 0 {
		t.Fatalf("revoked %v on a successful connect", g.revokes)
	}
	// The state is single-use.
	if rec := callback(mux, "owner-1", url.Values{"state": {state}, "code": {"auth-code"}}.Encode()); !strings.Contains(rec.Header().Get("Location"), "googleCalendar=invalid_state") {
		t.Fatalf("replayed state redirect = %s", rec.Header().Get("Location"))
	}
}

// A connect started on one account must not complete on another session:
// otherwise a victim could be walked into attaching their Google calendar to
// someone else's scheduling account.
func TestGoogleCalendarCallbackRefusesAnotherSession(t *testing.T) {
	g := newFakeGoogle(t)
	store := newGCalStore()
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	state := startConnect(t, mux, "attacker", "")
	rec := callback(mux, "victim", url.Values{"state": {state}, "code": {"auth-code"}}.Encode())
	if !strings.Contains(rec.Header().Get("Location"), "googleCalendar=invalid_session") {
		t.Fatalf("redirect = %s", rec.Header().Get("Location"))
	}
	if store.conn != nil || len(g.bearerSeen) != 0 {
		t.Fatal("the code was exchanged or a connection saved for a mismatched session")
	}
}

func TestGoogleCalendarCallbackRequiresEveryScope(t *testing.T) {
	g := newFakeGoogle(t)
	g.exchangeScope = googleScopeFreeBusy
	store := newGCalStore()
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	state := startConnect(t, mux, "owner-1", "")
	rec := callback(mux, "owner-1", url.Values{"state": {state}, "code": {"auth-code"}}.Encode())
	if !strings.Contains(rec.Header().Get("Location"), "googleCalendar=insufficient_scope") {
		t.Fatalf("redirect = %s", rec.Header().Get("Location"))
	}
	if store.conn != nil {
		t.Fatal("saved a connection missing scopes")
	}
	if len(g.revokes) != 1 || g.revokes[0] != "rt-new" {
		t.Fatalf("revokes = %v, want the unused grant revoked", g.revokes)
	}
}

// Google ties one account's tokens to one grant: revoking the unused token of a
// failed reconnect would also disconnect the calendar the owner already has.
func TestGoogleCalendarFailedReconnectKeepsTheLiveGrant(t *testing.T) {
	g := newFakeGoogle(t)
	g.exchangeScope = googleScopeFreeBusy
	store := newGCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	state := startConnect(t, mux, "owner-1", "")
	rec := callback(mux, "owner-1", url.Values{"state": {state}, "code": {"auth-code"}}.Encode())
	if !strings.Contains(rec.Header().Get("Location"), "googleCalendar=insufficient_scope") {
		t.Fatalf("redirect = %s", rec.Header().Get("Location"))
	}
	if len(g.revokes) != 0 {
		t.Fatalf("revokes = %v; a failed reconnect must not revoke the shared grant", g.revokes)
	}
	cred, err := decryptGoogleCalendarCredential("owner-1", store.conn.CredentialsEnc)
	if err != nil || cred.RefreshToken != "rt-live" {
		t.Fatalf("stored credential = %+v, %v; want the live connection kept", cred, err)
	}
}

func TestGoogleCalendarSettingsRejectsAWriteCalendarTheOwnerDoesNotOwn(t *testing.T) {
	newFakeGoogle(t)
	store := newGCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	patch := func(body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPatch, "/api/calendly/google-calendar", strings.NewReader(body))
		req.Header.Set("X-Test-Profile", "owner-1")
		mux.ServeHTTP(rec, req)
		return rec
	}
	if rec := patch(`{"writeCalendarId":"team@group.calendar.google.com"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("read-only write calendar: %d %s", rec.Code, rec.Body.String())
	}
	rec := patch(`{"writeCalendarId":"owner@example.com","conflictCalendarIds":["primary","team@group.calendar.google.com","primary"]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("owned write calendar: %d %s", rec.Code, rec.Body.String())
	}
	if store.conn.WriteCalendarID != "owner@example.com" || len(store.conn.ConflictCalendarIDs) != 2 {
		t.Fatalf("connection = %+v", store.conn)
	}
}

func TestGoogleCalendarDisconnectRevokesTheGrant(t *testing.T) {
	g := newFakeGoogle(t)
	store := newGCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodDelete, "/api/calendly/google-calendar", nil)
	req.Header.Set("X-Test-Profile", "owner-1")
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || store.conn != nil {
		t.Fatalf("disconnect: %d %s", rec.Code, rec.Body.String())
	}
	if len(g.revokes) != 1 || g.revokes[0] != "rt-live" {
		t.Fatalf("revokes = %v", g.revokes)
	}
}

func TestGoogleCalendarStatusWhenNotConfigured(t *testing.T) {
	t.Setenv("GOOGLE_CALENDAR_CLIENT_ID", "")
	store := newGCalStore()
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/calendly/google-calendar", nil)
	req.Header.Set("X-Test-Profile", "owner-1")
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"available":false`) {
		t.Fatalf("status: %d %s", rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPost, "/api/calendly/google-calendar/connect", strings.NewReader(`{}`))
	req.Header.Set("X-Test-Profile", "owner-1")
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("connect while unconfigured: %d", rec.Code)
	}
}

func TestCarveInterval(t *testing.T) {
	at := func(h int) time.Time { return tomorrowAt(h, 0) }
	got := carveInterval([]Slot{externalBusySlot(at(9), at(12)), externalBusySlot(at(14), at(15))}, at(10), at(11))
	if len(got) != 3 || !got[0].EndUTC.Equal(at(10)) || !got[1].StartUTC.Equal(at(11)) || !got[2].StartUTC.Equal(at(14)) {
		t.Fatalf("carve = %+v", got)
	}
}

func TestGoogleEventIDIsBase32Hex(t *testing.T) {
	id := googleEventID("0B6F2C1E-1111-4A2B-9C3D-123456789ABC")
	if len(id) < 5 || len(id) > 1024 {
		t.Fatalf("length %d", len(id))
	}
	for _, r := range id {
		if !(r >= '0' && r <= '9') && !(r >= 'a' && r <= 'v') {
			t.Fatalf("id %q has %q outside base32hex", id, r)
		}
	}
}

func TestSafeReturnPath(t *testing.T) {
	cases := map[string]string{
		"":                                  defaultGoogleCalendarReturn,
		"/learn#scheduling/availability":    "/learn#scheduling/availability",
		"/jobs/pipeline/scheduler#bookings": "/jobs/pipeline/scheduler#bookings",
		"//evil.example/x":                  defaultGoogleCalendarReturn,
		"https://evil.example/":             defaultGoogleCalendarReturn,
		"/\\evil.example":                   defaultGoogleCalendarReturn,
		"/learn?x=1#scheduling":             "/learn#scheduling",
		"javascript:alert(1)":               defaultGoogleCalendarReturn,
		"/learn\n#scheduling/availability":  defaultGoogleCalendarReturn,
		"/" + strings.Repeat("a", 600):      defaultGoogleCalendarReturn,
	}
	for in, want := range cases {
		if got := safeReturnPath(in); got != want {
			t.Errorf("safeReturnPath(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestCancelGoogleDeleteUnauthorizedMarksReauthWithoutDroppingMapping(t *testing.T) {
	g := newFakeGoogle(t)
	g.deleteStatus = http.StatusUnauthorized
	store := newGCalStore()
	connectOwner(t, store, validCred())
	const id = "0b6f2c1e-6666-4a2b-9c3d-123456789abc"
	store.bookings[id] = Booking{ID: id, OwnerProfileID: "owner-1", Status: "canceled", StartsAt: tomorrowAt(9, 0), EndsAt: tomorrowAt(9, 30)}
	store.mapping[id] = bookingCalendarEvent{BookingID: id, AccountEmail: "owner@example.com", CalendarID: "primary", EventID: googleEventID(id)}

	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	if err := h.syncBookingToGoogle(context.Background(), id, "owner-1"); err != nil {
		t.Fatalf("expected reauth suppression, got error: %v", err)
	}
	if store.conn == nil || store.conn.Status != googleCalendarStatusReauth || store.reauth == "" {
		t.Fatalf("expected reauth status/message recorded, got conn=%+v reauth=%q", store.conn, store.reauth)
	}
	if _, ok := store.mapping[id]; !ok {
		t.Fatal("booking calendar mapping was deleted even though Google rejected DELETE")
	}
}
