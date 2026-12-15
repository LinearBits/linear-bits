package calendly

import (
	"errors"
	"sort"
	"sync"
	"time"
)

// maxComputedSlots caps a single slot response to keep payloads bounded.
const maxComputedSlots = 2000

const maxAvailabilityRules = 200

var (
	errTooManyAvailabilityRules = errors.New("too many rules")
	errInvalidAvailabilityRule  = errors.New("invalid availability rule")
	errOverlappingRules         = errors.New("availability rules overlap")
	errInvalidOverrideDate      = errors.New("invalid date")
	errPastAvailabilityOverride = errors.New("date must be today or later")
	errInvalidOverrideWindow    = errors.New("invalid window")
)

// dayWindow is one bookable availability window on a local date, expressed in UTC.
type dayWindow struct {
	start time.Time
	end   time.Time
}

func validateAvailabilityRules(rules []RuleInput) error {
	if len(rules) > maxAvailabilityRules {
		return errTooManyAvailabilityRules
	}
	ordered := append([]RuleInput(nil), rules...)
	for _, rule := range ordered {
		if rule.DayOfWeek < 0 || rule.DayOfWeek > 6 ||
			rule.StartMinute < 0 || rule.EndMinute > dayInMinutes ||
			rule.EndMinute <= rule.StartMinute {
			return errInvalidAvailabilityRule
		}
	}
	sort.Slice(ordered, func(i, j int) bool {
		if ordered[i].DayOfWeek != ordered[j].DayOfWeek {
			return ordered[i].DayOfWeek < ordered[j].DayOfWeek
		}
		if ordered[i].StartMinute != ordered[j].StartMinute {
			return ordered[i].StartMinute < ordered[j].StartMinute
		}
		return ordered[i].EndMinute < ordered[j].EndMinute
	})
	for i := 1; i < len(ordered); i++ {
		previous, current := ordered[i-1], ordered[i]
		if current.DayOfWeek == previous.DayOfWeek && current.StartMinute < previous.EndMinute {
			return errOverlappingRules
		}
	}
	return nil
}

func validateAvailabilityOverride(override OverrideInput, now time.Time) error {
	onDate, err := time.Parse("2006-01-02", override.OnDate)
	if err != nil {
		return errInvalidOverrideDate
	}
	today := now.UTC()
	today = time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, time.UTC)
	// Availability is shared by event types that may use different IANA zones.
	// A local "today" can be the previous UTC date near midnight, so keep one
	// civil-day of tolerance here; actual slot validation still rejects past
	// instants. Older dates remain invalid and cannot accumulate as stale rules.
	if onDate.Before(today.AddDate(0, 0, -1)) {
		return errPastAvailabilityOverride
	}
	if !override.Available {
		return nil
	}
	if override.StartMinute == nil || override.EndMinute == nil ||
		*override.StartMinute < 0 || *override.EndMinute > dayInMinutes ||
		*override.EndMinute <= *override.StartMinute {
		return errInvalidOverrideWindow
	}
	return nil
}

// locationCache memoizes time.LoadLocation, which re-reads tzdata on every call.
var locationCache sync.Map // string -> *time.Location

// loadLocation resolves an IANA timezone, falling back to UTC on error.
func loadLocation(tz string) *time.Location {
	if tz == "" {
		return time.UTC
	}
	if loc, ok := locationCache.Load(tz); ok {
		return loc.(*time.Location)
	}
	loc, err := time.LoadLocation(tz)
	if err != nil {
		return time.UTC
	}
	locationCache.Store(tz, loc)
	return loc
}

func groupRulesByWeekday(rules []AvailabilityRule) [7][]AvailabilityRule {
	var byDay [7][]AvailabilityRule
	for _, r := range rules {
		if r.DayOfWeek >= 0 && r.DayOfWeek < 7 && r.EndMinute > r.StartMinute {
			byDay[r.DayOfWeek] = append(byDay[r.DayOfWeek], r)
		}
	}
	return byDay
}

// windowsForDate returns the UTC availability windows for a given local date.
// A date override replaces the weekly rules for that date (or blocks it entirely).
func windowsForDate(y int, m time.Month, d int, loc *time.Location, rules []AvailabilityRule, overrideByDate map[string]Override) []dayWindow {
	byDay := groupRulesByWeekday(rules)
	return windowsForDateGrouped(y, m, d, loc, &byDay, overrideByDate)
}

func windowsForDateGrouped(y int, m time.Month, d int, loc *time.Location, byDay *[7][]AvailabilityRule, overrideByDate map[string]Override) []dayWindow {
	date := time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
	if ov, ok := overrideByDate[date.Format("2006-01-02")]; ok {
		if !ov.Available || ov.StartMinute == nil || ov.EndMinute == nil || *ov.EndMinute <= *ov.StartMinute {
			return nil
		}
		return mergeDayWindows(wallClockWindows(date, loc, *ov.StartMinute, *ov.EndMinute))
	}
	weekday := int(date.Weekday())
	dayRules := byDay[weekday]
	if len(dayRules) == 0 {
		return nil
	}
	var out []dayWindow
	for _, r := range dayRules {
		out = append(out, wallClockWindows(date, loc, r.StartMinute, r.EndMinute)...)
	}
	return mergeDayWindows(out)
}

// Intersect the wall-clock range with each constant-offset interval. A clock
// jump can leave a local time with zero or two UTC matches; time.Date picks
// just one offset in either case.
func wallClockWindows(date time.Time, loc *time.Location, startMinute, endMinute int) []dayWindow {
	wallStart := date.Add(time.Duration(startMinute) * time.Minute)
	wallEnd := date.Add(time.Duration(endMinute) * time.Minute)
	first := wallStart.Add(-24 * time.Hour)
	last := wallEnd.Add(24 * time.Hour)
	var windows []dayWindow
	for low := first; low.Before(last); {
		local := low.In(loc)
		_, seconds := local.Zone()
		_, high := local.ZoneBounds()
		if high.IsZero() || high.After(last) {
			high = last
		}
		offset := time.Duration(seconds) * time.Second
		start := maxTime(wallStart.Add(-offset), low)
		end := minTime(wallEnd.Add(-offset), high.UTC())
		if start.Before(end) {
			windows = append(windows, dayWindow{start: start, end: end})
		}
		low = high.UTC()
	}
	return windows
}

// mergeDayWindows makes slot generation tolerant of legacy overlapping rows
// and treats touching ranges as one continuous block. New API writes reject
// overlaps, but older data must not emit duplicate slots or artificial gaps.
func mergeDayWindows(windows []dayWindow) []dayWindow {
	if len(windows) < 2 {
		return windows
	}
	sort.Slice(windows, func(i, j int) bool { return windows[i].start.Before(windows[j].start) })
	merged := windows[:1]
	for _, current := range windows[1:] {
		last := &merged[len(merged)-1]
		if !current.start.After(last.end) {
			if current.end.After(last.end) {
				last.end = current.end
			}
			continue
		}
		merged = append(merged, current)
	}
	return merged
}

// intervalsOverlap reports whether [aStart,aEnd) intersects [bStart,bEnd).
func intervalsOverlap(aStart, aEnd, bStart, bEnd time.Time) bool {
	return aStart.Before(bEnd) && aEnd.After(bStart)
}

// slotBlocked reports whether a candidate [start,end] conflicts with any existing
// booking once BOTH intervals are expanded by the configured buffers — so a prior
// meeting's own buffer is protected against the next booking, not just the reverse.
func slotBlocked(start, end time.Time, booked []Slot, bufBefore, bufAfter time.Duration) bool {
	cs, ce := start.Add(-bufBefore), end.Add(bufAfter)
	for _, b := range booked {
		bBefore, bAfter := bufBefore, bufAfter
		if b.HasOwnBuffers {
			bBefore, bAfter = b.BufferBefore, b.BufferAfter
		}
		bs, be := b.StartUTC.Add(-bBefore), b.EndUTC.Add(bAfter)
		if !be.After(cs) {
			continue
		}
		if !b.HasOwnBuffers && !bs.Before(ce) {
			return false
		}
		if intervalsOverlap(cs, ce, bs, be) {
			return true
		}
	}
	return false
}

func bookingsByStart(booked []Slot) []Slot {
	if len(booked) < 2 {
		return booked
	}
	sorted := append([]Slot(nil), booked...)
	sort.Slice(sorted, func(i, j int) bool { return sorted[i].StartUTC.Before(sorted[j].StartUTC) })
	return sorted
}

// ComputeFreeSlots derives bookable slots from an owner's rules/overrides minus
// existing bookings, honoring duration, buffers, min-notice, and max-advance.
// All returned slots are UTC. `now` is injected for testability.
func ComputeFreeSlots(et EventType, rules []AvailabilityRule, overrides []Override, booked []Slot, from, to, now time.Time) []Slot {
	slots, _ := computeFreeSlots(et, rules, overrides, booked, from, to, now)
	return slots
}

// computeFreeSlots is ComputeFreeSlots that also reports whether it stopped at
// maxComputedSlots: the slots come out in time order, so a truncated list is
// complete up to its last slot and says nothing about anything after it.
func mergedBufferedBookings(booked []Slot, bufBefore, bufAfter time.Duration) []dayWindow {
	if len(booked) == 0 {
		return nil
	}
	windows := make([]dayWindow, len(booked))
	for i, b := range booked {
		bBefore, bAfter := bufBefore, bufAfter
		if b.HasOwnBuffers {
			bBefore, bAfter = b.BufferBefore, b.BufferAfter
		}
		windows[i] = dayWindow{
			start: b.StartUTC.Add(-bBefore),
			end:   b.EndUTC.Add(bAfter),
		}
	}
	return mergeDayWindows(windows)
}

func computeFreeSlots(et EventType, rules []AvailabilityRule, overrides []Override, booked []Slot, from, to, now time.Time) ([]Slot, bool) {
	duration := time.Duration(et.DurationMinutes) * time.Minute
	if duration <= 0 {
		return []Slot{}, false
	}
	loc := loadLocation(et.Timezone)
	earliest := now.Add(time.Duration(et.MinNoticeMin) * time.Minute).UTC()
	latest := now.Add(time.Duration(et.MaxAdvanceDays) * 24 * time.Hour).UTC()

	windowStart := maxTime(from.UTC(), earliest)
	windowEnd := minTime(to.UTC(), latest)
	if !windowStart.Before(windowEnd) {
		return []Slot{}, false
	}

	overrideByDate := make(map[string]Override, len(overrides))
	for _, ov := range overrides {
		overrideByDate[ov.OnDate] = ov
	}
	rulesByDay := groupRulesByWeekday(rules)
	bufBefore := time.Duration(et.BufferBeforeMin) * time.Minute
	bufAfter := time.Duration(et.BufferAfterMin) * time.Minute
	blockedIntervals := mergedBufferedBookings(booked, bufBefore, bufAfter)
	bookIdx := 0
	var lastCS time.Time

	slots := []Slot{}
	// Advance civil dates independently of clock changes in the owner's zone.
	startYear, startMonth, startDay := windowStart.In(loc).Date()
	endYear, endMonth, endDay := windowEnd.In(loc).Date()
	startDate := time.Date(startYear, startMonth, startDay, 0, 0, 0, 0, time.UTC)
	endDate := time.Date(endYear, endMonth, endDay, 0, 0, 0, 0, time.UTC)
	for cur := startDate; !cur.After(endDate); cur = cur.AddDate(0, 0, 1) {
		y, m, d := cur.Date()
		for _, win := range windowsForDateGrouped(y, m, d, loc, &rulesByDay, overrideByDate) {
			for s := win.start; !s.Add(duration).After(win.end); s = s.Add(duration) {
				slotEnd := s.Add(duration)
				if s.Before(windowStart) || slotEnd.After(windowEnd) {
					continue
				}
				cs, ce := s.Add(-bufBefore), slotEnd.Add(bufAfter)
				if cs.Before(lastCS) {
					bookIdx = 0
				}
				lastCS = cs
				for bookIdx < len(blockedIntervals) && !blockedIntervals[bookIdx].end.After(cs) {
					bookIdx++
				}
				if bookIdx < len(blockedIntervals) && blockedIntervals[bookIdx].start.Before(ce) {
					continue
				}
				slots = append(slots, Slot{StartUTC: s, EndUTC: slotEnd})
				if len(slots) >= maxComputedSlots {
					sortSlots(slots)
					return slots, true
				}
			}
		}
	}
	sortSlots(slots)
	return slots, false
}

// ValidateSlot verifies a requested UTC start is a legal, currently-free slot.
// Returns the slot end and whether it is bookable.
func ValidateSlot(et EventType, rules []AvailabilityRule, overrides []Override, booked []Slot, startUTC, now time.Time) (time.Time, bool) {
	duration := time.Duration(et.DurationMinutes) * time.Minute
	if duration <= 0 {
		return time.Time{}, false
	}
	startUTC = startUTC.UTC()
	endUTC := startUTC.Add(duration)
	earliest := now.Add(time.Duration(et.MinNoticeMin) * time.Minute).UTC()
	latest := now.Add(time.Duration(et.MaxAdvanceDays) * 24 * time.Hour).UTC()
	if startUTC.Before(earliest) || endUTC.After(latest) {
		return time.Time{}, false
	}
	loc := loadLocation(et.Timezone)
	overrideByDate := make(map[string]Override, len(overrides))
	for _, ov := range overrides {
		overrideByDate[ov.OnDate] = ov
	}
	local := startUTC.In(loc)
	y, m, d := local.Date()
	fits := false
	for _, win := range windowsForDate(y, m, d, loc, rules, overrideByDate) {
		if startUTC.Before(win.start) || endUTC.After(win.end) {
			continue
		}
		// Only accept starts on the same duration grid ComputeFreeSlots offers,
		// so reservable times exactly match offered times.
		if startUTC.Sub(win.start)%duration == 0 {
			fits = true
			break
		}
	}
	if !fits {
		return time.Time{}, false
	}
	bufBefore := time.Duration(et.BufferBeforeMin) * time.Minute
	bufAfter := time.Duration(et.BufferAfterMin) * time.Minute
	if slotBlocked(startUTC, endUTC, bookingsByStart(booked), bufBefore, bufAfter) {
		return time.Time{}, false
	}
	return endUTC, true
}

func sortSlots(slots []Slot) {
	sort.Slice(slots, func(i, j int) bool { return slots[i].StartUTC.Before(slots[j].StartUTC) })
}

func maxTime(a, b time.Time) time.Time {
	if a.After(b) {
		return a
	}
	return b
}

func minTime(a, b time.Time) time.Time {
	if a.Before(b) {
		return a
	}
	return b
}
