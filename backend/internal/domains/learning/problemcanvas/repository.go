package problemcanvas

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/learning/problemcanvas/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Summary is a study canvas without its document.
type Summary struct {
	ItemID string
	// UpdatedAt is the canvas's version: Postgres keeps microseconds, and a
	// writer echoes it back exactly as Base.UpdatedAt.
	UpdatedAt time.Time
	// ResetAt is nil until the learner first resets the canvas.
	ResetAt *time.Time
}

// Canvas is a study canvas with its opaque Yjs document.
type Canvas struct {
	Summary
	Doc []byte
}

// Base is the server copy a write builds on.
type Base struct {
	// Checked is false for an unconditional write.
	Checked bool
	// UpdatedAt is the copy the writer last saw. Nil (with Checked) means it has
	// never seen one, so the write may only create the canvas.
	UpdatedAt *time.Time
}

// SaveStatus says whether a save was written and, if not, why.
type SaveStatus int

const (
	Saved SaveStatus = iota
	// SaveStale: the canvas is not the writer's base; see
	// SaveResult.CurrentUpdatedAt.
	SaveStale
	// SaveOverCap: creating the canvas would take the learner past the cap.
	SaveOverCap
	// SaveUnknownItem: the item is not in the catalog.
	SaveUnknownItem
)

type SaveResult struct {
	Status SaveStatus
	// Summary is the saved copy when Status is Saved.
	Summary Summary
	// CurrentUpdatedAt is the server copy's version when Status is SaveStale.
	CurrentUpdatedAt time.Time
}

// ItemCatalog reports whether an item id exists in the learning content catalog.
type ItemCatalog interface {
	CatalogItemExists(ctx context.Context, itemID string) (bool, error)
}

// RepositoryOption configures optional domain ports on a Repository.
type RepositoryOption func(*Repository)

// WithItemCatalog wires content catalog existence checks into problemcanvas.
func WithItemCatalog(catalog ItemCatalog) RepositoryOption {
	return func(r *Repository) {
		r.catalog = catalog
	}
}

// WithVersionStorage wires shared object storage for cold canvas version snapshots.
func WithVersionStorage(store VersionStorage) RepositoryOption {
	return func(r *Repository) {
		r.versions = store
	}
}

type Repository struct {
	db       *database.DB
	q        *sqlcgen.Queries
	catalog  ItemCatalog
	versions VersionStorage
}

func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{db: db, q: sqlcgen.New(db.Pool())}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

func (r *Repository) ListProblemCanvases(ctx context.Context, profileID string, limit int) ([]Summary, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.q.ListProblemCanvases(ctx, sqlcgen.ListProblemCanvasesParams{ProfileID: uid, MaxRows: int32(limit)})
	if err != nil {
		return nil, err
	}
	out := make([]Summary, len(rows))
	for i, row := range rows {
		out[i] = summaryFrom(row.ItemID, row.UpdatedAt, row.ResetAt)
	}
	return out, nil
}

// GetProblemCanvas returns nil when the learner has no canvas for the item.
func (r *Repository) GetProblemCanvas(ctx context.Context, profileID, itemID string) (*Canvas, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	row, err := r.q.GetProblemCanvas(ctx, sqlcgen.GetProblemCanvasParams{ProfileID: uid, ItemID: itemID})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &Canvas{Summary: summaryFrom(row.ItemID, row.UpdatedAt, row.ResetAt), Doc: row.Doc}, nil
}

// SaveProblemCanvas writes the document in one statement that checks the
// catalog, the cap and base together. Only when it writes nothing does a second
// read say why.
func (r *Repository) SaveProblemCanvas(ctx context.Context, profileID, itemID string, doc []byte, reset bool, base Base, maxCanvases int) (SaveResult, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return SaveResult{}, err
	}
	if r.catalog != nil {
		known, err := r.catalog.CatalogItemExists(ctx, itemID)
		if err != nil {
			return SaveResult{}, err
		}
		if !known {
			return SaveResult{Status: SaveUnknownItem}, nil
		}
	}
	params := sqlcgen.UpsertProblemCanvasParams{
		ProfileID:   uid,
		ItemID:      itemID,
		Doc:         doc,
		Reset:       reset,
		MaxCanvases: int64(maxCanvases),
		CheckBase:   base.Checked,
	}
	if base.Checked && base.UpdatedAt != nil {
		params.BaseUpdatedAt = pgtype.Timestamptz{Time: *base.UpdatedAt, Valid: true}
	}
	row, err := r.upsertSerialized(ctx, uid, params)
	if err == nil {
		return SaveResult{Status: Saved, Summary: summaryFrom(itemID, row.UpdatedAt, row.ResetAt)}, nil
	}
	if !database.IsNoRows(err) {
		return SaveResult{}, err
	}
	currentUpdatedAt, err := r.q.ProblemCanvasUpdatedAt(ctx, sqlcgen.ProblemCanvasUpdatedAtParams{ItemID: itemID, ProfileID: uid})
	if database.IsNoRows(err) {
		return SaveResult{Status: SaveOverCap}, nil
	}
	if err != nil {
		return SaveResult{}, err
	}
	if currentUpdatedAt.Valid {
		// Rows are never deleted, so a canvas that exists now existed when the
		// conditional update refused it.
		return SaveResult{Status: SaveStale, CurrentUpdatedAt: currentUpdatedAt.Time.UTC()}, nil
	}
	return SaveResult{Status: SaveOverCap}, nil
}

func (r *Repository) upsertSerialized(ctx context.Context, uid pgtype.UUID, params sqlcgen.UpsertProblemCanvasParams) (sqlcgen.UpsertProblemCanvasRow, error) {
	if pool := r.db.Pool(); pool != nil {
		tx, err := pool.Begin(ctx)
		if err != nil {
			return sqlcgen.UpsertProblemCanvasRow{}, err
		}
		defer tx.Rollback(ctx) //nolint:errcheck
		if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('problem-canvas:' || $1::uuid::text, 0))`, uid); err != nil {
			return sqlcgen.UpsertProblemCanvasRow{}, err
		}
		row, err := r.q.WithTx(tx).UpsertProblemCanvas(ctx, params)
		if err != nil {
			return sqlcgen.UpsertProblemCanvasRow{}, err
		}
		if err := tx.Commit(ctx); err != nil {
			return sqlcgen.UpsertProblemCanvasRow{}, err
		}
		return row, nil
	}
	return r.q.UpsertProblemCanvas(ctx, params)
}

func summaryFrom(itemID string, updatedAt, resetAt pgtype.Timestamptz) Summary {
	s := Summary{ItemID: itemID, UpdatedAt: database.PgTimestamptzTime(updatedAt).UTC()}
	if resetAt.Valid {
		t := resetAt.Time.UTC()
		s.ResetAt = &t
	}
	return s
}
