package learning

import (
	"context"
	"sort"
	"time"
)

func (r *Repository) RecordActivityDay(ctx context.Context, profileID string, kind ActivityDayKind, at time.Time) error {
	day := utcDay(at)
	_, err := r.db.Pool().Exec(ctx, `
insert into public.learning_activity_days (profile_id, day, kind, first_at, last_at, count)
values ($1::uuid, $2::date, $3, $4, $4, 1)
on conflict (profile_id, day, kind) do update
  set count = public.learning_activity_days.count + 1,
      first_at = least(public.learning_activity_days.first_at, excluded.first_at),
      last_at = greatest(public.learning_activity_days.last_at, excluded.last_at)`,
		profileID, day, string(kind), at.UTC())
	return err
}

func (r *Repository) ListActivityDays(
	ctx context.Context, profileID string, since time.Time, loc *time.Location,
) ([]time.Time, error) {
	spans, err := r.activitySpans(ctx, profileID, since)
	if err != nil {
		return nil, err
	}
	return localActivityDays(spanStamps(spans), since, loc), nil
}

func spanStamps(spans []activitySpan) []time.Time {
	stamps := make([]time.Time, 0, 2*len(spans))
	for _, span := range spans {
		stamps = append(stamps, span.first, span.last)
	}
	return stamps
}

// ListActivityDayCounts is ListActivityDays with each local day's event count,
// for the heatmap. Newest first.
func (r *Repository) ListActivityDayCounts(
	ctx context.Context, profileID string, since time.Time, loc *time.Location,
) ([]ActivityDayCount, error) {
	spans, err := r.activitySpans(ctx, profileID, since)
	if err != nil {
		return nil, err
	}
	return localActivityDayCounts(spans, since, loc), nil
}

// activitySpan is one learning_activity_days row: the first and last event of
// one kind on one UTC day, and how many there were.
type activitySpan struct {
	first, last time.Time
	count       int
}

func (r *Repository) activitySpans(ctx context.Context, profileID string, since time.Time) ([]activitySpan, error) {
	// A local date can sit in the UTC day before it, hence the extra day.
	rows, err := r.reader().Query(ctx, `
select first_at, coalesce(last_at, first_at), count
from public.learning_activity_days
where profile_id = $1::uuid and day >= $2::date`, profileID, utcDay(since).AddDate(0, 0, -1))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var spans []activitySpan
	for rows.Next() {
		var span activitySpan
		if err := rows.Scan(&span.first, &span.last, &span.count); err != nil {
			return nil, err
		}
		spans = append(spans, span)
	}
	return spans, rows.Err()
}

// localActivityDays turns the first and last event of each UTC activity row
// into the learner's calendar days. A UTC day overlaps at most two local dates
// and both ends of its span are real events, so the two stamps name exactly the
// local dates that saw activity. Newest first, on or after the date `since`.
func localActivityDays(stamps []time.Time, since time.Time, loc *time.Location) []time.Time {
	if loc == nil {
		loc = time.UTC
	}
	floor := utcDay(since)
	seen := make(map[time.Time]struct{}, len(stamps))
	days := make([]time.Time, 0, len(stamps))
	for _, at := range stamps {
		day := civilDay(at, loc)
		if day.Before(floor) {
			continue
		}
		if _, dup := seen[day]; dup {
			continue
		}
		seen[day] = struct{}{}
		days = append(days, day)
	}
	sort.Slice(days, func(i, j int) bool { return days[i].After(days[j]) })
	return days
}

// localActivityDayCounts places each row's events on the learner's calendar.
// A row whose first and last event share a local date puts its whole count
// there; a row split across two dates gives the earlier one event (its first)
// and the later the rest, so both dates show and the total is kept.
func localActivityDayCounts(spans []activitySpan, since time.Time, loc *time.Location) []ActivityDayCount {
	if loc == nil {
		loc = time.UTC
	}
	floor := utcDay(since)
	byDay := make(map[time.Time]int, len(spans))
	add := func(day time.Time, n int) {
		if n <= 0 || day.Before(floor) {
			return
		}
		byDay[day] += n
	}
	for _, span := range spans {
		n := max(span.count, 1)
		first, last := civilDay(span.first, loc), civilDay(span.last, loc)
		if first.Equal(last) {
			add(first, n)
			continue
		}
		add(first, 1)
		add(last, max(n-1, 1))
	}
	days := make([]time.Time, 0, len(byDay))
	for day := range byDay {
		days = append(days, day)
	}
	sort.Slice(days, func(i, j int) bool { return days[i].After(days[j]) })
	out := make([]ActivityDayCount, len(days))
	for i, day := range days {
		out[i] = ActivityDayCount{Date: day.Format(dayLayout), Count: min(byDay[day], maxActivityDayCount)}
	}
	return out
}
