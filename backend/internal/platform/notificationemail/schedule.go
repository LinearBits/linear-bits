package notificationemail

import (
	"fmt"
	"strings"
	"sync"
	"time"
)

// DeliveryHour is the local hour a daily or weekly email goes out.
const DeliveryHour = 9

type tzLocationCache struct {
	entries sync.Map // string -> *time.Location
}

// locationCache memoizes time.LoadLocation, which re-reads tzdata on every call.
var locationCache tzLocationCache

// LoadLocation is time.LoadLocation, memoized.
func LoadLocation(name string) (*time.Location, error) {
	if loc, ok := locationCache.entries.Load(name); ok {
		return loc.(*time.Location), nil
	}
	loc, err := time.LoadLocation(name)
	if err != nil {
		return nil, err
	}
	locationCache.entries.Store(name, loc)
	return loc, nil
}

// ScheduledAt is the first moment after now that an email on cadence may go
// out in timezone, outside the quiet hours.
func ScheduledAt(now time.Time, cadence, timezone, quietStart, quietEnd string) (time.Time, error) {
	location, err := LoadLocation(strings.TrimSpace(timezone))
	if err != nil {
		return time.Time{}, fmt.Errorf("invalid timezone %q", timezone)
	}
	localNow := now.In(location)
	var scheduled time.Time
	switch cadence {
	case "immediate":
		scheduled = localNow
	case "daily":
		scheduled = time.Date(
			localNow.Year(), localNow.Month(), localNow.Day(),
			DeliveryHour, 0, 0, 0, location,
		)
		if !scheduled.After(localNow) {
			scheduled = scheduled.AddDate(0, 0, 1)
		}
	case "weekly":
		daysUntilMonday := (int(time.Monday) - int(localNow.Weekday()) + 7) % 7
		scheduled = time.Date(
			localNow.Year(), localNow.Month(), localNow.Day()+daysUntilMonday,
			DeliveryHour, 0, 0, 0, location,
		)
		if !scheduled.After(localNow) {
			scheduled = scheduled.AddDate(0, 0, 7)
		}
	default:
		return time.Time{}, fmt.Errorf("invalid cadence %q", cadence)
	}
	if quietStart == "" && quietEnd == "" {
		return scheduled.UTC(), nil
	}
	if quietStart == "" || quietEnd == "" {
		return time.Time{}, fmt.Errorf("quiet hours require both start and end")
	}
	startMinute, err := ParseClockMinute(quietStart)
	if err != nil {
		return time.Time{}, err
	}
	endMinute, err := ParseClockMinute(quietEnd)
	if err != nil {
		return time.Time{}, err
	}
	if startMinute == endMinute {
		return time.Time{}, fmt.Errorf("quiet hours start and end must differ")
	}
	currentMinute := scheduled.Hour()*60 + scheduled.Minute()
	if !InQuietMinute(currentMinute, startMinute, endMinute) {
		return scheduled.UTC(), nil
	}
	endHour, endMinuteOfHour := endMinute/60, endMinute%60
	endDay := scheduled.Day()
	if startMinute > endMinute && currentMinute >= startMinute {
		endDay++
	}
	end := time.Date(
		scheduled.Year(), scheduled.Month(), endDay,
		endHour, endMinuteOfHour, 0, 0, location,
	)
	if end.After(scheduled) && end.Hour() == endHour && end.Minute() == endMinuteOfHour {
		return end.UTC(), nil
	}
	// Date may choose the earlier occurrence of a repeated time or normalize a skipped hour into quiet hours.
	for next := scheduled.Truncate(time.Minute).Add(time.Minute); ; next = next.Add(time.Minute) {
		if !InQuietMinute(next.Hour()*60+next.Minute(), startMinute, endMinute) {
			return next.UTC(), nil
		}
	}
}

// InQuietMinute reports whether a minute of the local day falls in the quiet
// range [startMinute, endMinute), which wraps midnight when start > end.
func InQuietMinute(minute, startMinute, endMinute int) bool {
	if startMinute > endMinute {
		return minute >= startMinute || minute < endMinute
	}
	return minute >= startMinute && minute < endMinute
}

// ParseClockMinute reads an HH:MM clock time as minutes past midnight.
func ParseClockMinute(value string) (int, error) {
	parsed, err := time.Parse("15:04", strings.TrimSpace(value))
	if err != nil {
		return 0, fmt.Errorf("invalid quiet hour %q", value)
	}
	return parsed.Hour()*60 + parsed.Minute(), nil
}
