package calendly

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type availabilityValidationAuth struct{}

func (availabilityValidationAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: "owner-1"}, 0, ""
}

type availabilityValidationStore struct {
	Store
	replaceCalls  int
	overrideCalls int
	stored        []AvailabilityRule
	expected      *[]RuleInput
}

func (s *availabilityValidationStore) ReplaceRules(_ context.Context, _ string, _ []RuleInput, expected *[]RuleInput) error {
	s.replaceCalls++
	s.expected = expected
	if expected != nil && !sameRuleSet(s.stored, *expected) {
		return errAvailabilityChanged
	}
	return nil
}

func (*availabilityValidationStore) GetAvailability(context.Context, string) (*Availability, error) {
	return &Availability{}, nil
}

func (s *availabilityValidationStore) UpsertOverride(context.Context, string, OverrideInput) (*Override, error) {
	s.overrideCalls++
	return &Override{}, nil
}

func TestOwnerRejectsOverlappingAvailabilityRules(t *testing.T) {
	tests := []struct {
		name  string
		rules string
	}{
		{
			name: "duplicate",
			rules: `[
				{"dayOfWeek":1,"startMinute":540,"endMinute":600},
				{"dayOfWeek":1,"startMinute":540,"endMinute":600}
			]`,
		},
		{
			name: "overlap",
			rules: `[
				{"dayOfWeek":1,"startMinute":540,"endMinute":630},
				{"dayOfWeek":1,"startMinute":600,"endMinute":660}
			]`,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			store := &availabilityValidationStore{}
			h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(
				http.MethodPut,
				"/api/calendly/availability/rules",
				strings.NewReader(`{"rules":`+tt.rules+`}`),
			))
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusBadRequest, rec.Body.String())
			}
			if store.replaceCalls != 0 {
				t.Fatalf("availability writes=%d want 0", store.replaceCalls)
			}
			if !strings.Contains(rec.Body.String(), errOverlappingRules.Error()) {
				t.Fatalf("body=%s want overlap error", rec.Body.String())
			}
		})
	}
}

func TestOwnerRejectsPastAvailabilityOverride(t *testing.T) {
	store := &availabilityValidationStore{}
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/calendly/availability/overrides",
		strings.NewReader(`{"onDate":"2000-01-01","available":false}`),
	))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusBadRequest, rec.Body.String())
	}
	if store.overrideCalls != 0 {
		t.Fatalf("override writes=%d want 0", store.overrideCalls)
	}
	if !strings.Contains(rec.Body.String(), errPastAvailabilityOverride.Error()) {
		t.Fatalf("body=%s want past-date error", rec.Body.String())
	}
}

// Two tabs loaded the same week; the first saved. The second tab's save names
// the rules it loaded, and the handler must refuse it (409) rather than erase
// the first tab's edit.
func TestOwnerReplaceRulesRefusesStaleExpectedRules(t *testing.T) {
	store := &availabilityValidationStore{
		stored: []AvailabilityRule{{DayOfWeek: 2, StartMinute: 600, EndMinute: 660}},
	}
	h := NewHandler(store, availabilityValidationAuth{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPut,
		"/api/calendly/availability/rules",
		strings.NewReader(`{"rules":[{"dayOfWeek":1,"startMinute":540,"endMinute":600}],`+
			`"expectedRules":[{"dayOfWeek":1,"startMinute":540,"endMinute":1020}]}`),
	))
	if rec.Code != http.StatusConflict {
		t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusConflict, rec.Body.String())
	}
	if store.expected == nil || len(*store.expected) != 1 || (*store.expected)[0].EndMinute != 1020 {
		t.Fatalf("expected rules not forwarded: %+v", store.expected)
	}
}
