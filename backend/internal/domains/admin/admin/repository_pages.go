package admin

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func (h *Handler) pageBySlug(ctx context.Context, slug string, includeUnpublished bool) (*PageRecord, error) {
	slug = strings.TrimSpace(strings.ToLower(slug))
	if slug == "" {
		return nil, nil
	}
	q := `
select id::text, slug, title, coalesce(summary,''), content, published, created_at, updated_at
from platform.pages where slug = $1`
	if !includeUnpublished {
		q += ` and published = true`
	}
	return scanPage(h.db.Pool().QueryRow(ctx, q, slug))
}

func (h *Handler) pageByID(ctx context.Context, id string) (*PageRecord, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return nil, err
	}
	return scanPage(h.db.Pool().QueryRow(ctx, `
select id::text, slug, title, coalesce(summary,''), content, published, created_at, updated_at
from platform.pages where id = $1`, uid))
}

func pageByIDForUpdate(ctx context.Context, tx pgx.Tx, id string) (*PageRecord, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return nil, err
	}
	return scanPage(tx.QueryRow(ctx, `
select id::text, slug, title, coalesce(summary,''), content, published, created_at, updated_at
from platform.pages where id = $1
for update`, uid))
}

func scanPage(row pgx.Row) (*PageRecord, error) {
	var p PageRecord
	var summary string
	if err := row.Scan(&p.ID, &p.Slug, &p.Title, &summary, &p.Content, &p.Published, &p.CreatedAt, &p.UpdatedAt); err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	p.Summary = summary
	return &p, nil
}

func (h *Handler) listPages(ctx context.Context) ([]PageRecord, error) {
	// The list payload omits the document body (up to 5000 blocks per page);
	// the detail GET is the only route that returns real content.
	rows, err := h.db.Pool().Query(ctx, `
select id::text, slug, title, coalesce(summary,''), '{}'::jsonb as content, published, created_at, updated_at
from platform.pages order by updated_at desc`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]PageRecord, 0)
	for rows.Next() {
		var p PageRecord
		var summary string
		if err := rows.Scan(&p.ID, &p.Slug, &p.Title, &summary, &p.Content, &p.Published, &p.CreatedAt, &p.UpdatedAt); err != nil {
			return nil, err
		}
		p.Summary = summary
		out = append(out, p)
	}
	return out, rows.Err()
}

func createPage(ctx context.Context, tx pgx.Tx, in pageInput) (*PageRecord, error) {
	slug := sanitizeSlug(in.Slug)
	title := strings.TrimSpace(in.Title)
	if slug == "" || title == "" {
		return nil, pageInputErrorf("slug and title required")
	}
	content := in.Content
	if len(content) == 0 {
		content = json.RawMessage(`{"version":1,"root":[]}`)
	}
	if err := validatePageContent(content); err != nil {
		return nil, pageInputErrorf("%v", err)
	}
	return scanPage(tx.QueryRow(ctx, `
insert into platform.pages (slug, title, summary, content, published)
values ($1, $2, $3, $4::jsonb, $5)
returning id::text, slug, title, coalesce(summary,''), content, published, created_at, updated_at`,
		slug, title, strings.TrimSpace(in.Summary), content, false,
	))
}

func updatePage(ctx context.Context, tx pgx.Tx, id string, in pageInput) (*PageRecord, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return nil, err
	}
	slug := sanitizeSlug(in.Slug)
	title := strings.TrimSpace(in.Title)
	if slug == "" || title == "" {
		return nil, pageInputErrorf("slug and title required")
	}
	content := in.Content
	if len(content) == 0 {
		return nil, pageInputErrorf("content is required")
	}
	if err := validatePageContent(content); err != nil {
		return nil, pageInputErrorf("%v", err)
	}
	return scanPage(tx.QueryRow(ctx, `
update platform.pages set
	slug = $2, title = $3, summary = $4, content = $5::jsonb,
	updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond')
where id = $1 and published = false and updated_at = $6
returning id::text, slug, title, coalesce(summary,''), content, published, created_at, updated_at`,
		uid, slug, title, strings.TrimSpace(in.Summary), content, in.ExpectedUpdatedAt,
	))
}

func deletePage(ctx context.Context, tx pgx.Tx, id string, expectedUpdatedAt time.Time) (bool, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return false, err
	}
	tag, err := tx.Exec(ctx, `delete from platform.pages where id = $1 and updated_at = $2`, uid, expectedUpdatedAt)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() != 0, nil
}

func setPagePublished(ctx context.Context, tx pgx.Tx, id string, published bool, expectedUpdatedAt time.Time) (*PageRecord, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return nil, err
	}
	return scanPage(tx.QueryRow(ctx, `
update platform.pages set
	published = $2,
	updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond')
where id = $1 and updated_at = $3
returning id::text, slug, title, coalesce(summary,''), content, published, created_at, updated_at`,
		uid, published, expectedUpdatedAt,
	))
}

func sanitizeSlug(raw string) string {
	s := strings.TrimSpace(strings.ToLower(raw))
	s = strings.ReplaceAll(s, " ", "-")
	var b strings.Builder
	for _, r := range s {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == '-' {
			b.WriteRune(r)
		}
	}
	return strings.Trim(b.String(), "-")
}
