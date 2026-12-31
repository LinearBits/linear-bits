package calendly

import (
	"context"
	"errors"
	"log/slog"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Reminder worker. Every tick it finds confirmed bookings whose reminder
// offsets have just come due and delivers each (booking, lead) reminder once —
// the claim ledger (calendly_booking_reminders) keeps a second instance from
// double-sending, and a claim commits only with its send, so a crash mid-send
// leaves the reminder owed rather than silently marked sent.

// defaultReminderLeads fire 24h and 1h before the meeting when
// CALENDLY_REMINDER_MINUTES is unset.
var defaultReminderLeads = []int{1440, 60}

const (
	reminderTick       = time.Minute
	reminderBatchLimit = 500 // matches ListCalendlyUpcomingBookings LIMIT
	// reminderDeliveryTimeout bounds one reminder's send, which runs inside the
	// claim's open transaction.
	reminderDeliveryTimeout = 30 * time.Second
)

// reminderRetryMax caps the backoff between attempts at one failed reminder.
const reminderRetryMax = time.Hour

// reminderBackoff spaces out retries of a reminder whose send failed. A due
// lead stays due until the meeting starts and a failed send releases its claim,
// so an address the provider refuses was retried every tick — up to 1,440 sends
// (each counted against the shared daily mail cap) for one 24h reminder.
type reminderBackoff struct {
	mu    sync.Mutex
	state map[string]reminderRetry
}

type reminderRetry struct {
	failures int
	next     time.Time
	startsAt time.Time
}

func reminderRetryKey(bk Booking, lead int) string {
	return bk.ID + ":" + strconv.Itoa(lead) + ":" + strconv.FormatInt(bk.StartsAt.Unix(), 10)
}

func (b *reminderBackoff) ready(key string, now time.Time) bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	retry, ok := b.state[key]
	return !ok || !now.Before(retry.next)
}

func (b *reminderBackoff) failed(key string, startsAt, now time.Time) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.state == nil {
		b.state = map[string]reminderRetry{}
	}
	retry := b.state[key]
	retry.failures++
	delay := reminderTick << min(retry.failures-1, 6)
	retry.next = now.Add(min(delay, reminderRetryMax))
	retry.startsAt = startsAt
	b.state[key] = retry
}

func (b *reminderBackoff) clear(key string) {
	b.mu.Lock()
	defer b.mu.Unlock()
	delete(b.state, key)
}

// prune drops retries for meetings that have started; they are no longer owed.
func (b *reminderBackoff) prune(now time.Time) {
	b.mu.Lock()
	defer b.mu.Unlock()
	for key, retry := range b.state {
		if !now.Before(retry.startsAt) {
			delete(b.state, key)
		}
	}
}

// reminderLeadsFromEnv parses CALENDLY_REMINDER_MINUTES ("1440,60") into a
// de-duplicated list of positive lead minutes, falling back to the default.
func reminderLeadsFromEnv() []int {
	raw := config.String("CALENDLY_REMINDER_MINUTES")
	if raw == "" {
		return defaultReminderLeads
	}
	seen := map[int]bool{}
	out := []int{}
	for _, tok := range strings.Split(raw, ",") {
		n, err := strconv.Atoi(strings.TrimSpace(tok))
		if err != nil || n <= 0 || seen[n] {
			continue
		}
		seen[n] = true
		out = append(out, n)
	}
	if len(out) == 0 {
		return defaultReminderLeads
	}
	return out
}

// RunReminderWorker blocks, polling for due reminders until ctx is canceled.
// Callers launch it in a goroutine (see Handler.StartWorkers).
func (h *Handler) RunReminderWorker(ctx context.Context) {
	if h == nil || h.repo == nil || h.notifier == nil {
		return
	}
	leads := reminderLeadsFromEnv()
	maxLead := 0
	for _, l := range leads {
		if l > maxLead {
			maxLead = l
		}
	}
	slog.InfoContext(ctx, "calendly: reminder worker started", "leads_min", leads)
	h.runReminderPass(ctx, leads, maxLead) // fire immediately on boot
	ticker := time.NewTicker(reminderTick)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			slog.InfoContext(ctx, "calendly: reminder worker stopped")
			return
		case <-ticker.C:
			h.runReminderPass(ctx, leads, maxLead)
		}
	}
}

// runReminderPass claims and delivers every reminder that is currently due.
func (h *Handler) runReminderPass(ctx context.Context, leads []int, maxLead int) {
	now := time.Now().UTC()
	h.reminderRetry.prune(now)
	horizon := now.Add(time.Duration(maxLead) * time.Minute)
	bookings, err := h.repo.UpcomingBookings(ctx, horizon, leads)
	if err != nil {
		slog.WarnContext(ctx, "calendly: reminder query failed", "error", err)
		return
	}
	if len(bookings) >= reminderBatchLimit {
		slog.WarnContext(ctx, "calendly: reminder batch hit cap — some reminders may lag", "cap", reminderBatchLimit)
	}
	// A due lead stays due until the meeting starts, so without this every
	// already-sent reminder would re-run a no-op claim insert every tick. A
	// failed read only costs those inserts; the claim ledger still dedups.
	owed := make(map[string][]int, len(bookings))
	ids := make([]string, 0, len(bookings))
	for _, bk := range bookings {
		if due := dueLeads(now, bk, leads); len(due) > 0 {
			owed[bk.ID] = due
			ids = append(ids, bk.ID)
		}
	}
	claimedLeads := map[string]map[int]bool{}
	if len(ids) > 0 {
		if got, err := h.repo.ClaimedReminderLeads(ctx, ids); err != nil {
			slog.WarnContext(ctx, "calendly: reminder ledger read failed", "error", err)
		} else {
			claimedLeads = got
		}
	}
	// Bookings cluster on a few event types; memoize so a pass costs one lookup
	// per distinct event type rather than one per booking.
	etCache := make(map[string]*EventType)
	for _, bk := range bookings {
		if ctx.Err() != nil {
			return
		}
		var due []int
		for _, lead := range owed[bk.ID] {
			if !claimedLeads[bk.ID][lead] {
				due = append(due, lead)
			}
		}
		if len(due) == 0 {
			continue
		}
		// Resolve the event type before any claim, but only once we know this
		// booking actually owes one.
		et, cached := etCache[bk.EventTypeID]
		if !cached {
			fetched, err := h.repo.GetEventTypeByID(ctx, bk.EventTypeID)
			if err != nil {
				slog.WarnContext(ctx, "calendly: reminder event-type lookup failed", "bookingId", bk.ID, "error", err)
				continue // transient — retry next tick, nothing claimed
			}
			et = fetched
			etCache[bk.EventTypeID] = et
		}
		if et == nil {
			continue
		}
		for _, lead := range due {
			if ctx.Err() != nil {
				return
			}
			// A pass sends one reminder at a time; behind a slow provider a
			// later one can come up after its meeting began, when it only
			// confuses.
			if !time.Now().Before(bk.StartsAt) {
				continue
			}
			retryKey := reminderRetryKey(bk, lead)
			if !h.reminderRetry.ready(retryKey, now) {
				continue
			}
			deliveryCtx, cancel := context.WithTimeout(ctx, reminderDeliveryTimeout)
			claimed, err := h.repo.DeliverReminder(deliveryCtx, bk.ID, lead, func(ctx context.Context) error {
				stale, err := h.reminderStale(ctx, bk)
				if err != nil {
					return err
				}
				if stale {
					return errReminderStale
				}
				return h.dispatchReminder(ctx, bk, *et, lead)
			})
			cancel()
			if errors.Is(err, errReminderStale) {
				// Rolled back: a moved booking's new time still owes this lead.
				h.reminderRetry.clear(retryKey)
				slog.InfoContext(ctx, "calendly: dropping reminder for a booking changed since the pass read it",
					"bookingId", bk.ID, "leadMin", lead)
				break
			}
			if err == nil {
				h.reminderRetry.clear(retryKey)
				continue // sent, or already claimed (sent or in flight) elsewhere
			}
			if claimed {
				h.reminderRetry.failed(retryKey, bk.StartsAt, now)
				slog.WarnContext(ctx, "calendly: reminder delivery failed, claim rolled back for a retry",
					"bookingId", bk.ID, "leadMin", lead, "error", err)
			} else {
				slog.WarnContext(ctx, "calendly: reminder claim failed", "bookingId", bk.ID, "error", err)
			}
		}
	}
}

// errReminderStale aborts a reminder claim whose booking was canceled or moved
// after the pass read it. A pass delivers one reminder at a time, so its
// snapshot can be minutes old by the time a send comes up.
var errReminderStale = errors.New("calendly: booking changed since the reminder pass read it")

// reminderStale re-reads the booking under the open claim. Sending from the
// pass snapshot mailed "your meeting is coming up" for a booking the invitee
// had just canceled, or the old time for one just moved, and committing that
// claim suppressed the moved booking's own reminder for the lead.
func (h *Handler) reminderStale(ctx context.Context, queued Booking) (bool, error) {
	var (
		current *Booking
		err     error
	)
	if queued.ManageToken != "" {
		current, err = h.repo.GetBookingByToken(ctx, queued.ManageToken)
	} else {
		if queued.OwnerProfileID == "" {
			return false, nil
		}
		current, err = h.repo.GetBooking(ctx, queued.ID, queued.OwnerProfileID)
	}
	if err != nil {
		return false, err
	}
	return current == nil || current.ID != queued.ID || current.Status != "confirmed" ||
		!current.StartsAt.Equal(queued.StartsAt), nil
}

// dueLeads returns the lead offsets currently owed for a booking.
func dueLeads(now time.Time, bk Booking, leads []int) []int {
	slotSetAt := bk.SlotSetAt
	if slotSetAt.IsZero() {
		slotSetAt = bk.UpdatedAt
	}
	var due []int
	for _, lead := range leads {
		if reminderDue(now, bk.StartsAt, slotSetAt, lead) {
			due = append(due, lead)
		}
	}
	return due
}

// reminderDue reports whether a lead offset is currently owed for a booking.
//
// A lead only counts if it was still in the future when the booking's current
// slot was set (slotSetAt) — otherwise booking a slot 2h out would instantly
// fire the "24h" reminder, since its fire time is already 22h in the past. The
// same guard makes a reschedule into the near future skip the leads it has
// already blown past, instead of firing them all at once.
//
// Given a lead that was genuinely scheduled, it fires any time from its fire
// time until the meeting starts, with no catch-up ceiling: after an outage a
// reminder that is still owed is delivered late (once — the claim ledger dedups)
// rather than dropped, and the copy names the actual time so it reads correctly
// whether it lands 24h or 20m out.
//
// slotSetAt is the booking's UpdatedAt: set on create, bumped on reschedule.
// Unrelated bumps (linking a job, marking attendance) only ever make this more
// conservative — they can suppress a lead that has already fired, never cause a
// spurious one.
func reminderDue(now, startsAt, slotSetAt time.Time, lead int) bool {
	fireAt := startsAt.Add(-time.Duration(lead) * time.Minute)
	if fireAt.Before(slotSetAt) {
		return false // this lead had already elapsed when the slot was set
	}
	return !now.Before(fireAt) && now.Before(startsAt)
}

// dispatchReminder resolves the owner and delivers the reminder notification.
func (h *Handler) dispatchReminder(ctx context.Context, bk Booking, et EventType, lead int) error {
	ev := NotificationEvent{
		Kind:      NotifyReminder,
		Booking:   bk,
		EventType: et,
		ManageURL: h.manageURL(bk.ManageToken),
		// A reschedule keeps the booking id and clears the reminder ledger, so the
		// slot's start is part of the key: without it the moved meeting's reminder
		// reused the provider key of the one already sent for the old time.
		IdempotencyKey: "calendly-reminder-" + bk.ID + "-" + strconv.Itoa(lead) + "-" +
			strconv.FormatInt(bk.StartsAt.Unix(), 10),
	}
	smsTo, err := h.verifiedSMSTo(ctx, bk)
	if err != nil {
		return err
	}
	ev.SMSTo = smsTo
	if et.OwnerProfileID != "" && h.profiles != nil {
		// A failed lookup releases the claim for a retry, as the outbox does;
		// swallowing it sent the invitee's copy and dropped the host's for good.
		p, err := h.profiles.ProfileByID(ctx, et.OwnerProfileID)
		if err != nil {
			return err
		}
		if p != nil {
			ev.OwnerEmail = p.Email
			ev.OwnerName = p.DisplayName
		}
	}
	slog.InfoContext(ctx, "calendly: sending reminder", "bookingId", bk.ID, "leadMin", lead)
	return deliver(ctx, h.notifier, ev)
}
