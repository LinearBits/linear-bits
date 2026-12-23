package learning

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type typeAlongCaptureStore struct {
	Store
	got       []TypeAlongProgressDTO
	list      []TypeAlongProgressDTO
	seenLimit int
	err       error
}

func (s *typeAlongCaptureStore) ListTypeAlongProgress(
	_ context.Context, _ string, limit int,
) ([]TypeAlongProgressDTO, error) {
	s.seenLimit = limit
	rows := s.list
	if limit > 0 && len(rows) > limit {
		rows = rows[:limit]
	}
	return append([]TypeAlongProgressDTO(nil), rows...), s.err
}

func (s *typeAlongCaptureStore) UpsertTypeAlongProgress(
	_ context.Context, _ string, items []TypeAlongProgressDTO,
) ([]TypeAlongProgressDTO, error) {
	if s.err != nil {
		return nil, s.err
	}
	s.got = append(s.got, items...)
	return items, nil
}

func (s *typeAlongCaptureStore) CompleteCourseIfEligible(
	context.Context, string, string,
) (*EnrollmentDTO, bool, error) {
	return nil, false, s.err
}

func TestPutTypeAlongProgressStripsServerOwnedFields(t *testing.T) {
	store := &typeAlongCaptureStore{}
	h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	h.memoryRoomItems = memoryRoomItemGateStub{"arrays-two-pointer-sorted": true}
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodPut, "/api/typealong-progress", strings.NewReader(`{
		"progress":[{
			"itemId":" arrays-two-pointer-sorted ",
			"bestProgress":2,
			"required":true,
			"updatedAt":"2099-01-01T00:00:00Z"
		}]
	}`))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 1 {
		t.Fatalf("stored=%+v", store.got)
	}
	got := store.got[0]
	// Soft-latch: new row stored=0 → max +0.25 per sync (cosmetic UX only).
	if got.ItemID != "arrays-two-pointer-sorted" || got.BestProgress != 0.25 {
		t.Fatalf("normalized progress=%+v", got)
	}
	if got.Required || !got.UpdatedAt.IsZero() {
		t.Fatalf("client controlled server fields: %+v", got)
	}
}

func TestPutTypeAlongProgressCanonicalizesAsidePersistenceKeys(t *testing.T) {
	store := &typeAlongCaptureStore{}
	h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	h.memoryRoomItems = memoryRoomItemGateStub{"dijkstra": true}
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodPut, "/api/typealong-progress", strings.NewReader(
		`{"progress":[{"itemId":"aside-dijkstra","bestProgress":0,"required":true}]}`,
	))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 1 || store.got[0].ItemID != "dijkstra" {
		t.Fatalf("stored=%+v", store.got)
	}
}

func TestPutTypeAlongProgressSkipsInvalidItemIDs(t *testing.T) {
	store := &typeAlongCaptureStore{}
	h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	h.memoryRoomItems = memoryRoomItemGateStub{"two-sum": true}
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodPut, "/api/typealong-progress", strings.NewReader(
		`{"progress":[
			{"itemId":"aside-","bestProgress":0.5},
			{"itemId":"copy-two-sum","bestProgress":0.1},
			{"itemId":"","bestProgress":1}
		]}`,
	))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 1 || store.got[0].ItemID != "two-sum" {
		t.Fatalf("stored=%+v", store.got)
	}
}

func TestPutTypeAlongProgressDropsLockedAndUnknownItems(t *testing.T) {
	store := &typeAlongCaptureStore{}
	h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-free"}})
	h.memoryRoomItems = memoryRoomItemGateStub{"two-sum-sorted": true, "premium-item": false}
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodPut, "/api/typealong-progress", strings.NewReader(
		`{"progress":[{"itemId":"two-sum-sorted","bestProgress":0.2},{"itemId":"premium-item","bestProgress":0.2},{"itemId":"unknown-item","bestProgress":0.2}]}`,
	))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 1 || store.got[0].ItemID != "two-sum-sorted" {
		t.Fatalf("stored=%+v want only the unlocked item", store.got)
	}
}

func TestGetTypeAlongProgressFiltersAccessBeforeApplyingRequestedLimit(t *testing.T) {
	store := &typeAlongCaptureStore{list: []TypeAlongProgressDTO{
		{ItemID: "premium-item"},
		{ItemID: "free-item"},
	}}
	h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-free"}})
	h.memoryRoomItems = memoryRoomItemGateStub{"premium-item": false, "free-item": true}
	rec := httptest.NewRecorder()
	h.handleGetTypeAlongProgress(rec, httptest.NewRequest(
		http.MethodGet, "/api/typealong-progress?limit=1", nil,
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.seenLimit != maxTypeAlongPush {
		t.Fatalf("store limit=%d want %d", store.seenLimit, maxTypeAlongPush)
	}
	if strings.Contains(rec.Body.String(), "premium-item") ||
		!strings.Contains(rec.Body.String(), `"itemId":"free-item"`) {
		t.Fatalf("access-filtered progress=%s", rec.Body.String())
	}
}

func TestCanonicalizeTypeAlongItemID(t *testing.T) {
	for _, tt := range []struct {
		in, want string
	}{
		{in: " aside-dijkstra ", want: "dijkstra"},
		{in: "copy-two-sum", want: "two-sum"},
		{in: "mobile-read-two-sum", want: "two-sum"},
		{in: "overview-union-find", want: "union-find"},
		{in: "ref-course-schedule", want: "course-schedule"},
		// pattern-* are real Algorithm Patterns reading ids, not a surface prefix:
		// stripping them sent a reading's progress to the same-named problem (or
		// nowhere, when no such problem exists).
		{in: "pattern-dijkstra", want: "pattern-dijkstra"},
		{in: "pattern-two-pointers", want: "pattern-two-pointers"},
		{in: "pattern-binary-search", want: "pattern-binary-search"},
		{in: "lesson-pattern-dijkstra-1", want: "pattern-dijkstra"},
		{in: "lesson-binary-search-2", want: "binary-search"},
		{in: "lesson-two-pointers-read-only", want: "lesson-two-pointers-read-only"},
		{in: "dijkstra", want: "dijkstra"},
		{in: "aside-", want: ""},
		{in: "  ", want: ""},
	} {
		if got := canonicalizeTypeAlongItemID(tt.in); got != tt.want {
			t.Fatalf("canonicalizeTypeAlongItemID(%q)=%q want %q", tt.in, got, tt.want)
		}
	}
}

// The handler canonicalizes a client key and the store used to canonicalize it
// again, so the mapping must be idempotent: a catalog id that survives one pass
// must survive every pass.
func TestCanonicalizeTypeAlongItemIDIsIdempotent(t *testing.T) {
	for _, in := range []string{
		"aside-dijkstra", "copy-two-sum", "mobile-read-two-sum", "overview-union-find",
		"ref-course-schedule", "lesson-binary-search-2", "lesson-pattern-dijkstra-3",
		"pattern-dijkstra", "pattern-two-pointers", "dijkstra", "two-sum",
	} {
		once := canonicalizeTypeAlongItemID(in)
		if twice := canonicalizeTypeAlongItemID(once); twice != once {
			t.Fatalf("canonicalize(%q)=%q but canonicalize again=%q", in, once, twice)
		}
	}
}

func TestClampTypeAlongProgress(t *testing.T) {
	for _, tt := range []struct {
		name string
		in   float64
		want float64
	}{
		{name: "negative", in: -1, want: 0},
		{name: "inside", in: 0.75, want: 0.75},
		{name: "over", in: 2, want: 1},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if got := clampTypeAlongProgress(tt.in); got != tt.want {
				t.Fatalf("got=%v want=%v", got, tt.want)
			}
		})
	}
}

func TestCourseCompletionUsesCanonicalAuthoritativeEvidence(t *testing.T) {
	b, err := os.ReadFile("../content/ownership_catalog_ports.go")
	if err != nil {
		t.Fatal(err)
	}
	cat := strings.ToLower(string(b))
	for _, required := range []string{
		"case when i.kind = 'quiz' then 100",
		"left join public.problems p",
		"left join public.topics t",
		"t.id is not null and t.archived_at is null",
		"p.archived_at is null",
	} {
		if !strings.Contains(cat, required) {
			t.Fatalf("course catalog evidence query is missing %q", required)
		}
	}
	evBytes, err := os.ReadFile("course_evidence.go")
	if err != nil {
		t.Fatal(err)
	}
	ev := strings.ToLower(string(evBytes))
	for _, forbidden := range []string{"typealong_progress", "typealong_best", "typealong_required"} {
		if strings.Contains(ev, forbidden) {
			t.Fatalf("client type-along sync became credential evidence via %q", forbidden)
		}
	}
}

func TestTypeAlongWritesRequirePublicProblemVisibility(t *testing.T) {
	b, err := os.ReadFile("../content/ownership_catalog_ports.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(b)
	idx := strings.Index(src, "func (r *Repository) TypeAlongItemRequirements")
	if idx < 0 {
		t.Fatal("TypeAlongItemRequirements not found in content/ownership_catalog_ports.go")
	}
	query := strings.ToLower(src[idx:])
	for _, required := range []string{
		"left join public.problems p",
		"p.id is not null",
		"p.archived_at is null",
	} {
		if !strings.Contains(query, required) {
			t.Fatalf("type-along catalog requirement query is missing %q", required)
		}
	}
}

// fakeBatchResults stands in for pgx.BatchResults: it hands out one row per
// queued statement, reports pgx.ErrNoRows once the rows run out (a statement
// whose catalog lookup matched nothing), and records that Close ran.
type fakeBatchResults struct {
	rows   [][4]any
	err    error
	next   int
	closed bool
}

type fakeBatchRow struct {
	values [4]any
	err    error
}

func (r fakeBatchRow) Scan(dest ...any) error {
	if r.err != nil {
		return r.err
	}
	if len(dest) != len(r.values) {
		return fmt.Errorf("Scan got %d destinations, want %d", len(dest), len(r.values))
	}
	*dest[0].(*string) = r.values[0].(string)
	*dest[1].(*float64) = r.values[1].(float64)
	*dest[2].(*bool) = r.values[2].(bool)
	*dest[3].(*time.Time) = r.values[3].(time.Time)
	return nil
}

func (b *fakeBatchResults) Exec() (pgconn.CommandTag, error) { return pgconn.CommandTag{}, b.err }
func (b *fakeBatchResults) Query() (pgx.Rows, error)         { return nil, b.err }
func (b *fakeBatchResults) Close() error                     { b.closed = true; return b.err }
func (b *fakeBatchResults) Tx() pgx.Tx                       { return nil }

func (b *fakeBatchResults) QueryRow() pgx.Row {
	if b.err != nil {
		return fakeBatchRow{err: b.err}
	}
	if b.closed {
		return fakeBatchRow{err: errors.New("read from a closed batch reader")}
	}
	if b.next >= len(b.rows) {
		return fakeBatchRow{err: pgx.ErrNoRows}
	}
	row := fakeBatchRow{values: b.rows[b.next]}
	b.next++
	return row
}

// Regression: the reader used to be closed by a `defer` in the caller, i.e.
// after tx.Commit — pgx keeps the connection locked until Close returns, so
// Commit failed with "conn busy" and every type-along push 500ed.
func TestReadTypeAlongUpsertBatchClosesReaderBeforeReturning(t *testing.T) {
	now := time.Now().UTC()
	br := &fakeBatchResults{rows: [][4]any{
		{"two-sum", 0.5, true, now},
		{"three-sum", 1.0, false, now},
	}}

	rows, err := readTypeAlongUpsertBatch(br, 3)
	if err != nil {
		t.Fatalf("readTypeAlongUpsertBatch: %v", err)
	}
	if !br.closed {
		t.Fatal("batch reader was not closed — Commit would fail with conn busy")
	}
	// The third statement matched no catalog row: skipped, not fatal.
	if len(rows) != 2 {
		t.Fatalf("rows = %d, want 2", len(rows))
	}
	if rows[0].ItemID != "two-sum" || rows[1].ItemID != "three-sum" {
		t.Fatalf("unexpected rows: %+v", rows)
	}
}

// A real scan failure must still close the reader, or the connection stays
// locked and the deferred Rollback fails too.
func TestReadTypeAlongUpsertBatchClosesReaderOnScanError(t *testing.T) {
	br := &fakeBatchResults{err: errors.New("boom")}

	rows, err := readTypeAlongUpsertBatch(br, 1)
	if err == nil {
		t.Fatal("expected the scan error to surface")
	}
	if rows != nil {
		t.Fatalf("rows = %+v, want nil on failure", rows)
	}
	if !br.closed {
		t.Fatal("batch reader was not closed after a scan error")
	}
}
