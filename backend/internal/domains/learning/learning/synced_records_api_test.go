package learning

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

// syncedRecordTestStore keeps rows per (owner, collection) with the same
// newer-wins and delete-if-not-newer rules as the SQL.
type syncedRecordTestStore struct {
	Store
	rows  map[string]map[string]SyncedRecordDTO
	err   error
	saved []string
}

func (s *syncedRecordTestStore) bucket(owner, collection string) map[string]SyncedRecordDTO {
	if s.rows == nil {
		s.rows = map[string]map[string]SyncedRecordDTO{}
	}
	id := owner + "\x00" + collection
	if s.rows[id] == nil {
		s.rows[id] = map[string]SyncedRecordDTO{}
	}
	return s.rows[id]
}

func (s *syncedRecordTestStore) ListSyncedRecords(_ context.Context, owner, collection string) ([]SyncedRecordDTO, error) {
	out := []SyncedRecordDTO{}
	for _, rec := range s.bucket(owner, collection) {
		out = append(out, rec)
	}
	return out, nil
}

func (s *syncedRecordTestStore) SaveSyncedRecords(
	_ context.Context, owner, collection string,
	records []SyncedRecordDTO, deleted []SyncedRecordDeleteDTO, _ SyncedRecordLimits,
) (SyncedRecordsSaveResult, error) {
	if s.err != nil {
		return SyncedRecordsSaveResult{}, s.err
	}
	var result SyncedRecordsSaveResult
	rows := s.bucket(owner, collection)
	for _, del := range deleted {
		if row, ok := rows[del.Key]; ok && !row.UpdatedAt.After(del.UpdatedAt) {
			delete(rows, del.Key)
			result.Deleted++
		}
	}
	for _, rec := range records {
		if row, ok := rows[rec.Key]; ok && row.UpdatedAt.After(rec.UpdatedAt) {
			continue
		}
		rows[rec.Key] = rec
		s.saved = append(s.saved, collection+"/"+rec.Key)
		result.Saved++
	}
	return result, nil
}

func newSyncedRecordsMux(store Store, p *identitykit.Profile) *http.ServeMux {
	handler := NewHandler(store, coachingTestAuth{profile: p})
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func serveSyncedRecords(t *testing.T, mux http.Handler, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	var req *http.Request
	if body == "" {
		req = httptest.NewRequest(method, path, nil)
	} else {
		req = httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestSyncedRecordsRoundTripPerCollection(t *testing.T) {
	store := &syncedRecordTestStore{}
	mux := newSyncedRecordsMux(store, &identitykit.Profile{ID: "learner-a"})

	put := serveSyncedRecords(t, mux, http.MethodPut, "/api/learning/scratch-pads",
		`{"records":[{"key":"pad-1","body":{"id":"pad-1","content":"x"},"updatedAt":"2026-11-22T10:00:00Z"}]}`)
	if put.Code != http.StatusOK {
		t.Fatalf("PUT status=%d body=%s", put.Code, put.Body.String())
	}
	if !strings.Contains(put.Body.String(), `"saved":1`) {
		t.Fatalf("PUT body=%s, want saved:1", put.Body.String())
	}

	get := serveSyncedRecords(t, mux, http.MethodGet, "/api/learning/scratch-pads", "")
	var body struct {
		Records []SyncedRecordDTO `json:"records"`
	}
	if err := json.Unmarshal(get.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if get.Code != http.StatusOK || len(body.Records) != 1 || body.Records[0].Key != "pad-1" {
		t.Fatalf("GET status=%d body=%s", get.Code, get.Body.String())
	}
	if got := get.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control=%q", got)
	}

	// Another collection is a different set: the pad does not leak into it.
	other := serveSyncedRecords(t, mux, http.MethodGet, "/api/learning/run-history", "")
	if other.Code != http.StatusOK || strings.TrimSpace(other.Body.String()) != `{"records":[]}` {
		t.Fatalf("run-history GET status=%d body=%s", other.Code, other.Body.String())
	}
}

func TestSyncedRecordsKeepNewerRowsAndDeleteOnlyWhatTheClientSaw(t *testing.T) {
	store := &syncedRecordTestStore{}
	mux := newSyncedRecordsMux(store, &identitykit.Profile{ID: "learner-a"})
	path := "/api/learning/typealong-records"
	serveSyncedRecords(t, mux, http.MethodPut, path,
		`{"records":[{"key":"typealong-best:two-sum:java","body":{"wpm":80},"updatedAt":"2026-11-22T10:00:00Z"}]}`)

	stale := serveSyncedRecords(t, mux, http.MethodPut, path,
		`{"records":[{"key":"typealong-best:two-sum:java","body":{"wpm":40},"updatedAt":"2026-11-22T09:00:00Z"}]}`)
	if stale.Code != http.StatusOK || !strings.Contains(stale.Body.String(), `"saved":0`) {
		t.Fatalf("stale PUT status=%d body=%s", stale.Code, stale.Body.String())
	}
	staleDelete := serveSyncedRecords(t, mux, http.MethodPut, path,
		`{"records":[],"deleted":[{"key":"typealong-best:two-sum:java","updatedAt":"2026-11-22T09:30:00Z"}]}`)
	if !strings.Contains(staleDelete.Body.String(), `"deleted":0`) {
		t.Fatalf("a delete older than the row removed it: %s", staleDelete.Body.String())
	}
	del := serveSyncedRecords(t, mux, http.MethodPut, path,
		`{"deleted":[{"key":"typealong-best:two-sum:java","updatedAt":"2026-11-22T10:00:00Z"}]}`)
	if !strings.Contains(del.Body.String(), `"deleted":1`) {
		t.Fatalf("delete body=%s", del.Body.String())
	}
}

func TestSyncedRecordsRejectBadInput(t *testing.T) {
	store := &syncedRecordTestStore{}
	mux := newSyncedRecordsMux(store, &identitykit.Profile{ID: "learner-a"})
	path := "/api/learning/run-history"
	big := `"` + strings.Repeat("x", DefaultSyncedRecordLimits.MaxRecordBytes) + `"`
	for name, tc := range map[string]struct {
		body   string
		status int
	}{
		"empty key":     {`{"records":[{"key":"","body":{},"updatedAt":"2026-11-22T10:00:00Z"}]}`, http.StatusBadRequest},
		"padded key":    {`{"records":[{"key":" a","body":{},"updatedAt":"2026-11-22T10:00:00Z"}]}`, http.StatusBadRequest},
		"long key":      {`{"records":[{"key":"` + strings.Repeat("k", 513) + `","body":{},"updatedAt":"2026-11-22T10:00:00Z"}]}`, http.StatusBadRequest},
		"duplicate key": {`{"records":[{"key":"a","body":1,"updatedAt":"2026-11-22T10:00:00Z"},{"key":"a","body":2,"updatedAt":"2026-11-22T10:00:00Z"}]}`, http.StatusBadRequest},
		"null body":     {`{"records":[{"key":"a","body":null,"updatedAt":"2026-11-22T10:00:00Z"}]}`, http.StatusBadRequest},
		"no time":       {`{"records":[{"key":"a","body":{}}]}`, http.StatusBadRequest},
		"too large":     {`{"records":[{"key":"a","body":` + big + `,"updatedAt":"2026-11-22T10:00:00Z"}]}`, http.StatusRequestEntityTooLarge},
		"upsert+delete": {`{"records":[{"key":"a","body":{},"updatedAt":"2026-11-22T10:00:00Z"}],"deleted":[{"key":"a","updatedAt":"2026-11-22T10:00:00Z"}]}`, http.StatusBadRequest},
	} {
		rec := serveSyncedRecords(t, mux, http.MethodPut, path, tc.body)
		if rec.Code != tc.status {
			t.Errorf("%s: status=%d want %d (%s)", name, rec.Code, tc.status, rec.Body.String())
		}
	}
	if len(store.saved) != 0 {
		t.Fatalf("a rejected push saved rows: %v", store.saved)
	}
}

func TestSyncedRecordsClampFutureClocks(t *testing.T) {
	store := &syncedRecordTestStore{}
	mux := newSyncedRecordsMux(store, &identitykit.Profile{ID: "learner-a"})
	future := time.Now().Add(30 * 24 * time.Hour).UTC().Format(time.RFC3339)
	rec := serveSyncedRecords(t, mux, http.MethodPut, "/api/learning/scratch-pads",
		`{"records":[{"key":"pad","body":{},"updatedAt":"`+future+`"}]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d", rec.Code)
	}
	got := store.bucket("learner-a", SyncedCollectionScratchPads)["pad"].UpdatedAt
	if got.After(time.Now().Add(syncedRecordFutureSkew + time.Minute)) {
		t.Fatalf("future stamp kept: %s", got)
	}
}

// A NUL or half an emoji in a run's output is stored without them rather than
// failing the push: a refused record failed its chunk on every later push.
func TestSyncedRecordsStoreBodiesJSONBCanHold(t *testing.T) {
	store := &syncedRecordTestStore{}
	mux := newSyncedRecordsMux(store, &identitykit.Profile{ID: "learner-a"})
	now := time.Now().UTC().Format(time.RFC3339)
	rec := serveSyncedRecords(t, mux, http.MethodPut, "/api/learning/run-history",
		`{"records":[{"key":"run","body":{"stdout":"a\u0000b\ud83dc"},"updatedAt":"`+now+`"}]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	body := string(store.bucket("learner-a", SyncedCollectionRunHistory)["run"].Body)
	if strings.Contains(body, `\u0000`) || strings.Contains(body, `\ud83d`) || !strings.Contains(body, "ab") {
		t.Fatalf("stored body = %s", body)
	}
}

func TestSyncedRecordsMapStoreErrors(t *testing.T) {
	for _, tc := range []struct {
		err    error
		status int
	}{
		{ErrSyncedRecordQuota, http.StatusConflict},
		{ErrSyncedRecordTooLarge, http.StatusRequestEntityTooLarge},
		{ErrSyncedRecordInvalid, http.StatusBadRequest},
	} {
		mux := newSyncedRecordsMux(&syncedRecordTestStore{err: tc.err}, &identitykit.Profile{ID: "learner-a"})
		rec := serveSyncedRecords(t, mux, http.MethodPut, "/api/learning/scratch-pads",
			`{"records":[{"key":"pad","body":{},"updatedAt":"2026-11-22T10:00:00Z"}]}`)
		if rec.Code != tc.status {
			t.Errorf("%v: status=%d want %d", tc.err, rec.Code, tc.status)
		}
	}
}

func TestSyncedRecordsRequireAccountAndStore(t *testing.T) {
	guest := newSyncedRecordsMux(&syncedRecordTestStore{}, &identitykit.Profile{ID: "guest", IsAnonymous: true})
	if rec := serveSyncedRecords(t, guest, http.MethodGet, "/api/learning/scratch-pads", ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("guest status=%d", rec.Code)
	}
	bare := newSyncedRecordsMux(&draftTestStore{}, &identitykit.Profile{ID: "learner-a"})
	if rec := serveSyncedRecords(t, bare, http.MethodGet, "/api/learning/run-history", ""); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("store without synced records: status=%d", rec.Code)
	}
}
