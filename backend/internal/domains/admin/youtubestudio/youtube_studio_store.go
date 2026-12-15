package youtubestudio

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// studioQuerier is what the studio's loaders and writers need from either the
// pool or an open transaction, so a read-modify-write can run its read and its
// write on one connection under one lock.
type studioQuerier interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// errStudioNotFound is a real absence: the handler answers 404.
var errStudioNotFound = errors.New("studio record not found")

// studioReadError marks a database read that failed. It must never be taken
// for "no such record": the studio client treats the server's answer as
// authoritative, so a failed read reported as absence (or as the disk seed)
// deleted local work or let a save rebuild a record from nothing.
type studioReadError struct{ err error }

func (e studioReadError) Error() string { return "studio read failed: " + e.err.Error() }
func (e studioReadError) Unwrap() error { return e.err }

// studioConflictError is a write the stored record refuses (409): a create
// over an id that already exists, or an edit made against a copy that has
// changed or been deleted since the client loaded it.
type studioConflictError struct{ msg string }

func (e studioConflictError) Error() string { return e.msg }

// studioInputError is a save whose payload names something the record does
// not have, such as an active version that was never saved (400).
type studioInputError struct{ msg string }

func (e studioInputError) Error() string { return e.msg }

// parseStudioExpectedUpdatedAt reads the optional expectedUpdatedAt an edit
// carries: the updatedAt of the copy the client edited, exactly as the server
// last returned it. Empty means the client asserts nothing.
func parseStudioExpectedUpdatedAt(raw string) (*time.Time, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, nil
	}
	at, err := time.Parse(time.RFC3339Nano, raw)
	if err != nil {
		return nil, errors.New("expectedUpdatedAt must be an RFC 3339 time")
	}
	return &at, nil
}

// checkStudioPrecondition refuses an edit whose expectedUpdatedAt no longer
// matches the stored record, so a stale tab cannot write its old copy over a
// newer save (or bring back a record deleted since it loaded). Times compare at
// millisecond precision: the database keeps microseconds and a browser Date
// keeps milliseconds, so a value that made the round trip still matches.
func checkStudioPrecondition(noun string, expected *time.Time, exists bool, current time.Time) error {
	if expected == nil {
		return nil
	}
	if !exists {
		return studioConflictError{"this " + noun + " was deleted after it was loaded; reload the studio"}
	}
	if !expected.UTC().Truncate(time.Millisecond).Equal(current.UTC().Truncate(time.Millisecond)) {
		return studioConflictError{"this " + noun + " changed after it was loaded; reload it and try again"}
	}
	return nil
}

func checkScriptPrecondition(expected *time.Time, existing *YouTubeScriptRecord) error {
	if existing == nil {
		return checkStudioPrecondition("script", expected, false, time.Time{})
	}
	return checkStudioPrecondition("script", expected, true, existing.UpdatedAt)
}

func checkArticlePrecondition(expected *time.Time, existing *StudioArticleRecord) error {
	if existing == nil {
		return checkStudioPrecondition("article", expected, false, time.Time{})
	}
	return checkStudioPrecondition("article", expected, true, existing.UpdatedAt)
}

// studioMemWriteMu serializes read-modify-write on the in-memory store, the
// stand-in for the row lock below when no database is configured.
var studioMemWriteMu sync.Mutex

// withStudioLock runs fn as one unit for one studio record. With a database it
// opens a transaction and takes a transaction-scoped advisory lock on key, so
// two saves of the same script or article run one after the other: the second
// reads what the first wrote instead of both reading the same old copy and the
// later write dropping the earlier one's fields. The advisory lock (rather than
// SELECT ... FOR UPDATE) also covers a record that does not exist yet. fn gets
// the transaction; without a database it gets nil and runs under a mutex.
func (h *Handler) withStudioLock(ctx context.Context, key string, fn func(q studioQuerier) error) error {
	if !h.dbAvailable() {
		studioMemWriteMu.Lock()
		defer studioMemWriteMu.Unlock()
		return fn(nil)
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return studioReadError{err}
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended($1, 0))`, "youtube-studio:"+key); err != nil {
		return studioReadError{err}
	}
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// studioPool is the querier for a call that is not inside withStudioLock.
func (h *Handler) studioPool() studioQuerier {
	if !h.dbAvailable() {
		return nil
	}
	return h.db.Pool()
}

// writeStudioRecordError answers a failed studio read-modify-write: 404 for a
// record that is really absent, 409 for a write the stored record refuses, 400
// for a payload it cannot apply, 503 for a read or a write that did not land.
func writeStudioRecordError(w http.ResponseWriter, noun string, err error) {
	var readErr studioReadError
	var conflict studioConflictError
	var input studioInputError
	switch {
	case errors.Is(err, errStudioNotFound):
		httputil.WriteErr(w, http.StatusNotFound, noun+" not found")
	case errors.As(err, &conflict):
		httputil.WriteErr(w, http.StatusConflict, conflict.msg)
	case errors.As(err, &input):
		httputil.WriteErr(w, http.StatusBadRequest, input.msg)
	case errors.As(err, &readErr):
		writeStudioReadError(w, noun, err)
	default:
		writeStudioSaveError(w, noun, err)
	}
}

func writeStudioReadError(w http.ResponseWriter, noun string, err error) {
	slog.Error("admin: youtube studio read failed", "record", noun, "error", err)
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteErr(w, http.StatusServiceUnavailable, "could not load the "+noun+"; try again")
}

// collectStudioRows scans every row and reports the first failure. The old
// loaders skipped a failed child query, so a script came back with no
// versions or tags and the next save wrote that empty set over the real one.
func collectStudioRows(rows pgx.Rows, err error, scan func(pgx.Rows) error) error {
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		if err := scan(rows); err != nil {
			return err
		}
	}
	return rows.Err()
}

// --- Article tombstones (migration 345) ---

// loadArticleTombstones is every deleted slug the seed must not bring back.
func (h *Handler) loadArticleTombstones(ctx context.Context) (map[string]bool, error) {
	out := map[string]bool{}
	if !h.dbAvailable() {
		globalYouTubeMemStore.mu.RLock()
		defer globalYouTubeMemStore.mu.RUnlock()
		for slug := range globalYouTubeMemStore.articleTombstones {
			out[slug] = true
		}
		return out, nil
	}
	rows, err := h.db.Pool().Query(ctx, `SELECT slug FROM crm_ops.document_tombstones WHERE tenant_id = kernel.system_tenant_id()`)
	err = collectStudioRows(rows, err, func(rows pgx.Rows) error {
		var slug string
		if err := rows.Scan(&slug); err != nil {
			return err
		}
		out[slug] = true
		return nil
	})
	return out, err
}

// tombstoneArticle records that slug was deleted on purpose.
func tombstoneArticle(ctx context.Context, q studioQuerier, slug string, at time.Time) error {
	if q == nil {
		globalYouTubeMemStore.mu.Lock()
		defer globalYouTubeMemStore.mu.Unlock()
		if globalYouTubeMemStore.articleTombstones == nil {
			globalYouTubeMemStore.articleTombstones = make(map[string]time.Time)
		}
		globalYouTubeMemStore.articleTombstones[slug] = at
		return nil
	}
	_, err := q.Exec(ctx, `
		INSERT INTO crm_ops.document_tombstones (tenant_id, slug, deleted_at) VALUES (kernel.system_tenant_id(), $1, $2)
		ON CONFLICT (tenant_id, slug) DO UPDATE SET deleted_at = EXCLUDED.deleted_at
	`, slug, at)
	return err
}

// clearArticleTombstone lifts the tombstone when an operator saves the slug
// again on purpose.
func clearArticleTombstone(ctx context.Context, q studioQuerier, slug string) error {
	if q == nil {
		globalYouTubeMemStore.mu.Lock()
		defer globalYouTubeMemStore.mu.Unlock()
		delete(globalYouTubeMemStore.articleTombstones, slug)
		return nil
	}
	_, err := q.Exec(ctx, `DELETE FROM crm_ops.document_tombstones WHERE tenant_id = kernel.system_tenant_id() AND slug = $1`, slug)
	return err
}

// --- Script tombstones (migration 348) ---

// loadScriptTombstones is every deleted script id the seed, the editorial
// reconcile and the bulk sync must not bring back.
func (h *Handler) loadScriptTombstones(ctx context.Context) (map[string]bool, error) {
	out := map[string]bool{}
	if !h.dbAvailable() {
		globalYouTubeMemStore.mu.RLock()
		defer globalYouTubeMemStore.mu.RUnlock()
		for id := range globalYouTubeMemStore.scriptTombstones {
			out[id] = true
		}
		return out, nil
	}
	rows, err := h.db.Pool().Query(ctx, `SELECT id FROM public.studio_script_tombstones`)
	err = collectStudioRows(rows, err, func(rows pgx.Rows) error {
		var id string
		if err := rows.Scan(&id); err != nil {
			return err
		}
		out[id] = true
		return nil
	})
	return out, err
}

// tombstoneScript records that id was deleted on purpose.
func tombstoneScript(ctx context.Context, q studioQuerier, id string, at time.Time) error {
	if q == nil {
		globalYouTubeMemStore.mu.Lock()
		defer globalYouTubeMemStore.mu.Unlock()
		if globalYouTubeMemStore.scriptTombstones == nil {
			globalYouTubeMemStore.scriptTombstones = make(map[string]time.Time)
		}
		globalYouTubeMemStore.scriptTombstones[id] = at
		return nil
	}
	_, err := q.Exec(ctx, `
		INSERT INTO public.studio_script_tombstones (id, deleted_at) VALUES ($1, $2)
		ON CONFLICT (id) DO UPDATE SET deleted_at = EXCLUDED.deleted_at
	`, id, at)
	return err
}

// clearScriptTombstone lifts the tombstone when an operator creates or saves
// the id again on purpose.
func clearScriptTombstone(ctx context.Context, q studioQuerier, id string) error {
	if q == nil {
		globalYouTubeMemStore.mu.Lock()
		defer globalYouTubeMemStore.mu.Unlock()
		delete(globalYouTubeMemStore.scriptTombstones, id)
		return nil
	}
	_, err := q.Exec(ctx, `DELETE FROM public.studio_script_tombstones WHERE id = $1`, id)
	return err
}

// --- Bundled (static) articles ---

// studioBundledArticleSlugs are the articles the Learn app ships in its own
// bundle (content/articles via the importer, plus the studio companion
// articles). Their slugs are already public, so a studio row for one is a
// status overlay: an operator may set its status before any row exists, and
// an anonymous reader must learn a hidden one's status to hide it.
// TestStudioBundledArticleSlugsMatchTheLearnCatalog keeps this list equal to
// the Learn catalog; add a slug here when an article is imported.
var studioBundledArticleSlugs = map[string]bool{
	// content/articles/spatial-mind
	"why-you-remember-the-road":      true,
	"how-a-memory-is-made":           true,
	"recognition-is-not-recall":      true,
	"your-mind-is-a-map":             true,
	"the-map-is-not-only-for-places": true,
	"engineering-memory-scenes":      true,
	// content/articles/build-the-palace
	"choose-your-first-palace":      true,
	"the-encoding-grammar":          true,
	"walking-the-route-again":       true,
	"learning-by-moving":            true,
	"palaces-for-abstract-material": true,
	// content/articles/machines-that-learned
	"the-neuron-that-was-not-alive": true,
	"the-perceptron-and-the-line":   true,
	"two-winters":                   true,
	"who-is-to-blame":               true,
	"why-2012":                      true,
	"attention-is-a-memory-machine": true,
	// content/articles/ml-mathematics
	"anomaly-detection-mathematics": true,
	// src/surfaces/learning/article-studio/companionArticles.ts
	"two-sum-complement-lens":    true,
	"two-sum-sorted-pincer":      true,
	"three-sum-sort-pin-squeeze": true,
	"bfs-wavefront-invariant":    true,
}

func isStudioBundledArticle(slug string) bool { return studioBundledArticleSlugs[slug] }

// IsStudioBundledArticle is isStudioBundledArticle for other packages: Orbit
// takes comments on a bundled article that has no studio row.
func IsStudioBundledArticle(slug string) bool { return isStudioBundledArticle(slug) }

// studioStatusIsPublic reports whether an anonymous reader may learn an
// article's status from /api/articles/published. A published article, a
// bundled one (its slug ships in the app), and one that was ever published
// (its slug was public, and a reader may hold a cached copy that must now be
// hidden) qualify. A draft that never went live does not: listing it leaked
// unreleased slugs.
func studioStatusIsPublic(a *StudioArticleRecord) bool {
	return a.Status == "published" || a.PublishedAt != nil || isStudioBundledArticle(a.Slug)
}
