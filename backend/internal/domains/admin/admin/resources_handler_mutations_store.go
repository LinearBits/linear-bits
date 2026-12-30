package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var errResourceNotFound = errors.New("not found")

type resourceMutationError struct {
	badRequest bool
	readErr    bool
	msg        string
	err        error
}

func (e *resourceMutationError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *resourceMutationError) Unwrap() error { return e.err }

type resourcePreparedInsert struct {
	query string
	args  []any
}

func (h *Handler) createResourceRow(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	def resourceDef,
	q string,
	args []any,
) (string, json.RawMessage, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return "", nil, &resourceMutationError{msg: "create failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var newID string
	if err := tx.QueryRow(ctx, q, args...).Scan(&newID); err != nil {
		return "", nil, &resourceMutationError{badRequest: true, msg: sqlUserError(err), err: err}
	}
	raw, err := getOneRawWith(ctx, tx, def, newID)
	if err != nil {
		return "", nil, &resourceMutationError{msg: "query failed", err: err}
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditCreate, Resource: def.Name, RecordID: newID,
		Summary: "Created " + def.Label + " " + newID, After: raw,
	}); err != nil {
		return "", nil, &resourceMutationError{msg: "audit failed", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return "", nil, &resourceMutationError{msg: "create failed", err: err}
	}
	return newID, raw, nil
}

func (h *Handler) updateResourceRow(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	def resourceDef,
	id, q string,
	args []any,
) (json.RawMessage, json.RawMessage, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, nil, &resourceMutationError{msg: "update failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	before, err := getOneRawWith(ctx, tx, def, id)
	if err != nil {
		return nil, nil, &resourceMutationError{readErr: true, msg: "query failed", err: err}
	}
	var updatedID string
	if err := tx.QueryRow(ctx, q, args...).Scan(&updatedID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil, errResourceNotFound
		}
		return nil, nil, &resourceMutationError{badRequest: true, msg: sqlUserError(err), err: err}
	}
	raw, err := getOneRawWith(ctx, tx, def, updatedID)
	if err != nil {
		return nil, nil, &resourceMutationError{msg: "query failed", err: err}
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditUpdate, Resource: def.Name, RecordID: id,
		Summary: "Updated " + def.Label + " " + id, Before: before, After: raw,
	}); err != nil {
		return nil, nil, &resourceMutationError{msg: "audit failed", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, &resourceMutationError{msg: "update failed", err: err}
	}
	return before, raw, nil
}

func (h *Handler) deleteResourceRow(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	def resourceDef,
	id string,
) (json.RawMessage, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, &resourceMutationError{msg: "delete failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	before, err := getOneRawWith(ctx, tx, def, id)
	if err != nil {
		return nil, &resourceMutationError{readErr: true, msg: "query failed", err: err}
	}
	args := []any{}
	pred := def.pkPredicate(id, &args)
	q := fmt.Sprintf("delete from %s where %s and %s", def.Table, pred, def.rowScope())
	tag, err := tx.Exec(ctx, q, args...)
	if err != nil {
		return nil, &resourceMutationError{badRequest: true, msg: sqlUserError(err), err: err}
	}
	if tag.RowsAffected() == 0 {
		return nil, errResourceNotFound
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditDelete, Resource: def.Name, RecordID: id,
		Summary: "Deleted " + def.Label + " " + id, Before: before,
	}); err != nil {
		return nil, &resourceMutationError{msg: "audit failed", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, &resourceMutationError{msg: "delete failed", err: err}
	}
	return before, nil
}

func (h *Handler) bulkDeleteResourceRows(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	def resourceDef,
	ids []string,
) (int, error) {
	// All-or-nothing: a partial delete reported as 200 left the operator with no
	// way to tell which half of their selection survived.
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return 0, &resourceMutationError{msg: "delete failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	// Before-images, as a single delete keeps: ids alone cannot restore a
	// mistaken bulk delete. Fetch and delete in one query each instead of N+1.
	rows, err := getManyRawWith(ctx, tx, def, ids)
	if err != nil {
		return 0, &resourceMutationError{badRequest: true, msg: sqlUserError(err), err: err}
	}
	deleted, err := def.deleteRowsBatch(ctx, tx, ids)
	if err != nil {
		return 0, &resourceMutationError{badRequest: true, msg: sqlUserError(err), err: err}
	}
	// The summary is only a count; the ids are what make the row a trace.
	before, _ := json.Marshal(map[string]any{"ids": ids, "rows": rows})
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditDelete, Resource: def.Name,
		Summary: fmt.Sprintf("Bulk-deleted %d of %d %s", deleted, len(ids), def.Label),
		Before:  before,
	}); err != nil {
		return 0, &resourceMutationError{msg: "audit failed", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, &resourceMutationError{msg: "delete failed", err: err}
	}
	return deleted, nil
}

func (h *Handler) bulkCreateResourceRows(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	def resourceDef,
	prepared []resourcePreparedInsert,
) ([]string, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, &resourceMutationError{msg: "import failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	affected := make([]string, 0, len(prepared))
	for index, item := range prepared {
		var id string
		if err := tx.QueryRow(ctx, item.query, item.args...).Scan(&id); err != nil {
			return nil, &resourceMutationError{
				badRequest: true,
				msg:        fmt.Sprintf("row %d: %s", index+1, sqlUserError(err)),
				err:        err,
			}
		}
		raw, err := getOneRawWith(ctx, tx, def, id)
		if err != nil {
			return nil, &resourceMutationError{msg: "import failed", err: err}
		}
		if err := insertAudit(ctx, tx, actor, r, auditEntry{
			Action: auditCreate, Resource: def.Name, RecordID: id,
			Summary: "Imported " + def.Label + " " + id, After: raw,
		}); err != nil {
			return nil, &resourceMutationError{msg: "audit failed", err: err}
		}
		affected = append(affected, resourceMutationProfileID(raw))
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, &resourceMutationError{msg: "import failed", err: err}
	}
	return affected, nil
}

// rowExec is the delete executor: a transaction in production, a fake in tests.
type rowExec interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

// deleteRows deletes every id and stops at the first failure, returning how many
// rows it had removed so far. The caller rolls the whole batch back.
func (d resourceDef) deleteRows(ctx context.Context, exec rowExec, ids []string) (int, error) {
	deleted := 0
	for _, id := range ids {
		args := []any{}
		pred := d.pkPredicate(id, &args)
		tag, err := exec.Exec(ctx, fmt.Sprintf("delete from %s where %s and %s", d.Table, pred, d.rowScope()), args...)
		if err != nil {
			return deleted, fmt.Errorf("delete %s %q: %w", d.Name, id, err)
		}
		deleted += int(tag.RowsAffected())
	}
	return deleted, nil
}
