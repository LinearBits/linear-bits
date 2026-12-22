package calendly

import (
	"context"
	"errors"
	"testing"
	"time"
)

type openTimesStore struct {
	Store
	types  []EventType
	rules  []AvailabilityRule
	booked []Slot
	owner  string
}

func (s *openTimesStore) ListEventTypes(_ context.Context, ownerID string) ([]EventType, error) {
	s.owner = ownerID
	return s.types, nil
}

func (s *openTimesStore) RulesForOwner(context.Context, string) ([]AvailabilityRule, error) {
	return s.rules, nil
}

func (*openTimesStore) OverridesForOwner(context.Context, string) ([]Override, error) {
	return nil, nil
}

func (s *openTimesStore) ConfirmedBookingsInRange(context.Context, string, time.Time, time.Time) ([]Slot, error) {
	return s.booked, nil
}

func openTimesLink(id string) EventType {
	return EventType{
		ID: id, OwnerProfileID: "owner-1", PublicToken: "tok-" + id, LinkEnabled: true, Status: "active",
		Title: "Intro", DurationMinutes: 60, MaxAdvanceDays: 60, Timezone: "America/New_York",
	}
}

func everyDay(startMinute, endMinute int) []AvailabilityRule {
	rules := make([]AvailabilityRule, 7)
	for d := range rules {
		rules[d] = AvailabilityRule{DayOfWeek: d, StartMinute: startMinute, EndMinute: endMinute}
	}
	return rules
}

// Monday 2027-01-04 10:30 in New York.
var openTimesNow = time.Date(2027, 1, 4, 15, 30, 0, 0, time.UTC)

func TestOpenTimesSkipsPastAndBookedSlots(t *testing.T) {
	store := &openTimesStore{
		types: []EventType{openTimesLink("a")},
		rules: everyDay(9*60, 13*60),
		booked: []Slot{{
			StartUTC: time.Date(2027, 1, 5, 14, 0, 0, 0, time.UTC),
			EndUTC:   time.Date(2027, 1, 5, 15, 0, 0, 0, time.UTC),
		}},
	}
	h := NewHandler(store, nil, nil, nil)
	got, err := h.openTimesAt(context.Background(), "owner-1", OpenTimesQuery{To: "2027-01-05"}, openTimesNow)
	if err != nil {
		t.Fatal(err)
	}
	if store.owner != "owner-1" || got.Timezone != "America/New_York" || got.From != "2027-01-04" || got.To != "2027-01-05" {
		t.Fatalf("unexpected header: owner=%q %+v", store.owner, got)
	}
	want := []OpenDay{
		{Date: "2027-01-04", Weekday: "Monday", Starts: []string{"2027-01-04T11:00:00-05:00", "2027-01-04T12:00:00-05:00"}},
		{Date: "2027-01-05", Weekday: "Tuesday", Starts: []string{"2027-01-05T10:00:00-05:00", "2027-01-05T11:00:00-05:00", "2027-01-05T12:00:00-05:00"}},
	}
	assertOpenDays(t, got.Days, want)
}

// Dates belong to the requested zone: 20:00-22:00 Monday in New York is
// Tuesday in Tokyo, so asking for Tuesday there returns Monday's evening.
func TestOpenTimesReadsDatesInRequestedZone(t *testing.T) {
	h := NewHandler(&openTimesStore{types: []EventType{openTimesLink("a")}, rules: everyDay(20*60, 22*60)}, nil, nil, nil)
	got, err := h.openTimesAt(context.Background(), "owner-1",
		OpenTimesQuery{From: "2027-01-05", To: "2027-01-05", Timezone: "Asia/Tokyo"}, openTimesNow)
	if err != nil {
		t.Fatal(err)
	}
	assertOpenDays(t, got.Days, []OpenDay{
		{Date: "2027-01-05", Weekday: "Tuesday", Starts: []string{"2027-01-05T10:00:00+09:00", "2027-01-05T11:00:00+09:00"}},
	})
}

func TestOpenTimesPagesOnWholeDays(t *testing.T) {
	link := openTimesLink("a")
	link.DurationMinutes = 15
	h := NewHandler(&openTimesStore{types: []EventType{link}, rules: everyDay(0, dayInMinutes)}, nil, nil, nil)
	seen := map[string]bool{}
	from := "2027-01-05"
	for page := 0; from != ""; page++ {
		if page > 10 {
			t.Fatal("paging does not end")
		}
		got, err := h.openTimesAt(context.Background(), "owner-1", OpenTimesQuery{From: from, To: "2027-01-14"}, openTimesNow)
		if err != nil {
			t.Fatal(err)
		}
		for _, day := range got.Days {
			if seen[day.Date] || len(day.Starts) != 96 {
				t.Fatalf("%s repeated or partial: %d starts", day.Date, len(day.Starts))
			}
			seen[day.Date] = true
		}
		from = got.NextFrom
	}
	if len(seen) != 10 {
		t.Fatalf("got %d days, want 10", len(seen))
	}
}

func TestOpenTimesChoosesOnlyLiveLinks(t *testing.T) {
	off, archived := openTimesLink("off"), openTimesLink("archived")
	off.LinkEnabled = false
	archived.Status = "archived"
	store := &openTimesStore{types: []EventType{off, archived}, rules: everyDay(9*60, 10*60)}
	h := NewHandler(store, nil, nil, nil)
	ask := func(q OpenTimesQuery) (*OpenTimes, error) {
		return h.openTimesAt(context.Background(), "owner-1", q, openTimesNow)
	}

	if _, err := ask(OpenTimesQuery{}); !errors.Is(err, ErrNoBookableEventType) {
		t.Fatalf("no live link: %v", err)
	}
	store.types = append(store.types, openTimesLink("a"), openTimesLink("b"))
	got, err := ask(OpenTimesQuery{})
	if err != nil || got.EventType != nil || len(got.Choices) != 2 {
		t.Fatalf("several live links: %+v, %v", got, err)
	}
	if _, err := ask(OpenTimesQuery{EventTypeID: "off"}); !errors.Is(err, ErrEventTypeNotFound) {
		t.Fatalf("disabled link: %v", err)
	}
	if got, err := ask(OpenTimesQuery{EventTypeID: "b"}); err != nil || got.EventType.ID != "b" || len(got.Days) == 0 {
		t.Fatalf("named link: %+v, %v", got, err)
	}
}

func TestOpenTimesRejectsBadInput(t *testing.T) {
	h := NewHandler(&openTimesStore{types: []EventType{openTimesLink("a")}}, nil, nil, nil)
	for _, tt := range []struct {
		name string
		q    OpenTimesQuery
		want error
	}{
		{"date", OpenTimesQuery{From: "tomorrow"}, ErrOpenTimesDate},
		{"reversed", OpenTimesQuery{From: "2027-01-06", To: "2027-01-05"}, ErrOpenTimesRange},
		{"too long", OpenTimesQuery{From: "2027-01-01", To: "2027-02-01"}, ErrOpenTimesRange},
		{"zone", OpenTimesQuery{Timezone: "Mars/Base"}, ErrOpenTimesTimezone},
		{"server zone", OpenTimesQuery{Timezone: "Local"}, ErrOpenTimesTimezone},
	} {
		if _, err := h.openTimesAt(context.Background(), "owner-1", tt.q, openTimesNow); !errors.Is(err, tt.want) {
			t.Errorf("%s: got %v, want %v", tt.name, err, tt.want)
		}
	}
	if _, err := h.openTimesAt(context.Background(), "owner-1", OpenTimesQuery{From: "2027-01-01", To: "2027-01-31"}, openTimesNow); err != nil {
		t.Errorf("31 days: %v", err)
	}
}

func assertOpenDays(t *testing.T, got, want []OpenDay) {
	t.Helper()
	if len(got) != len(want) {
		t.Fatalf("days = %+v, want %+v", got, want)
	}
	for i := range want {
		if got[i].Date != want[i].Date || got[i].Weekday != want[i].Weekday || len(got[i].Starts) != len(want[i].Starts) {
			t.Fatalf("day %d = %+v, want %+v", i, got[i], want[i])
		}
		for j := range want[i].Starts {
			if got[i].Starts[j] != want[i].Starts[j] {
				t.Fatalf("day %d start %d = %s, want %s", i, j, got[i].Starts[j], want[i].Starts[j])
			}
		}
	}
}
