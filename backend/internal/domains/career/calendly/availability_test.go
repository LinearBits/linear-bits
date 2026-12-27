package calendly

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

type conflictWindowStore struct {
	Store
	dayOfWeek     int
	booking       Slot
	eventType     EventType
	manageBooking Booking
}

func (s *conflictWindowStore) GetEventTypeByToken(context.Context, string) (*EventType, error) {
	et := s.eventType
	return &et, nil
}

func (s *conflictWindowStore) GetEventTypeByID(context.Context, string) (*EventType, error) {
	et := s.eventType
	return &et, nil
}

func (s *conflictWindowStore) GetBookingByToken(context.Context, string) (*Booking, error) {
	bk := s.manageBooking
	return &bk, nil
}

func (s *conflictWindowStore) RulesForOwner(context.Context, string) ([]AvailabilityRule, error) {
	return []AvailabilityRule{{DayOfWeek: s.dayOfWeek, StartMinute: 540, EndMinute: 570}}, nil
}

func (*conflictWindowStore) OverridesForOwner(context.Context, string) ([]Override, error) {
	return nil, nil
}

func (s *conflictWindowStore) ConfirmedBookingsInRange(_ context.Context, _ string, from, to time.Time) ([]Slot, error) {
	if s.booking.StartUTC.Before(to) && s.booking.EndUTC.After(from) {
		return []Slot{s.booking}, nil
	}
	return nil, nil
}

func TestDistantBookingsInsideLongBuffersAreNotOfferedOrAccepted(t *testing.T) {
	target := time.Now().UTC().AddDate(0, 0, 7).Truncate(24 * time.Hour)
	candidate := target.Add(9 * time.Hour)
	for _, tt := range []struct {
		name    string
		booking Slot
	}{
		{
			name:    "booking before",
			booking: Slot{StartUTC: candidate.Add(-36*time.Hour - 30*time.Minute), EndUTC: candidate.Add(-36 * time.Hour)},
		},
		{
			name:    "booking after",
			booking: Slot{StartUTC: candidate.Add(42 * time.Hour), EndUTC: candidate.Add(42*time.Hour + 30*time.Minute)},
		},
	} {
		t.Run(tt.name, func(t *testing.T) {
			store := &conflictWindowStore{
				dayOfWeek: int(target.Weekday()),
				booking:   tt.booking,
				eventType: EventType{
					ID: "event-1", OwnerProfileID: "owner-1", Status: "active", LinkEnabled: true,
					DurationMinutes: 30, MaxAdvanceDays: 30, BufferBeforeMin: 1440,
					BufferAfterMin: 1440, Timezone: "UTC",
				},
				manageBooking: Booking{
					ID: "booking-1", EventTypeID: "event-1", Status: "confirmed",
					StartsAt: candidate.Add(72 * time.Hour), EndsAt: candidate.Add(72*time.Hour + 30*time.Minute),
				},
			}
			h := NewHandler(store, availabilityValidationAuth{}, nil, nil, WithFeatureGate(featureflags.StaticGate{featureflags.Interview: true}))
			date := target.Format("2006-01-02")
			slots, _, err := h.computeSlots(context.Background(), &store.eventType, date, date, nil)
			if err != nil {
				t.Fatal(err)
			}
			if len(slots) != 0 {
				t.Fatalf("offered a slot blocked by a distant booking: %+v", slots)
			}

			mux := http.NewServeMux()
			h.Register(mux)
			for _, route := range []struct {
				name string
				path string
				body string
			}{
				{"reserve", "/api/calendly/book/public-token/reserve", `{"startsAt":"` + candidate.Format(time.RFC3339) + `","name":"Ada","email":"ada@example.com"}`},
				{"reschedule", "/api/calendly/manage/private-token/reschedule", `{"startsAt":"` + candidate.Format(time.RFC3339) + `"}`},
			} {
				t.Run(route.name, func(t *testing.T) {
					rec := httptest.NewRecorder()
					mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, route.path, strings.NewReader(route.body)))
					if rec.Code != http.StatusConflict {
						t.Fatalf("status=%d want conflict: %s", rec.Code, rec.Body.String())
					}
				})
			}
		})
	}
}

func ptr(i int) *int { return &i }

// mondayRule is Monday (weekday 1) 09:00–11:00 in the event type's timezone.
func mondayRule() []AvailabilityRule {
	return []AvailabilityRule{{DayOfWeek: 1, StartMinute: 540, EndMinute: 660}}
}

func utcEvent() EventType {
	return EventType{DurationMinutes: 30, MinNoticeMin: 0, MaxAdvanceDays: 30, Timezone: "UTC"}
}

func slotStarts(slots []Slot) []string {
	out := make([]string, len(slots))
	for i, s := range slots {
		out[i] = s.StartUTC.Format("2006-01-02 15:04")
	}
	return out
}

func eq(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func TestComputeFreeSlots(t *testing.T) {
	// Monday 2026-01-05, midnight UTC.
	now := time.Date(2026, 1, 5, 0, 0, 0, 0, time.UTC)
	from := now
	to := now.Add(24 * time.Hour)

	tests := []struct {
		name   string
		mutate func(*EventType)
		booked []Slot
		over   []Override
		want   []string
	}{
		{
			name: "basic weekly window",
			want: []string{"2026-01-05 09:00", "2026-01-05 09:30", "2026-01-05 10:00", "2026-01-05 10:30"},
		},
		{
			name:   "existing booking removes its slot",
			booked: []Slot{{StartUTC: mkUTC(9, 30), EndUTC: mkUTC(10, 0)}},
			want:   []string{"2026-01-05 09:00", "2026-01-05 10:00", "2026-01-05 10:30"},
		},
		{
			name:   "min notice clamps early slots",
			mutate: func(e *EventType) { e.MinNoticeMin = 600 }, // earliest 10:00
			want:   []string{"2026-01-05 10:00", "2026-01-05 10:30"},
		},
		{
			name: "override blocks the day",
			over: []Override{{OnDate: "2026-01-05", Available: false}},
			want: []string{},
		},
		{
			name: "override replaces the day's hours",
			over: []Override{{OnDate: "2026-01-05", Available: true, StartMinute: ptr(600), EndMinute: ptr(660)}},
			want: []string{"2026-01-05 10:00", "2026-01-05 10:30"},
		},
		{
			name:   "buffers expand conflict window",
			mutate: func(e *EventType) { e.BufferBeforeMin = 15; e.BufferAfterMin = 15 },
			booked: []Slot{{StartUTC: mkUTC(10, 0), EndUTC: mkUTC(10, 30)}},
			want:   []string{"2026-01-05 09:00"},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			et := utcEvent()
			if tt.mutate != nil {
				tt.mutate(&et)
			}
			got := ComputeFreeSlots(et, mondayRule(), tt.over, tt.booked, from, to, now)
			if !eq(slotStarts(got), tt.want) {
				t.Fatalf("slots = %v, want %v", slotStarts(got), tt.want)
			}
		})
	}
}

func TestComputeFreeSlotsMaxAdvance(t *testing.T) {
	now := time.Date(2026, 1, 5, 0, 0, 0, 0, time.UTC) // Monday
	et := utcEvent()
	et.MaxAdvanceDays = 3 // latest = Jan 8
	// Query next Monday (Jan 12), which is beyond the booking horizon.
	from := time.Date(2026, 1, 12, 0, 0, 0, 0, time.UTC)
	to := from.Add(24 * time.Hour)
	got := ComputeFreeSlots(et, mondayRule(), nil, nil, from, to, now)
	if len(got) != 0 {
		t.Fatalf("expected no slots beyond max advance, got %v", slotStarts(got))
	}
}

func TestComputeFreeSlotsTimezone(t *testing.T) {
	// Winter (EST = UTC-5): 09:00 New York → 14:00 UTC.
	now := time.Date(2026, 1, 5, 0, 0, 0, 0, time.UTC)
	et := utcEvent()
	et.Timezone = "America/New_York"
	from := now
	to := now.Add(24 * time.Hour)
	got := ComputeFreeSlots(et, mondayRule(), nil, nil, from, to, now)
	if len(got) == 0 {
		t.Fatal("expected slots in New York timezone")
	}
	if h := got[0].StartUTC.UTC().Hour(); h != 14 {
		t.Fatalf("first slot UTC hour = %d, want 14 (09:00 EST)", h)
	}
}

func TestComputeFreeSlotsMergesTouchingAndLegacyOverlappingRules(t *testing.T) {
	now := time.Date(2026, 1, 5, 0, 0, 0, 0, time.UTC)
	et := utcEvent()
	et.DurationMinutes = 45
	from, to := now, now.Add(24*time.Hour)

	for name, rules := range map[string][]AvailabilityRule{
		"touching": {
			{DayOfWeek: 1, StartMinute: 540, EndMinute: 600},
			{DayOfWeek: 1, StartMinute: 600, EndMinute: 660},
		},
		"legacy overlap": {
			{DayOfWeek: 1, StartMinute: 540, EndMinute: 630},
			{DayOfWeek: 1, StartMinute: 600, EndMinute: 660},
		},
	} {
		t.Run(name, func(t *testing.T) {
			got := slotStarts(ComputeFreeSlots(et, rules, nil, nil, from, to, now))
			want := []string{"2026-01-05 09:00", "2026-01-05 09:45"}
			if !eq(got, want) {
				t.Fatalf("slots = %v, want continuous deduplicated %v", got, want)
			}
		})
	}
}

func TestComputeFreeSlotsDSTWallClock(t *testing.T) {
	loc, err := time.LoadLocation("America/New_York")
	if err != nil {
		t.Skip("tz database unavailable")
	}
	et := utcEvent()
	et.Timezone = "America/New_York"
	// Sunday 2026-03-08 is US spring-forward. A 09:00–17:00 rule must still start
	// at 09:00 wall-clock, not drift to 10:00 by the DST offset.
	now := time.Date(2026, 3, 1, 0, 0, 0, 0, time.UTC)
	from := time.Date(2026, 3, 8, 0, 0, 0, 0, time.UTC)
	to := from.Add(24 * time.Hour)
	got := ComputeFreeSlots(et, []AvailabilityRule{{DayOfWeek: 0, StartMinute: 540, EndMinute: 1020}}, nil, nil, from, to, now)
	if len(got) == 0 {
		t.Fatal("expected slots on the DST-transition Sunday")
	}
	local := got[0].StartUTC.In(loc)
	if local.Hour() != 9 || local.Minute() != 0 {
		t.Fatalf("first slot local = %02d:%02d, want 09:00 (DST wall-clock drift)", local.Hour(), local.Minute())
	}
}

func TestSlotsFollowAvailabilityAcrossDaylightSavingTransitions(t *testing.T) {
	et := utcEvent()
	et.Timezone = "America/New_York"
	et.DurationMinutes = 15
	for _, tc := range []struct {
		name, date  string
		start, end  int
		want        []string
		unavailable string
	}{
		{"spring gap", "2026-03-08", 120, 210, []string{"07:00", "07:15"}, "06:30"},
		{"fall fold", "2026-11-01", 60, 90, []string{"05:00", "05:15", "06:00", "06:15"}, "05:30"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			from, err := time.Parse("2006-01-02", tc.date)
			if err != nil {
				t.Fatal(err)
			}
			now := from.AddDate(0, 0, -1)
			rules := []AvailabilityRule{{DayOfWeek: 0, StartMinute: tc.start, EndMinute: tc.end}}
			slots := ComputeFreeSlots(et, rules, nil, nil, from, from.Add(24*time.Hour), now)
			got := make([]string, 0, len(slots))
			for _, slot := range slots {
				got = append(got, slot.StartUTC.Format("15:04"))
				if end, ok := ValidateSlot(et, rules, nil, nil, slot.StartUTC, now); !ok || !end.Equal(slot.EndUTC) {
					t.Fatalf("offered slot %v rejected during booking", slot.StartUTC)
				}
			}
			if !eq(got, tc.want) {
				t.Errorf("offered UTC slots = %v, want %v", got, tc.want)
			}
			unavailable, err := time.Parse(time.RFC3339, tc.date+"T"+tc.unavailable+":00Z")
			if err != nil {
				t.Fatal(err)
			}
			if _, ok := ValidateSlot(et, rules, nil, nil, unavailable, now); ok {
				t.Errorf("accepted a time outside the owner's wall-clock availability: %v", unavailable)
			}
		})
	}
}

func TestSlotsVisitEachHostDateOnceAcrossMidnightClockChange(t *testing.T) {
	et := utcEvent()
	et.Timezone = "America/Santiago"
	from := time.Date(2026, 9, 5, 4, 0, 0, 0, time.UTC)
	rules := []AvailabilityRule{
		{DayOfWeek: int(time.Saturday), StartMinute: 600, EndMinute: 630},
		{DayOfWeek: int(time.Sunday), StartMinute: 600, EndMinute: 630},
	}
	slots := ComputeFreeSlots(et, rules, nil, nil, from, from.AddDate(0, 0, 2), from.AddDate(0, 0, -1))
	var got []string
	for _, slot := range slots {
		got = append(got, slot.StartUTC.Format(time.RFC3339))
	}
	want := []string{"2026-09-05T14:00:00Z", "2026-09-06T13:00:00Z"}
	if !eq(got, want) {
		t.Fatalf("offered slots = %v, want %v", got, want)
	}
}

func TestValidateSlotGridAlignment(t *testing.T) {
	now := time.Date(2026, 1, 5, 0, 0, 0, 0, time.UTC)
	et := utcEvent() // 30-min duration, UTC
	// 09:00 is on the grid; 09:07 fits the window but is off-grid → rejected.
	if _, ok := ValidateSlot(et, mondayRule(), nil, nil, mkUTC(9, 0), now); !ok {
		t.Fatal("expected on-grid 09:00 to be valid")
	}
	if _, ok := ValidateSlot(et, mondayRule(), nil, nil, mkUTC(9, 7), now); ok {
		t.Fatal("expected off-grid 09:07 to be rejected")
	}
}

func TestValidateSlot(t *testing.T) {
	now := time.Date(2026, 1, 5, 0, 0, 0, 0, time.UTC)
	et := utcEvent()

	// Valid: Monday 09:00 UTC.
	end, ok := ValidateSlot(et, mondayRule(), nil, nil, mkUTC(9, 0), now)
	if !ok {
		t.Fatal("expected 09:00 to be valid")
	}
	if !end.Equal(mkUTC(9, 30)) {
		t.Fatalf("end = %v, want 09:30", end)
	}

	// Outside availability (08:00).
	if _, ok := ValidateSlot(et, mondayRule(), nil, nil, mkUTC(8, 0), now); ok {
		t.Fatal("expected 08:00 to be invalid")
	}

	// Overlaps an existing booking.
	booked := []Slot{{StartUTC: mkUTC(9, 0), EndUTC: mkUTC(9, 30)}}
	if _, ok := ValidateSlot(et, mondayRule(), nil, booked, mkUTC(9, 0), now); ok {
		t.Fatal("expected overlapping slot to be invalid")
	}

	// Min-notice rejection.
	et.MinNoticeMin = 600 // earliest 10:00
	if _, ok := ValidateSlot(et, mondayRule(), nil, nil, mkUTC(9, 0), now); ok {
		t.Fatal("expected 09:00 to be rejected by min notice")
	}
}

func TestValidateAvailabilityRules(t *testing.T) {
	tests := []struct {
		name  string
		rules []RuleInput
		want  error
	}{
		{
			name: "adjacent windows are valid",
			rules: []RuleInput{
				{DayOfWeek: 1, StartMinute: 540, EndMinute: 600},
				{DayOfWeek: 1, StartMinute: 600, EndMinute: 660},
			},
		},
		{
			name: "same hours on different days are valid",
			rules: []RuleInput{
				{DayOfWeek: 1, StartMinute: 540, EndMinute: 600},
				{DayOfWeek: 2, StartMinute: 540, EndMinute: 600},
			},
		},
		{
			name: "duplicate windows overlap",
			rules: []RuleInput{
				{DayOfWeek: 1, StartMinute: 540, EndMinute: 600},
				{DayOfWeek: 1, StartMinute: 540, EndMinute: 600},
			},
			want: errOverlappingRules,
		},
		{
			name: "partially overlapping windows",
			rules: []RuleInput{
				{DayOfWeek: 1, StartMinute: 540, EndMinute: 630},
				{DayOfWeek: 1, StartMinute: 600, EndMinute: 660},
			},
			want: errOverlappingRules,
		},
		{
			name:  "invalid window",
			rules: []RuleInput{{DayOfWeek: 7, StartMinute: 540, EndMinute: 600}},
			want:  errInvalidAvailabilityRule,
		},
		{
			name:  "too many windows",
			rules: make([]RuleInput, maxAvailabilityRules+1),
			want:  errTooManyAvailabilityRules,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := validateAvailabilityRules(tt.rules); !errors.Is(got, tt.want) {
				t.Fatalf("error=%v want %v", got, tt.want)
			}
		})
	}
}

// mkUTC builds a 2026-01-05 UTC time at the given hour/minute.
func mkUTC(hour, minute int) time.Time {
	return time.Date(2026, 1, 5, hour, minute, 0, 0, time.UTC)
}

func TestAvailabilityOverrideAllowsPreviousUTCDateForLocalToday(t *testing.T) {
	now := time.Date(2026, 8, 29, 0, 15, 0, 0, time.UTC)
	if err := validateAvailabilityOverride(OverrideInput{OnDate: "2026-08-28"}, now); err != nil {
		t.Fatalf("previous UTC date can still be local today: %v", err)
	}
	if err := validateAvailabilityOverride(OverrideInput{OnDate: "2026-08-27"}, now); !errors.Is(err, errPastAvailabilityOverride) {
		t.Fatalf("two-day-old override error = %v, want %v", err, errPastAvailabilityOverride)
	}
}

type allDayStore struct{ Store }

func (allDayStore) RulesForOwner(context.Context, string) ([]AvailabilityRule, error) {
	rules := make([]AvailabilityRule, 7)
	for day := range rules {
		rules[day] = AvailabilityRule{DayOfWeek: day, StartMinute: 0, EndMinute: dayInMinutes}
	}
	return rules, nil
}

func (allDayStore) OverridesForOwner(context.Context, string) ([]Override, error) { return nil, nil }

func (allDayStore) ConfirmedBookingsInRange(context.Context, string, time.Time, time.Time) ([]Slot, error) {
	return nil, nil
}

// The booking page asks from its own local today. East of UTC that date is
// already "tomorrow" in UTC while the invitee's morning is still today in UTC.
func TestSlotsFromAnInviteeDateAheadOfUTCKeepThatMorning(t *testing.T) {
	now := time.Now().UTC()
	tomorrow := now.Truncate(24 * time.Hour).Add(24 * time.Hour)
	if tomorrow.Sub(now) < time.Hour {
		t.Skip("too close to UTC midnight for a slot to fit before it")
	}
	et := EventType{OwnerProfileID: "owner-1", DurationMinutes: 30, MaxAdvanceDays: 30, Timezone: "UTC"}
	h := NewHandler(allDayStore{}, availabilityValidationAuth{}, nil, nil)
	// UTC+14: local date is tomorrow (UTC) from 10:00 UTC today.
	slots, _, err := h.computeSlots(context.Background(), &et, tomorrow.Format("2006-01-02"), "", nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(slots) == 0 {
		t.Fatal("no slots")
	}
	first := slots[0].StartUTC
	wantFirst := maxTime(now, tomorrow.Add(-14*time.Hour))
	if !first.Before(tomorrow) || first.Sub(wantFirst) > 30*time.Minute {
		t.Fatalf("first slot %s, want the invitee's morning from %s", first, wantFirst)
	}
}

type allDayEventStore struct {
	allDayStore
	et EventType
}

func (s allDayEventStore) GetEventTypeByToken(context.Context, string) (*EventType, error) {
	et := s.et
	return &et, nil
}

// A year of 15-minute slots is far past one response's cap. The response says
// so, and asking again from nextFrom continues where it stopped: the windows
// overlap, but nothing between them is skipped.
func TestPublicSlotsPastTheCapSayWhereToContinue(t *testing.T) {
	et := EventType{
		OwnerProfileID: "owner-1", DurationMinutes: 15, MaxAdvanceDays: maxAdvanceDays,
		Timezone: "UTC", LinkEnabled: true, Status: "active",
	}
	h := NewHandler(allDayEventStore{et: et}, availabilityValidationAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	today := time.Now().UTC().Format("2006-01-02")
	end := time.Now().UTC().AddDate(0, 0, maxAdvanceDays).Format("2006-01-02")
	read := func(from string) (slots []Slot, hasMore bool, nextFrom string) {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/calendly/book/tok/slots?from="+from+"&to="+end, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("GET slots from %s: %d %s", from, rec.Code, rec.Body.String())
		}
		var body struct {
			Slots    []Slot `json:"slots"`
			HasMore  bool   `json:"hasMore"`
			NextFrom string `json:"nextFrom"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		return body.Slots, body.HasMore, body.NextFrom
	}

	first, hasMore, nextFrom := read(today)
	if len(first) != maxComputedSlots || !hasMore || nextFrom == "" {
		t.Fatalf("first window: %d slots, hasMore=%v nextFrom=%q", len(first), hasMore, nextFrom)
	}
	last := first[len(first)-1].StartUTC
	if want := last.Format("2006-01-02"); nextFrom != want {
		t.Fatalf("nextFrom = %s, want the last slot's date %s", nextFrom, want)
	}
	second, _, _ := read(nextFrom)
	if len(second) == 0 || second[0].StartUTC.After(last) {
		t.Fatalf("the next window starts at %v, after the first one's last slot %s", second, last)
	}
	if !second[len(second)-1].StartUTC.After(last) {
		t.Fatal("the next window does not reach past the first one")
	}
}

func TestCrossEventTypeBuffersProtectExistingMeetingsAgainstZeroBufferLinks(t *testing.T) {
	now := time.Date(2026, 1, 5, 0, 0, 0, 0, time.UTC) // Monday
	from, to := now, now.Add(24*time.Hour)
	// Existing 60-minute interview 10:00–11:00 with 30-minute prep/debrief buffers.
	booked := []Slot{{
		StartUTC:      mkUTC(10, 0),
		EndUTC:        mkUTC(11, 0),
		BufferBefore:  30 * time.Minute,
		BufferAfter:   30 * time.Minute,
		HasOwnBuffers: true,
	}}
	// Zero-buffer 15-minute intro call sharing the same calendar (09:00–12:00).
	intro := EventType{
		DurationMinutes: 15,
		BufferBeforeMin: 0,
		BufferAfterMin:  0,
		MaxAdvanceDays:  30,
		Timezone:        "UTC",
	}
	rules := []AvailabilityRule{{DayOfWeek: 1, StartMinute: 540, EndMinute: 720}}

	got := slotStarts(ComputeFreeSlots(intro, rules, nil, booked, from, to, now))
	want := []string{
		"2026-01-05 09:00",
		"2026-01-05 09:15",
		"2026-01-05 11:30",
		"2026-01-05 11:45",
	}
	if !eq(got, want) {
		t.Fatalf("cross-event-type slots = %v, want %v (09:30–11:30 protected)", got, want)
	}
	if _, ok := ValidateSlot(intro, rules, nil, booked, mkUTC(9, 45), now); ok {
		t.Fatal("09:45 zero-buffer slot invaded existing interview's 30m prep buffer")
	}
	if _, ok := ValidateSlot(intro, rules, nil, booked, mkUTC(11, 0), now); ok {
		t.Fatal("11:00 zero-buffer slot invaded existing interview's 30m debrief buffer")
	}
}
