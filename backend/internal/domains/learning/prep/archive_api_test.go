package prep

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type prepArchiveStore struct {
	Store
	owners   map[string]string
	archived map[string]time.Time
	calls    int
}

func (s *prepArchiveStore) SetPrepPlanArchived(
	_ context.Context, id, ownerID string, archived bool,
) (*time.Time, bool, error) {
	s.calls++
	if s.owners[id] != ownerID {
		return nil, false, nil
	}
	if !archived {
		delete(s.archived, id)
		return nil, true, nil
	}
	at, ok := s.archived[id]
	if !ok {
		at = time.Date(2026, 11, 2, 9, 0, 0, 0, time.UTC)
		s.archived[id] = at
	}
	return &at, true, nil
}

func prepArchiveMux(store Store, p *identitykit.Profile) *http.ServeMux {
	h := NewHandler(store, prepTestAuth{profile: p})
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func postArchive(t *testing.T, mux *http.ServeMux, path string) (int, map[string]any) {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path, nil))
	var body map[string]any
	if rec.Code == http.StatusOK {
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatalf("%s: %v body=%s", path, err, rec.Body.String())
		}
	}
	return rec.Code, body
}

func TestArchiveAndRestorePrepPlanForOwner(t *testing.T) {
	store := &prepArchiveStore{
		owners:   map[string]string{"plan-1": "owner"},
		archived: map[string]time.Time{},
	}
	mux := prepArchiveMux(store, &identitykit.Profile{ID: "owner"})

	code, body := postArchive(t, mux, "/api/prep-plans/plan-1/archive")
	if code != http.StatusOK || body["ok"] != true {
		t.Fatalf("archive status=%d body=%v", code, body)
	}
	first, _ := body["archivedAt"].(string)
	if !strings.HasPrefix(first, "2026-11-02T09:00:00") {
		t.Fatalf("archivedAt=%v", body["archivedAt"])
	}
	if _, ok := store.archived["plan-1"]; !ok {
		t.Fatal("plan not archived in store")
	}

	code, body = postArchive(t, mux, "/api/prep-plans/plan-1/archive")
	if code != http.StatusOK || body["archivedAt"] != first {
		t.Fatalf("re-archive status=%d body=%v (want idempotent %s)", code, body, first)
	}

	code, body = postArchive(t, mux, "/api/prep-plans/plan-1/restore")
	if code != http.StatusOK || body["ok"] != true {
		t.Fatalf("restore status=%d body=%v", code, body)
	}
	if v, present := body["archivedAt"]; !present || v != nil {
		t.Fatalf("restore archivedAt=%v present=%v (want explicit null)", v, present)
	}
	if _, ok := store.archived["plan-1"]; ok {
		t.Fatal("plan still archived after restore")
	}
}

func TestArchivePrepPlanIsOwnerOnly(t *testing.T) {
	store := &prepArchiveStore{
		owners:   map[string]string{"plan-1": "owner"},
		archived: map[string]time.Time{},
	}
	mux := prepArchiveMux(store, &identitykit.Profile{ID: "someone-else"})
	for _, path := range []string{"/api/prep-plans/plan-1/archive", "/api/prep-plans/plan-1/restore", "/api/prep-plans/missing/archive"} {
		if code, _ := postArchive(t, mux, path); code != http.StatusNotFound {
			t.Fatalf("%s status=%d want 404", path, code)
		}
	}
	if len(store.archived) != 0 {
		t.Fatalf("foreign archive changed state: %v", store.archived)
	}
}

func TestArchivePrepPlanRejectsSignedOutCallers(t *testing.T) {
	for name, p := range map[string]*identitykit.Profile{
		"nil profile": nil,
		"anonymous":   {ID: "guest", IsAnonymous: true},
	} {
		t.Run(name, func(t *testing.T) {
			store := &prepArchiveStore{owners: map[string]string{}, archived: map[string]time.Time{}}
			mux := prepArchiveMux(store, p)
			for _, path := range []string{"/api/prep-plans/plan-1/archive", "/api/prep-plans/plan-1/restore"} {
				if code, _ := postArchive(t, mux, path); code != http.StatusUnauthorized {
					t.Fatalf("%s status=%d want 401", path, code)
				}
			}
			if store.calls != 0 {
				t.Fatalf("signed-out archive reached the store %d times", store.calls)
			}
		})
	}
}

func TestListPrepPlansCarriesArchivedAt(t *testing.T) {
	at := time.Date(2026, 11, 1, 12, 0, 0, 0, time.UTC)
	store := &prepSummaryStore{
		rows: []PrepPlanSummary{
			{ID: "active", Title: "Active", ItemIDs: []string{}},
			{ID: "filed", Title: "Filed", ItemIDs: []string{}, ArchivedAt: &at},
		},
		full: []PrepPlan{
			{ID: "active", Items: []PrepPlanItem{}},
			{ID: "filed", Items: []PrepPlanItem{}, ArchivedAt: &at},
		},
	}
	handler := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner"}})
	handler.SetItemAccessGate(prepOpenItemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)
	for _, path := range []string{"/api/prep-plans", "/api/prep-plans?view=full"} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s status=%d body=%s", path, rec.Code, rec.Body.String())
		}
		var got []map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
			t.Fatal(err)
		}
		if len(got) != 2 {
			t.Fatalf("%s rows=%d", path, len(got))
		}
		if _, present := got[0]["archivedAt"]; present {
			t.Fatalf("%s active plan carries archivedAt: %v", path, got[0])
		}
		if s, _ := got[1]["archivedAt"].(string); !strings.HasPrefix(s, "2026-11-01T12:00:00") {
			t.Fatalf("%s archived plan archivedAt=%v", path, got[1]["archivedAt"])
		}
	}
}

func TestSetPrepPlanArchivedMalformedIDIsAbsence(t *testing.T) {
	repo := NewRepository(nil)
	at, ok, err := repo.SetPrepPlanArchived(
		context.Background(),
		"local-03355958-e0b1-4202-9d0d-3d1894d88a71",
		"00000000-0000-0000-0000-000000000001",
		true,
	)
	if err != nil || ok || at != nil {
		t.Fatalf("want (nil, false, nil), got (%v, %v, %v)", at, ok, err)
	}
}
