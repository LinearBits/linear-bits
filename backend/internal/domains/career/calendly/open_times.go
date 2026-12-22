package calendly

import (
	"context"
	"errors"
	"strings"
	"time"
)

const (
	defaultOpenTimesDays = 7
	maxOpenTimesDays     = 31
	// softMaxOpenTimes ends a response after the day that reaches it, so every
	// returned day is complete and nextFrom never repeats one.
	softMaxOpenTimes = 200
)

// Refusals from OpenTimes that the owner can act on.
var (
	ErrNoBookableEventType = errors.New("no live booking link")
	ErrEventTypeNotFound   = errors.New("event type not found")
	ErrOpenTimesDate       = errors.New("invalid date")
	ErrOpenTimesRange      = errors.New("invalid date range")
	ErrOpenTimesTimezone   = errors.New("invalid timezone")
)

// OpenTimesQuery selects the booking link, dates and zone to report. Every
// field is optional: From and To are inclusive calendar dates in Timezone,
// which defaults to the booking link's own zone.
type OpenTimesQuery struct {
	EventTypeID string
	From        string
	To          string
	Timezone    string
}

// OpenDay is one local date and the start of each bookable slot on it.
type OpenDay struct {
	Date    string   `json:"date"`
	Weekday string   `json:"weekday"`
	Starts  []string `json:"starts"`
}

// OpenTimes is an owner's bookable time. When the owner has several live links
// and named none, only Choices is set.
type OpenTimes struct {
	EventType *EventType
	Choices   []EventType
	Timezone  string
	From      string
	To        string
	Days      []OpenDay
	NextFrom  string
}

// OpenTimes reports when the owner can be booked, using the same rules as
// their public booking page.
func (h *Handler) OpenTimes(ctx context.Context, ownerID string, q OpenTimesQuery) (*OpenTimes, error) {
	return h.openTimesAt(ctx, ownerID, q, time.Now())
}

func (h *Handler) openTimesAt(ctx context.Context, ownerID string, q OpenTimesQuery, now time.Time) (*OpenTimes, error) {
	all, err := h.repo.ListEventTypes(ctx, ownerID)
	if err != nil {
		return nil, err
	}
	live := make([]EventType, 0, len(all))
	for _, et := range all {
		if bookable(&et) {
			live = append(live, et)
		}
	}
	if len(live) == 0 {
		return nil, ErrNoBookableEventType
	}
	et := &live[0]
	if q.EventTypeID != "" {
		et = nil
		for i := range live {
			if strings.EqualFold(live[i].ID, q.EventTypeID) {
				et = &live[i]
				break
			}
		}
		if et == nil {
			return nil, ErrEventTypeNotFound
		}
	} else if len(live) > 1 {
		return &OpenTimes{Choices: live}, nil
	}

	tz := q.Timezone
	if tz == "" {
		tz = sanitizeTimezone(et.Timezone)
	} else if !validTimezone(tz) {
		return nil, ErrOpenTimesTimezone
	}
	loc := loadLocation(tz)
	from, to, err := openTimesRange(q.From, q.To, now.In(loc))
	if err != nil {
		return nil, err
	}
	out := &OpenTimes{
		EventType: et,
		Timezone:  tz,
		From:      from.Format(time.DateOnly),
		To:        to.Format(time.DateOnly),
		Days:      []OpenDay{},
	}
	slots, _, err := h.freeSlotsBetween(ctx, et, startOfDay(from, loc), startOfDay(to.AddDate(0, 0, 1), loc), now.UTC(), nil)
	if err != nil {
		return nil, err
	}
	count := 0
	for _, slot := range slots {
		start := slot.StartUTC.In(loc)
		date := start.Format(time.DateOnly)
		if n := len(out.Days); n == 0 || out.Days[n-1].Date != date {
			if count >= softMaxOpenTimes {
				out.NextFrom = date
				break
			}
			out.Days = append(out.Days, OpenDay{Date: date, Weekday: start.Weekday().String()})
		}
		day := &out.Days[len(out.Days)-1]
		day.Starts = append(day.Starts, start.Format(time.RFC3339))
		count++
	}
	return out, nil
}

// openTimesRange resolves inclusive calendar dates, held as UTC midnights so
// date arithmetic never crosses a clock change.
func openTimesRange(fromStr, toStr string, localNow time.Time) (from, to time.Time, err error) {
	y, m, d := localNow.Date()
	from = time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
	if fromStr != "" {
		if from, err = time.Parse(time.DateOnly, fromStr); err != nil {
			return from, to, ErrOpenTimesDate
		}
	}
	to = from.AddDate(0, 0, defaultOpenTimesDays-1)
	if toStr != "" {
		if to, err = time.Parse(time.DateOnly, toStr); err != nil {
			return from, to, ErrOpenTimesDate
		}
	}
	if to.Before(from) || !to.Before(from.AddDate(0, 0, maxOpenTimesDays)) {
		return from, to, ErrOpenTimesRange
	}
	return from, to, nil
}

func startOfDay(date time.Time, loc *time.Location) time.Time {
	y, m, d := date.Date()
	return time.Date(y, m, d, 0, 0, 0, 0, loc)
}
