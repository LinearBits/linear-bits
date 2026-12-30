package calendly

// Busy time from connected calendars. Lookups fail open: when a calendar is
// down, slots come from the weekly hours, the LinearBits bookings and whatever
// other calendars answered.

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"

	"github.com/LinearBits/linear-bits/internal/platform/connectkit"
	"github.com/LinearBits/linear-bits/shared/safe"
)

const (
	busyLookupTimeout = 4 * time.Second
	busyCacheTTL      = time.Minute
)

// busyCache keeps recent free/busy answers per owner so a booking page
// paging through weeks does not ask the calendars on every request.
type busyCache struct {
	mu      sync.Mutex
	entries map[string]busyCacheEntry
	flight  singleflight.Group
}

const busyCacheMaxEntries = 2000

type busyCacheEntry struct {
	from, to time.Time
	fetched  time.Time
	busy     []Slot
}

func busyCacheKey(ownerID string, from time.Time) string {
	return ownerID + "|" + from.UTC().Truncate(7*24*time.Hour).Format("2006-01-02")
}

func (c *busyCache) get(ownerID string, from, to, now time.Time) ([]Slot, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	e, ok := c.entries[busyCacheKey(ownerID, from)]
	if !ok || now.Sub(e.fetched) > busyCacheTTL || from.Before(e.from) || to.After(e.to) {
		return nil, false
	}
	return e.busy, true
}

func (c *busyCache) put(ownerID string, from, to, now time.Time, busy []Slot) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.entries == nil {
		c.entries = make(map[string]busyCacheEntry)
	}
	key := busyCacheKey(ownerID, from)
	if _, exists := c.entries[key]; !exists && len(c.entries) >= busyCacheMaxEntries {
		for k, e := range c.entries {
			if now.Sub(e.fetched) > busyCacheTTL {
				delete(c.entries, k)
			}
		}
		if len(c.entries) >= busyCacheMaxEntries {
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
	c.entries[key] = busyCacheEntry{from: from, to: to, fetched: now, busy: busy}
}

func (c *busyCache) forget(ownerID string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	prefix := ownerID + "|"
	for k := range c.entries {
		if k == ownerID || strings.HasPrefix(k, prefix) {
			delete(c.entries, k)
		}
	}
}

// externalBusy returns the busy intervals in the owner's connected calendars
// within [from, to), or nil when none is connected, checked for conflicts or
// reachable. fresh skips the cache; the reserve path uses it so a meeting added
// a moment ago still blocks.
func (h *Handler) externalBusy(ctx context.Context, ownerID string, from, to time.Time, fresh bool) []Slot {
	store, ok := h.calendarStore()
	if !ok || ownerID == "" {
		return nil
	}
	if fresh {
		return h.loadExternalBusy(ctx, store, ownerID, from, to)
	}
	if busy, hit := h.calendarBusy.get(ownerID, from, to, time.Now()); hit {
		return busy
	}
	key := ownerID + "|" + from.UTC().Format(time.RFC3339Nano) + "|" + to.UTC().Format(time.RFC3339Nano)
	ch := h.calendarBusy.flight.DoChan(key, func() (any, error) {
		if busy, hit := h.calendarBusy.get(ownerID, from, to, time.Now()); hit {
			return busy, nil
		}
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), busyLookupTimeout+2*time.Second)
		defer cancel()
		return h.loadExternalBusy(loadCtx, store, ownerID, from, to), nil
	})
	select {
	case <-ctx.Done():
		return nil
	case res := <-ch:
		busy, _ := res.Val.([]Slot)
		return busy
	}
}

func (h *Handler) loadExternalBusy(ctx context.Context, store calendarStore, ownerID string, from, to time.Time) []Slot {
	conns, err := store.CalendarConnections(ctx, ownerID)
	if err != nil {
		slog.WarnContext(ctx, "calendly: calendar connection lookup failed", "owner_id", ownerID, "error", err)
		return nil
	}
	results := make([][]Slot, len(conns))
	failed := make([]bool, len(conns))
	asked := 0
	var wg sync.WaitGroup
	for i := range conns {
		conn := &conns[i]
		if !conn.CheckConflicts || conn.Status != calendarStatusActive || len(conn.ConflictCalendarIDs) == 0 {
			continue
		}
		asked++
		wg.Go(func() {
			busy, err := h.connectionBusy(ctx, store, conn, from, to)
			if err != nil {
				slog.WarnContext(ctx, "calendly: calendar busy lookup failed", "owner_id", ownerID, "provider", conn.Provider, "error", err)
			}
			results[i], failed[i] = busy, err != nil
		})
	}
	wg.Wait()
	if asked == 0 {
		return nil
	}
	var busy []Slot
	complete := true
	for i := range results {
		busy = append(busy, results[i]...)
		complete = complete && !failed[i]
	}
	if complete {
		h.calendarBusy.put(ownerID, from, to, time.Now(), busy)
	}
	return busy
}

func (h *Handler) connectionBusy(ctx context.Context, store calendarStore, conn *calendarConnection, from, to time.Time) ([]Slot, error) {
	lookupCtx, cancel := context.WithTimeout(ctx, busyLookupTimeout)
	defer cancel()
	provider, token, err := h.openCalendar(lookupCtx, store, conn)
	if err != nil {
		return nil, err
	}
	busy, err := provider.Busy(lookupCtx, token, conn.ConflictCalendarIDs, from, to)
	if errors.Is(err, connectkit.ErrReauth) {
		markCalendarReauth(ctx, store, conn)
	}
	return busy, err
}

// busyBetween is every interval that blocks the owner's slots in [from, to):
// confirmed LinearBits bookings plus the busy time in connected calendars. exclude (a booking
// being rescheduled) is removed from both.
func (h *Handler) busyBetween(ctx context.Context, ownerID string, from, to time.Time, exclude *Booking, fresh bool) ([]Slot, error) {
	var (
		booked   []Slot
		external []Slot
	)
	g, _ := safe.NewErrGroup(ctx)
	g.Go("calendly.booked", func(gCtx context.Context) error {
		var err error
		booked, err = h.repo.ConfirmedBookingsInRange(gCtx, ownerID, from, to)
		return err
	})
	g.Go("calendly.external_busy", func(gCtx context.Context) error {
		external = h.externalBusy(gCtx, ownerID, from, to, fresh)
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

// externalBusySlot is a connected calendar's busy interval as a booked slot with no buffers
// of its own: the candidate's buffers still keep clear of it, but an outside
// meeting is not padded as if it were one of this event type's bookings.
func externalBusySlot(start, end time.Time) Slot {
	return Slot{StartUTC: start.UTC(), EndUTC: end.UTC(), HasOwnBuffers: true}
}

// carveInterval removes [start, end) from each busy interval. Rescheduling
// frees the booking's current time, but the calendar reports that booking's own
// event as busy (merged with any meeting it touches), so the time is cut out.
func carveInterval(busy []Slot, start, end time.Time) []Slot {
	out := make([]Slot, 0, len(busy))
	for _, b := range busy {
		if !intervalsOverlap(b.StartUTC, b.EndUTC, start, end) {
			out = append(out, b)
			continue
		}
		if b.StartUTC.Before(start) {
			out = append(out, externalBusySlot(b.StartUTC, start))
		}
		if b.EndUTC.After(end) {
			out = append(out, externalBusySlot(end, b.EndUTC))
		}
	}
	return out
}
