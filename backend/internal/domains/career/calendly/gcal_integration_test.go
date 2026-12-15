//go:build integration

package calendly

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Runs the connector's raw SQL against the migrated schema: the connection
// row and its reconnect rules, single-use OAuth state, the event mapping, and
// that booking writes queue a calendar_sync effect only for connected owners.
func TestGoogleCalendarRepositoryAgainstTheSchema(t *testing.T) {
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

	if err := repo.SaveGoogleCalendarConnection(ctx, googleCalendarConnection{
		ProfileID: ownerID, AccountEmail: "a@example.com", CredentialsEnc: []byte{1}, Scopes: googleCalendarScopes,
	}); err != nil {
		t.Fatal(err)
	}
	conn, err := repo.GoogleCalendarConnection(ctx, ownerID)
	if err != nil || conn == nil {
		t.Fatalf("connection = %v, %v", conn, err)
	}
	if conn.Status != googleCalendarStatusActive || !conn.CheckConflicts || !conn.AddBookings ||
		conn.WriteCalendarID != "primary" || len(conn.ConflictCalendarIDs) != 1 || conn.ConflictCalendarIDs[0] != "primary" {
		t.Fatalf("defaults = %+v", conn)
	}

	// Settings survive a reconnect to the same account, not a switch to another.
	off, ids, write := false, []string{"primary", "team@example.com"}, "a@example.com"
	if _, err := repo.UpdateGoogleCalendarSettings(ctx, ownerID, googleCalendarSettingsPatch{
		AddBookings: &off, ConflictCalendarIDs: &ids, WriteCalendarID: &write,
	}); err != nil {
		t.Fatal(err)
	}
	if err := repo.MarkGoogleCalendarReauth(ctx, ownerID, "expired"); err != nil {
		t.Fatal(err)
	}
	if err := repo.SaveGoogleCalendarConnection(ctx, googleCalendarConnection{
		ProfileID: ownerID, AccountEmail: "a@example.com", CredentialsEnc: []byte{2}, Scopes: googleCalendarScopes,
	}); err != nil {
		t.Fatal(err)
	}
	conn, _ = repo.GoogleCalendarConnection(ctx, ownerID)
	if conn.Status != googleCalendarStatusActive || conn.LastError != "" || conn.AddBookings || len(conn.ConflictCalendarIDs) != 2 || conn.WriteCalendarID != write {
		t.Fatalf("same-account reconnect = %+v", conn)
	}
	if err := repo.SaveGoogleCalendarConnection(ctx, googleCalendarConnection{
		ProfileID: ownerID, AccountEmail: "b@example.com", CredentialsEnc: []byte{3}, Scopes: googleCalendarScopes,
	}); err != nil {
		t.Fatal(err)
	}
	conn, _ = repo.GoogleCalendarConnection(ctx, ownerID)
	if conn.AccountEmail != "b@example.com" || !conn.AddBookings || len(conn.ConflictCalendarIDs) != 1 || conn.WriteCalendarID != "primary" {
		t.Fatalf("other-account reconnect = %+v", conn)
	}

	// A refresh only lands over the credential it was refreshed from.
	if err := repo.UpdateGoogleCalendarCredential(ctx, ownerID, []byte{9}, []byte{4}); err != nil {
		t.Fatal(err)
	}
	if conn, _ = repo.GoogleCalendarConnection(ctx, ownerID); string(conn.CredentialsEnc) != string([]byte{3}) {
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
	if err := repo.SaveBookingCalendarEvent(ctx, bookingCalendarEvent{BookingID: upcoming, AccountEmail: "b@example.com", CalendarID: "primary", EventID: googleEventID(upcoming)}); err != nil {
		t.Fatal(err)
	}
	if ev, err := repo.BookingCalendarEvent(ctx, upcoming); err != nil || ev == nil || ev.EventID != googleEventID(upcoming) {
		t.Fatalf("mapping = %+v, %v", ev, err)
	}
	if err := repo.DeleteBookingCalendarEvent(ctx, upcoming); err != nil {
		t.Fatal(err)
	}
	if ev, _ := repo.BookingCalendarEvent(ctx, upcoming); ev != nil {
		t.Fatal("mapping survived delete")
	}

	// A booking canceled while the connection needed reauth keeps its mirrored
	// event; reconnecting queues it too, so the sync can remove that event.
	if err := repo.SaveBookingCalendarEvent(ctx, bookingCalendarEvent{BookingID: bookingID, AccountEmail: "b@example.com", CalendarID: "primary", EventID: googleEventID(bookingID)}); err != nil {
		t.Fatal(err)
	}
	if n, err := repo.EnqueueUpcomingCalendarSync(ctx, ownerID, connectedAt.Add(time.Second)); err != nil || n != 2 {
		t.Fatalf("enqueue on reconnect = %d, %v; want the upcoming and the canceled mirrored booking", n, err)
	}

	// OAuth state is single-use and expires.
	hash := googleCalendarStateHash("state-1")
	if err := repo.SaveGoogleCalendarOAuthState(ctx, hash, googleCalendarOAuthState{
		ProfileID: ownerID, VerifierEnc: []byte{1}, ReturnTo: "/learn", ExpiresAt: time.Now().Add(time.Minute),
	}); err != nil {
		t.Fatal(err)
	}
	if st, err := repo.ConsumeGoogleCalendarOAuthState(ctx, hash); err != nil || st == nil || st.ProfileID != ownerID || st.ReturnTo != "/learn" {
		t.Fatalf("consume = %+v, %v", st, err)
	}
	if st, _ := repo.ConsumeGoogleCalendarOAuthState(ctx, hash); st != nil {
		t.Fatal("state consumed twice")
	}
	expired := googleCalendarStateHash("state-2")
	if err := repo.SaveGoogleCalendarOAuthState(ctx, expired, googleCalendarOAuthState{
		ProfileID: ownerID, VerifierEnc: []byte{1}, ExpiresAt: time.Now().Add(-time.Minute),
	}); err != nil {
		t.Fatal(err)
	}
	if st, _ := repo.ConsumeGoogleCalendarOAuthState(ctx, expired); st != nil {
		t.Fatal("expired state accepted")
	}

	removed, err := repo.DeleteGoogleCalendarConnection(ctx, ownerID)
	if err != nil || removed == nil || removed.AccountEmail != "b@example.com" {
		t.Fatalf("delete = %+v, %v", removed, err)
	}
	if conn, _ := repo.GoogleCalendarConnection(ctx, ownerID); conn != nil {
		t.Fatal("connection survived delete")
	}
}
