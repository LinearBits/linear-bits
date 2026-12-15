package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type tiedStateStore struct {
	progressPageTestStore
	at  time.Time
	ids []string
}

func (s *tiedStateStore) page(cursor *statePageCursor, limit int) []string {
	start := 0
	if cursor != nil {
		if cursor.At != s.at {
			return nil
		}
		start = slices.Index(s.ids, cursor.ID) + 1
	}
	return s.ids[start:min(len(s.ids), start+limit)]
}

func (s *tiedStateStore) ListProgressPage(_ context.Context, _ string, c *statePageCursor, limit int) ([]ProblemProgressDTO, error) {
	var rows []ProblemProgressDTO
	for _, id := range s.page(c, limit) {
		rows = append(rows, ProblemProgressDTO{ProblemID: id, UpdatedAt: s.at})
	}
	return rows, nil
}

func (s *tiedStateStore) ListReviewsPage(_ context.Context, _ string, c *statePageCursor, limit int) ([]ReviewCardDTO, error) {
	var rows []ReviewCardDTO
	for _, id := range s.page(c, limit) {
		rows = append(rows, ReviewCardDTO{ProblemID: id, UpdatedAt: s.at})
	}
	return rows, nil
}

func TestStatePageAdvancesPastEntirelyLockedPageAtSameTimestamp(t *testing.T) {
	store := &tiedStateStore{
		at:  time.Date(2026, 8, 10, 12, 0, 0, 123000, time.UTC),
		ids: []string{"e", "d", "c", "b", "a"},
	}
	h := &Handler{
		repo:        store,
		auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}},
		problemGate: lockedProblemsGate{"e": true, "d": true, "b": true},
	}
	for _, tc := range []struct {
		path, field string
		handle      http.HandlerFunc
	}{
		{"/api/progress", "problems", h.handleGetProgress},
		{"/api/reviews", "cards", h.handleGetReviews},
	} {
		t.Run(tc.field, func(t *testing.T) {
			next := ""
			for i, want := range []struct{ visible, boundary string }{{"", "d"}, {"c", "b"}, {"a", ""}} {
				rec := httptest.NewRecorder()
				tc.handle(rec, httptest.NewRequest(http.MethodGet, tc.path+"?limit=2"+next, nil))
				if rec.Code != http.StatusOK {
					t.Fatalf("page %d status=%d body=%s", i, rec.Code, rec.Body.String())
				}
				var body map[string]json.RawMessage
				if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
					t.Fatal(err)
				}
				var rows []struct {
					ProblemID string `json:"problemId"`
				}
				if err := json.Unmarshal(body[tc.field], &rows); err != nil {
					t.Fatal(err)
				}
				if (want.visible == "" && len(rows) != 0) || (want.visible != "" && (len(rows) != 1 || rows[0].ProblemID != want.visible)) {
					t.Fatalf("page %d visible=%v want %q", i, rows, want.visible)
				}
				if want.boundary == "" {
					if body["nextBefore"] != nil || body["nextBeforeId"] != nil {
						t.Fatalf("short page has a cursor: %s", rec.Body.String())
					}
					continue
				}
				var stamp, id string
				if err := json.Unmarshal(body["nextBefore"], &stamp); err != nil {
					t.Fatal(err)
				}
				if err := json.Unmarshal(body["nextBeforeId"], &id); err != nil {
					t.Fatal(err)
				}
				if stamp != store.at.Format(time.RFC3339Nano) || id != want.boundary {
					t.Fatalf("page %d cursor=%s,%s", i, stamp, id)
				}
				next = "&before=" + stamp + "&beforeId=" + id
			}
		})
	}
}

func TestStatePageLegacyFallback(t *testing.T) {
	at := time.Date(2026, 8, 10, 12, 0, 0, 0, time.UTC)
	ctx := context.Background()
	cursor := &statePageCursor{At: at, ID: "item"}
	reader := statePageReader[string]{
		list: func(context.Context, string, int) ([]string, error) { return []string{"initial"}, nil },
		before: func(_ context.Context, _ string, before time.Time, _ int) ([]string, error) {
			if !before.Equal(at) {
				t.Fatalf("before=%v", before)
			}
			return []string{"older"}, nil
		},
	}
	for i, c := range []*statePageCursor{nil, cursor, cursor} {
		if i == 2 {
			reader.before = nil
		}
		rows, next, err := reader.read(ctx, "owner", c, 2)
		want := "initial"
		if i == 1 {
			want = "older"
		}
		if err != nil || next != nil || !slices.Equal(rows, []string{want}) {
			t.Fatalf("case %d rows=%v next=%v err=%v", i, rows, next, err)
		}
	}
}
