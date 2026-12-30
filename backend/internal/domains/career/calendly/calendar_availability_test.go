package calendly

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"golang.org/x/oauth2"

	"github.com/LinearBits/linear-bits/internal/platform/connectkit"
)

func weekdayRules(start, end int, days ...int) []AvailabilityRule {
	rules := make([]AvailabilityRule, 0, len(days))
	for _, d := range days {
		rules = append(rules, AvailabilityRule{DayOfWeek: d, StartMinute: start, EndMinute: end})
	}
	return rules
}

// Wednesday 23 December 2026, noon UTC.
var wednesday = time.Date(2026, 12, 23, 12, 0, 0, 0, time.UTC)

func TestAvailabilityEventsGroupSameHoursAndCutOutOverrides(t *testing.T) {
	av := &Availability{
		Rules: append(weekdayRules(540, 1020, 1, 2, 3, 4, 5), weekdayRules(600, 720, 6)...),
		Overrides: []Override{
			{OnDate: "2026-12-21", Available: false},
			{OnDate: "2026-12-25", Available: false},
			{OnDate: "2026-12-28", Available: true, StartMinute: ptr(780), EndMinute: ptr(900)},
		},
	}
	events := availabilityCalendarEvents(av, "America/New_York", wednesday)
	if len(events) != 4 {
		t.Fatalf("events = %v, want two series, one closed date and one open date", events)
	}
	series := events["weekly:540-1020"]
	if series.Weekly == nil || len(series.Weekly.Days) != 5 || !series.Background || series.Timezone != "America/New_York" {
		t.Fatalf("weekday series = %+v", series)
	}
	got := googleEventOf(series, "k")
	want := []string{
		"RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
		"EXDATE;TZID=America/New_York:20261225T090000,20261228T090000",
	}
	if !reflect.DeepEqual(got.Recurrence, want) {
		t.Fatalf("recurrence = %q, want %q", got.Recurrence, want)
	}
	if got.Start.DateTime != "2026-12-23T09:00:00" || got.Start.TimeZone != "America/New_York" || got.End.DateTime != "2026-12-23T17:00:00" {
		t.Fatalf("start %+v end %+v; want wall-clock hours in the owner's zone", got.Start, got.End)
	}
	if got.Transparency != "transparent" || got.Reminders == nil || got.Reminders.UseDefault {
		t.Fatalf("availability must show as free and never remind: %+v", got)
	}
	closed := googleEventOf(events["closed:2026-12-25"], "k")
	if closed.Start.Date != "2026-12-25" || closed.End.Date != "2026-12-26" || closed.Start.DateTime != "" {
		t.Fatalf("closed date = %+v to %+v", closed.Start, closed.End)
	}
	open := googleEventOf(events["open:2026-12-28"], "k")
	if open.Start.DateTime != "2026-12-28T13:00:00" || open.End.DateTime != "2026-12-28T15:00:00" || open.Recurrence != nil {
		t.Fatalf("open date = %+v", open)
	}
}

func TestAvailabilityEventsEdgeCases(t *testing.T) {
	// A series has to start on one of its own open dates.
	events := availabilityCalendarEvents(&Availability{
		Rules:     weekdayRules(540, 600, 3),
		Overrides: []Override{{OnDate: "2026-12-23", Available: false}},
	}, "UTC", wednesday)
	if start := events["weekly:540-600"].Start; !start.Equal(time.Date(2026, 12, 30, 9, 0, 0, 0, time.UTC)) {
		t.Fatalf("series starts %v, want the first date that is not overridden", start)
	}
	if ex := events["weekly:540-600"].Weekly.Except; len(ex) != 0 {
		t.Fatalf("exceptions before the series starts: %v", ex)
	}
	// Midnight is the start of the next day.
	events = availabilityCalendarEvents(&Availability{Rules: weekdayRules(0, 1440, 3)}, "UTC", wednesday)
	if end := googleEventOf(events["weekly:0-1440"], "k").End.DateTime; end != "2026-12-24T00:00:00" {
		t.Fatalf("all-day window ends %s", end)
	}
	// "Today" is the owner's date, not the server's.
	late := time.Date(2026, 12, 24, 2, 0, 0, 0, time.UTC)
	events = availabilityCalendarEvents(&Availability{
		Overrides: []Override{{OnDate: "2026-12-23", Available: false}, {OnDate: "2026-12-22", Available: false}},
	}, "America/Los_Angeles", late)
	if _, ok := events["closed:2026-12-23"]; !ok || len(events) != 1 {
		t.Fatalf("events = %v, want only today in Los Angeles", events)
	}
	// Two windows on one day are two series.
	events = availabilityCalendarEvents(&Availability{Rules: append(weekdayRules(540, 720, 1), weekdayRules(780, 1020, 1)...)}, "UTC", wednesday)
	if len(events) != 2 {
		t.Fatalf("split day = %v", events)
	}
}

func syncOnce(t *testing.T, h *Handler, store *calStore) {
	t.Helper()
	store.due["google"] = true
	h.runAvailabilitySyncPass(context.Background(), store)
	if len(store.failures) != 0 {
		t.Fatalf("sync failed: %q", store.failures)
	}
}

func eventsIn(g *fakeGoogle, calendar string) []string {
	g.mu.Lock()
	defer g.mu.Unlock()
	var out []string
	for key, ev := range g.events {
		if strings.HasPrefix(key, calendar+"/") {
			out = append(out, ev["summary"].(string))
		}
	}
	slices.Sort(out)
	return out
}

func availabilitySyncFixture(t *testing.T) (*fakeGoogle, *calStore, *Handler) {
	t.Helper()
	g := newFakeGoogle(t)
	store := newCalStore()
	store.zone = "Europe/Berlin"
	store.rules = weekdayRules(540, 1020, 1, 2, 3, 4, 5)
	connectOwner(t, store, validCred())
	return g, store, NewHandler(store, sessionAuth{}, nil, nil)
}

func TestAvailabilitySyncFollowsEdits(t *testing.T) {
	g, store, h := availabilitySyncFixture(t)
	syncOnce(t, h, store)
	if got := eventsIn(g, "primary"); !slices.Equal(got, []string{"Available for bookings"}) {
		t.Fatalf("events = %v", got)
	}

	// Nothing changed: nothing is sent.
	before := g.writes
	syncOnce(t, h, store)
	if g.writes != before {
		t.Fatalf("an unchanged availability made %d writes", g.writes-before)
	}

	// Blocking a date adds it and cuts it out of the series.
	day := time.Now().UTC().AddDate(0, 0, 14)
	for day.Weekday() != time.Tuesday {
		day = day.AddDate(0, 0, 1)
	}
	date := day.Format("2006-01-02")
	store.overrides = []Override{{OnDate: date, Available: false}}
	syncOnce(t, h, store)
	if got := eventsIn(g, "primary"); !slices.Equal(got, []string{"Available for bookings", "Not available for bookings"}) {
		t.Fatalf("events after blocking a date = %v", got)
	}
	series := g.events["primary/"+availabilityEventKey("owner-1", "weekly:540-1020")]
	if rec, _ := series["recurrence"].([]any); len(rec) != 2 || rec[1] != "EXDATE;TZID=Europe/Berlin:"+day.Format("20060102")+"T090000" {
		t.Fatalf("series recurrence = %v", series["recurrence"])
	}

	// Opening that date instead replaces the all-day event.
	store.overrides = []Override{{OnDate: date, Available: true, StartMinute: ptr(600), EndMinute: ptr(660)}}
	syncOnce(t, h, store)
	if got := eventsIn(g, "primary"); !slices.Equal(got, []string{"Available for bookings", "Available for bookings"}) {
		t.Fatalf("events after opening the date = %v", got)
	}

	// New hours replace the old series.
	store.rules, store.overrides = weekdayRules(600, 960, 1, 2), nil
	syncOnce(t, h, store)
	if got := eventsIn(g, "primary"); len(got) != 1 {
		t.Fatalf("events after new hours = %v", got)
	}
	series = g.events["primary/"+availabilityEventKey("owner-1", "weekly:600-960")]
	if rec, _ := series["recurrence"].([]any); len(rec) != 1 || rec[0] != "RRULE:FREQ=WEEKLY;BYDAY=MO,TU" {
		t.Fatalf("new series = %v", series)
	}

	// Going back to hours used before brings that event back, although Google
	// keeps the deleted id.
	store.rules = weekdayRules(540, 1020, 1, 2, 3, 4, 5)
	syncOnce(t, h, store)
	if got := eventsIn(g, "primary"); len(got) != 1 || g.events["primary/"+availabilityEventKey("owner-1", "weekly:540-1020")]["status"] != "confirmed" {
		t.Fatalf("events after going back = %v", got)
	}
}

func TestAvailabilitySyncRestoresAnEventDeletedInGoogle(t *testing.T) {
	g, store, h := availabilitySyncFixture(t)
	syncOnce(t, h, store)
	key := "primary/" + availabilityEventKey("owner-1", "weekly:540-1020")
	delete(g.events, key)
	store.rules = weekdayRules(540, 1020, 1, 2)
	syncOnce(t, h, store)
	if _, ok := g.events[key]; !ok {
		t.Fatal("the edited hours did not come back after the owner deleted the event in Google")
	}
}

func TestAvailabilitySyncMovesCalendarAndTurnsOff(t *testing.T) {
	g, store, h := availabilitySyncFixture(t)
	syncOnce(t, h, store)
	mux := http.NewServeMux()
	h.Register(mux)
	patch := func(body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPatch, "/api/calendly/connections/google", strings.NewReader(body))
		req.Header.Set("X-Test-Profile", "owner-1")
		mux.ServeHTTP(rec, req)
		return rec
	}
	if rec := patch(`{"availabilityCalendarId":"team@group.calendar.google.com"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("read-only calendar accepted: %d %s", rec.Code, rec.Body.String())
	}
	if rec := patch(`{"availabilityCalendarId":"owner@example.com"}`); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"availabilityCalendarId":"owner@example.com"`) {
		t.Fatalf("pick calendar: %d %s", rec.Code, rec.Body.String())
	}
	syncOnce(t, h, store)
	if old, moved := eventsIn(g, "primary"), eventsIn(g, "owner@example.com"); len(old) != 0 || len(moved) != 1 {
		t.Fatalf("after the move: old %v new %v", old, moved)
	}
	if rec := patch(`{"syncAvailability":false}`); rec.Code != http.StatusOK {
		t.Fatalf("turn off: %d %s", rec.Code, rec.Body.String())
	}
	syncOnce(t, h, store)
	if left := eventsIn(g, "owner@example.com"); len(left) != 0 || len(store.links) != 0 {
		t.Fatalf("after turning off: events %v links %v", left, store.links)
	}
}

func TestDisconnectClearsAvailabilityButKeepsMeetings(t *testing.T) {
	g, store, h := availabilitySyncFixture(t)
	syncOnce(t, h, store)
	const id = "0b6f2c1e-7777-4a2b-9c3d-123456789abc"
	store.bookings[id] = Booking{ID: id, OwnerProfileID: "owner-1", Status: "confirmed", StartsAt: tomorrowAt(9, 0), EndsAt: tomorrowAt(9, 30)}
	if err := h.syncBooking(context.Background(), id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodDelete, "/api/calendly/connections/google", nil)
	req.Header.Set("X-Test-Profile", "owner-1")
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("disconnect: %d %s", rec.Code, rec.Body.String())
	}
	if got := eventsIn(g, "primary"); !slices.Equal(got, []string{"Meeting"}) {
		t.Fatalf("events after disconnect = %v, want only the meeting", got)
	}
	if len(g.revokes) != 1 {
		t.Fatalf("revokes = %v", g.revokes)
	}
}

func TestSwitchingAccountsClearsTheOldCalendarFirst(t *testing.T) {
	g, store, h := availabilitySyncFixture(t)
	store.google().AccountEmail = "previous@example.com"
	syncOnce(t, h, store)
	mux := http.NewServeMux()
	h.Register(mux)
	finish := func() string {
		state := startConnect(t, mux, "owner-1", "")
		return callback(mux, "owner-1", url.Values{"state": {state}, "code": {"auth-code"}}.Encode()).Header().Get("Location")
	}
	store.saveErr = errors.New("database down")
	if loc := finish(); !strings.Contains(loc, "connectionStatus=save_failed") {
		t.Fatalf("redirect = %s", loc)
	}
	if !store.due["google"] || slices.Contains(g.revokes, "rt-live") {
		t.Fatalf("a failed switch must put the old calendar back: due=%v revokes=%v", store.due, g.revokes)
	}
	store.saveErr = nil
	syncOnce(t, h, store)
	if loc := finish(); !strings.Contains(loc, "connectionStatus=connected") {
		t.Fatalf("redirect = %s", loc)
	}
	if got := eventsIn(g, "primary"); len(got) != 0 {
		t.Fatalf("the old account still shows %v", got)
	}
	if !slices.Contains(g.revokes, "rt-live") || store.google().AccountEmail != "owner@example.com" {
		t.Fatalf("revokes = %v, account = %s", g.revokes, store.google().AccountEmail)
	}
}

func TestAvailabilitySyncUsesTheAccountTimezoneWithoutEventTypes(t *testing.T) {
	g, store, h := availabilitySyncFixture(t)
	store.zone, g.timezone = "", "Asia/Tokyo"
	syncOnce(t, h, store)
	ev := g.events["primary/"+availabilityEventKey("owner-1", "weekly:540-1020")]
	if zone := ev["start"].(map[string]any)["timeZone"]; zone != "Asia/Tokyo" {
		t.Fatalf("timezone = %v", zone)
	}
}

func TestAvailabilitySyncFailures(t *testing.T) {
	for name, tc := range map[string]struct {
		status    int
		wantRetry bool
		wantMsg   bool
		reauth    bool
	}{
		"outage is retried":           {status: http.StatusServiceUnavailable, wantRetry: true},
		"refusal is shown":            {status: http.StatusForbidden, wantMsg: true},
		"expired access is reconnect": {status: http.StatusUnauthorized, reauth: true},
	} {
		t.Run(name, func(t *testing.T) {
			g, store, h := availabilitySyncFixture(t)
			g.writeStatus = tc.status
			h.runAvailabilitySyncPass(context.Background(), store)
			if len(store.failures) != 1 {
				t.Fatalf("failures = %v", store.failures)
			}
			if (store.retries[0] > 0) != tc.wantRetry || (store.failures[0] != "") != tc.wantMsg {
				t.Fatalf("retry in %v with %q", store.retries[0], store.failures[0])
			}
			if (store.google().Status == calendarStatusReauth) != tc.reauth {
				t.Fatalf("status = %s", store.google().Status)
			}
		})
	}
}

// otherCalendar is a second provider that names its own events, the way
// Microsoft does. It stands for the next integration: nothing outside this type
// knows it exists.
type otherCalendar struct {
	events map[string]calendarEvent
	busy   []Slot
	down   bool
}

func (*otherCalendar) ID() string   { return "other" }
func (*otherCalendar) Name() string { return "Other Calendar" }
func (*otherCalendar) OAuth() connectkit.Provider {
	return connectkit.Provider{
		ID: "other", ClientID: "id", ClientSecret: "secret", Scopes: []string{"calendar"},
		Endpoint: oauth2.Endpoint{AuthURL: "https://other.example/auth", TokenURL: "https://other.example/token"},
	}
}
func (*otherCalendar) Account(context.Context, string) (calendarAccount, error) {
	return calendarAccount{Email: "owner@example.com", Timezone: "UTC"}, nil
}
func (*otherCalendar) Calendars(context.Context, string) ([]calendarInfo, error) {
	return []calendarInfo{{ID: "main", Name: "Main", Primary: true, CanWrite: true}}, nil
}
func (o *otherCalendar) Busy(context.Context, string, []string, time.Time, time.Time) ([]Slot, error) {
	if o.down {
		return nil, connectkit.ErrUnavailable
	}
	return o.busy, nil
}
func (o *otherCalendar) PutEvent(_ context.Context, _ string, ref calendarEventRef, ev calendarEvent) (string, error) {
	if o.down {
		return "", connectkit.ErrUnavailable
	}
	id := ref.EventID
	if id == "" {
		id = "assigned-" + ref.Key
	} else if _, ok := o.events[id]; !ok {
		return "", errCalendarEventGone
	}
	o.events[id] = ev
	return id, nil
}
func (o *otherCalendar) DeleteEvent(_ context.Context, _ string, ref calendarEventRef) error {
	delete(o.events, ref.EventID)
	return nil
}

func withOtherCalendar(t *testing.T, store *calStore) *otherCalendar {
	t.Helper()
	other := &otherCalendar{events: map[string]calendarEvent{}}
	previous := calendarProviders
	calendarProviders = append(slices.Clone(previous), other)
	t.Cleanup(func() { calendarProviders = previous })
	connectOwnerTo(t, store, "other", validCred())
	return other
}

func TestASecondProviderSyncsBesideGoogle(t *testing.T) {
	g, store, h := availabilitySyncFixture(t)
	other := withOtherCalendar(t, store)
	ctx := context.Background()

	h.runAvailabilitySyncPass(ctx, store)
	if len(eventsIn(g, "primary")) != 1 || len(other.events) != 1 || len(store.finished) != 2 {
		t.Fatalf("google %v other %v finished %v", eventsIn(g, "primary"), other.events, store.finished)
	}

	const id = "0b6f2c1e-8888-4a2b-9c3d-123456789abc"
	store.bookings[id] = Booking{ID: id, OwnerProfileID: "owner-1", Status: "confirmed", StartsAt: tomorrowAt(9, 0), EndsAt: tomorrowAt(9, 30)}
	other.down = true
	if err := h.syncBooking(ctx, id, "owner-1"); !errors.Is(err, connectkit.ErrUnavailable) {
		t.Fatalf("err = %v, want the outage so the effect retries", err)
	}
	if len(eventsIn(g, "primary")) != 2 {
		t.Fatal("one calendar's outage held up the other")
	}
	other.down = false
	if err := h.syncBooking(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	if link := store.links[linkKey("other", calendarLinkBooking, id)]; link.EventID != "assigned-"+bookingEventKey(id) {
		t.Fatalf("link = %+v, want the id the provider assigned", link)
	}
	bk := store.bookings[id]
	bk.Status = "canceled"
	store.bookings[id] = bk
	if err := h.syncBooking(ctx, id, "owner-1"); err != nil {
		t.Fatal(err)
	}
	if len(eventsIn(g, "primary")) != 1 || len(other.events) != 1 {
		t.Fatalf("after cancel: google %v other %v", eventsIn(g, "primary"), other.events)
	}

	g.busy = [][2]time.Time{{tomorrowAt(10, 0), tomorrowAt(11, 0)}}
	other.busy = []Slot{externalBusySlot(tomorrowAt(14, 0), tomorrowAt(15, 0))}
	if busy := h.externalBusy(ctx, "owner-1", tomorrowAt(0, 0), tomorrowAt(23, 0), true); len(busy) != 2 {
		t.Fatalf("busy = %+v, want both calendars", busy)
	}
	other.down = true
	if busy := h.externalBusy(ctx, "owner-1", tomorrowAt(0, 0), tomorrowAt(23, 0), true); len(busy) != 1 {
		t.Fatalf("busy = %+v, want Google's while the other is down", busy)
	}
}

func TestConnectionsListsEveryProvider(t *testing.T) {
	_, store, h := availabilitySyncFixture(t)
	withOtherCalendar(t, store)
	delete(store.conns, "other")
	mux := http.NewServeMux()
	h.Register(mux)
	get := func(path string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req.Header.Set("X-Test-Profile", "owner-1")
		mux.ServeHTTP(rec, req)
		return rec
	}
	body := get("/api/calendly/connections").Body.String()
	for _, want := range []string{
		`"provider":"google","name":"Google Calendar","available":true,"connected":true`,
		`"provider":"other","name":"Other Calendar","available":true,"connected":false`,
		`"syncAvailability":true`,
	} {
		if !strings.Contains(body, want) {
			t.Errorf("list lacks %s: %s", want, body)
		}
	}
	if strings.Contains(body, "at-live") || strings.Contains(strings.ToLower(body), "credential") {
		t.Fatalf("list leaks the credential: %s", body)
	}
	if rec := get("/api/calendly/connections/nope/calendars"); rec.Code != http.StatusNotFound {
		t.Fatalf("unknown provider = %d", rec.Code)
	}
	if rec := get("/api/calendly/connections/other/calendars"); rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "Other Calendar is not connected") {
		t.Fatalf("not connected = %d %s", rec.Code, rec.Body.String())
	}
}

// A state belongs to the provider it was made for.
func TestCallbackRefusesAnotherProvidersState(t *testing.T) {
	_, store, h := availabilitySyncFixture(t)
	withOtherCalendar(t, store)
	mux := http.NewServeMux()
	h.Register(mux)
	state := startConnect(t, mux, "owner-1", "")
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/calendly/connections/other/callback?"+url.Values{"state": {state}, "code": {"c"}}.Encode(), nil)
	req.Header.Set("X-Test-Profile", "owner-1")
	mux.ServeHTTP(rec, req)
	if loc := rec.Header().Get("Location"); !strings.Contains(loc, "connection=other&connectionStatus=invalid_state") {
		t.Fatalf("redirect = %s", loc)
	}
}
