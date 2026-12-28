package calendly

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/connectkit"
)

const calendarReauthMessage = "Access was revoked or expired. Reconnect to keep syncing."

func (h *Handler) calendarStore() (calendarStore, bool) {
	store, ok := h.repo.(calendarStore)
	return store, ok
}

// calendarCredentialScope binds a sealed credential to its owner and provider.
// secretrekey builds the same string.
func calendarCredentialScope(profileID, provider string) string {
	return "calendly/" + profileID + "/" + provider + "-calendar"
}

func markCalendarReauth(ctx context.Context, store calendarStore, conn *calendarConnection) {
	if err := store.MarkCalendarReauth(ctx, conn.ProfileID, conn.Provider, calendarReauthMessage); err != nil {
		slog.WarnContext(ctx, "calendly: mark calendar for reconnect failed", "profile_id", conn.ProfileID, "provider", conn.Provider, "error", err)
	}
	conn.Status = calendarStatusReauth
}

// openCalendar returns the connection's provider and a usable access token,
// refreshing and storing the token when it has expired. A refused refresh
// marks the connection for reconnecting.
func (h *Handler) openCalendar(ctx context.Context, store calendarStore, conn *calendarConnection) (calendarProvider, string, error) {
	if conn.Status != calendarStatusActive {
		return nil, "", connectkit.ErrReauth
	}
	provider := calendarProviderByID(conn.Provider)
	if provider == nil {
		return nil, "", connectkit.ErrUnavailable
	}
	client := calendarOAuthClient(provider)
	if client == nil {
		return nil, "", connectkit.ErrUnavailable
	}
	scope := calendarCredentialScope(conn.ProfileID, conn.Provider)
	cred, err := connectkit.OpenCredential(conn.CredentialsEnc, scope)
	if err != nil {
		return nil, "", err
	}
	fresh, changed, err := client.Refresh(ctx, cred)
	if errors.Is(err, connectkit.ErrReauth) {
		markCalendarReauth(ctx, store, conn)
	}
	if err != nil {
		return nil, "", err
	}
	if changed {
		sealed, err := fresh.Seal(scope)
		if err == nil {
			err = store.UpdateCalendarCredential(ctx, conn.ProfileID, conn.Provider, conn.CredentialsEnc, sealed)
		}
		if err != nil {
			slog.WarnContext(ctx, "calendly: store refreshed calendar token failed", "profile_id", conn.ProfileID, "provider", conn.Provider, "error", err)
		} else {
			conn.CredentialsEnc = sealed
		}
	}
	return provider, fresh.AccessToken, nil
}

// bookingEventKey is stable across retries, so a repeated create finds the
// first event instead of adding another.
func bookingEventKey(bookingID string) string {
	return "lbk" + strings.ReplaceAll(strings.ToLower(bookingID), "-", "")
}

func bookingCalendarEvent(bk Booking, et *EventType) calendarEvent {
	ev := calendarEvent{Title: "Meeting", Start: bk.StartsAt, End: bk.EndsAt}
	if et != nil {
		ev.Title = strings.TrimSpace(et.Title)
		ev.Location = clampStr(strings.TrimSpace(et.Location), 1000)
	}
	if name := strings.TrimSpace(bk.InviteeName); name != "" {
		ev.Title += " with " + name
	}
	ev.Title = clampStr(ev.Title, 1000)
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
	ev.Description = clampStr(desc.String(), 8000)
	return ev
}

// syncBooking makes each connected calendar match the booking as it is now: a
// confirmed booking has an event at its current time, a canceled one has none.
// It reads current state rather than the queued payload, so a late retry never
// resurrects a canceled booking or moves it back. A calendar that fails does
// not hold up the others; the effect retries all of them, which is harmless.
func (h *Handler) syncBooking(ctx context.Context, bookingID, ownerID string) error {
	store, ok := h.calendarStore()
	if !ok || bookingID == "" || ownerID == "" {
		return nil
	}
	conns, err := store.CalendarConnections(ctx, ownerID)
	if err != nil {
		return err
	}
	var failures []error
	for i := range conns {
		if err := h.syncBookingTo(ctx, store, &conns[i], bookingID); err != nil {
			failures = append(failures, fmt.Errorf("%s: %w", conns[i].Provider, err))
		}
	}
	return errors.Join(failures...)
}

func (h *Handler) syncBookingTo(ctx context.Context, store calendarStore, conn *calendarConnection, bookingID string) error {
	link, err := store.CalendarLink(ctx, conn.ProfileID, conn.Provider, calendarLinkBooking, bookingID)
	if err != nil {
		return err
	}
	bk, err := h.repo.GetBooking(ctx, bookingID, conn.ProfileID)
	if err != nil {
		return err
	}
	linked := link.onAccount(conn)
	confirmed := bk != nil && bk.Status == "confirmed"
	remove := bk == nil || bk.Status == "canceled"
	// A create whose link write was lost, or that raced this cancel, left an
	// event under the booking's key that no link points at.
	removeUnlinked := remove && link == nil && conn.AddBookings
	// An event already written keeps following its booking even after the owner
	// turns adding meetings off; only creating one needs it on.
	if !(confirmed && (conn.AddBookings || linked)) && !(remove && (linked || removeUnlinked)) {
		return nil
	}
	provider, token, err := h.openCalendar(ctx, store, conn)
	if errors.Is(err, connectkit.ErrReauth) {
		slog.InfoContext(ctx, "calendly: calendar sync skipped until reconnect", "booking_id", bookingID, "provider", conn.Provider)
		return nil
	}
	if err != nil {
		return err
	}
	ref := calendarEventRef{CalendarID: conn.WriteCalendarID, Key: bookingEventKey(bookingID)}
	if linked {
		ref.CalendarID, ref.EventID = link.CalendarID, link.EventID
	}
	row := calendarLink{ProfileID: conn.ProfileID, Provider: conn.Provider, Kind: calendarLinkBooking, SourceKey: bookingID}
	if remove {
		if err := provider.DeleteEvent(ctx, token, ref); err != nil && !errors.Is(err, errCalendarForbidden) {
			return bookingSyncFailure(ctx, store, conn, err)
		}
		return store.DeleteCalendarLink(ctx, row)
	}

	var et *EventType
	if bk.EventTypeID != "" {
		if et, err = h.repo.GetEventTypeByID(ctx, bk.EventTypeID); err != nil {
			return err
		}
	}
	event := bookingCalendarEvent(*bk, et)
	if linked {
		_, err := provider.PutEvent(ctx, token, ref, event)
		if err == nil {
			return nil
		}
		if !errors.Is(err, errCalendarEventGone) {
			return bookingSyncFailure(ctx, store, conn, err)
		}
		// The owner deleted the event there; the booking still stands.
		if !conn.AddBookings {
			return store.DeleteCalendarLink(ctx, row)
		}
		ref.CalendarID, ref.EventID = conn.WriteCalendarID, ""
	}
	eventID, err := provider.PutEvent(ctx, token, ref, event)
	if err != nil {
		return bookingSyncFailure(ctx, store, conn, err)
	}
	row.AccountEmail, row.CalendarID, row.EventID = conn.AccountEmail, ref.CalendarID, eventID
	if err := store.SaveCalendarLink(ctx, row); err != nil {
		return err
	}
	// A cancel that committed while this create was in flight found no link to
	// remove; now that there is one, the cancel is applied here.
	if current, err := h.repo.GetBooking(ctx, bookingID, conn.ProfileID); err == nil && (current == nil || current.Status == "canceled") {
		return h.syncBookingTo(ctx, store, conn, bookingID)
	}
	return nil
}

// bookingSyncFailure turns a provider error into the outbox's retry decision.
// A refused grant waits for the owner to reconnect, which queues the booking
// again, and a permission refusal (the calendar was unshared, or is read-only)
// will not fix itself, so neither is retried.
func bookingSyncFailure(ctx context.Context, store calendarStore, conn *calendarConnection, err error) error {
	switch {
	case errors.Is(err, connectkit.ErrReauth):
		markCalendarReauth(ctx, store, conn)
		return nil
	case errors.Is(err, errCalendarForbidden):
		slog.WarnContext(ctx, "calendly: calendar refused a booking event", "owner_id", conn.ProfileID, "provider", conn.Provider)
		return nil
	default:
		return err
	}
}
