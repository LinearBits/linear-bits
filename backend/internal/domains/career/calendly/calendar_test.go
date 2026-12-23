package calendly

import (
	"context"
	"encoding/json"
	"io"
	"maps"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/connectkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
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
	timezone      string
	writes        int
	writeStatus   int
	deleteStatus  int
}

func newFakeGoogle(t *testing.T) *fakeGoogle {
	t.Helper()
	g := &fakeGoogle{events: map[string]map[string]any{}, deleted: map[string]bool{}, exchangeScope: strings.Join(googleCalendar{}.OAuth().Scopes, " ")}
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
		writeJSON(http.StatusOK, map[string]any{"id": "owner@example.com", "primary": true, "accessRole": "owner", "timeZone": g.timezone})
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
		if r.Method != http.MethodDelete {
			g.writes++
			if g.writeStatus != 0 {
				writeJSON(g.writeStatus, map[string]string{"error": "write failed"})
				return
			}
		}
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

// calStore is an in-memory calendarStore over the all-day schedule. It holds
// one owner's connections, by provider.
type calStore struct {
	allDayStore
	mu         sync.Mutex
	conns      map[string]*calendarConnection
	states     map[string]calendarOAuthState
	links      map[string]calendarLink
	bookings   map[string]Booking
	eventTypes map[string]EventType
	booked     []Slot
	rules      []AvailabilityRule
	overrides  []Override
	zone       string
	enqueued   int
	due        map[string]bool
	saveErr    error
	reauth     string
	finished   []string
	failures   []string
	retries    []time.Duration
}

func newCalStore() *calStore {
	return &calStore{
		conns: map[string]*calendarConnection{}, states: map[string]calendarOAuthState{}, links: map[string]calendarLink{},
		bookings: map[string]Booking{}, eventTypes: map[string]EventType{}, due: map[string]bool{},
	}
}

func linkKey(provider string, kind calendarLinkKind, source string) string {
	return provider + "|" + string(kind) + "|" + source
}

func (s *calStore) bookingLink(id string) (calendarLink, bool) {
	l, ok := s.links[linkKey("google", calendarLinkBooking, id)]
	return l, ok
}

func (s *calStore) dropBookingLink(id string) {
	delete(s.links, linkKey("google", calendarLinkBooking, id))
}

func (s *calStore) google() *calendarConnection { return s.conns["google"] }

func (s *calStore) RulesForOwner(ctx context.Context, owner string) ([]AvailabilityRule, error) {
	if s.rules != nil {
		return s.rules, nil
	}
	return s.allDayStore.RulesForOwner(ctx, owner)
}

func (s *calStore) OverridesForOwner(context.Context, string) ([]Override, error) {
	return s.overrides, nil
}

func (s *calStore) ConfirmedBookingsInRange(context.Context, string, time.Time, time.Time) ([]Slot, error) {
	return s.booked, nil
}

func (s *calStore) GetBooking(_ context.Context, id, owner string) (*Booking, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	bk, ok := s.bookings[id]
	if !ok || bk.OwnerProfileID != owner {
		return nil, nil
	}
	return &bk, nil
}

func (s *calStore) GetEventTypeByID(_ context.Context, id string) (*EventType, error) {
	et, ok := s.eventTypes[id]
	if !ok {
		return nil, nil
	}
	return &et, nil
}

func (s *calStore) CalendarConnections(_ context.Context, profileID string) ([]calendarConnection, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var out []calendarConnection
	for _, id := range slices.Sorted(maps.Keys(s.conns)) {
		if s.conns[id].ProfileID == profileID {
			out = append(out, *s.conns[id])
		}
	}
	return out, nil
}

func (s *calStore) CalendarConnection(_ context.Context, profileID, provider string) (*calendarConnection, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	conn := s.conns[provider]
	if conn == nil || conn.ProfileID != profileID {
		return nil, nil
	}
	c := *conn
	return &c, nil
}

func (s *calStore) SaveCalendarConnection(_ context.Context, c calendarConnection) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.saveErr != nil {
		return s.saveErr
	}
	c.Status, c.CheckConflicts, c.AddBookings, c.SyncAvailability = calendarStatusActive, true, true, true
	c.ConflictCalendarIDs, c.WriteCalendarID, c.AvailabilityCalendarID, c.ConnectedAt = []string{"primary"}, "primary", "primary", time.Now()
	s.conns[c.Provider] = &c
	s.due[c.Provider] = true
	return nil
}

func (s *calStore) UpdateCalendarCredential(_ context.Context, _, provider string, previous, next []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if conn := s.conns[provider]; conn != nil && string(conn.CredentialsEnc) == string(previous) {
		conn.CredentialsEnc = next
	}
	return nil
}

func (s *calStore) MarkCalendarReauth(_ context.Context, _, provider, message string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.reauth = message
	if conn := s.conns[provider]; conn != nil {
		conn.Status = calendarStatusReauth
	}
	return nil
}

func (s *calStore) UpdateCalendarSettings(_ context.Context, _, provider string, p calendarSettingsPatch) (*calendarConnection, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	conn := s.conns[provider]
	if conn == nil {
		return nil, nil
	}
	if p.CheckConflicts != nil {
		conn.CheckConflicts = *p.CheckConflicts
	}
	if p.ConflictCalendarIDs != nil {
		conn.ConflictCalendarIDs = *p.ConflictCalendarIDs
	}
	if p.AddBookings != nil {
		conn.AddBookings = *p.AddBookings
	}
	if p.WriteCalendarID != nil {
		conn.WriteCalendarID = *p.WriteCalendarID
	}
	if p.SyncAvailability != nil {
		conn.SyncAvailability = *p.SyncAvailability
	}
	if p.AvailabilityCalendarID != nil {
		conn.AvailabilityCalendarID = *p.AvailabilityCalendarID
	}
	c := *conn
	return &c, nil
}

func (s *calStore) DeleteCalendarConnection(_ context.Context, _, provider string) (*calendarConnection, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	c := s.conns[provider]
	delete(s.conns, provider)
	return c, nil
}

func (s *calStore) SaveCalendarOAuthState(_ context.Context, hash []byte, st calendarOAuthState) error {
	s.states[string(hash)] = st
	return nil
}

func (s *calStore) ConsumeCalendarOAuthState(_ context.Context, hash []byte) (*calendarOAuthState, error) {
	st, ok := s.states[string(hash)]
	if !ok {
		return nil, nil
	}
	delete(s.states, string(hash))
	return &st, nil
}

func (s *calStore) CalendarLink(_ context.Context, _, provider string, kind calendarLinkKind, source string) (*calendarLink, error) {
	l, ok := s.links[linkKey(provider, kind, source)]
	if !ok {
		return nil, nil
	}
	return &l, nil
}

func (s *calStore) CalendarLinks(_ context.Context, _, provider string, kind calendarLinkKind) ([]calendarLink, error) {
	var out []calendarLink
	for _, key := range slices.Sorted(maps.Keys(s.links)) {
		if l := s.links[key]; l.Provider == provider && l.Kind == kind {
			out = append(out, l)
		}
	}
	return out, nil
}

func (s *calStore) SaveCalendarLink(_ context.Context, l calendarLink) error {
	s.links[linkKey(l.Provider, l.Kind, l.SourceKey)] = l
	return nil
}

func (s *calStore) DeleteCalendarLink(_ context.Context, l calendarLink) error {
	delete(s.links, linkKey(l.Provider, l.Kind, l.SourceKey))
	return nil
}

func (s *calStore) EnqueueUpcomingCalendarSync(context.Context, string, time.Time) (int64, error) {
	s.enqueued++
	return 1, nil
}

func (s *calStore) QueueAvailabilitySync(_ context.Context, _, provider string) error {
	s.due[provider] = true
	return nil
}

func (s *calStore) ClaimAvailabilitySyncs(context.Context, int, time.Duration) ([]availabilitySync, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, id := range slices.Sorted(maps.Keys(s.conns)) {
		if s.due[id] && s.conns[id].Status == calendarStatusActive {
			delete(s.due, id)
			return []availabilitySync{{Connection: *s.conns[id], Attempts: 1}}, nil
		}
	}
	return nil, nil
}

func (s *calStore) FinishAvailabilitySync(_ context.Context, claim availabilitySync) error {
	s.finished = append(s.finished, claim.Connection.Provider)
	return nil
}

func (s *calStore) FailAvailabilitySync(_ context.Context, _ availabilitySync, retryAfter time.Duration, message string) error {
	s.failures = append(s.failures, message)
	s.retries = append(s.retries, retryAfter)
	return nil
}

func (s *calStore) SchedulingTimezone(context.Context, string) (string, error) { return s.zone, nil }

func connectOwner(t *testing.T, s *calStore, cred connectkit.Credential) {
	t.Helper()
	connectOwnerTo(t, s, "google", cred)
}

func connectOwnerTo(t *testing.T, s *calStore, provider string, cred connectkit.Credential) {
	t.Helper()
	enc, err := cred.Seal(calendarCredentialScope("owner-1", provider))
	if err != nil {
		t.Fatal(err)
	}
	if err := s.SaveCalendarConnection(context.Background(), calendarConnection{
		ProfileID: "owner-1", Provider: provider, AccountEmail: "owner@example.com", CredentialsEnc: enc,
	}); err != nil {
		t.Fatal(err)
	}
}

func storedCredential(s *calStore) (connectkit.Credential, error) {
	return connectkit.OpenCredential(s.google().CredentialsEnc, calendarCredentialScope("owner-1", "google"))
}

func validCred() connectkit.Credential {
	return connectkit.Credential{AccessToken: "at-live", RefreshToken: "rt-live", Expiry: time.Now().Add(time.Hour)}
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
	store := newCalStore()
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
	store := newCalStore()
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
	store := newCalStore()
	connectOwner(t, store, connectkit.Credential{AccessToken: "at-old", RefreshToken: "rt-live", Expiry: time.Now().Add(-time.Minute)})
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	h.externalBusy(context.Background(), "owner-1", tomorrowAt(0, 0), tomorrowAt(23, 0), true)
	if g.refreshes != 1 {
		t.Fatalf("refreshes = %d, want 1", g.refreshes)
	}
	cred, err := storedCredential(store)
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
	store := newCalStore()
	connectOwner(t, store, connectkit.Credential{AccessToken: "at-old", RefreshToken: "rt-dead", Expiry: time.Now().Add(-time.Minute)})
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	if busy := h.externalBusy(context.Background(), "owner-1", tomorrowAt(0, 0), tomorrowAt(23, 0), true); busy != nil {
		t.Fatalf("busy = %v, want none (fail open)", busy)
	}
	if store.google().Status != calendarStatusReauth || store.reauth == "" {
		t.Fatalf("connection status = %q, want %q with a message", store.google().Status, calendarStatusReauth)
	}
}

func TestRescheduleFreesTheBookingsOwnGoogleEvent(t *testing.T) {
	g := newFakeGoogle(t)
	// The booking's mirrored event (10:00-10:30) merged with a meeting right after it.
	g.busy = [][2]time.Time{{tomorrowAt(10, 0), tomorrowAt(11, 0)}}
	store := newCalStore()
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

func TestSyncBookingFollowsTheBookingLifecycle(t *testing.T) {
	g := newFakeGoogle(t)
	store := newCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	const id = "0b6f2c1e-1111-4a2b-9c3d-123456789abc"
	store.eventTypes["et-1"] = EventType{ID: "et-1", Title: "Intro call", Location: "https://meet.example/x"}
	store.bookings[id] = Booking{
		ID: id, EventTypeID: "et-1", OwnerProfileID: "owner-1", Status: "confirmed",
		StartsAt: tomorrowAt(9, 0), EndsAt: tomorrowAt(9, 30), InviteeName: "Ada", InviteeEmail: "ada@example.com",
	}
	ctx := context.Background()
	if err := h.syncBooking(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	key := "primary/" + bookingEventKey(id)
	ev, ok := g.events[key]
	if !ok {
		t.Fatalf("no event created; events = %v", g.events)
	}
	if ev["summary"] != "Intro call with Ada" || ev["location"] != "https://meet.example/x" {
		t.Fatalf("event = %v", ev)
	}
	if link, _ := store.bookingLink(id); link.EventID != bookingEventKey(id) {
		t.Fatalf("link = %+v", link)
	}

	// A retry after a lost mapping write must not duplicate: 409 → patch.
	store.dropBookingLink(id)
	if err := h.syncBooking(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	if len(g.events) != 1 {
		t.Fatalf("events = %d after retry, want 1", len(g.events))
	}

	// Reschedule moves the event.
	bk := store.bookings[id]
	bk.StartsAt, bk.EndsAt = tomorrowAt(14, 0), tomorrowAt(14, 30)
	store.bookings[id] = bk
	if err := h.syncBooking(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	start := g.events[key]["start"].(map[string]any)["dateTime"]
	if start != tomorrowAt(14, 0).Format(time.RFC3339) {
		t.Fatalf("event start = %v after reschedule", start)
	}

	// Cancel removes it.
	bk.Status = "canceled"
	store.bookings[id] = bk
	if err := h.syncBooking(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	if _, ok := g.events[key]; ok {
		t.Fatal("event still in Google after cancel")
	}
	if _, ok := store.bookingLink(id); ok {
		t.Fatal("link kept after cancel")
	}
}

// The event id is deterministic, so a cancel finds the event even when the
// create's mapping write was lost; before, the event stayed in Google and kept
// blocking the slot in free/busy.
func TestCancelRemovesAGoogleEventWhoseMappingWasLost(t *testing.T) {
	g := newFakeGoogle(t)
	store := newCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	const id = "0b6f2c1e-3333-4a2b-9c3d-123456789abc"
	store.bookings[id] = Booking{ID: id, OwnerProfileID: "owner-1", Status: "confirmed", StartsAt: tomorrowAt(9, 0), EndsAt: tomorrowAt(9, 30)}
	ctx := context.Background()
	if err := h.syncBooking(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	store.dropBookingLink(id)
	bk := store.bookings[id]
	bk.Status = "canceled"
	store.bookings[id] = bk
	if err := h.syncBooking(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	if _, ok := g.events["primary/"+bookingEventKey(id)]; ok {
		t.Fatal("event still in Google after cancel")
	}
	// Canceling a booking that was never mirrored is not an error.
	const never = "0b6f2c1e-4444-4a2b-9c3d-123456789abc"
	store.bookings[never] = Booking{ID: never, OwnerProfileID: "owner-1", Status: "canceled", StartsAt: tomorrowAt(11, 0), EndsAt: tomorrowAt(11, 30)}
	if err := h.syncBooking(ctx, never, "owner-1"); err != nil {
		t.Fatalf("cancel of an unmirrored booking: %v", err)
	}
}

// A cancel that lands while the create is in flight finds no mapping; the
// create re-reads the booking once its mapping is saved and removes the event.
type cancelDuringCreateStore struct{ *calStore }

func (s cancelDuringCreateStore) SaveCalendarLink(ctx context.Context, ev calendarLink) error {
	s.mu.Lock()
	bk := s.bookings[ev.SourceKey]
	bk.Status = "canceled"
	s.bookings[ev.SourceKey] = bk
	s.mu.Unlock()
	return s.calStore.SaveCalendarLink(ctx, ev)
}

func TestCreateRacingACancelDoesNotLeaveTheGoogleEvent(t *testing.T) {
	g := newFakeGoogle(t)
	inner := newCalStore()
	connectOwner(t, inner, validCred())
	h := NewHandler(cancelDuringCreateStore{inner}, availabilityValidationAuth{}, nil, nil)
	const id = "0b6f2c1e-5555-4a2b-9c3d-123456789abc"
	inner.bookings[id] = Booking{ID: id, OwnerProfileID: "owner-1", Status: "confirmed", StartsAt: tomorrowAt(9, 0), EndsAt: tomorrowAt(9, 30)}
	if err := h.syncBooking(context.Background(), id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	if _, ok := g.events["primary/"+bookingEventKey(id)]; ok {
		t.Fatal("event left in Google for a booking canceled during the create")
	}
	if _, ok := inner.bookingLink(id); ok {
		t.Fatal("link kept for a canceled booking")
	}
}

func TestSyncBookingRespectsAddBookingsOff(t *testing.T) {
	g := newFakeGoogle(t)
	store := newCalStore()
	connectOwner(t, store, validCred())
	store.google().AddBookings = false
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	const id = "0b6f2c1e-2222-4a2b-9c3d-123456789abc"
	store.bookings[id] = Booking{ID: id, OwnerProfileID: "owner-1", Status: "confirmed", StartsAt: tomorrowAt(9, 0), EndsAt: tomorrowAt(9, 30)}
	if err := h.syncBooking(context.Background(), id, "owner-1"); err != nil {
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
	req := httptest.NewRequest(http.MethodPost, "/api/calendly/connections/google/connect", strings.NewReader(`{"returnTo":"`+returnTo+`"}`))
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
		q.Get("redirect_uri") != "http://localhost:8070/api/calendly/connections/google/callback" {
		t.Fatalf("authorization url = %s", body.AuthorizationURL)
	}
	return q.Get("state")
}

func callback(mux *http.ServeMux, profileID, query string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/calendly/connections/google/callback?"+query, nil)
	if profileID != "" {
		req.Header.Set("X-Test-Profile", profileID)
	}
	mux.ServeHTTP(rec, req)
	return rec
}

func TestGoogleCalendarConnectRoundTrip(t *testing.T) {
	g := newFakeGoogle(t)
	store := newCalStore()
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	state := startConnect(t, mux, "owner-1", "/jobs/pipeline/scheduler#availability")
	rec := callback(mux, "owner-1", url.Values{"state": {state}, "code": {"auth-code"}}.Encode())
	if rec.Code != http.StatusSeeOther {
		t.Fatalf("callback: %d %s", rec.Code, rec.Body.String())
	}
	if loc := rec.Header().Get("Location"); loc != "http://localhost:4321/jobs/pipeline/scheduler?connection=google&connectionStatus=connected#availability" {
		t.Fatalf("redirect = %s", loc)
	}
	if store.google() == nil || store.google().AccountEmail != "owner@example.com" {
		t.Fatalf("connection = %+v", store.google())
	}
	cred, err := storedCredential(store)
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
	if rec := callback(mux, "owner-1", url.Values{"state": {state}, "code": {"auth-code"}}.Encode()); !strings.Contains(rec.Header().Get("Location"), "connection=google&connectionStatus=invalid_state") {
		t.Fatalf("replayed state redirect = %s", rec.Header().Get("Location"))
	}
}

// A connect started on one account must not complete on another session:
// otherwise a victim could be walked into attaching their Google calendar to
// someone else's scheduling account.
func TestGoogleCalendarCallbackRefusesAnotherSession(t *testing.T) {
	g := newFakeGoogle(t)
	store := newCalStore()
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	state := startConnect(t, mux, "attacker", "")
	rec := callback(mux, "victim", url.Values{"state": {state}, "code": {"auth-code"}}.Encode())
	if !strings.Contains(rec.Header().Get("Location"), "connection=google&connectionStatus=invalid_session") {
		t.Fatalf("redirect = %s", rec.Header().Get("Location"))
	}
	if store.google() != nil || len(g.bearerSeen) != 0 {
		t.Fatal("the code was exchanged or a connection saved for a mismatched session")
	}
}

func TestGoogleCalendarCallbackRequiresEveryScope(t *testing.T) {
	g := newFakeGoogle(t)
	g.exchangeScope = googleScopeFreeBusy
	store := newCalStore()
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	state := startConnect(t, mux, "owner-1", "")
	rec := callback(mux, "owner-1", url.Values{"state": {state}, "code": {"auth-code"}}.Encode())
	if !strings.Contains(rec.Header().Get("Location"), "connection=google&connectionStatus=insufficient_scope") {
		t.Fatalf("redirect = %s", rec.Header().Get("Location"))
	}
	if store.google() != nil {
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
	store := newCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	state := startConnect(t, mux, "owner-1", "")
	rec := callback(mux, "owner-1", url.Values{"state": {state}, "code": {"auth-code"}}.Encode())
	if !strings.Contains(rec.Header().Get("Location"), "connection=google&connectionStatus=insufficient_scope") {
		t.Fatalf("redirect = %s", rec.Header().Get("Location"))
	}
	if len(g.revokes) != 0 {
		t.Fatalf("revokes = %v; a failed reconnect must not revoke the shared grant", g.revokes)
	}
	cred, err := storedCredential(store)
	if err != nil || cred.RefreshToken != "rt-live" {
		t.Fatalf("stored credential = %+v, %v; want the live connection kept", cred, err)
	}
}

func TestGoogleCalendarSettingsRejectsAWriteCalendarTheOwnerDoesNotOwn(t *testing.T) {
	newFakeGoogle(t)
	store := newCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	patch := func(body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPatch, "/api/calendly/connections/google", strings.NewReader(body))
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
	if store.google().WriteCalendarID != "owner@example.com" || len(store.google().ConflictCalendarIDs) != 2 {
		t.Fatalf("connection = %+v", store.google())
	}
}

func TestGoogleCalendarDisconnectRevokesTheGrant(t *testing.T) {
	g := newFakeGoogle(t)
	store := newCalStore()
	connectOwner(t, store, validCred())
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodDelete, "/api/calendly/connections/google", nil)
	req.Header.Set("X-Test-Profile", "owner-1")
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || store.google() != nil {
		t.Fatalf("disconnect: %d %s", rec.Code, rec.Body.String())
	}
	if len(g.revokes) != 1 || g.revokes[0] != "rt-live" {
		t.Fatalf("revokes = %v", g.revokes)
	}
}

func TestGoogleCalendarStatusWhenNotConfigured(t *testing.T) {
	t.Setenv("GOOGLE_CALENDAR_CLIENT_ID", "")
	store := newCalStore()
	h := NewHandler(store, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/calendly/connections", nil)
	req.Header.Set("X-Test-Profile", "owner-1")
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"available":false`) {
		t.Fatalf("status: %d %s", rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPost, "/api/calendly/connections/google/connect", strings.NewReader(`{}`))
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
	id := bookingEventKey("0B6F2C1E-1111-4A2B-9C3D-123456789ABC")
	if len(id) < 5 || len(id) > 1024 {
		t.Fatalf("length %d", len(id))
	}
	for _, r := range id {
		if !(r >= '0' && r <= '9') && !(r >= 'a' && r <= 'v') {
			t.Fatalf("id %q has %q outside base32hex", id, r)
		}
	}
}

func TestCancelGoogleDeleteUnauthorizedMarksReauthWithoutDroppingMapping(t *testing.T) {
	g := newFakeGoogle(t)
	g.deleteStatus = http.StatusUnauthorized
	store := newCalStore()
	connectOwner(t, store, validCred())
	const id = "0b6f2c1e-6666-4a2b-9c3d-123456789abc"
	store.bookings[id] = Booking{ID: id, OwnerProfileID: "owner-1", Status: "canceled", StartsAt: tomorrowAt(9, 0), EndsAt: tomorrowAt(9, 30)}
	_ = store.SaveCalendarLink(context.Background(), calendarLink{
		ProfileID: "owner-1", Provider: "google", Kind: calendarLinkBooking, SourceKey: id,
		AccountEmail: "owner@example.com", CalendarID: "primary", EventID: bookingEventKey(id),
	})

	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	if err := h.syncBooking(context.Background(), id, "owner-1"); err != nil {
		t.Fatalf("expected reauth suppression, got error: %v", err)
	}
	if store.google() == nil || store.google().Status != calendarStatusReauth || store.reauth == "" {
		t.Fatalf("expected reauth status/message recorded, got conn=%+v reauth=%q", store.google(), store.reauth)
	}
	if _, ok := store.bookingLink(id); !ok {
		t.Fatal("booking calendar mapping was deleted even though Google rejected DELETE")
	}
}
