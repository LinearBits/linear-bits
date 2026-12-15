package learning

import (
	"context"
	"errors"
	"net/http/httptest"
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
