package calendly

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"golang.org/x/sync/errgroup"
	"golang.org/x/sync/singleflight"
)

// googleBusyCache keeps recent free/busy answers per owner so a booking page
// paging through weeks does not ask Google on every request.
type googleBusyCache struct {
	mu      sync.Mutex
	entries map[string]googleBusyEntry
	flight  singleflight.Group
}

const googleBusyCacheMaxEntries = 2000

type googleBusyEntry struct {
	from, to time.Time
	fetched  time.Time
	busy     []Slot
}

func googleBusyCacheKey(ownerID string, from time.Time) string {
	return ownerID + "|" + from.UTC().Truncate(7*24*time.Hour).Format("2006-01-02")
}

func (c *googleBusyCache) get(ownerID string, from, to, now time.Time) ([]Slot, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	e, ok := c.entries[googleBusyCacheKey(ownerID, from)]
	if !ok || now.Sub(e.fetched) > googleCalendarBusyCacheTTL || from.Before(e.from) || to.After(e.to) {
		return nil, false
	}
	return e.busy, true
}

func (c *googleBusyCache) put(ownerID string, from, to, now time.Time, busy []Slot) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.entries == nil {
		c.entries = make(map[string]googleBusyEntry)
	}
	key := googleBusyCacheKey(ownerID, from)
	if _, exists := c.entries[key]; !exists && len(c.entries) >= googleBusyCacheMaxEntries {
		for k, e := range c.entries {
			if now.Sub(e.fetched) > googleCalendarBusyCacheTTL {
				delete(c.entries, k)
			}
		}
		if len(c.entries) >= googleBusyCacheMaxEntries {
			// Evict the oldest entry instead of wiping the whole cache and triggering a stampede.
			var oldestKey string
			var oldestTime time.Time
			first := true
			for k, e := range c.entries {
				if first || e.fetched.Before(oldestTime) {
					oldestKey, oldestTime, first = k, e.fetched, false
				}
			}
			if !first {
				delete(c.entries, oldestKey)
			}
		}
	}
	c.entries[key] = googleBusyEntry{from: from, to: to, fetched: now, busy: busy}
}

func (c *googleBusyCache) forget(ownerID string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	prefix := ownerID + "|"
	for k := range c.entries {
		if k == ownerID || strings.HasPrefix(k, prefix) {
			delete(c.entries, k)
		}
	}
}

// googleBusy returns the owner's Google busy intervals within [from, to), or
// nil when they have no active connection, have conflict checking off, or
// Google cannot be reached (fail open). fresh skips the cache; the reserve
// path uses it so a meeting added in Google a moment ago still blocks.
func (h *Handler) googleBusy(ctx context.Context, ownerID string, from, to time.Time, fresh bool) []Slot {
	store, ok := h.googleCalendarStore()
	if !ok || ownerID == "" {
		return nil
	}
	now := time.Now()
	if !fresh {
		if busy, hit := h.gcalBusy.get(ownerID, from, to, now); hit {
			return busy
		}
	}
	load := func(loadCtx context.Context) []Slot {
		conn, err := store.GoogleCalendarConnection(loadCtx, ownerID)
		if err != nil {
			slog.Warn("calendly: google calendar connection lookup failed", "owner_id", ownerID, "error", err)
			return nil
		}
		if conn == nil || !conn.CheckConflicts || conn.Status != googleCalendarStatusActive || len(conn.ConflictCalendarIDs) == 0 {
			return nil
		}
		lookupCtx, cancel := context.WithTimeout(loadCtx, googleCalendarBusyTimeout)
		defer cancel()
		token, err := h.googleAccessToken(lookupCtx, store, conn)
		if err != nil {
			slog.Warn("calendly: google calendar busy lookup skipped", "owner_id", ownerID, "error", err)
			return nil
		}
		busy, err := queryGoogleFreeBusy(lookupCtx, token, conn.ConflictCalendarIDs, from, to)
		if errors.Is(err, errGoogleCalendarReauth) {
			if markErr := store.MarkGoogleCalendarReauth(loadCtx, ownerID, "Google Calendar access was revoked or expired. Reconnect to keep syncing."); markErr != nil {
				slog.Warn("calendly: failed to mark google calendar for reauth", "owner_id", ownerID, "error", markErr)
			}
		}
		if err != nil {
			slog.Warn("calendly: google calendar busy lookup failed", "owner_id", ownerID, "error", err)
			return nil
		}
		h.gcalBusy.put(ownerID, from, to, time.Now(), busy)
		return busy
	}
	if fresh {
		return load(ctx)
	}
	sfKey := ownerID + "|" + from.UTC().Format(time.RFC3339Nano) + "|" + to.UTC().Format(time.RFC3339Nano)
	ch := h.gcalBusy.flight.DoChan(sfKey, func() (any, error) {
		if busy, hit := h.gcalBusy.get(ownerID, from, to, time.Now()); hit {
			return busy, nil
		}
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), googleCalendarBusyTimeout+2*time.Second)
		defer cancel()
		return load(loadCtx), nil
	})
	select {
	case <-ctx.Done():
		return nil
	case res := <-ch:
		busy, _ := res.Val.([]Slot)
		return busy
	}
}

// busyBetween is every interval that blocks the owner's slots in [from, to):
// confirmed LinearBits bookings plus Google busy time. exclude (a booking
// being rescheduled) is removed from both.
func (h *Handler) busyBetween(ctx context.Context, ownerID string, from, to time.Time, exclude *Booking, fresh bool) ([]Slot, error) {
	var (
		booked   []Slot
		external []Slot
	)
	g, gCtx := errgroup.WithContext(ctx)
	g.Go(func() error {
		var err error
		booked, err = h.repo.ConfirmedBookingsInRange(gCtx, ownerID, from, to)
		return err
	})
	g.Go(func() error {
		external = h.googleBusy(gCtx, ownerID, from, to, fresh)
		return nil
	})
	if err := g.Wait(); err != nil {
		return nil, err
	}
	if exclude != nil {
		booked = excludeInterval(booked, exclude.StartsAt, exclude.EndsAt)
		external = carveInterval(external, exclude.StartsAt, exclude.EndsAt)
	}
	if len(external) == 0 {
		return booked, nil
	}
	return append(booked, external...), nil
}

// googleEventID is the event id a booking gets in Google: base32hex-safe
// (a booking uuid's hex digits), stable across retries so a repeated insert
// answers 409 instead of creating a duplicate.
func googleEventID(bookingID string) string {
	return "lbk" + strings.ReplaceAll(strings.ToLower(bookingID), "-", "")
}

func googleEventBody(bk Booking, et *EventType) map[string]any {
	title := "Meeting"
	location := ""
	if et != nil {
		title = strings.TrimSpace(et.Title)
		location = strings.TrimSpace(et.Location)
	}
	summary := title
	if name := strings.TrimSpace(bk.InviteeName); name != "" {
		summary = title + " with " + name
	}
	var desc strings.Builder
	desc.WriteString("Booked through LinearBits Scheduling.\n")
	if bk.InviteeName != "" || bk.InviteeEmail != "" {
		fmt.Fprintf(&desc, "\nInvitee: %s", strings.TrimSpace(bk.InviteeName))
		if bk.InviteeEmail != "" {
			fmt.Fprintf(&desc, " <%s>", bk.InviteeEmail)
		}
	}
	if bk.InviteePhone != "" {
		fmt.Fprintf(&desc, "\nPhone: %s", bk.InviteePhone)
	}
	if bk.InviteeTimezone != "" {
		fmt.Fprintf(&desc, "\nInvitee timezone: %s", bk.InviteeTimezone)
	}
	if notes := strings.TrimSpace(bk.InviteeNotes); notes != "" {
		fmt.Fprintf(&desc, "\n\nNotes:\n%s", notes)
	}
	body := map[string]any{
		"summary":     clampStr(summary, 1000),
		"description": clampStr(desc.String(), 8000),
		"start":       map[string]string{"dateTime": bk.StartsAt.UTC().Format(time.RFC3339)},
		"end":         map[string]string{"dateTime": bk.EndsAt.UTC().Format(time.RFC3339)},
		"status":      "confirmed",
		"extendedProperties": map[string]any{
			"private": map[string]string{"linearbitsBookingId": bk.ID},
		},
	}
	if location != "" {
		body["location"] = clampStr(location, 1000)
	}
	return body
}

func googleEventPath(calendarID, eventID string) string {
	return "/calendars/" + url.PathEscape(calendarID) + "/events/" + url.PathEscape(eventID)
}

var googleNoUpdates = url.Values{"sendUpdates": {"none"}}

// syncBookingToGoogle makes the owner's Google calendar match the booking as
// it is now: a confirmed booking has an event at its current time, a canceled
// one has none. It reads current state rather than the queued payload, so a
// late retry never resurrects a canceled booking or moves it back.
func (h *Handler) syncBookingToGoogle(ctx context.Context, bookingID, ownerID string) error {
	store, ok := h.googleCalendarStore()
	if !ok || bookingID == "" || ownerID == "" {
		return nil
	}
	conn, err := store.GoogleCalendarConnection(ctx, ownerID)
	if err != nil {
		return err
	}
	if conn == nil {
		return nil
	}
	mapping, err := store.BookingCalendarEvent(ctx, bookingID)
	if err != nil {
		return err
	}
	bk, err := h.repo.GetBooking(ctx, bookingID, ownerID)
	if err != nil {
		return err
	}
	sameAccount := mapping != nil && strings.EqualFold(mapping.AccountEmail, conn.AccountEmail)
	confirmed := bk != nil && bk.Status == "confirmed"
	removeEvent := bk == nil || bk.Status == "canceled"
	// A create whose mapping write was lost, or that raced this cancel, left an
	// event under the booking's deterministic id that no mapping points at.
	removeUnmapped := removeEvent && mapping == nil && conn.AddBookings
	// An event already mirrored keeps following its booking even after the
	// owner turns new-booking mirroring off; only creating one needs it on.
	if !(confirmed && (conn.AddBookings || sameAccount)) && !(removeEvent && (sameAccount || removeUnmapped)) {
		return nil
	}
	token, err := h.googleAccessToken(ctx, store, conn)
	if errors.Is(err, errGoogleCalendarReauth) {
		slog.Info("calendly: google calendar sync skipped until reconnect", "booking_id", bookingID)
		return nil
	}
	if err != nil {
		return err
	}
	if removeEvent {
		calendarID, eventID := conn.WriteCalendarID, googleEventID(bookingID)
		if mapping != nil {
			calendarID, eventID = mapping.CalendarID, mapping.EventID
		}
		status, err := googleAPI(ctx, token, http.MethodDelete, googleEventPath(calendarID, eventID), googleNoUpdates, nil, nil)
		if err != nil && !errors.Is(err, errGoogleCalendarForbidden) {
			return h.googleSyncFailure(ctx, store, ownerID, err)
		}
		if err == nil && status >= 300 && status != http.StatusNotFound && status != http.StatusGone {
			return fmt.Errorf("calendly: google event delete answered %d", status)
		}
		return store.DeleteBookingCalendarEvent(ctx, bookingID)
	}

	var et *EventType
	if bk.EventTypeID != "" {
		et, err = h.repo.GetEventTypeByID(ctx, bk.EventTypeID)
		if err != nil {
			return err
		}
	}
	body := googleEventBody(*bk, et)
	if sameAccount {
		status, err := googleAPI(ctx, token, http.MethodPatch, googleEventPath(mapping.CalendarID, mapping.EventID), googleNoUpdates, body, nil)
		if err != nil {
			return h.googleSyncFailure(ctx, store, ownerID, err)
		}
		if status >= 200 && status < 300 {
			return nil
		}
		if status != http.StatusNotFound && status != http.StatusGone {
			return fmt.Errorf("calendly: google event update answered %d", status)
		}
		// The owner deleted the event in Google; the booking still stands.
		if !conn.AddBookings {
			return store.DeleteBookingCalendarEvent(ctx, bookingID)
		}
	}
	calendarID := conn.WriteCalendarID
	eventID := googleEventID(bookingID)
	body["id"] = eventID
	status, err := googleAPI(ctx, token, http.MethodPost, "/calendars/"+url.PathEscape(calendarID)+"/events", googleNoUpdates, body, nil)
	if err != nil {
		return h.googleSyncFailure(ctx, store, ownerID, err)
	}
	if status == http.StatusConflict {
		// An earlier attempt created it (or it was deleted and keeps its id):
		// bring that event back to this booking's state.
		delete(body, "id")
		status, err = googleAPI(ctx, token, http.MethodPatch, googleEventPath(calendarID, eventID), googleNoUpdates, body, nil)
		if err != nil {
			return h.googleSyncFailure(ctx, store, ownerID, err)
		}
	}
	if status < 200 || status >= 300 {
		return fmt.Errorf("calendly: google event insert answered %d", status)
	}
	if err := store.SaveBookingCalendarEvent(ctx, bookingCalendarEvent{
		BookingID: bookingID, AccountEmail: conn.AccountEmail, CalendarID: calendarID, EventID: eventID,
	}); err != nil {
		return err
	}
	// A cancel that committed while this create was in flight found no mapping
	// to remove; now that there is one, the cancel is applied here.
	if current, err := h.repo.GetBooking(ctx, bookingID, ownerID); err == nil && (current == nil || current.Status == "canceled") {
		return h.syncBookingToGoogle(ctx, bookingID, ownerID)
	}
	return nil
}

// googleSyncFailure turns an API error into the outbox's retry decision. A
// permission refusal (the calendar was unshared, or is read-only) will not
// fix itself, so it is recorded on the connection and the effect is dropped.
func (h *Handler) googleSyncFailure(ctx context.Context, store googleCalendarStore, ownerID string, err error) error {
	switch {
	case errors.Is(err, errGoogleCalendarReauth):
		_ = store.MarkGoogleCalendarReauth(ctx, ownerID, "Google Calendar access was revoked or expired. Reconnect to keep syncing.")
		return nil
	case errors.Is(err, errGoogleCalendarForbidden):
		slog.Warn("calendly: google calendar refused a booking event", "owner_id", ownerID)
		return nil
	default:
		return err
	}
}

// revokeGoogleCalendarGrant revokes the stored grant at Google. Best effort:
// the local row is already gone, so a failure only leaves a grant the owner
// can remove in their Google account settings.
func revokeGoogleCalendarGrant(ctx context.Context, profileID string, enc []byte) {
	cred, err := decryptGoogleCalendarCredential(profileID, enc)
	if err != nil {
		return
	}
	token := cred.RefreshToken
	if token == "" {
		token = cred.AccessToken
	}
	revokeRawGoogleToken(ctx, token)
}
