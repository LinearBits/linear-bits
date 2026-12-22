package calendly

// Calendar connections. An owner connects a calendar account; its busy times
// are taken out of their booking slots, and their meetings and availability
// are copied into the calendars they pick. Everything here and in the
// calendar_*.go files is written against calendarProvider, so another calendar
// is one more implementation in calendarProviders plus its client settings.
// README.md in the parent folder lists the steps.

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/connectkit"
)

var (
	errCalendarForbidden = errors.New("calendar refused the request")
	// errCalendarEventGone means the event an update names no longer exists.
	errCalendarEventGone = errors.New("calendar event no longer exists")
)

// calendarProvider is one calendar service. Methods take a live access token
// and report connectkit.ErrReauth, connectkit.ErrUnavailable or
// errCalendarForbidden, so callers never read a provider's own status codes.
type calendarProvider interface {
	// ID names the provider in routes, rows and credential scopes. It never
	// changes once an owner has connected.
	ID() string
	// Name is what owners read.
	Name() string
	OAuth() connectkit.Provider
	Account(ctx context.Context, token string) (calendarAccount, error)
	Calendars(ctx context.Context, token string) ([]calendarInfo, error)
	// Busy returns busy time in [from, to) across calendarIDs, skipping a
	// calendar that was deleted or unshared.
	Busy(ctx context.Context, token string, calendarIDs []string, from, to time.Time) ([]Slot, error)
	// PutEvent creates the event, or updates ref.EventID when it is set, and
	// returns the event's id. Updating an event that is gone is
	// errCalendarEventGone; creating the same ref.Key twice yields one event.
	PutEvent(ctx context.Context, token string, ref calendarEventRef, ev calendarEvent) (string, error)
	// DeleteEvent removes the event. One already gone is not an error. With no
	// EventID, a provider that can find an event by ref.Key deletes that.
	DeleteEvent(ctx context.Context, token string, ref calendarEventRef) error
}

var calendarProviders = []calendarProvider{googleCalendar{}}

func calendarProviderByID(id string) calendarProvider {
	for _, p := range calendarProviders {
		if p.ID() == id {
			return p
		}
	}
	return nil
}

func calendarOAuthClient(p calendarProvider) *connectkit.Client {
	origins := config.LoadOrigins()
	return connectkit.NewClient(p.OAuth(), connectkit.Origins{
		CookieCrossSite: origins.CookieCrossSite,
		APIURL:          origins.APIPublicURL,
		AppURL:          origins.AppURL,
	}, "/api/calendly/connections/"+p.ID()+"/callback")
}

// primaryCalendarID stands for the account's main calendar in settings, so a
// choice survives without knowing the provider's id for it.
const primaryCalendarID = "primary"

type calendarAccount struct {
	// Email identifies the account; events are only followed on the account
	// they were written to.
	Email    string
	Timezone string
}

type calendarInfo struct {
	ID       string
	Name     string
	Color    string
	Primary  bool
	CanWrite bool
}

// calendarEventRef locates an event. Key is stable per source record and
// matches [0-9a-v]{5,1024}: a provider that lets the client choose event ids
// uses it as the id, any other as its idempotency key.
type calendarEventRef struct {
	CalendarID string
	EventID    string
	Key        string
}

// calendarEvent is a provider-neutral event.
type calendarEvent struct {
	Title       string
	Description string
	Location    string
	// Start and End are instants when Timezone is empty. Otherwise they hold
	// wall-clock time in Timezone, carried in UTC fields, so a daylight-saving
	// change never moves a weekly window.
	Start    time.Time
	End      time.Time
	Timezone string
	// AllDay uses only the dates of Start and End; End is exclusive.
	AllDay bool
	// Weekly repeats the event. It needs Timezone.
	Weekly *weeklySeries
	// Background events show as free and never remind anyone.
	Background bool
}

type weeklySeries struct {
	Days []time.Weekday
	// Except are dates (UTC midnight) the series skips.
	Except []time.Time
}

// calendarStatusError is an answer the provider's client does not expect. It
// is retried like an outage, and named in the queue's last error.
type calendarStatusError struct {
	what   string
	status int
}

func (e *calendarStatusError) Error() string {
	return fmt.Sprintf("calendly: %s answered %d", e.what, e.status)
}
