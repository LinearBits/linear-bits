package content

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// errContentStale refuses an update whose expectedUpdatedAt names an older copy
// than the stored row: another editor saved it after this client loaded it.
var errContentStale = errors.New("content changed after it was loaded")

// errContentIDTaken refuses a create whose id already exists.
var errContentIDTaken = errors.New("content id already exists")

// errContentHasLiveChildren refuses a course/topic hard delete while anything
// under it is still live. The delete cascades every topic, item, revision and
// learner progress row beneath it, and the audit row keeps only the parent.
var errContentHasLiveChildren = errors.New("content still has live children")

// beginCreateTx opens a create's transaction at repeatable read. The upsert
// queries a create reuses would otherwise update a row another editor created
// with the same id a moment earlier: at this level ensureContentIDFree sees
// every row committed before the transaction's snapshot, and an upsert that
// meets one committed after it fails with a serialization error instead.
func (r *Repository) beginCreateTx(ctx context.Context) (pgx.Tx, error) {
	return r.db.Pool().BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead})
}

// ensureContentIDFree runs inside beginCreateTx's transaction. table comes from
// a fixed set of call sites, never from the request.
func ensureContentIDFree(ctx context.Context, tx pgx.Tx, table, id string) error {
	var exists bool
	if err := tx.QueryRow(ctx, `select exists(select 1 from public.`+table+` where id = $1)`, id).Scan(&exists); err != nil {
		return err
	}
	if exists {
		return errContentIDTaken
	}
	return nil
}

// checkContentRevision locks the row an update is about to write and refuses
// the write when expected is not the stored updated_at. A nil expectation (a
// client that predates the field) is let through; a missing row is left to the
// update itself to report as not found.
func checkContentRevision(ctx context.Context, tx pgx.Tx, table, id string, expected *time.Time) error {
	if expected == nil {
		return nil
	}
	var current time.Time
	err := tx.QueryRow(ctx, `select updated_at from public.`+table+` where id = $1 for update`, id).Scan(&current)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if !sameContentRevision(*expected, current) {
		return errContentStale
	}
	return nil
}

// sameContentRevision compares at millisecond precision, as the studio
// precondition does: the database keeps microseconds and a browser Date keeps
// milliseconds, so a token that made the round trip still matches.
func sameContentRevision(a, b time.Time) bool {
	return a.UTC().Truncate(time.Millisecond).Equal(b.UTC().Truncate(time.Millisecond))
}

// contentUpdatedAt reads one row's revision token. Admin reads take it before
// the row's fields, so a write landing in between pairs new fields with the old
// token: the next save is refused rather than let through.
func contentUpdatedAt(ctx context.Context, q postgres.DBTX, table, id string) (*time.Time, error) {
	var at time.Time
	err := q.QueryRow(ctx, `select updated_at from public.`+table+` where id = $1`, id).Scan(&at)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &at, nil
}

// contentUpdatedAtByID is contentUpdatedAt for every row of table.
func contentUpdatedAtByID(ctx context.Context, q postgres.DBTX, table string) (map[string]time.Time, error) {
	rows, err := q.Query(ctx, `select id, updated_at from public.`+table)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]time.Time{}
	for rows.Next() {
		var id string
		var at time.Time
		if err := rows.Scan(&id, &at); err != nil {
			return nil, err
		}
		out[id] = at
	}
	return out, rows.Err()
}

func stampFor(stamps map[string]time.Time, id string) *time.Time {
	if at, ok := stamps[id]; ok {
		return &at
	}
	return nil
}

// refuseLiveChildren runs in the hard delete's transaction, after the parent
// row is locked, so a child insert (which key-share locks the parent) cannot
// slip in behind the check.
func refuseLiveChildren(ctx context.Context, tx pgx.Tx, resource, id string) error {
	var query string
	switch resource {
	case "courses":
		query = `select exists(select 1 from public.topics where course_id = $1 and archived_at is null)
			or exists(select 1 from public.items where course_id = $1 and archived_at is null)`
	case "topics":
		query = `select exists(select 1 from public.items where topic_id = $1 and archived_at is null)`
	case "items":
		return refuseItemWithLearnerRows(ctx, tx, id)
	default:
		return nil
	}
	var live bool
	if err := tx.QueryRow(ctx, query, id).Scan(&live); err != nil {
		return err
	}
	if live {
		return errContentHasLiveChildren
	}
	return nil
}

// writeCreateConflict answers a create the store refused because its id is
// taken, or because a concurrent write reached the same rows during the
// create's repeatable-read transaction. It returns false for any other error.
func writeCreateConflict(w http.ResponseWriter, err error) bool {
	var pgErr *pgconn.PgError
	switch {
	case errors.Is(err, errContentIDTaken):
		httputil.WriteErr(w, http.StatusConflict, "an item with this id already exists")
	case errors.As(err, &pgErr) && pgErr.Code == "40001":
		httputil.WriteErr(w, http.StatusConflict, "a concurrent edit conflicted with this create; reload and try again")
	default:
		return false
	}
	return true
}

type contentStaleResponse struct {
	Error   string `json:"error"`
	Current any    `json:"current"`
}

// writeContentStale answers an update refused by its expectedUpdatedAt with
// 409 and the stored copy, so the editor can offer reload or keep-mine.
func writeContentStale(w http.ResponseWriter, noun string, current any) {
	httputil.WriteJSON(w, http.StatusConflict, contentStaleResponse{
		Error:   "this " + noun + " changed after it was loaded; reload it or keep your version",
		Current: current,
	})
}

// logUnversionedContentWrite records an update from a client that sent no
// expectedUpdatedAt. It is accepted so older consoles keep saving, but it is
// the write that can still overwrite a concurrent save.
func logUnversionedContentWrite(resource, id string) {
	slog.Warn("content: update without expectedUpdatedAt", "resource", resource, "id", id)
}
