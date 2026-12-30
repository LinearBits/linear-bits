package admin

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type resourceListError struct {
	msg string
	err error
}

func (e *resourceListError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *resourceListError) Unwrap() error { return e.err }

func (h *Handler) listResourceRows(
	ctx context.Context,
	def resourceDef,
	where, sortExpr string,
	args []any,
	start, limit int,
) ([]json.RawMessage, int, error) {
	var total int
	countQ := fmt.Sprintf("select count(*) from %s where %s", def.Table, where)
	if err := h.db.Pool().QueryRow(ctx, countQ, args...).Scan(&total); err != nil {
		return nil, 0, &resourceListError{msg: "count failed", err: err}
	}

	listArgs := append(append([]any{}, args...), start, limit)
	listQ := fmt.Sprintf(`select to_jsonb(sub) from (
  select %s from %s where %s order by %s offset $%d limit $%d
) sub order by %s`,
		def.projectCols(false), def.Table, where, sortExpr,
		len(args)+1, len(args)+2, sortExpr)

	rows, err := h.db.Pool().Query(ctx, listQ, listArgs...)
	if err != nil {
		return nil, 0, &resourceListError{msg: "list failed", err: err}
	}
	defer rows.Close()
	out := make([]json.RawMessage, 0, limit)
	for rows.Next() {
		var raw []byte
		if err := rows.Scan(&raw); err != nil {
			return nil, 0, &resourceListError{msg: "scan failed", err: err}
		}
		out = append(out, json.RawMessage(raw))
	}
	if err := rows.Err(); err != nil {
		return nil, 0, &resourceListError{msg: "list failed", err: err}
	}
	return out, total, nil
}

func (h *Handler) getOneRaw(ctx context.Context, def resourceDef, id string) (json.RawMessage, error) {
	return getOneRawWith(ctx, h.db.Pool(), def, id)
}

type resourceRowQueryer interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

func getOneRawWith(ctx context.Context, qx resourceRowQueryer, def resourceDef, id string) (json.RawMessage, error) {
	args := []any{}
	pred := def.pkPredicate(id, &args)
	q := fmt.Sprintf("select to_jsonb(sub) from (select %s from %s where %s and %s) sub",
		def.selectCols(), def.Table, pred, def.rowScope())
	var raw []byte
	if err := qx.QueryRow(ctx, q, args...).Scan(&raw); err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	return json.RawMessage(raw), nil
}

func (h *Handler) revealResourceField(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	def resourceDef,
	id string,
	field resourceField,
) (json.RawMessage, error) {
	args := []any{}
	pred := def.pkPredicate(id, &args)
	q := fmt.Sprintf("select to_jsonb(%s) from %s where %s and %s",
		quoteIdent(field.Name), def.Table, pred, def.rowScope())
	var raw []byte
	if err := h.db.Pool().QueryRow(ctx, q, args...).Scan(&raw); err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	if err := insertAudit(ctx, h.db.Pool(), actor, r, auditEntry{
		Action: "reveal", Resource: def.Name, RecordID: id,
		Summary: "Revealed " + field.Name + " of " + def.Label + " " + id,
	}); err != nil {
		return nil, &resourceListError{msg: "audit failed; value was not revealed", err: err}
	}
	return json.RawMessage(raw), nil
}
