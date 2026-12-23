package canvas

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

type Canvas struct {
	ID             string          `json:"id"`
	OwnerProfileID *string         `json:"ownerProfileId"`
	RoomCode       *string         `json:"roomCode"`
	Title          string          `json:"title"`
	Doc            json.RawMessage `json:"doc"`
	UpdatedAt      time.Time       `json:"updatedAt"`
}

// CanvasCursor is the last row of the previous page; the next page starts just
// below it in (updated_at, id) order.
type CanvasCursor struct {
	UpdatedAt time.Time
	ID        string
}

// CanvasSummary is one row returned by BoardStore.ListCanvases.
type CanvasSummary struct {
	ID         string
	Title      string
	RoomCode   string
	UpdatedAt  string
	ArchivedAt *string
}

// BoardStore is the single-owner collab port for crm_ops.collab_boards and
// public.yjs_documents canvas operations.
type BoardStore interface {
	CreateCanvasWithLimit(ctx context.Context, ownerID, title string, doc json.RawMessage, roomCode *string, maxCanvases int) (string, time.Time, error)
	GetCanvas(ctx context.Context, id string) (*Canvas, error)
	UpdateCanvas(ctx context.Context, id, ownerID string, doc json.RawMessage, title, roomCode *string, expectedUpdatedAt *time.Time) (time.Time, bool, error)
	ListCanvases(ctx context.Context, ownerID string, before *CanvasCursor, limit int) ([]CanvasSummary, error)
	DeleteCanvasAndPurgedDoc(ctx context.Context, id, ownerID string) (bool, string, error)
	UpdateCanvasArchived(ctx context.Context, id, ownerID string, archived bool) (*time.Time, bool, error)
}

var errBoardStoreUnavailable = errors.New("canvas: board store is not configured")

// RepositoryOption configures optional dependencies on a canvas Repository.
type RepositoryOption func(*Repository)

// WithBoardStore wires the collab-owned BoardStore port into Repository.
func WithBoardStore(store BoardStore) RepositoryOption {
	return func(r *Repository) { r.boards = store }
}

type Repository struct {
	boards BoardStore
}

func NewRepository(_ *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

// canvasListPage is one page of an owner's saved canvases, newest first.
const canvasListPage = 100

// CreateCanvas returns ErrCanvasLimit once the owner holds MaxCanvasesPerProfile.
func (r *Repository) CreateCanvas(ctx context.Context, ownerID, title string, doc json.RawMessage, roomCode *string) (string, time.Time, error) {
	return r.CreateCanvasWithLimit(ctx, ownerID, title, doc, roomCode, MaxCanvasesPerProfile)
}

// CreateCanvasWithLimit enforces maxCanvases under an owner-scoped advisory lock.
func (r *Repository) CreateCanvasWithLimit(ctx context.Context, ownerID, title string, doc json.RawMessage, roomCode *string, maxCanvases int) (string, time.Time, error) {
	if r == nil || r.boards == nil {
		return "", time.Time{}, errBoardStoreUnavailable
	}
	if maxCanvases <= 0 {
		maxCanvases = MaxCanvasesPerProfile
	}
	return r.boards.CreateCanvasWithLimit(ctx, ownerID, title, doc, roomCode, maxCanvases)
}

func (r *Repository) GetCanvas(ctx context.Context, id string) (*Canvas, error) {
	if r == nil || r.boards == nil {
		return nil, errBoardStoreUnavailable
	}
	return r.boards.GetCanvas(ctx, id)
}

func (r *Repository) UpdateCanvas(ctx context.Context, id, ownerID string, doc json.RawMessage, title, roomCode *string, expectedUpdatedAt *time.Time) (time.Time, bool, error) {
	if r == nil || r.boards == nil {
		return time.Time{}, false, errBoardStoreUnavailable
	}
	return r.boards.UpdateCanvas(ctx, id, ownerID, doc, title, roomCode, expectedUpdatedAt)
}

func (r *Repository) ListCanvases(ctx context.Context, ownerID string, before *CanvasCursor) ([]map[string]any, error) {
	if r == nil || r.boards == nil {
		return nil, errBoardStoreUnavailable
	}
	rows, err := r.boards.ListCanvases(ctx, ownerID, before, canvasListPage)
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		out = append(out, listCanvasToMap(row))
	}
	return out, nil
}

func (r *Repository) DeleteCanvas(ctx context.Context, id, ownerID string) (bool, error) {
	deleted, _, err := r.DeleteCanvasAndPurgedDoc(ctx, id, ownerID)
	return deleted, err
}

// DeleteCanvasAndPurgedDoc deletes an owner's canvas and returns whether it
// existed plus the purged Yjs document name (when its minted document was also
// deleted) so callers can evict any in-memory relay copy before it flushes back.
func (r *Repository) DeleteCanvasAndPurgedDoc(ctx context.Context, id, ownerID string) (bool, string, error) {
	if r == nil || r.boards == nil {
		return false, "", errBoardStoreUnavailable
	}
	return r.boards.DeleteCanvasAndPurgedDoc(ctx, id, ownerID)
}

func listCanvasToMap(c CanvasSummary) map[string]any {
	// camelCase to match GET /api/canvases/{id} and the rest of the pad API.
	return map[string]any{
		"id":         c.ID,
		"title":      c.Title,
		"roomCode":   c.RoomCode,
		"updatedAt":  c.UpdatedAt,
		"archivedAt": c.ArchivedAt,
	}
}

// UpdateCanvasArchived files an owner's canvas away or brings it back. It reports
// false when the canvas does not exist or belongs to someone else. Archiving
// keeps the first archived time and never touches updated_at.
func (r *Repository) UpdateCanvasArchived(ctx context.Context, id, ownerID string, archived bool) (*time.Time, bool, error) {
	if r == nil || r.boards == nil {
		return nil, false, errBoardStoreUnavailable
	}
	return r.boards.UpdateCanvasArchived(ctx, id, ownerID, archived)
}
