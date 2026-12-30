package calendly

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"

	"golang.org/x/oauth2"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/connectkit"
)

const (
	googleScopeFreeBusy     = "https://www.googleapis.com/auth/calendar.events.freebusy"
	googleScopeCalendarList = "https://www.googleapis.com/auth/calendar.calendarlist.readonly"
	googleScopeEventsOwned  = "https://www.googleapis.com/auth/calendar.events.owned"

	// googleFreeBusyChunk keeps each freeBusy query to a span Google accepts;
	// a long booking window is asked for in pieces.
	googleFreeBusyChunk     = 56 * 24 * time.Hour
	maxGoogleFreeBusyChunks = 8
	maxGoogleResponseBytes  = 1 << 20

	googleWallClock = "2006-01-02T15:04:05"
)

// Google endpoints are variables so tests can point them at an httptest server.
var (
	googleCalendarAuthURL   = "https://accounts.google.com/o/oauth2/v2/auth"
	googleCalendarTokenURL  = "https://oauth2.googleapis.com/token" //nolint:gosec // G101: a public endpoint, not a credential
	googleCalendarRevokeURL = "https://oauth2.googleapis.com/revoke"
	googleCalendarAPIBase   = "https://www.googleapis.com/calendar/v3"
)

// googleCalendar is Google Calendar API v3. An event's id is its ref.Key.
type googleCalendar struct{}

func (googleCalendar) ID() string   { return "google" }
func (googleCalendar) Name() string { return "Google Calendar" }

func (googleCalendar) OAuth() connectkit.Provider {
	client := config.LoadGoogleCalendarOAuth()
	return connectkit.Provider{
		ID: "google",
		Endpoint: oauth2.Endpoint{
			AuthURL:   googleCalendarAuthURL,
			TokenURL:  googleCalendarTokenURL,
			AuthStyle: oauth2.AuthStyleInParams,
		},
		RevokeURL:    googleCalendarRevokeURL,
		ClientID:     client.ClientID,
		ClientSecret: client.ClientSecret,
		Scopes:       []string{googleScopeFreeBusy, googleScopeCalendarList, googleScopeEventsOwned},
		// Google returns a refresh token only for offline access, and on a
		// repeat grant only when consent is asked for again.
		AuthParams: map[string]string{"access_type": "offline", "prompt": "consent"},
	}
}

// googleAPI sends one Calendar API request. It returns the HTTP status for
// the caller to branch on (404/409/410); transport failures, throttling and
// 5xx come back as ErrUnavailable, 401 as ErrReauth.
func googleAPI(ctx context.Context, token, method, path string, query url.Values, body, out any) (int, error) {
	endpoint := googleCalendarAPIBase + path
	if len(query) > 0 {
		endpoint += "?" + query.Encode()
	}
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return 0, err
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint, reader)
	if err != nil {
		return 0, err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := connectkit.HTTPClient().Do(req)
	if err != nil {
		return 0, connectkit.ErrUnavailable
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxGoogleResponseBytes+1))
	if err != nil || len(raw) > maxGoogleResponseBytes {
		return resp.StatusCode, connectkit.ErrUnavailable
	}
	switch {
	case resp.StatusCode == http.StatusUnauthorized:
		return resp.StatusCode, connectkit.ErrReauth
	case resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode >= 500:
		return resp.StatusCode, connectkit.ErrUnavailable
	case resp.StatusCode == http.StatusForbidden:
		// Rate-limit 403s are retryable; anything else is a permission refusal.
		if bytes.Contains(raw, []byte("RateLimitExceeded")) || bytes.Contains(raw, []byte("rateLimitExceeded")) {
			return resp.StatusCode, connectkit.ErrUnavailable
		}
		return resp.StatusCode, errCalendarForbidden
	case resp.StatusCode < 200 || resp.StatusCode >= 300:
		return resp.StatusCode, nil
	}
	if out != nil && len(raw) > 0 {
		if err := json.Unmarshal(raw, out); err != nil {
			return resp.StatusCode, connectkit.ErrUnavailable
		}
	}
	return resp.StatusCode, nil
}

type googleCalendarListEntry struct {
	ID              string `json:"id"`
	Summary         string `json:"summary"`
	Primary         bool   `json:"primary"`
	AccessRole      string `json:"accessRole"`
	BackgroundColor string `json:"backgroundColor"`
	TimeZone        string `json:"timeZone"`
}

// Account reads the primary calendar, whose id Google sets to the account's
// email address.
func (googleCalendar) Account(ctx context.Context, token string) (calendarAccount, error) {
	var entry googleCalendarListEntry
	status, err := googleAPI(ctx, token, http.MethodGet, "/users/me/calendarList/primary", nil, nil, &entry)
	if err != nil {
		return calendarAccount{}, err
	}
	email := strings.TrimSpace(entry.ID)
	if status != http.StatusOK || email == "" {
		return calendarAccount{}, connectkit.ErrUnavailable
	}
	return calendarAccount{Email: email, Timezone: entry.TimeZone}, nil
}

func (googleCalendar) Calendars(ctx context.Context, token string) ([]calendarInfo, error) {
	var out []calendarInfo
	pageToken := ""
	for page := 0; page < 5; page++ {
		q := url.Values{"maxResults": {"250"}, "minAccessRole": {"freeBusyReader"}}
		if pageToken != "" {
			q.Set("pageToken", pageToken)
		}
		var body struct {
			Items         []googleCalendarListEntry `json:"items"`
			NextPageToken string                    `json:"nextPageToken"`
		}
		status, err := googleAPI(ctx, token, http.MethodGet, "/users/me/calendarList", q, nil, &body)
		if err != nil {
			return nil, err
		}
		if status != http.StatusOK {
			return nil, connectkit.ErrUnavailable
		}
		for _, item := range body.Items {
			out = append(out, calendarInfo{
				ID: item.ID, Name: item.Summary, Color: item.BackgroundColor, Primary: item.Primary,
				// Events are written with the events.owned scope.
				CanWrite: item.AccessRole == "owner",
			})
		}
		if body.NextPageToken == "" {
			break
		}
		pageToken = body.NextPageToken
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Primary != out[j].Primary {
			return out[i].Primary
		}
		return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name)
	})
	return out, nil
}

func (googleCalendar) Busy(ctx context.Context, token string, calendarIDs []string, from, to time.Time) ([]Slot, error) {
	items := make([]map[string]string, 0, len(calendarIDs))
	for _, id := range calendarIDs {
		items = append(items, map[string]string{"id": id})
	}
	var busy []Slot
	chunkStart := from.UTC()
	for chunk := 0; chunkStart.Before(to) && chunk < maxGoogleFreeBusyChunks; chunk++ {
		chunkEnd := minTime(chunkStart.Add(googleFreeBusyChunk), to.UTC())
		var body struct {
			Calendars map[string]struct {
				Busy []struct {
					Start time.Time `json:"start"`
					End   time.Time `json:"end"`
				} `json:"busy"`
			} `json:"calendars"`
		}
		status, err := googleAPI(ctx, token, http.MethodPost, "/freeBusy", nil, map[string]any{
			"timeMin": chunkStart.Format(time.RFC3339),
			"timeMax": chunkEnd.Format(time.RFC3339),
			"items":   items,
		}, &body)
		if err != nil {
			return nil, err
		}
		if status != http.StatusOK {
			return nil, connectkit.ErrUnavailable
		}
		for _, cal := range body.Calendars {
			for _, b := range cal.Busy {
				if b.End.After(b.Start) {
					busy = append(busy, externalBusySlot(b.Start, b.End))
				}
			}
		}
		chunkStart = chunkEnd
	}
	return busy, nil
}

type googleEvent struct {
	ID                 string             `json:"id,omitempty"`
	Summary            string             `json:"summary"`
	Description        string             `json:"description"`
	Location           string             `json:"location"`
	Start              googleEventTime    `json:"start"`
	End                googleEventTime    `json:"end"`
	Recurrence         []string           `json:"recurrence,omitempty"`
	Status             string             `json:"status"`
	Transparency       string             `json:"transparency,omitempty"`
	Reminders          *googleReminders   `json:"reminders,omitempty"`
	ExtendedProperties googleEventPrivate `json:"extendedProperties"`
}

type googleEventTime struct {
	DateTime string `json:"dateTime,omitempty"`
	Date     string `json:"date,omitempty"`
	TimeZone string `json:"timeZone,omitempty"`
}

type googleReminders struct {
	UseDefault bool `json:"useDefault"`
}

type googleEventPrivate struct {
	Private map[string]string `json:"private"`
}

func googleEventOf(ev calendarEvent, key string) googleEvent {
	out := googleEvent{
		Summary: ev.Title, Description: ev.Description, Location: ev.Location,
		Start: googleTimeOf(ev, ev.Start), End: googleTimeOf(ev, ev.End),
		Recurrence: googleRecurrence(ev), Status: "confirmed",
		ExtendedProperties: googleEventPrivate{Private: map[string]string{"linearbitsKey": key}},
	}
	if ev.Background {
		out.Transparency = "transparent"
		out.Reminders = &googleReminders{UseDefault: false}
	}
	return out
}

func googleTimeOf(ev calendarEvent, at time.Time) googleEventTime {
	switch {
	case ev.AllDay:
		return googleEventTime{Date: at.Format("2006-01-02")}
	case ev.Timezone != "":
		return googleEventTime{DateTime: at.Format(googleWallClock), TimeZone: ev.Timezone}
	default:
		return googleEventTime{DateTime: at.UTC().Format(time.RFC3339)}
	}
}

var googleWeekdays = [7]string{"SU", "MO", "TU", "WE", "TH", "FR", "SA"}

func googleRecurrence(ev calendarEvent) []string {
	if ev.Weekly == nil {
		return nil
	}
	days := make([]string, len(ev.Weekly.Days))
	for i, d := range ev.Weekly.Days {
		days[i] = googleWeekdays[d]
	}
	out := []string{"RRULE:FREQ=WEEKLY;BYDAY=" + strings.Join(days, ",")}
	if len(ev.Weekly.Except) > 0 {
		// An exception names the start of the occurrence it removes.
		starts := make([]string, len(ev.Weekly.Except))
		for i, d := range ev.Weekly.Except {
			starts[i] = d.Format("20060102") + ev.Start.Format("T150405")
		}
		out = append(out, "EXDATE;TZID="+ev.Timezone+":"+strings.Join(starts, ","))
	}
	return out
}

func googleEventPath(calendarID, eventID string) string {
	return "/calendars/" + url.PathEscape(calendarID) + "/events/" + url.PathEscape(eventID)
}

func googleNoUpdates() url.Values { return url.Values{"sendUpdates": {"none"}} }

func (googleCalendar) PutEvent(ctx context.Context, token string, ref calendarEventRef, ev calendarEvent) (string, error) {
	body := googleEventOf(ev, ref.Key)
	patch := func(eventID string) (int, error) {
		return googleAPI(ctx, token, http.MethodPatch, googleEventPath(ref.CalendarID, eventID), googleNoUpdates(), body, nil)
	}
	if ref.EventID != "" {
		status, err := patch(ref.EventID)
		if err != nil {
			return "", err
		}
		if status == http.StatusNotFound || status == http.StatusGone {
			return "", errCalendarEventGone
		}
		return ref.EventID, googleStatusError("event update", status)
	}
	insert := body
	insert.ID = ref.Key
	status, err := googleAPI(ctx, token, http.MethodPost, "/calendars/"+url.PathEscape(ref.CalendarID)+"/events", googleNoUpdates(), insert, nil)
	if err != nil {
		return "", err
	}
	if status == http.StatusConflict {
		// An earlier attempt created it, or it was deleted and keeps its id:
		// bring that event to this state.
		if status, err = patch(ref.Key); err != nil {
			return "", err
		}
	}
	return ref.Key, googleStatusError("event insert", status)
}

func (googleCalendar) DeleteEvent(ctx context.Context, token string, ref calendarEventRef) error {
	eventID := ref.EventID
	if eventID == "" {
		eventID = ref.Key
	}
	status, err := googleAPI(ctx, token, http.MethodDelete, googleEventPath(ref.CalendarID, eventID), googleNoUpdates(), nil, nil)
	if err != nil {
		return err
	}
	if status == http.StatusNotFound || status == http.StatusGone {
		return nil
	}
	return googleStatusError("event delete", status)
}

func googleStatusError(what string, status int) error {
	if status >= 200 && status < 300 {
		return nil
	}
	return &calendarStatusError{what: "google " + what, status: status}
}
