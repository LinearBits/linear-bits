package learning

import (
	"context"
	"errors"
	"math"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

const maxTypeAlongPush = 5000

// TypeAlongProgressDTO mirrors client type-along completion evidence.
type TypeAlongProgressDTO struct {
	ItemID       string    `json:"itemId"`
	BestProgress float64   `json:"bestProgress"`
	Required     bool      `json:"required"`
	UpdatedAt    time.Time `json:"updatedAt"`
}

// Surface prefixes used by TypeAlong for local persistence keys that are not
// catalog item ids. Keep in sync with curriculumItemIdForTypeAlong (TS).
//
// A prefix belongs here only while no catalog item id starts with it, because
// the client has already canonicalized before it syncs and the mapping must not
// destroy a real id. "pattern-" used to be listed; the Algorithm Patterns course
// now publishes 24 readings named pattern-*, so stripping it dropped their
// progress (19 have no same-named item) or wrote it onto an unrelated problem
// (binary-search, dijkstra, topological-sort, trie, union-find). The pattern
// panel passes its curriculum id explicitly, so nothing needs the mapping.
// TestTypeAlongSurfacePrefixesDoNotShadowCatalogIDs keeps this honest.
var typeAlongSurfacePrefixes = []string{
	"aside-",
	"copy-",
	"mobile-read-",
	"overview-",
	"ref-",
}

// canonicalizeTypeAlongItemID maps client persistence keys onto catalog item ids,
// resolving a retired twin (itemalias) to its canonical item. The API only
// stores real published item ids.
func canonicalizeTypeAlongItemID(itemID string) string {
	id := strings.TrimSpace(itemID)
	if id == "" {
		return ""
	}
	for _, prefix := range typeAlongSurfacePrefixes {
		if rest, ok := strings.CutPrefix(id, prefix); ok {
			return canonicalItemID(rest)
		}
	}
	// Numbered lesson snippet keys: lesson-<itemId>-<n>
	if strings.HasPrefix(id, "lesson-") {
		if i := strings.LastIndex(id, "-"); i > len("lesson-") {
			suffix := id[i+1:]
			allDigits := len(suffix) > 0
			for _, r := range suffix {
				if r < '0' || r > '9' {
					allDigits = false
					break
				}
			}
			if allDigits {
				return canonicalItemID(id[len("lesson-"):i])
			}
		}
	}
	return canonicalItemID(id)
}

func clampTypeAlongProgress(n float64) float64 {
	if math.IsNaN(n) || math.IsInf(n, 0) {
		return 0
	}
	if n < 0 {
		return 0
	}
	if n > 1 {
		return 1
	}
	return n
}

// maxTypeAlongProgressJump is the largest bestProgress increase a sync may latch
// per item. Type-along is cosmetic UX (not reward evidence); still soft-latch so
// a mirror push cannot claim full completion in one request.
const maxTypeAlongProgressJump = 0.25

func typeAlongProgressIndex(items []TypeAlongProgressDTO) map[string]float64 {
	out := make(map[string]float64, len(items))
	for _, item := range items {
		if item.ItemID == "" {
			continue
		}
		out[item.ItemID] = clampTypeAlongProgress(item.BestProgress)
	}
	return out
}

func softLatchTypeAlongProgress(
	items []TypeAlongProgressDTO, stored map[string]float64,
) []TypeAlongProgressDTO {
	for i := range items {
		max := clampTypeAlongProgress(stored[items[i].ItemID] + maxTypeAlongProgressJump)
		if items[i].BestProgress > max {
			items[i].BestProgress = max
		}
	}
	return items
}

func (r *Repository) ListTypeAlongProgress(ctx context.Context, ownerID string, limit int) ([]TypeAlongProgressDTO, error) {
	if r.catalog == nil {
		return nil, errors.New("learning catalog port not configured")
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	lim := boundedRepositoryLimit(limit, maxTypeAlongPush)
	rows, err := r.db.Pool().Query(ctx, `
			select tp.item_id, tp.best_progress, tp.updated_at
			from public.typealong_progress tp
			where tp.profile_id = $1
			order by tp.updated_at desc`, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	type rawRow struct {
		itemID  string
		best    float64
		updated time.Time
	}
	var raw []rawRow
	ids := make([]string, 0)
	for rows.Next() {
		var rr rawRow
		if err := rows.Scan(&rr.itemID, &rr.best, &rr.updated); err != nil {
			return nil, err
		}
		raw = append(raw, rr)
		ids = append(ids, rr.itemID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	reqs, err := r.catalog.TypeAlongItemRequirements(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make([]TypeAlongProgressDTO, 0, min(len(raw), int(lim)))
	for _, rr := range raw {
		req, live := reqs[rr.itemID]
		if !live {
			continue
		}
		out = append(out, TypeAlongProgressDTO{
			ItemID:       rr.itemID,
			BestProgress: clampTypeAlongProgress(rr.best),
			Required:     req,
			UpdatedAt:    rr.updated.UTC(),
		})
		if len(out) >= int(lim) {
			break
		}
	}
	return out, nil
}

const typeAlongUpsertSQL = `
insert into public.typealong_progress
  (profile_id, item_id, best_progress, required, updated_at)
values ($1, $2, $3, $4, now())
on conflict (profile_id, item_id) do update set
  best_progress = greatest(public.typealong_progress.best_progress, excluded.best_progress),
  required = excluded.required,
  updated_at = now()
returning item_id, best_progress, required, updated_at`

// readTypeAlongUpsertBatch drains the queued upsert statements and closes the
// batch reader before returning. pgx keeps the connection locked until
// BatchResults.Close returns, so the reader has to be closed *before* the caller
// commits — a `defer br.Close()` in the caller runs after Commit, and Commit
// then fails with "conn busy", turning every PUT /api/typealong-progress into a
// 500 the client retries forever.
func readTypeAlongUpsertBatch(
	br pgx.BatchResults, queued int,
) (rows []TypeAlongProgressDTO, err error) {
	defer func() {
		if closeErr := br.Close(); err == nil {
			err = closeErr
		}
	}()
	rows = make([]TypeAlongProgressDTO, 0, queued)
	for i := 0; i < queued; i++ {
		var (
			outID      string
			outBest    float64
			outReq     bool
			outUpdated time.Time
		)
		if scanErr := br.QueryRow().Scan(&outID, &outBest, &outReq, &outUpdated); scanErr != nil {
			if errors.Is(scanErr, pgx.ErrNoRows) {
				// Skip unknown / unpublished ids rather than failing the whole
				// sync — local aside-* keys and retired catalog rows must not
				// brick the meter.
				continue
			}
			return nil, scanErr
		}
		rows = append(rows, TypeAlongProgressDTO{
			ItemID:       outID,
			BestProgress: clampTypeAlongProgress(outBest),
			Required:     outReq,
			UpdatedAt:    outUpdated.UTC(),
		})
	}
	return rows, nil
}

func (r *Repository) UpsertTypeAlongProgress(
	ctx context.Context, ownerID string, items []TypeAlongProgressDTO,
) ([]TypeAlongProgressDTO, error) {
	if r.catalog == nil {
		return nil, errors.New("learning catalog port not configured")
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	itemIDs := make([]string, 0, len(items))
	for _, item := range items {
		if id := canonicalizeTypeAlongItemID(item.ItemID); id != "" {
			itemIDs = append(itemIDs, id)
		}
	}
	reqs, err := r.catalog.TypeAlongItemRequirements(ctx, itemIDs)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	batch := &pgx.Batch{}
	queued := 0
	for _, item := range items {
		itemID := canonicalizeTypeAlongItemID(item.ItemID)
		if itemID == "" {
			continue
		}
		req, live := reqs[itemID]
		if !live {
			continue
		}
		best := clampTypeAlongProgress(item.BestProgress)
		batch.Queue(typeAlongUpsertSQL, uid, itemID, best, req)
		queued++
	}

	out := make([]TypeAlongProgressDTO, 0, queued)
	if queued > 0 {
		out, err = readTypeAlongUpsertBatch(tx.SendBatch(ctx, batch), queued)
		if err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

func (r *Repository) ListTypeAlongProgressByIDs(ctx context.Context, ownerID string, itemIDs []string) ([]TypeAlongProgressDTO, error) {
	if len(itemIDs) == 0 {
		return nil, nil
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	return listTypeAlongProgressByIDs(ctx, r.db.Pool(), uid, itemIDs)
}

// listTypeAlongProgressByIDs reads the stored type-along rows for itemIDs on conn.
func listTypeAlongProgressByIDs(ctx context.Context, conn database.DBTX, uid pgtype.UUID, itemIDs []string) ([]TypeAlongProgressDTO, error) {
	query := `select item_id, best_progress, required, updated_at 
	          from public.typealong_progress 
	          where profile_id = $1 and item_id = any($2)`
	rows, err := conn.Query(ctx, query, uid, itemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []TypeAlongProgressDTO
	for rows.Next() {
		var i TypeAlongProgressDTO
		if err := rows.Scan(
			&i.ItemID, &i.BestProgress, &i.Required, &i.UpdatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, i)
	}
	return out, rows.Err()
}
