package admin

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/jackc/pgx/v5"
)

type resourceRowsQueryer interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}

func (d resourceDef) pkAnyPredicate(ids []string, args *[]any) string {
	*args = append(*args, ids)
	ph := len(*args)
	switch d.PKType {
	case ftUUID:
		return fmt.Sprintf("%s = any(select u::uuid from unnest($%d::text[]) as u)", quoteIdent(d.PK), ph)
	case ftDate:
		return fmt.Sprintf("%s = any(select u::date from unnest($%d::text[]) as u)", quoteIdent(d.PK), ph)
	case ftBigint, ftInt:
		return fmt.Sprintf("%s = any(select u::bigint from unnest($%d::text[]) as u)", quoteIdent(d.PK), ph)
	default:
		return fmt.Sprintf("%s = any($%d::text[])", quoteIdent(d.PK), ph)
	}
}

func getManyRawWith(ctx context.Context, qx resourceRowsQueryer, def resourceDef, ids []string) ([]json.RawMessage, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	args := []any{}
	pred := def.pkAnyPredicate(ids, &args)
	q := fmt.Sprintf("select to_jsonb(sub) from (select %s from %s where %s and %s) sub",
		def.selectCols(), def.Table, pred, def.rowScope())
	rows, err := qx.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]json.RawMessage, 0, len(ids))
	for rows.Next() {
		var raw []byte
		if err := rows.Scan(&raw); err != nil {
			return nil, err
		}
		out = append(out, json.RawMessage(raw))
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

func (d resourceDef) deleteRowsBatch(ctx context.Context, exec rowExec, ids []string) (int, error) {
	if len(ids) == 0 {
		return 0, nil
	}
	args := []any{}
	pred := d.pkAnyPredicate(ids, &args)
	tag, err := exec.Exec(ctx, fmt.Sprintf("delete from %s where %s and %s", d.Table, pred, d.rowScope()), args...)
	if err != nil {
		return 0, fmt.Errorf("bulk delete %s: %w", d.Name, err)
	}
	return int(tag.RowsAffected()), nil
}
