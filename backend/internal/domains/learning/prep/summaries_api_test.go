package prep

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type prepSummaryStore struct {
	Store
	ownerID string
	rows    []PrepPlanSummary
	full    []PrepPlan
}

func (s *prepSummaryStore) ListPrepPlans(_ context.Context, ownerID string) ([]PrepPlanSummary, error) {
	s.ownerID = ownerID
	return s.rows, nil
}

func (s *prepSummaryStore) ListFullPrepPlans(_ context.Context, ownerID string) ([]PrepPlan, error) {
	s.ownerID = ownerID
	return s.full, nil
}

func TestListPrepPlansUsesOneBulkSummaryRead(t *testing.T) {
	for _, rows := range [][]PrepPlanSummary{
		nil,
		{
			{ID: "company-plan", Title: "Google Interview Practice", SourceTemplateID: "company-google", ItemCount: 2, CompletedCount: 1, ItemIDs: []string{"climbing-stairs", "number-of-islands"}},
			{ID: "empty-plan", Title: "Empty", ItemIDs: []string{}},
		},
	} {
		store := &prepSummaryStore{rows: rows}
		handler := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner", IsAdmin: true}})
		handler.SetItemAccessGate(prepOpenItemGate{})
		mux := http.NewServeMux()
		handler.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/prep-plans", nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("list status=%d body=%s", rec.Code, rec.Body.String())
		}
		if store.ownerID != "owner" {
			t.Fatalf("queried owner=%q", store.ownerID)
		}
		var got []PrepPlanSummary
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
			t.Fatal(err)
		}
		if got == nil || len(got) != len(rows) {
			t.Fatalf("summaries=%+v want nonnil %d rows", got, len(rows))
		}
		for i := range rows {
			if got[i].ItemCount != rows[i].ItemCount || got[i].CompletedCount != rows[i].CompletedCount || !reflect.DeepEqual(got[i].ItemIDs, rows[i].ItemIDs) {
				t.Fatalf("summary=%+v want=%+v", got[i], rows[i])
			}
		}
	}
}

func TestListPrepPlansFullViewUsesOneBulkRead(t *testing.T) {
	store := &prepSummaryStore{full: []PrepPlan{
		{
			ID: "company-plan", Title: "Google Interview Practice", OwnerProfileID: "owner",
			Items: []PrepPlanItem{
				{ItemID: "free", Position: 0},
				{ItemID: "paid", Position: 1},
			},
		},
		{ID: "empty-plan", Title: "Empty", Items: []PrepPlanItem{}},
	}}
	handler := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner", IsAdmin: true}})
	handler.SetItemAccessGate(lockedPrepGate{"paid": true})
	mux := http.NewServeMux()
	handler.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/prep-plans?view=full", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("list status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.ownerID != "owner" {
		t.Fatalf("queried owner=%q", store.ownerID)
	}
	var got []PrepPlan
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 {
		t.Fatalf("plans=%+v", got)
	}
	if len(got[0].Items) != 2 || got[0].Items[0].Locked || !got[0].Items[1].Locked {
		t.Fatalf("projected items=%+v", got[0].Items)
	}
	if got[1].Items == nil || len(got[1].Items) != 0 {
		t.Fatalf("empty plan items=%+v", got[1].Items)
	}
}

func TestListPrepPlansRejectsUnknownView(t *testing.T) {
	store := &prepSummaryStore{}
	handler := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner", IsAdmin: true}})
	handler.SetItemAccessGate(prepOpenItemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/prep-plans?view=items", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.ownerID != "" {
		t.Fatalf("store was queried for invalid view")
	}
}

func TestListPrepPlansSummaryViewDoesNotHydrateFullPlans(t *testing.T) {
	store := &prepSummaryStore{
		rows: []PrepPlanSummary{{ID: "p1", Title: "One", ItemIDs: []string{}}},
		full: []PrepPlan{{ID: "should-not-read", Title: "Full"}},
	}
	handler := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner", IsAdmin: true}})
	handler.SetItemAccessGate(prepOpenItemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/prep-plans?view=summary", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got []PrepPlanSummary
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].ID != "p1" {
		t.Fatalf("summaries=%+v", got)
	}
}

func TestListPrepPlansFullViewEmptyAccount(t *testing.T) {
	store := &prepSummaryStore{}
	handler := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner", IsAdmin: true}})
	handler.SetItemAccessGate(prepOpenItemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/prep-plans?view=full", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got []PrepPlan
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got == nil || len(got) != 0 {
		t.Fatalf("plans=%+v want empty array", got)
	}
}
