package learning

import (
	"context"
	"encoding/json"
	"errors"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestStreakFreezeRejectsUnavailableEntitlementRead(t *testing.T) {
	pool, err := pgxpool.New(context.Background(), "postgres://unused@127.0.0.1:1/test")
	if err != nil {
		t.Fatal(err)
	}
	pool.Close()
	for _, method := range []string{"GET", "POST"} {
		store := &commercialLearningFakeStore{}
		h := NewHandler(store, freeAuth())
		h.engine = entitlement.NewEngine(database.NewDB(pool))
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, "/api/learning/streak-freezes", nil)
		if method == "GET" {
			h.handleListStreakFreezes(rec, req)
		} else {
			h.handleUseStreakFreeze(rec, req)
		}
		if rec.Code != 503 || len(store.freezes) != 0 {
			t.Fatalf("%s status=%d freezes=%v body=%s", method, rec.Code, store.freezes, rec.Body.String())
		}
	}
}

type failingFreezeActivityStore struct{ ActivityDayStore }

func (failingFreezeActivityStore) ListActivityDays(context.Context, string, time.Time, *time.Location) ([]time.Time, error) {
	return nil, errors.New("activity unavailable")
}

func TestStreakFreezeSummaryDoesNotInventZeroOnReadFailure(t *testing.T) {
	h := NewHandler(&commercialLearningFakeStore{}, freeAuth())
	h.SetActivityDayStore(failingFreezeActivityStore{})
	rec := httptest.NewRecorder()
	h.handleListStreakFreezes(rec, httptest.NewRequest("GET", "/api/learning/streak-freezes", nil))
	if rec.Code != 500 {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestStreakFreezeRejectsMalformedBodyWithoutWriting(t *testing.T) {
	for _, body := range []string{`{"date":`, `{"date":123}`, `{} {}`, strings.Repeat(" ", 4097) + `{}`} {
		store := &commercialLearningFakeStore{}
		h := NewHandler(store, freeAuth())
		rec := httptest.NewRecorder()
		h.handleUseStreakFreeze(rec, httptest.NewRequest("POST", "/api/learning/streak-freezes", strings.NewReader(body)))
		if (rec.Code != 400 && rec.Code != 413) || len(store.freezes) != 0 {
			t.Fatalf("status=%d freezes=%v", rec.Code, store.freezes)
		}
	}
}

func TestStreakFreezeRefusesAStudiedDayWithoutSpending(t *testing.T) {
	days := newZonedActivityDays()
	store := &commercialLearningFakeStore{}
	h := NewHandler(store, freeAuth())
	h.SetActivityDayStore(days)
	// 03:00 UTC on the 15th is still 20:00 on the 14th for this learner.
	now := time.Date(2026, time.December, 15, 3, 0, 0, 0, time.UTC)
	h.now = func() time.Time { return now }
	id := freeAuth().profile.ID
	_ = days.RecordActivityDay(context.Background(), id, ActivityReview, now.AddDate(0, 0, -1))

	freeze := func(body string) *httptest.ResponseRecorder {
		t.Helper()
		rec := httptest.NewRecorder()
		h.handleUseStreakFreeze(rec, httptest.NewRequest("POST", "/api/learning/streak-freezes?tz=Etc%2FGMT%2B7", strings.NewReader(body)))
		return rec
	}
	// No date means yesterday, which is the 13th on the learner's calendar.
	for _, body := range []string{"", `{"date":"2026-12-13"}`} {
		if rec := freeze(body); rec.Code != 409 || len(store.freezes) != 0 {
			t.Fatalf("body %q: status=%d freezes=%v %s", body, rec.Code, store.freezes, rec.Body.String())
		}
	}
	// A missed day is still freezable, and the summary names the studied one.
	rec := freeze(`{"date":"2026-12-12"}`)
	if rec.Code != 200 || len(store.freezes) != 1 {
		t.Fatalf("missed day: status=%d freezes=%v %s", rec.Code, store.freezes, rec.Body.String())
	}
	var summary streakFreezeSummaryResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &summary); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(summary.StudiedDates, []string{"2026-12-13"}) {
		t.Fatalf("studiedDates = %v", summary.StudiedDates)
	}
}

func TestStreakFreezeDoesNotSpendWhenActivityCannotBeRead(t *testing.T) {
	store := &commercialLearningFakeStore{}
	h := NewHandler(store, freeAuth())
	h.SetActivityDayStore(failingFreezeActivityStore{})
	rec := httptest.NewRecorder()
	h.handleUseStreakFreeze(rec, httptest.NewRequest("POST", "/api/learning/streak-freezes", nil))
	if rec.Code != 503 || len(store.freezes) != 0 {
		t.Fatalf("status=%d freezes=%v body=%s", rec.Code, store.freezes, rec.Body.String())
	}
}
