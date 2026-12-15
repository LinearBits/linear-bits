package interview

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type pageAuth struct{ profile *identitykit.Profile }

func (a pageAuth) ProfileFromRequest(
	context.Context,
	*http.Request,
) (*identitykit.Profile, int, string) {
	return a.profile, 0, ""
}

// pageStore stands in for the SQL window: it records the limit/offset it was
// asked for and answers only that slice, the way LIMIT/OFFSET does.
type pageStore struct {
	Store
	all       []InterviewSummary
	gotLimit  int
	gotOffset int
	callCount int
}

func (s *pageStore) ListInterviewSessions(
	_ context.Context,
	_ string,
	_ bool,
	limit, offset int,
) ([]InterviewSummary, int, error) {
	s.gotLimit, s.gotOffset = limit, offset
	s.callCount++
	if offset >= len(s.all) {
		return nil, len(s.all), nil
	}
	end := offset + limit
	if end > len(s.all) {
		end = len(s.all)
	}
	return s.all[offset:end], len(s.all), nil
}

// CountActiveInterviewBoards mirrors the allowance query so the list handler
// does not fall back to a second ListInterviewSessions call (that would
// overwrite the limit and offset this store records).
func (s *pageStore) CountActiveInterviewBoards(_ context.Context, _ string) (int, error) {
	n := 0
	for _, session := range s.all {
		if session.Status == "ended" {
			continue
		}
		n++
	}
	return n, nil
}

func newPageStore(n int) *pageStore {
	all := make([]InterviewSummary, n)
	for i := range all {
		all[i] = InterviewSummary{ID: fmt.Sprintf("session-%03d", i), Title: "T"}
	}
	return &pageStore{all: all}
}

func getInterviews(h *Handler, query string) (map[string]any, int) {
	req := httptest.NewRequest(http.MethodGet, "/api/interviews"+query, nil)
	rec := httptest.NewRecorder()
	h.handleListInterviews(rec, req)
	var envelope map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &envelope)
	return envelope, rec.Code
}

func TestListInterviewsPagesPastTheFirstTwoHundredRows(t *testing.T) {
	store := newPageStore(250)
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})

	envelope, code := getInterviews(h, "?limit=25&offset=225")
	if code != http.StatusOK {
		t.Fatalf("want 200, got %d", code)
	}
	if store.gotLimit != 25 || store.gotOffset != 225 {
		t.Fatalf("window was not pushed to the store: limit=%d offset=%d",
			store.gotLimit, store.gotOffset)
	}
	items, _ := envelope["items"].([]any)
	if len(items) != 25 {
		t.Fatalf("want 25 items on the last page, got %d", len(items))
	}
	if total, _ := envelope["total"].(float64); int(total) != 250 {
		t.Fatalf("want a total of 250 from the store count, got %v", envelope["total"])
	}
	if active, _ := envelope["activeCount"].(float64); int(active) != 250 {
		t.Fatalf("want every open board in activeCount, got %v", envelope["activeCount"])
	}
}

func TestListInterviewsClampsPageSize(t *testing.T) {
	store := newPageStore(500)
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})

	if _, code := getInterviews(h, "?limit=100000"); code != http.StatusOK {
		t.Fatalf("want 200, got %d", code)
	}
	if store.gotLimit != interviewPageMax {
		t.Fatalf("want the limit clamped to %d, got %d", interviewPageMax, store.gotLimit)
	}
}

func TestListInterviewsBareGetKeepsLegacyArrayResponse(t *testing.T) {
	store := newPageStore(10)
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})

	req := httptest.NewRequest(http.MethodGet, "/api/interviews", nil)
	rec := httptest.NewRecorder()
	h.handleListInterviews(rec, req)

	var items []InterviewSummary
	if err := json.Unmarshal(rec.Body.Bytes(), &items); err != nil {
		t.Fatalf("bare GET must stay a JSON array: %v (%s)", err, rec.Body.String())
	}
	if len(items) != 10 {
		t.Fatalf("want all 10 sessions, got %d", len(items))
	}
	if store.gotLimit != interviewPageMax || store.gotOffset != 0 {
		t.Fatalf("bare GET should request the legacy 200-row window, got limit=%d offset=%d",
			store.gotLimit, store.gotOffset)
	}
}
