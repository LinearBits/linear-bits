//go:build integration

package calendly

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/connectkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Runs the connector's raw SQL against the migrated schema: the connection
// row and its reconnect rules, single-use OAuth state, the event mapping, and
// that booking writes queue a calendar_sync effect only for connected owners.
func TestCalendarConnectionRepositoryAgainstTheSchema(t *testing.T) {
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var ownerID, eventTypeID, bookingID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous) values ('Google Calendar integration', true)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.appointments where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.calendly_event_types where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from public.profiles where id = $1::uuid`, ownerID)
	})
	token, _ := database.NewSessionToken()
	if err := pool.QueryRow(ctx, `
insert into crm_ops.calendly_event_types (owner_profile_id, public_token, title)
values ($1::uuid, $2, 'Google integration') returning id::text`, ownerID, token).Scan(&eventTypeID); err != nil {
		t.Fatal(err)
	}
	newBooking := func(offset string) string {
		t.Helper()
		manage, _ := database.NewSessionToken()
		var id string
		if err := pool.QueryRow(ctx, `
insert into crm_ops.appointments (booking_origin, status, event_type_id, owner_profile_id, appointment_start, appointment_end, manage_token, invitee_email)
values ('calendly', 'confirmed', $1::uuid, $2::uuid, now() + $3::interval, now() + $3::interval + interval '30 minutes', $4, 'ada@example.com')
returning id::text`, eventTypeID, ownerID, offset, manage).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	repo := NewRepository(database.NewDB(pool))
	countSync := func(id string) int {
		t.Helper()
		var n int
		if err := pool.QueryRow(ctx, `select count(*) from crm_ops.calendly_booking_outbox
where booking_id = $1 and effect_kind = 'calendar_sync'`, id).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	// Not connected: a cancel queues its notice but no calendar sync.
	bookingID = newBooking("1 day")
	if _, ok, err := repo.CancelBookingWithEffects(ctx, bookingID, ownerID, bookingEffects{
		EventType: EventType{ID: eventTypeID, OwnerProfileID: ownerID}, Notification: NotifyCanceled,
	}); err != nil || !ok {
		t.Fatalf("cancel ok=%v err=%v", ok, err)
	}
	if n := countSync(bookingID); n != 0 {
		t.Fatalf("calendar_sync queued %d for an owner with no calendar", n)
	}

	if err := repo.SaveCalendarConnection(ctx, calendarConnection{
		ProfileID: ownerID, Provider: "google", AccountEmail: "a@example.com", CredentialsEnc: []byte{1}, Scopes: googleCalendar{}.OAuth().Scopes,
	}); err != nil {
		t.Fatal(err)
	}
	conn, err := repo.CalendarConnection(ctx, ownerID, "google")
	if err != nil || conn == nil {
		t.Fatalf("connection = %v, %v", conn, err)
	}
	if conn.Status != calendarStatusActive || !conn.CheckConflicts || !conn.AddBookings ||
		conn.WriteCalendarID != "primary" || len(conn.ConflictCalendarIDs) != 1 || conn.ConflictCalendarIDs[0] != "primary" {
		t.Fatalf("defaults = %+v", conn)
	}

	// Settings survive a reconnect to the same account, not a switch to another.
	off, ids, write := false, []string{"primary", "team@example.com"}, "a@example.com"
	if _, err := repo.UpdateCalendarSettings(ctx, ownerID, "google", calendarSettingsPatch{
		AddBookings: &off, ConflictCalendarIDs: &ids, WriteCalendarID: &write,
	}); err != nil {
		t.Fatal(err)
	}
	if err := repo.MarkCalendarReauth(ctx, ownerID, "google", "expired"); err != nil {
		t.Fatal(err)
	}
	if err := repo.SaveCalendarConnection(ctx, calendarConnection{
		ProfileID: ownerID, Provider: "google", AccountEmail: "a@example.com", CredentialsEnc: []byte{2}, Scopes: googleCalendar{}.OAuth().Scopes,
	}); err != nil {
		t.Fatal(err)
	}
	conn, _ = repo.CalendarConnection(ctx, ownerID, "google")
	if conn.Status != calendarStatusActive || conn.LastError != "" || conn.AddBookings || len(conn.ConflictCalendarIDs) != 2 || conn.WriteCalendarID != write {
		t.Fatalf("same-account reconnect = %+v", conn)
	}
	if err := repo.SaveCalendarConnection(ctx, calendarConnection{
		ProfileID: ownerID, Provider: "google", AccountEmail: "b@example.com", CredentialsEnc: []byte{3}, Scopes: googleCalendar{}.OAuth().Scopes,
	}); err != nil {
		t.Fatal(err)
	}
	conn, _ = repo.CalendarConnection(ctx, ownerID, "google")
	if conn.AccountEmail != "b@example.com" || !conn.AddBookings || len(conn.ConflictCalendarIDs) != 1 || conn.WriteCalendarID != "primary" {
		t.Fatalf("other-account reconnect = %+v", conn)
	}

	// A refresh only lands over the credential it was refreshed from.
	if err := repo.UpdateCalendarCredential(ctx, ownerID, "google", []byte{9}, []byte{4}); err != nil {
		t.Fatal(err)
	}
	if conn, _ = repo.CalendarConnection(ctx, ownerID, "google"); string(conn.CredentialsEnc) != string([]byte{3}) {
		t.Fatalf("stale refresh overwrote the credential: %v", conn.CredentialsEnc)
	}

	// Connected: a booking write queues one calendar_sync per booking version.
	bookingID = newBooking("2 days")
	if _, ok, err := repo.CancelBookingWithEffects(ctx, bookingID, ownerID, bookingEffects{
		EventType: EventType{ID: eventTypeID, OwnerProfileID: ownerID}, Notification: NotifyCanceled,
	}); err != nil || !ok {
		t.Fatalf("cancel ok=%v err=%v", ok, err)
	}
	if n := countSync(bookingID); n != 1 {
		t.Fatalf("calendar_sync queued %d, want 1", n)
	}
	effects, err := repo.ClaimBookingEffects(ctx, "gcal-test", bookingEffectBatch, time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, e := range effects {
		if e.Kind == effectCalendarSync && e.Payload.Booking.ID == bookingID {
			found = e.Payload.Booking.OwnerProfileID == ownerID
		}
	}
	if !found {
		t.Fatalf("claimed effects %+v lack this booking's calendar_sync with its owner", effects)
	}

	// Connecting queues the upcoming confirmed bookings, once per connection.
	upcoming := newBooking("3 days")
	connectedAt := time.Now()
	if n, err := repo.EnqueueUpcomingCalendarSync(ctx, ownerID, connectedAt); err != nil || n != 1 {
		t.Fatalf("enqueue upcoming = %d, %v; want 1 (canceled bookings skipped)", n, err)
	}
	if n, _ := repo.EnqueueUpcomingCalendarSync(ctx, ownerID, connectedAt); n != 0 {
		t.Fatalf("second enqueue for the same connection queued %d", n)
	}
	if n := countSync(upcoming); n != 1 {
		t.Fatalf("upcoming booking calendar_sync = %d", n)
	}

	// Mapping round trip.
	link := func(id string) calendarLink {
		return calendarLink{
			ProfileID: ownerID, Provider: "google", Kind: calendarLinkBooking, SourceKey: id,
			AccountEmail: "b@example.com", CalendarID: "primary", EventID: bookingEventKey(id),
		}
	}
	if err := repo.SaveCalendarLink(ctx, link(upcoming)); err != nil {
		t.Fatal(err)
	}
	if ev, err := repo.CalendarLink(ctx, ownerID, "google", calendarLinkBooking, upcoming); err != nil || ev == nil || ev.EventID != bookingEventKey(upcoming) {
		t.Fatalf("mapping = %+v, %v", ev, err)
	}
	if err := repo.DeleteCalendarLink(ctx, link(upcoming)); err != nil {
		t.Fatal(err)
	}
	if ev, _ := repo.CalendarLink(ctx, ownerID, "google", calendarLinkBooking, upcoming); ev != nil {
		t.Fatal("mapping survived delete")
	}

	// A booking canceled while the connection needed reauth keeps its mirrored
	// event; reconnecting queues it too, so the sync can remove that event.
	if err := repo.SaveCalendarLink(ctx, link(bookingID)); err != nil {
		t.Fatal(err)
	}
	if n, err := repo.EnqueueUpcomingCalendarSync(ctx, ownerID, connectedAt.Add(time.Second)); err != nil || n != 2 {
		t.Fatalf("enqueue on reconnect = %d, %v; want the upcoming and the canceled mirrored booking", n, err)
	}

	// OAuth state is single-use and expires.
	hash := connectkit.StateHash("state-1")
	if err := repo.SaveCalendarOAuthState(ctx, hash, calendarOAuthState{
		ProfileID: ownerID, Provider: "google", VerifierEnc: []byte{1}, ReturnTo: "/learn", ExpiresAt: time.Now().Add(time.Minute),
	}); err != nil {
		t.Fatal(err)
	}
	if st, err := repo.ConsumeCalendarOAuthState(ctx, hash); err != nil || st == nil || st.ProfileID != ownerID || st.Provider != "google" || st.ReturnTo != "/learn" {
		t.Fatalf("consume = %+v, %v", st, err)
	}
	if st, _ := repo.ConsumeCalendarOAuthState(ctx, hash); st != nil {
		t.Fatal("state consumed twice")
	}
	expired := connectkit.StateHash("state-2")
	if err := repo.SaveCalendarOAuthState(ctx, expired, calendarOAuthState{
		ProfileID: ownerID, Provider: "google", VerifierEnc: []byte{1}, ExpiresAt: time.Now().Add(-time.Minute),
	}); err != nil {
		t.Fatal(err)
	}
	if st, _ := repo.ConsumeCalendarOAuthState(ctx, expired); st != nil {
		t.Fatal("expired state accepted")
	}

	removed, err := repo.DeleteCalendarConnection(ctx, ownerID, "google")
	if err != nil || removed == nil || removed.AccountEmail != "b@example.com" {
		t.Fatalf("delete = %+v, %v", removed, err)
	}
	if conn, _ := repo.CalendarConnection(ctx, ownerID, "google"); conn != nil {
		t.Fatal("connection survived delete")
	}
}

// Every availability write marks the copy due in its own transaction, and one
// claimed copy is finished, retried or handed over without losing an edit made
// while it ran.
func TestAvailabilitySyncQueueAgainstTheSchema(t *testing.T) {
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var ownerID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous) values ('Availability sync', true)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.calendly_booking_outbox where payload->'booking'->>'ownerProfileId' = $1`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.appointments where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.calendly_event_types where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from public.profiles where id = $1::uuid`, ownerID)
	})
	repo := NewRepository(database.NewDB(pool))
	for _, provider := range []string{"google", "other"} {
		if err := repo.SaveCalendarConnection(ctx, calendarConnection{
			ProfileID: ownerID, Provider: provider, AccountEmail: "a@example.com", CredentialsEnc: []byte{1}, Scopes: []string{"s"},
		}); err != nil {
			t.Fatal(err)
		}
	}
	conn := func(provider string) *calendarConnection {
		t.Helper()
		c, err := repo.CalendarConnection(ctx, ownerID, provider)
		if err != nil || c == nil {
			t.Fatalf("connection %s = %v, %v", provider, c, err)
		}
		return c
	}
	claimOne := func(provider string) availabilitySync {
		t.Helper()
		claims, err := repo.ClaimAvailabilitySyncs(ctx, 50, time.Minute)
		if err != nil {
			t.Fatal(err)
		}
		for _, c := range claims {
			if c.Connection.ProfileID == ownerID && c.Connection.Provider == provider {
				return c
			}
		}
		t.Fatalf("nothing due for %s in %+v", provider, claims)
		return availabilitySync{}
	}

	// Two providers hold separate rows, both on and due after connecting.
	if g, o := conn("google"), conn("other"); !g.SyncAvailability || !g.AvailabilityPending || !o.AvailabilityPending {
		t.Fatalf("after connecting: google %+v other %+v", g, o)
	}
	off := false
	if c, err := repo.UpdateCalendarSettings(ctx, ownerID, "other", calendarSettingsPatch{SyncAvailability: &off}); err != nil || c.SyncAvailability || !c.AvailabilityPending {
		t.Fatalf("turning off must queue the clean-up: %+v, %v", c, err)
	}
	first := claimOne("google")
	if first.Attempts != 1 {
		t.Fatalf("attempts = %d", first.Attempts)
	}
	if again, _ := repo.ClaimAvailabilitySyncs(ctx, 50, time.Minute); len(again) != 0 {
		t.Fatalf("a locked copy was claimed again: %+v", again)
	}

	// An edit during the sync survives its finish.
	if err := repo.ReplaceRules(ctx, ownerID, []RuleInput{{DayOfWeek: 1, StartMinute: 540, EndMinute: 600}}, nil); err != nil {
		t.Fatal(err)
	}
	if err := repo.FinishAvailabilitySync(ctx, first); err != nil {
		t.Fatal(err)
	}
	if c := conn("google"); !c.AvailabilityPending || c.AvailabilitySyncedAt == nil {
		t.Fatalf("an edit made while syncing was lost: %+v", c)
	}
	second := claimOne("google")
	if err := repo.FinishAvailabilitySync(ctx, second); err != nil {
		t.Fatal(err)
	}
	if conn("google").AvailabilityPending {
		t.Fatal("still pending after a clean finish")
	}

	// Every write path marks it due again.
	settle := func(what string, write func() error) {
		t.Helper()
		if err := write(); err != nil {
			t.Fatalf("%s: %v", what, err)
		}
		if !conn("google").AvailabilityPending {
			t.Fatalf("%s did not queue a sync", what)
		}
		if err := repo.FinishAvailabilitySync(ctx, claimOne("google")); err != nil {
			t.Fatal(err)
		}
	}
	var override *Override
	settle("override", func() (err error) {
		override, err = repo.UpsertOverride(ctx, ownerID, OverrideInput{OnDate: "2030-01-07", Available: false})
		return err
	})
	settle("override delete", func() error {
		_, err := repo.DeleteOverride(ctx, override.ID, ownerID)
		return err
	})
	var et *EventType
	settle("event type create", func() (err error) {
		et, err = repo.CreateEventType(ctx, ownerID, EventTypeInput{Title: "Intro", DurationMinutes: 30, MaxAdvanceDays: 30, Timezone: "Europe/Berlin", Kind: "meeting", Color: "#4f46e5"})
		return err
	})
	if zone, err := repo.SchedulingTimezone(ctx, ownerID); err != nil || zone != "Europe/Berlin" {
		t.Fatalf("scheduling timezone = %q, %v", zone, err)
	}
	tokyo := "Asia/Tokyo"
	settle("event type timezone", func() error {
		_, _, err := repo.UpdateEventType(ctx, et.ID, ownerID, EventTypePatch{Timezone: &tokyo})
		return err
	})
	if conn("other").AvailabilityPending != true {
		t.Fatal("the provider that is turned off lost its clean-up")
	}

	// A new title is on every upcoming meeting, so each one syncs again.
	manage, _ := database.NewSessionToken()
	var bookingID string
	if err := pool.QueryRow(ctx, `
insert into crm_ops.appointments (booking_origin, status, event_type_id, owner_profile_id, appointment_start, appointment_end, manage_token, invitee_email)
values ('calendly', 'confirmed', $1::uuid, $2::uuid, now() + interval '1 day', now() + interval '1 day 30 minutes', $3, 'ada@example.com')
returning id::text`, et.ID, ownerID, manage).Scan(&bookingID); err != nil {
		t.Fatal(err)
	}
	title, color := "Intro call", "#111111"
	if _, _, err := repo.UpdateEventType(ctx, et.ID, ownerID, EventTypePatch{Color: &color}); err != nil {
		t.Fatal(err)
	}
	queued := func() (n int) {
		t.Helper()
		if err := pool.QueryRow(ctx, `select count(*) from crm_ops.calendly_booking_outbox where booking_id = $1 and effect_kind = 'calendar_sync'`, bookingID).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	if n := queued(); n != 0 {
		t.Fatalf("a color change queued %d meeting syncs", n)
	}
	if _, _, err := repo.UpdateEventType(ctx, et.ID, ownerID, EventTypePatch{Title: &title}); err != nil {
		t.Fatal(err)
	}
	if n := queued(); n != 1 {
		t.Fatalf("a new title queued %d meeting syncs, want 1", n)
	}
	settle("event type delete", func() error {
		_, err := repo.DeleteEventType(ctx, et.ID, ownerID)
		return err
	})

	// A failure waits before it is due again; dropping it clears the request.
	if err := repo.QueueAvailabilitySync(ctx, ownerID, "google"); err != nil {
		t.Fatal(err)
	}
	failing := claimOne("google")
	if err := repo.FailAvailabilitySync(ctx, failing, time.Hour, ""); err != nil {
		t.Fatal(err)
	}
	if claims, _ := repo.ClaimAvailabilitySyncs(ctx, 50, time.Minute); len(claims) != 0 {
		t.Fatalf("a failed copy was due at once: %+v", claims)
	}
	if err := repo.QueueAvailabilitySync(ctx, ownerID, "google"); err != nil {
		t.Fatal(err)
	}
	if err := repo.FailAvailabilitySync(ctx, claimOne("google"), 0, "refused"); err != nil {
		t.Fatal(err)
	}
	if c := conn("google"); c.AvailabilityPending || c.LastError != "refused" {
		t.Fatalf("after giving up = %+v", c)
	}
	// A worker whose lock was taken over changes nothing.
	if err := repo.FinishAvailabilitySync(ctx, failing); err != nil {
		t.Fatal(err)
	}
	if c := conn("google"); c.LastError != "refused" {
		t.Fatalf("a stale worker overwrote the result: %+v", c)
	}

	// Disconnecting one provider leaves the other and both sets of links alone.
	for _, provider := range []string{"google", "other"} {
		if err := repo.SaveCalendarLink(ctx, calendarLink{
			ProfileID: ownerID, Provider: provider, Kind: calendarLinkAvailability, SourceKey: "weekly:540-600",
			AccountEmail: "a@example.com", CalendarID: "primary", EventID: "e", Fingerprint: "f",
		}); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := repo.DeleteCalendarConnection(ctx, ownerID, "google"); err != nil {
		t.Fatal(err)
	}
	if conns, err := repo.CalendarConnections(ctx, ownerID); err != nil || len(conns) != 1 || conns[0].Provider != "other" {
		t.Fatalf("connections after disconnect = %+v, %v", conns, err)
	}
	if links, err := repo.CalendarLinks(ctx, ownerID, "google", calendarLinkAvailability); err != nil || len(links) != 1 {
		t.Fatalf("links needed for the clean-up are gone: %+v, %v", links, err)
	}
}

// The whole path against a real database: connect through the routes, edit
// availability, take a booking, and disconnect, reading the result in Google.
func TestCalendarSyncEndToEndAgainstTheSchema(t *testing.T) {
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var ownerID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous) values ('Calendar end to end', true)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.calendly_booking_outbox where payload->'booking'->>'ownerProfileId' = $1`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.appointments where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.calendly_event_types where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from public.profiles where id = $1::uuid`, ownerID)
	})
	g := newFakeGoogle(t)
	repo := NewRepository(database.NewDB(pool))
	h := NewHandler(repo, sessionAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	do := func(method, path, body string, want int) string {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("X-Test-Profile", ownerID)
		mux.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("%s %s = %d %s", method, path, rec.Code, rec.Body.String())
		}
		return rec.Body.String()
	}
	state := startConnect(t, mux, ownerID, "")
	if loc := callback(mux, ownerID, url.Values{"state": {state}, "code": {"auth-code"}}.Encode()).Header().Get("Location"); !strings.Contains(loc, "connectionStatus=connected") {
		t.Fatalf("connect = %s", loc)
	}
	sync := func() { h.runAvailabilitySyncPass(ctx, repo) }

	do(http.MethodPut, "/api/calendly/availability/rules", `{"rules":[{"dayOfWeek":1,"startMinute":540,"endMinute":1020},{"dayOfWeek":2,"startMinute":540,"endMinute":1020}]}`, http.StatusOK)
	sync()
	series := g.events["primary/"+availabilityEventKey(ownerID, "weekly:540-1020")]
	if rec, _ := series["recurrence"].([]any); len(rec) != 1 || rec[0] != "RRULE:FREQ=WEEKLY;BYDAY=MO,TU" {
		t.Fatalf("weekly hours in Google = %v", series)
	}
	if body := do(http.MethodGet, "/api/calendly/connections", "", http.StatusOK); !strings.Contains(body, `"availabilityPending":false`) {
		t.Fatalf("connection after the sync = %s", body)
	}

	et, err := repo.CreateEventType(ctx, ownerID, EventTypeInput{Title: "Intro", DurationMinutes: 30, MaxAdvanceDays: 30, Timezone: "UTC", Kind: "meeting", Color: "#4f46e5"})
	if err != nil {
		t.Fatal(err)
	}
	manage, _ := database.NewSessionToken()
	var bookingID string
	if err := pool.QueryRow(ctx, `
insert into crm_ops.appointments (booking_origin, status, event_type_id, owner_profile_id, appointment_start, appointment_end, manage_token, invitee_name, invitee_email)
values ('calendly', 'confirmed', $1::uuid, $2::uuid, now() + interval '1 day', now() + interval '1 day 30 minutes', $3, 'Ada', 'ada@example.com')
returning id::text`, et.ID, ownerID, manage).Scan(&bookingID); err != nil {
		t.Fatal(err)
	}
	if err := h.syncBooking(ctx, bookingID, ownerID); err != nil {
		t.Fatal(err)
	}
	meeting := "primary/" + bookingEventKey(bookingID)
	if g.events[meeting]["summary"] != "Intro with Ada" {
		t.Fatalf("meeting in Google = %v", g.events[meeting])
	}
	do(http.MethodPatch, "/api/calendly/event-types/"+et.ID, `{"title":"Intro call"}`, http.StatusOK)
	effects, err := repo.ClaimBookingEffects(ctx, "calendar-e2e", bookingEffectBatch, time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	for _, e := range effects {
		if e.Kind == effectCalendarSync && e.Payload.Booking.ID == bookingID {
			if err := h.syncBooking(ctx, e.Payload.Booking.ID, e.Payload.Booking.OwnerProfileID); err != nil {
				t.Fatal(err)
			}
		}
	}
	if g.events[meeting]["summary"] != "Intro call with Ada" {
		t.Fatalf("meeting after the event type was renamed = %v", g.events[meeting])
	}

	sync()
	do(http.MethodDelete, "/api/calendly/connections/google", "", http.StatusOK)
	if len(g.events) != 1 || g.events[meeting] == nil || len(g.revokes) != 1 {
		t.Fatalf("after disconnect: events %v revokes %v; want only the meeting and one revoke", g.events, g.revokes)
	}
}
