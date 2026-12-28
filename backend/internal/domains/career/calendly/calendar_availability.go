package calendly

// The owner's availability in their connected calendars: one weekly series per
// distinct window ("Mon to Fri, 9 to 5"), with date overrides cut out of it and
// shown on their own. The events are free time, so they never make the owner
// look busy, and the conflict check never reads them back as conflicts.

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"sort"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/connectkit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

const (
	availabilitySyncTick        = 5 * time.Second
	availabilitySyncBatch       = 20
	availabilitySyncTimeout     = 90 * time.Second
	availabilitySyncLease       = 2 * time.Minute
	availabilitySyncMaxAttempts = 10
	availabilityClearTimeout    = 8 * time.Second
	// maxAvailabilityDates bounds the single-date events; the weekly series
	// still skips every overridden date.
	maxAvailabilityDates = 200

	availabilityEventNote = "Your LinearBits booking hours. Change them in LinearBits: edits made here are not read back."
)

// availabilityCalendarEvents is what a calendar should show for the owner's
// availability from today on, by a key that stays the same while the window
// does.
func availabilityCalendarEvents(av *Availability, timezone string, now time.Time) map[string]calendarEvent {
	events := make(map[string]calendarEvent)
	y, m, d := now.In(loadLocation(timezone)).Date()
	today := time.Date(y, m, d, 0, 0, 0, 0, time.UTC)

	upcoming := make([]Override, 0, len(av.Overrides))
	overridden := make(map[time.Time]bool, len(av.Overrides))
	for _, ov := range av.Overrides {
		date, err := time.Parse("2006-01-02", ov.OnDate)
		if err != nil || date.Before(today) {
			continue
		}
		overridden[date] = true
		upcoming = append(upcoming, ov)
	}
	sort.Slice(upcoming, func(i, j int) bool { return upcoming[i].OnDate < upcoming[j].OnDate })

	windowDays := make(map[[2]int]map[time.Weekday]bool)
	for _, rule := range av.Rules {
		if rule.DayOfWeek < 0 || rule.DayOfWeek > 6 || rule.EndMinute <= rule.StartMinute {
			continue
		}
		window := [2]int{rule.StartMinute, rule.EndMinute}
		if windowDays[window] == nil {
			windowDays[window] = make(map[time.Weekday]bool)
		}
		windowDays[window][time.Weekday(rule.DayOfWeek)] = true
	}
	for window, days := range windowDays {
		first, ok := firstOpenDate(today, days, overridden)
		if !ok {
			continue
		}
		series := &weeklySeries{}
		for day := time.Sunday; day <= time.Saturday; day++ {
			if days[day] {
				series.Days = append(series.Days, day)
			}
		}
		for date := range overridden {
			if date.After(first) && days[date.Weekday()] {
				series.Except = append(series.Except, date)
			}
		}
		slices.SortFunc(series.Except, time.Time.Compare)
		ev := availabilityWindow(first, window[0], window[1], timezone)
		ev.Weekly = series
		events[fmt.Sprintf("weekly:%d-%d", window[0], window[1])] = ev
	}

	for _, ov := range upcoming[:min(len(upcoming), maxAvailabilityDates)] {
		date, _ := time.Parse("2006-01-02", ov.OnDate)
		if !ov.Available || ov.StartMinute == nil || ov.EndMinute == nil || *ov.EndMinute <= *ov.StartMinute {
			events["closed:"+ov.OnDate] = calendarEvent{
				Title: "Not available for bookings", Description: availabilityEventNote,
				Start: date, End: date.AddDate(0, 0, 1), AllDay: true, Background: true,
			}
			continue
		}
		events["open:"+ov.OnDate] = availabilityWindow(date, *ov.StartMinute, *ov.EndMinute, timezone)
	}
	return events
}

func availabilityWindow(date time.Time, startMinute, endMinute int, timezone string) calendarEvent {
	return calendarEvent{
		Title: "Available for bookings", Description: availabilityEventNote,
		Start:    date.Add(time.Duration(startMinute) * time.Minute),
		End:      date.Add(time.Duration(endMinute) * time.Minute),
		Timezone: timezone, Background: true,
	}
}

// firstOpenDate is where a weekly series starts: a series has to begin on one
// of its own occurrences. A window whose every date for a year is overridden
// has none.
func firstOpenDate(today time.Time, days map[time.Weekday]bool, overridden map[time.Time]bool) (time.Time, bool) {
	for i := range 366 {
		date := today.AddDate(0, 0, i)
		if days[date.Weekday()] && !overridden[date] {
			return date, true
		}
	}
	return time.Time{}, false
}

func availabilityEventKey(profileID, sourceKey string) string {
	sum := sha256.Sum256([]byte(profileID + "|" + sourceKey))
	return "lba" + hex.EncodeToString(sum[:20])
}

func calendarEventFingerprint(ev calendarEvent) (string, error) {
	raw, err := json.Marshal(ev)
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:16]), nil
}

// writeAvailability makes the connection's calendar hold exactly want. Each
// event is recorded as it is written, so a retry carries on where it stopped.
func writeAvailability(ctx context.Context, store calendarStore, provider calendarProvider, token string, conn *calendarConnection, want map[string]calendarEvent) error {
	links, err := store.CalendarLinks(ctx, conn.ProfileID, conn.Provider, calendarLinkAvailability)
	if err != nil {
		return err
	}
	current := make(map[string]calendarLink, len(links))
	for _, link := range links {
		if _, wanted := want[link.SourceKey]; wanted && link.onAccount(conn) && link.CalendarID == conn.AvailabilityCalendarID {
			current[link.SourceKey] = link
			continue
		}
		// An event on an account that is no longer connected is out of reach.
		if link.onAccount(conn) {
			ref := calendarEventRef{CalendarID: link.CalendarID, EventID: link.EventID, Key: availabilityEventKey(conn.ProfileID, link.SourceKey)}
			if err := provider.DeleteEvent(ctx, token, ref); err != nil && !errors.Is(err, errCalendarForbidden) {
				return err
			}
		}
		if err := store.DeleteCalendarLink(ctx, link); err != nil {
			return err
		}
	}
	keys := make([]string, 0, len(want))
	for key := range want {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	for _, key := range keys {
		fingerprint, err := calendarEventFingerprint(want[key])
		if err != nil {
			return err
		}
		link := current[key]
		if link.Fingerprint == fingerprint {
			continue
		}
		ref := calendarEventRef{CalendarID: conn.AvailabilityCalendarID, EventID: link.EventID, Key: availabilityEventKey(conn.ProfileID, key)}
		eventID, err := provider.PutEvent(ctx, token, ref, want[key])
		if errors.Is(err, errCalendarEventGone) {
			ref.EventID = ""
			eventID, err = provider.PutEvent(ctx, token, ref, want[key])
		}
		if err != nil {
			return err
		}
		if err := store.SaveCalendarLink(ctx, calendarLink{
			ProfileID: conn.ProfileID, Provider: conn.Provider, Kind: calendarLinkAvailability, SourceKey: key,
			AccountEmail: conn.AccountEmail, CalendarID: ref.CalendarID, EventID: eventID, Fingerprint: fingerprint,
		}); err != nil {
			return err
		}
	}
	return nil
}

// syncAvailability copies the owner's availability as it is now, or clears the
// copy when they turned it off.
func (h *Handler) syncAvailability(ctx context.Context, store calendarStore, conn *calendarConnection, now time.Time) error {
	provider, token, err := h.openCalendar(ctx, store, conn)
	if err != nil {
		return err
	}
	want := map[string]calendarEvent{}
	if conn.SyncAvailability {
		rules, overrides, err := h.availabilityFor(ctx, conn.ProfileID)
		if err != nil {
			return err
		}
		zone, err := store.SchedulingTimezone(ctx, conn.ProfileID)
		if err != nil {
			return err
		}
		if !knownTimezone(zone) {
			account, err := provider.Account(ctx, token)
			if err != nil {
				return err
			}
			if zone = account.Timezone; !knownTimezone(zone) {
				zone = "UTC"
			}
		}
		want = availabilityCalendarEvents(&Availability{Rules: rules, Overrides: overrides}, zone, now)
	}
	return writeAvailability(ctx, store, provider, token, conn, want)
}

func knownTimezone(zone string) bool {
	if zone == "" {
		return false
	}
	_, err := notificationemail.LoadLocation(zone)
	return err == nil
}

// clearAvailability takes the availability events out of a calendar that is
// being disconnected or replaced. A weekly series would otherwise stay there
// for good. Best effort: the owner's disconnect does not wait on an outage.
func (h *Handler) clearAvailability(ctx context.Context, store calendarStore, conn calendarConnection) {
	ctx, cancel := context.WithTimeout(ctx, availabilityClearTimeout)
	defer cancel()
	conn.SyncAvailability = false
	if err := h.syncAvailability(ctx, store, &conn, time.Now()); err != nil {
		slog.WarnContext(ctx, "calendly: availability left in a disconnected calendar", "profile_id", conn.ProfileID, "provider", conn.Provider, "error", err)
	}
}

// RunAvailabilitySyncWorker copies changed availability to connected calendars.
func (h *Handler) RunAvailabilitySyncWorker(ctx context.Context) {
	store, ok := h.calendarStore()
	if !ok {
		return
	}
	ticker := time.NewTicker(availabilitySyncTick)
	defer ticker.Stop()
	for {
		h.runAvailabilitySyncPass(ctx, store)
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (h *Handler) runAvailabilitySyncPass(ctx context.Context, store calendarStore) {
	// One claim at a time: a batch claimed together would outlive its locks
	// behind one slow calendar.
	for range availabilitySyncBatch {
		if ctx.Err() != nil {
			return
		}
		claims, err := store.ClaimAvailabilitySyncs(ctx, 1, availabilitySyncLease)
		if err != nil {
			slog.WarnContext(ctx, "calendly: availability sync claim failed", "error", err)
			return
		}
		if len(claims) == 0 {
			return
		}
		h.runAvailabilitySync(ctx, store, claims[0])
	}
}

func (h *Handler) runAvailabilitySync(ctx context.Context, store calendarStore, claim availabilitySync) {
	syncCtx, cancel := context.WithTimeout(ctx, availabilitySyncTimeout)
	err := h.syncAvailability(syncCtx, store, &claim.Connection, time.Now())
	cancel()
	doneCtx, doneCancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer doneCancel()
	var record error
	switch {
	case err == nil:
		record = store.FinishAvailabilitySync(doneCtx, claim)
	case errors.Is(err, connectkit.ErrReauth):
		// Reconnecting queues the copy again.
		markCalendarReauth(doneCtx, store, &claim.Connection)
		record = store.FailAvailabilitySync(doneCtx, claim, 0, "")
	case errors.Is(err, errCalendarForbidden):
		record = store.FailAvailabilitySync(doneCtx, claim, 0, "The calendar refused your availability. Pick another calendar for it.")
	case claim.Attempts >= availabilitySyncMaxAttempts && ctx.Err() == nil:
		slog.ErrorContext(ctx, "calendly: availability sync given up", "profile_id", claim.Connection.ProfileID, "provider", claim.Connection.Provider, "error", err)
		record = store.FailAvailabilitySync(doneCtx, claim, 0, "Your availability could not be copied. Save it again to retry.")
	default:
		slog.WarnContext(ctx, "calendly: availability sync will retry", "profile_id", claim.Connection.ProfileID, "provider", claim.Connection.Provider, "attempt", claim.Attempts, "error", err)
		record = store.FailAvailabilitySync(doneCtx, claim, bookingEffectRetry(claim.Attempts), "")
	}
	if record != nil {
		slog.WarnContext(ctx, "calendly: availability sync result not stored", "profile_id", claim.Connection.ProfileID, "provider", claim.Connection.Provider, "error", record)
	}
}
