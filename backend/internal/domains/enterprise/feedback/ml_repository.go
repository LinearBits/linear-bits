package feedback

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// The model suggestions' reads (ml.go). Text columns only: no reporter contact,
// no context blob, no screenshot.

const mlTextColumns = `f.id::text, coalesce(f.reference, ''), coalesce(f.subject, ''), coalesce(f.description, ''), f.status,
  coalesce(f.duplicate_of::text, ''), f.created_at, f.updated_at`

// mlDuplicateLookback bounds how far back a possible original is looked for.
const mlDuplicateLookback = `interval '180 days'`

func scanMLText(row pgx.Row) (MLText, error) {
	var t MLText
	err := row.Scan(&t.ID, &t.Reference, &t.Subject, &t.Message, &t.Status,
		&t.DuplicateOf, &t.CreatedAt, &t.UpdatedAt)
	return t, err
}

// MLTexts implements mlTextStore. Ids that are not uuids are skipped.
func (r *Repository) MLTexts(ctx context.Context, ids []string) ([]MLText, error) {
	valid := make([]string, 0, len(ids))
	for _, id := range ids {
		if uid, err := database.ParseUUID(id); err == nil {
			valid = append(valid, database.PgUUIDString(uid))
		}
	}
	if len(valid) == 0 {
		return nil, nil
	}
	rows, err := r.db.Pool().Query(ctx,
		`select `+mlTextColumns+` from crm_ops.tickets f where f.ticket_origin = 'product_feedback' and f.id = any($1::text[])`, valid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]MLText, 0, len(valid))
	for rows.Next() {
		t, err := scanMLText(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

// MLDuplicateCandidates implements mlTextStore: the report, and the unmerged
// reports filed before it within the lookback, newest first. A duplicate is
// merged into the report that came first, so later reports are not offered.
func (r *Repository) MLDuplicateCandidates(ctx context.Context, id string, limit int) (*MLText, []MLText, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return nil, nil, nil
	}
	tid := database.PgUUIDString(uid)
	self, err := scanMLText(r.db.Pool().QueryRow(ctx,
		`select `+mlTextColumns+` from crm_ops.tickets f where f.id = $1 and f.ticket_origin = 'product_feedback'`, tid))
	if err != nil {
		if database.IsNoRows(err) {
			return nil, nil, nil
		}
		return nil, nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
select `+mlTextColumns+`
from crm_ops.tickets f
where f.ticket_origin = 'product_feedback'
  and f.id <> $1
  and f.duplicate_of is null
  and f.status <> 'duplicate'
  and f.created_at <= $2
  and f.created_at > $2 - `+mlDuplicateLookback+`
  and length(btrim(coalesce(f.subject, '') || ' ' || coalesce(f.description, ''))) >= 4
order by f.created_at desc, f.id
limit $3`, tid, self.CreatedAt, limit)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	var out []MLText
	for rows.Next() {
		t, err := scanMLText(rows)
		if err != nil {
			return nil, nil, err
		}
		out = append(out, t)
	}
	if err := rows.Err(); err != nil {
		return nil, nil, err
	}
	return &self, out, nil
}
