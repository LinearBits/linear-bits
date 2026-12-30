package engagement

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var errProductUpdateStarterAudit = errors.New("product update starter audit failed")

type productUpdateStarterStore struct {
	pool *pgxpool.Pool
}

func (s productUpdateStarterStore) available() bool {
	return s.pool != nil
}

func (s productUpdateStarterStore) list(ctx context.Context) ([]productUpdateStarter, error) {
	rows, err := s.pool.Query(ctx, `
select id, label, badge, subject, body, sort_order, updated_at
from platform.admin_product_update_starters
order by sort_order asc, id asc`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	starters := []productUpdateStarter{}
	for rows.Next() {
		var starter productUpdateStarter
		if err := rows.Scan(&starter.ID, &starter.Label, &starter.Badge, &starter.Subject, &starter.BodyTemplate, &starter.SortOrder, &starter.UpdatedAt); err != nil {
			return nil, err
		}
		starters = append(starters, starter)
	}
	return starters, rows.Err()
}

func (s productUpdateStarterStore) upsert(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id string, in productUpdateStarterInput, sortOrder int) (productUpdateStarter, error) {
	var stored productUpdateStarter
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return stored, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	err = tx.QueryRow(ctx, `
insert into platform.admin_product_update_starters (id, label, badge, subject, body, sort_order, updated_at, updated_by)
values ($1, $2, $3, $4, $5, $6, now(), $7::uuid)
on conflict (id) do update set
  label = excluded.label,
  badge = excluded.badge,
  subject = excluded.subject,
  body = excluded.body,
  sort_order = excluded.sort_order,
  updated_at = now(),
  updated_by = excluded.updated_by
returning id, label, badge, subject, body, sort_order, updated_at`,
		id, in.Label, in.Badge, in.Subject, in.BodyTemplate, sortOrder, actor.ID,
	).Scan(&stored.ID, &stored.Label, &stored.Badge, &stored.Subject, &stored.BodyTemplate, &stored.SortOrder, &stored.UpdatedAt)
	if err != nil {
		return stored, err
	}
	after, _ := json.Marshal(map[string]any{"label": stored.Label, "badge": stored.Badge, "sortOrder": stored.SortOrder})
	if err := audit.InsertEntryWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: auditConfig, Resource: "product_update_starter", RecordID: stored.ID,
		Summary: "Saved product update starter " + stored.ID, After: after,
	}); err != nil {
		return stored, fmt.Errorf("%w: %w", errProductUpdateStarterAudit, err)
	}
	return stored, tx.Commit(ctx)
}

func (s productUpdateStarterStore) delete(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id string) (bool, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	tag, err := tx.Exec(ctx, `delete from platform.admin_product_update_starters where id = $1`, id)
	if err != nil || tag.RowsAffected() == 0 {
		return false, err
	}
	if err := audit.InsertEntryWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: audit.ActionDelete, Resource: "product_update_starter", RecordID: id,
		Summary: "Deleted product update starter " + id,
	}); err != nil {
		return false, fmt.Errorf("%w: %w", errProductUpdateStarterAudit, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}
