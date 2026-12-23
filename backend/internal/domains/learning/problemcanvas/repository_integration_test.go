//go:build integration

package problemcanvas

import (
	"bytes"
	"context"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Run: TEST_DATABASE_URL=postgres://... go test -tags=integration ./internal/domains/learning/problemcanvas/
const (
	problemCanvasOwnerID  = "30000000-0000-4000-8000-000000000321"
	problemCanvasCourseID = "!problem-canvas-course"
)

// The catalog items the tests write; anything else is outside the catalog.
var problemCanvasItems = []string{"pc-two-sum", "pc-three-sum", "pc-four-sum"}

func openProblemCanvasTestDB(t *testing.T) (context.Context, *Repository) {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from public.problem_canvases where profile_id = $1`, problemCanvasOwnerID)
		_, _ = pool.Exec(ctx, `delete from public.profiles where id = $1`, problemCanvasOwnerID)
		_, _ = pool.Exec(ctx, `delete from public.items where course_id = $1`, problemCanvasCourseID)
		_, _ = pool.Exec(ctx, `delete from public.courses where id = $1`, problemCanvasCourseID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx,
		`insert into public.profiles (id, email, display_name) values ($1, $2, 'Study Canvas Owner')`,
		problemCanvasOwnerID, problemCanvasOwnerID+"@example.test",
	); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.courses (id, title) values ($1, 'Study canvas course')`, problemCanvasCourseID); err != nil {
		t.Fatal(err)
	}
	for _, id := range problemCanvasItems {
		if _, err := pool.Exec(ctx,
			`insert into public.items (id, course_id, kind, title, published_at) values ($1, $2, 'reading', $1, now())`,
			id, problemCanvasCourseID,
		); err != nil {
			t.Fatal(err)
		}
	}
	return ctx, newOwnedRepository(pool)
}

// save is an unconditional write that must succeed.
func save(t *testing.T, ctx context.Context, repo *Repository, itemID string, doc []byte, reset bool, max int) Summary {
	t.Helper()
	res, err := repo.SaveProblemCanvas(ctx, problemCanvasOwnerID, itemID, doc, reset, Base{}, max)
	if err != nil || res.Status != Saved {
		t.Fatalf("save %s = %+v, %v", itemID, res, err)
	}
	return res.Summary
}

func TestUpsertResetAndCapAgainstPostgres(t *testing.T) {
	ctx, repo := openProblemCanvasTestDB(t)

	missing, err := repo.GetProblemCanvas(ctx, problemCanvasOwnerID, "pc-two-sum")
	if err != nil || missing != nil {
		t.Fatalf("missing canvas = %v, %v", missing, err)
	}

	if first := save(t, ctx, repo, "pc-two-sum", []byte{1, 2, 3}, false, 2); first.ResetAt != nil {
		t.Fatalf("first save = %+v", first)
	}
	reset := save(t, ctx, repo, "pc-two-sum", []byte{9}, true, 2)
	if reset.ResetAt == nil {
		t.Fatalf("reset save = %+v", reset)
	}
	plain := save(t, ctx, repo, "pc-two-sum", []byte{9, 9}, false, 2)
	if plain.ResetAt == nil || !plain.ResetAt.Equal(*reset.ResetAt) {
		t.Fatalf("plain write after reset = %+v", plain)
	}

	got, err := repo.GetProblemCanvas(ctx, problemCanvasOwnerID, "pc-two-sum")
	if err != nil || got == nil || !bytes.Equal(got.Doc, []byte{9, 9}) || got.ResetAt == nil {
		t.Fatalf("stored canvas = %+v, %v", got, err)
	}

	save(t, ctx, repo, "pc-three-sum", []byte{1}, false, 2)
	if res, err := repo.SaveProblemCanvas(ctx, problemCanvasOwnerID, "pc-four-sum", []byte{1}, false, Base{}, 2); err != nil || res.Status != SaveOverCap {
		t.Fatalf("new canvas at the cap = %+v, %v; want SaveOverCap", res, err)
	}
	save(t, ctx, repo, "pc-three-sum", []byte{2}, false, 2)

	uid, err := database.ParseUUID(problemCanvasOwnerID)
	if err != nil {
		t.Fatal(err)
	}
	if n, err := repo.q.CountProblemCanvases(ctx, uid); err != nil || n != 2 {
		t.Fatalf("count = %d, %v; want 2", n, err)
	}
	list, err := repo.ListProblemCanvases(ctx, problemCanvasOwnerID, 10)
	if err != nil || len(list) != 2 || list[0].ItemID != "pc-three-sum" {
		t.Fatalf("list = %+v, %v; want pc-three-sum first", list, err)
	}
	if short, err := repo.ListProblemCanvases(ctx, problemCanvasOwnerID, 1); err != nil || len(short) != 1 {
		t.Fatalf("list limit 1 = %+v, %v", short, err)
	}
}

func TestUnknownItemIsNeverWritten(t *testing.T) {
	ctx, repo := openProblemCanvasTestDB(t)
	res, err := repo.SaveProblemCanvas(ctx, problemCanvasOwnerID, "pc-not-in-catalog", []byte{1}, false, Base{}, 10)
	if err != nil || res.Status != SaveUnknownItem {
		t.Fatalf("unknown item = %+v, %v; want SaveUnknownItem", res, err)
	}
	if got, err := repo.GetProblemCanvas(ctx, problemCanvasOwnerID, "pc-not-in-catalog"); err != nil || got != nil {
		t.Fatalf("unknown item stored: %+v, %v", got, err)
	}
}

func TestConditionalUpsertAgainstPostgres(t *testing.T) {
	ctx, repo := openProblemCanvasTestDB(t)
	at := func(ts time.Time) Base { return Base{Checked: true, UpdatedAt: &ts} }
	createOnly := Base{Checked: true}

	created, err := repo.SaveProblemCanvas(ctx, problemCanvasOwnerID, "pc-two-sum", []byte{1}, false, createOnly, 10)
	if err != nil || created.Status != Saved {
		t.Fatalf("create-only on a missing canvas = %+v, %v", created, err)
	}
	v1 := created.Summary.UpdatedAt

	// The version a client holds is what GET returned; it must match what the
	// save returned to the microsecond.
	got, err := repo.GetProblemCanvas(ctx, problemCanvasOwnerID, "pc-two-sum")
	if err != nil || got == nil || !got.UpdatedAt.Equal(v1) {
		t.Fatalf("GET version = %+v, %v; want %v", got, err, v1)
	}

	again, err := repo.SaveProblemCanvas(ctx, problemCanvasOwnerID, "pc-two-sum", []byte{2}, false, createOnly, 10)
	if err != nil || again.Status != SaveStale || !again.CurrentUpdatedAt.Equal(v1) {
		t.Fatalf("create-only on an existing canvas = %+v, %v; want stale at %v", again, err, v1)
	}

	// A version that went through RFC 3339 text, as the client echoes it.
	echoed, err := time.Parse(time.RFC3339Nano, v1.Format(time.RFC3339Nano))
	if err != nil {
		t.Fatal(err)
	}
	next, err := repo.SaveProblemCanvas(ctx, problemCanvasOwnerID, "pc-two-sum", []byte{3}, false, at(echoed), 10)
	if err != nil || next.Status != Saved || !next.Summary.UpdatedAt.After(v1) {
		t.Fatalf("write on the current version = %+v, %v", next, err)
	}
	v2 := next.Summary.UpdatedAt

	stale, err := repo.SaveProblemCanvas(ctx, problemCanvasOwnerID, "pc-two-sum", []byte{4}, false, at(v1), 10)
	if err != nil || stale.Status != SaveStale || !stale.CurrentUpdatedAt.Equal(v2) {
		t.Fatalf("write on an old version = %+v, %v; want stale at %v", stale, err, v2)
	}
	if got, err := repo.GetProblemCanvas(ctx, problemCanvasOwnerID, "pc-two-sum"); err != nil || !bytes.Equal(got.Doc, []byte{3}) {
		t.Fatalf("a refused write changed the canvas: %+v, %v", got, err)
	}

	// A version on a missing canvas creates it.
	if res, err := repo.SaveProblemCanvas(ctx, problemCanvasOwnerID, "pc-three-sum", []byte{1}, false, at(v1), 10); err != nil || res.Status != Saved {
		t.Fatalf("versioned write on a missing canvas = %+v, %v", res, err)
	}

	// Past the cap a new canvas is over the cap, not stale, whatever the base.
	if res, err := repo.SaveProblemCanvas(ctx, problemCanvasOwnerID, "pc-four-sum", []byte{1}, false, createOnly, 2); err != nil || res.Status != SaveOverCap {
		t.Fatalf("create-only past the cap = %+v, %v; want SaveOverCap", res, err)
	}
	if res, err := repo.SaveProblemCanvas(ctx, problemCanvasOwnerID, "pc-two-sum", []byte{5}, false, at(v1), 2); err != nil || res.Status != SaveStale {
		t.Fatalf("stale write at the cap = %+v, %v; want SaveStale", res, err)
	}

	// Back-to-back writes still hand out distinct versions.
	a := save(t, ctx, repo, "pc-two-sum", []byte{6}, false, 10)
	b := save(t, ctx, repo, "pc-two-sum", []byte{7}, false, 10)
	if !b.UpdatedAt.After(a.UpdatedAt) {
		t.Fatalf("versions did not advance: %v then %v", a.UpdatedAt, b.UpdatedAt)
	}
}

// The compare and the write are one statement: of several writers racing on
// the same version, exactly one wins and the rest are told the canvas changed.
func TestConcurrentWritersOnOneVersionAgainstPostgres(t *testing.T) {
	ctx, repo := openProblemCanvasTestDB(t)
	base := save(t, ctx, repo, "pc-two-sum", []byte{0}, false, 10).UpdatedAt
	const writers = 8
	results := make(chan SaveStatus, writers)
	errs := make(chan error, writers)
	for i := range writers {
		go func() {
			res, err := repo.SaveProblemCanvas(ctx, problemCanvasOwnerID, "pc-two-sum", []byte{byte(i + 1)}, false,
				Base{Checked: true, UpdatedAt: &base}, 10)
			errs <- err
			results <- res.Status
		}()
	}
	saved, stale := 0, 0
	for range writers {
		if err := <-errs; err != nil {
			t.Fatal(err)
		}
		switch <-results {
		case Saved:
			saved++
		case SaveStale:
			stale++
		}
	}
	if saved != 1 || stale != writers-1 {
		t.Fatalf("saved=%d stale=%d; want exactly one winner", saved, stale)
	}
}

// doc is bytea: the NUL and non-UTF-8 bytes a Yjs update carries, which jsonb
// and text refuse, round-trip unchanged.
func TestBinaryDocumentRoundTripsAgainstPostgres(t *testing.T) {
	ctx, repo := openProblemCanvasTestDB(t)
	doc := []byte{0x00, 0x01, 0xff, 0xfe, 0x00, 0xed, 0xa0, 0x80}
	save(t, ctx, repo, "pc-two-sum", doc, false, 3)
	got, err := repo.GetProblemCanvas(ctx, problemCanvasOwnerID, "pc-two-sum")
	if err != nil || got == nil || !bytes.Equal(got.Doc, doc) {
		t.Fatalf("stored canvas = %+v, %v; want doc %v", got, err, doc)
	}
}

func TestStudyCanvasVersionCapsAndOwnershipAgainstPostgres(t *testing.T) {
	ctx, repo := openProblemCanvasTestDB(t)
	// A single account version is idempotent even across simultaneous requests.
	save(t, ctx, repo, problemCanvasItems[0], []byte{1}, false, 10)
	var racers sync.WaitGroup
	errors := make(chan error, 8)
	for range 8 {
		racers.Add(1)
		go func() {
			defer racers.Done()
			_, err := repo.captureVersion(ctx, problemCanvasOwnerID, problemCanvasItems[0])
			errors <- err
		}()
	}
	racers.Wait()
	close(errors)
	for err := range errors {
		if err != nil {
			t.Fatal(err)
		}
	}
	versions, err := repo.listVersions(ctx, problemCanvasOwnerID, problemCanvasItems[0])
	if err != nil || len(versions) != 1 {
		t.Fatalf("concurrent capture: %d versions, %v", len(versions), err)
	}
	var captured *versionSummary
	for range 11 {
		for _, item := range problemCanvasItems {
			doc := bytes.Repeat([]byte{1}, maxVersionBytes)
			saved := save(t, ctx, repo, item, doc, false, 10)
			var err error
			captured, err = repo.captureVersion(ctx, problemCanvasOwnerID, item)
			if err != nil || captured == nil || !captured.CanvasUpdatedAt.Equal(saved.UpdatedAt) {
				t.Fatalf("capture must match current account version: %v, %v", captured, err)
			}
		}
	}
	var count, total int
	if err := repo.db.Pool().QueryRow(ctx, `select count(*),sum(octet_length(doc))
from public.problem_canvas_versions where profile_id=$1`, problemCanvasOwnerID).Scan(&count, &total); err != nil {
		t.Fatal(err)
	}
	if count != maxHistoryBytes/maxVersionBytes || count > maxOwnerVersions || total > maxHistoryBytes {
		t.Fatalf("retained %d versions totaling %d bytes", count, total)
	}
	for _, item := range problemCanvasItems {
		entry, err := repo.listVersions(ctx, problemCanvasOwnerID, item)
		if err != nil || len(entry) > maxItemVersions {
			t.Fatalf("%s retained %d: %v", item, len(entry), err)
		}
	}
	const other = "30000000-0000-4000-8000-000000000322"
	item := problemCanvasItems[len(problemCanvasItems)-1]
	when := captured.CanvasUpdatedAt
	if version, err := repo.getVersion(ctx, other, item, when); err != nil || version != nil {
		t.Fatalf("other owner read: %v, %v", version, err)
	}
	if deleted, err := repo.deleteVersion(ctx, other, item, when); err != nil || deleted {
		t.Fatalf("other owner delete: %v, %v", deleted, err)
	}
	replayed, err := repo.captureVersion(ctx, problemCanvasOwnerID, item)
	if err != nil || replayed == nil || !captured.CapturedAt.Equal(replayed.CapturedAt) {
		t.Fatalf("duplicate capture changed the stored checkpoint: %v, %v", replayed, err)
	}
	if version, err := repo.getVersion(ctx, problemCanvasOwnerID, item, when); err != nil || version == nil || len(version.Doc) != maxVersionBytes {
		t.Fatalf("owner version unavailable: %v", err)
	}
	for range 10 {
		for _, small := range problemCanvasItems {
			save(t, ctx, repo, small, []byte{2}, false, 10)
			if version, err := repo.captureVersion(ctx, problemCanvasOwnerID, small); err != nil || version == nil {
				t.Fatalf("small checkpoint %s: %v, %v", small, version, err)
			}
		}
	}
	if err := repo.db.Pool().QueryRow(ctx, `select count(*) from public.problem_canvas_versions where profile_id=$1`, problemCanvasOwnerID).Scan(&count); err != nil || count != maxOwnerVersions {
		t.Fatalf("small checkpoint account count = %d, %v", count, err)
	}
	save(t, ctx, repo, item, make([]byte, maxVersionBytes+1), false, 10)
	if _, err := repo.captureVersion(ctx, problemCanvasOwnerID, item); err != errVersionTooLarge {
		t.Fatalf("oversize capture: %v", err)
	}
}

// newOwnedRepository checks items against the catalog, as the server does.
func newOwnedRepository(pool *pgxpool.Pool) *Repository {
	db := database.NewDB(pool)
	return NewRepository(db, WithItemCatalog(content.NewRepository(db)))
}
