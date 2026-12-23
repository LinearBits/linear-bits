package content

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

func (r *Repository) ImportContent(ctx context.Context, actor *identitykit.Profile, request *http.Request, rows []contentImportRow) error {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	for _, kind := range []string{"course", "topic", "problem"} {
		for _, row := range rows {
			if row.Type != kind {
				continue
			}
			if err := insertContentImportRow(ctx, tx, r.paywalls, actor, request, row); err != nil {
				return &contentImportFailure{row.index, err}
			}
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	r.cache.invalidateCatalog()
	return nil
}

// insertContentImportRow writes one row. A row without sortOrder goes after
// its existing siblings; rows are inserted in file order, so a file without
// sortOrder keeps its own order instead of tying every row at 0.
func insertContentImportRow(ctx context.Context, tx pgx.Tx, paywalls ProblemPaywallWriter, actor *identitykit.Profile, request *http.Request, row contentImportRow) error {
	var err error
	summary := any(nil)
	if row.Summary != "" {
		summary = row.Summary
	}
	switch row.Type {
	case "course":
		_, err = tx.Exec(ctx, `insert into public.courses (id, title, summary, icon, "group", family, sort_order)
			values ($1, $2, $3, 'BookOpen', 'curated', 'Other',
			        coalesce($4::int, (select coalesce(max(sort_order) + 1, 0) from public.courses)))`,
			row.ID, row.Title, summary, row.SortOrder)
	case "topic":
		_, err = tx.Exec(ctx, `insert into public.topics (id, course_id, title, summary, sort_order)
			values ($1, $2, $3, $4,
			        coalesce($5::int, (select coalesce(max(sort_order) + 1, 0) from public.topics where course_id = $2)))`,
			row.ID, row.CourseID, row.Title, summary, row.SortOrder)
	case "problem":
		if err = validateItemPlacement(ctx, tx, "", row.item); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `insert into public.problems (id, title, difficulty, summary, plugin_id)
			values ($1, $2, $3, $4, $1)`, row.ID, row.Title, row.Difficulty, summary)
		if err == nil {
			_, err = tx.Exec(ctx, `insert into public.items
				(id, course_id, topic_id, problem_id, kind, title, summary, difficulty,
				 curriculum_role, required_for_completion, skill_ids, learning_objectives,
				 content_version, sort_order)
				values ($1, $2, $3, $1, 'problem', $4, $5, $6,
				        'core', true, '{}'::text[], '{}'::text[], '1',
				        coalesce($7::int, (select coalesce(max(sort_order) + 1, 0) from public.items where topic_id = $3)))`,
				row.ID, row.CourseID, row.TopicID, row.Title, summary, row.Difficulty, row.SortOrder)
		}
		if err == nil {
			err = applyNewProblemAccess(ctx, tx, paywalls, row.ID, row.Access, row.Difficulty)
		}
	}
	if err != nil {
		return err
	}
	resource := map[string]string{"course": "courses", "topic": "topics", "problem": "items"}[row.Type]
	if row.Type == "problem" {
		if err := auditContentImportRow(ctx, tx, actor, request, "problems", row); err != nil {
			return err
		}
	}
	return auditContentImportRow(ctx, tx, actor, request, resource, row)
}

func auditContentImportRow(ctx context.Context, tx pgx.Tx, actor *identitykit.Profile, request *http.Request, resource string, row contentImportRow) error {
	var after []byte
	query := "select to_jsonb(t) from public." + resource + " t where id = $1"
	if err := tx.QueryRow(ctx, query, row.ID).Scan(&after); err != nil {
		return err
	}
	return audit.Insert(ctx, tx, actor, request, "create", resource, row.ID,
		contentAuditSummary("create", resource, row.ID, row.Title), nil, json.RawMessage(after))
}
