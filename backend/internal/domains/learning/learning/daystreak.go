package learning

import "time"

// utcDay truncates to the UTC calendar day. Every date these streak
// calculations touch — the daily pick, its completion, study-day and reward
// streaks — goes through here, which is what makes a streak survive travel:
// the learner's own timezone never enters the calculation, so no flight can
// produce two "todays" or skip one.
func utcDay(t time.Time) time.Time {
	u := t.UTC()
	if u.Hour() == 0 && u.Minute() == 0 && u.Second() == 0 && u.Nanosecond() == 0 {
		return u
	}
	return time.Date(u.Year(), u.Month(), u.Day(), 0, 0, 0, 0, time.UTC)
}

// civilDay is t's calendar date in loc, carried as midnight UTC so the streak
// helpers below count it exactly like a utcDay. The activity summary uses it to
// count on the learner's own calendar; the reward economy stays on utcDay.
func civilDay(t time.Time, loc *time.Location) time.Time {
	l := t.In(loc)
	return time.Date(l.Year(), l.Month(), l.Day(), 0, 0, 0, 0, time.UTC)
}

// dailyStreak counts consecutive completed days ending at today or yesterday.
//
// The yesterday grace mirrors the client's day-streak rule (activity.ts): an
// as-yet-undone today does not break a streak earned through yesterday, it just
// does not extend it. `days` must be UTC day starts, newest first.
//
// Shared by the daily-challenge streak (daily_api.go) and the reward streaks
// (rewards_repository.go) — kept in one place so the two can never diverge on
// what counts as "still on a streak."
func dailyStreak(days []time.Time, today time.Time) int {
	if len(days) == 0 {
		return 0
	}
	today = utcDay(today)
	streak := 0
	var expected time.Time
	for _, raw := range days {
		day := utcDay(raw)
		if day.After(today) {
			continue
		}
		if streak == 0 {
			gap := int(today.Sub(day).Hours() / 24)
			if gap > 1 {
				return 0
			}
			streak = 1
			expected = day.AddDate(0, 0, -1)
			continue
		}
		if day.Equal(expected) {
			streak++
			expected = expected.AddDate(0, 0, -1)
			continue
		}
		// A duplicate day cannot happen (the primary key forbids it) but a
		// defensive skip beats miscounting the streak.
		if day.After(expected) {
			continue
		}
		break
	}
	return streak
}

// bestDailyStreak is the longest run of consecutive days in the history window.
func bestDailyStreak(days []time.Time) int {
	if len(days) == 0 {
		return 0
	}
	best, run := 0, 0
	var expected time.Time
	for i, raw := range days {
		if run+(len(days)-i) <= best {
			break
		}
		day := utcDay(raw)
		if run == 0 || !day.Equal(expected) {
			run = 1
		} else {
			run++
		}
		expected = day.AddDate(0, 0, -1)
		if run > best {
			best = run
		}
	}
	return best
}

// streakFromDays counts studied days in each run of studied or frozen dates.
// Dates are represented as midnight UTC, including dates on a learner's local calendar.
func streakFromDays(days, freezes []time.Time, today time.Time) (current, best int) {
	if len(days) == 0 {
		return 0, 0
	}
	const day = 24 * time.Hour
	calendar := make(map[time.Time]bool, len(days)+len(freezes))
	for _, date := range freezes {
		calendar[utcDay(date)] = false
	}
	for _, date := range days {
		calendar[utcDay(date)] = true
	}
	end := utcDay(today)
	if _, present := calendar[end]; !present {
		end = end.Add(-day)
	}

	for first := range calendar {
		if _, hasPrevious := calendar[first.Add(-day)]; hasPrevious {
			continue
		}
		// Starting only at the first covered date visits each run once, in order.
		run := 0
		for date := first; ; date = date.Add(day) {
			studied, present := calendar[date]
			if !present {
				break
			}
			if studied {
				run++
			}
			if date.Equal(end) {
				current = run
			}
		}
		best = max(best, run)
	}
	return current, best
}
