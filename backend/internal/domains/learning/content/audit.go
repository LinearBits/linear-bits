package content

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

type auditRecorder interface {
	RecordAdminAudit(ctx context.Context, actor *identitykit.Profile, r *http.Request, action, resource, recordID, summary string)
}

var contentAuditLabels = map[string]string{
	"courses":           "course",
	"topics":            "topic",
	"items":             "item",
	"problems":          "problem",
	"quiz_questions":    "question",
	"browse_tracks":     "browse track",
	"browse_categories": "browse category",
	"pattern_cards":     "pattern",
}

var contentAuditVerbs = map[string]string{
	"create":    "Created",
	"update":    "Updated",
	"delete":    "Deleted",
	"archive":   "Archived",
	"unarchive": "Unarchived",
	"reorder":   "Reordered",
	"publish":   "Published",
	"unpublish": "Unpublished",
}

var contentAuditTables = map[string]string{
	"courses":           "public.courses",
	"topics":            "public.topics",
	"items":             "public.items",
	"problems":          "public.problems",
	"quiz_questions":    "public.quiz_questions",
	"browse_tracks":     "public.browse_tracks",
	"browse_categories": "public.browse_categories",
	"pattern_cards":     "public.pattern_cards",
}

type transactionalContentAuditStore interface {
	DeleteContentWithAudit(context.Context, *identitykit.Profile, *http.Request, string, string, string) (bool, error)
}

type transactionalPublishAuditStore interface {
	SetItemPublishedWithAudit(context.Context, *identitykit.Profile, *http.Request, string, bool) (*ContentItem, error)
}

func contentAuditSummary(action, resource, recordID, title string) string {
	label := contentAuditLabels[resource]
	if label == "" {
		label = resource
	}
	verb := contentAuditVerbs[action]
	if verb == "" {
		verb = action
	}
	summary := verb + " " + label + " " + recordID
	title = strings.TrimSpace(title)
	if title != "" && title != recordID {
		summary += " (" + title + ")"
	}
	if runes := []rune(summary); len(runes) > 200 {
		summary = string(runes[:200])
	}
	return summary
}

func (h *Handler) recordContentAudit(actor *identitykit.Profile, r *http.Request, action, resource, recordID, title string) {
	recorder, ok := h.repo.(auditRecorder)
	if !ok {
		return
	}
	recorder.RecordAdminAudit(r.Context(), actor, r, action, resource, recordID, contentAuditSummary(action, resource, recordID, title))
}

func (h *Handler) deleteContentWithAudit(
	actor *identitykit.Profile,
	r *http.Request,
	resource, recordID string,
	deleteFn func(context.Context, string) (bool, error),
) (bool, error) {
	if store, ok := h.repo.(transactionalContentAuditStore); ok {
		return store.DeleteContentWithAudit(
			r.Context(), actor, r, resource, recordID,
			contentAuditSummary("delete", resource, recordID, ""),
		)
	}
	ok, err := deleteFn(r.Context(), recordID)
	if err == nil && ok {
		h.recordContentAudit(actor, r, "delete", resource, recordID, "")
	}
	return ok, err
}

func (r *Repository) RecordAdminAudit(
	ctx context.Context,
	actor *identitykit.Profile,
	req *http.Request,
	action, resource, recordID, summary string,
) {
	if r == nil || r.db == nil {
		return
	}
	audit.Record(ctx, r.db.Pool(), actor, req, action, resource, recordID, summary)
}

func (r *Repository) DeleteContentWithAudit(
	ctx context.Context,
	actor *identitykit.Profile,
	req *http.Request,
	resource, recordID, summary string,
) (bool, error) {
	table, ok := contentAuditTables[resource]
	if !ok {
		return false, fmt.Errorf("unsupported audited content resource %q", resource)
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var before []byte
	query := fmt.Sprintf("select to_jsonb(t) from %s t where id = $1 for update", table)
	if err := tx.QueryRow(ctx, query, recordID).Scan(&before); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
		return false, err
	}
	if err := refuseLiveChildren(ctx, tx, resource, recordID); err != nil {
		return false, err
	}
	deleteQuery := fmt.Sprintf("delete from %s where id = $1", table)
	if resource == "pattern_cards" {
		deleteQuery = `update public.pattern_cards
			set deleted_at = now(), edited_by_admin_at = now(), updated_at = now()
			where id = $1 and deleted_at is null`
	}
	tag, err := tx.Exec(ctx, deleteQuery, recordID)
	if err != nil {
		return false, err
	}
	if tag.RowsAffected() == 0 {
		return false, nil
	}
	if err := audit.Insert(
		ctx, tx, actor, req, "delete", resource, recordID, summary,
		json.RawMessage(before), nil,
	); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	invalidateAfterContentDelete(resource)
	return true, nil
}

// invalidateAfterContentDelete drops, on this replica, the cache that served
// the row an audited delete removed, as the plain Delete* store methods do.
// Browse rows and pattern cards have their own caches; every other content
// table feeds the catalog and the caches derived from it.
func invalidateAfterContentDelete(resource string) {
	switch resource {
	case "browse_tracks", "browse_categories":
		invalidateBrowseCache()
	case "pattern_cards":
		invalidatePatternCardCache()
	default:
		invalidateCatalogCache()
	}
}

func (r *Repository) SetItemPublishedWithAudit(
	ctx context.Context,
	actor *identitykit.Profile,
	req *http.Request,
	id string,
	published bool,
) (*ContentItem, error) {
	found, err := r.withPublishLocks(ctx, id, published, func(tx pgx.Tx) error {
		var title string
		var before []byte
		if err := tx.QueryRow(ctx, `
select title, to_jsonb(i) from public.items i where id = $1`, id,
		).Scan(&title, &before); err != nil {
			return err
		}
		if err := setPublishedAt(ctx, tx, id, published); err != nil {
			return err
		}
		var after []byte
		if err := tx.QueryRow(ctx, `select to_jsonb(i) from public.items i where id = $1`, id).Scan(&after); err != nil {
			return err
		}
		action := "unpublish"
		if published {
			action = "publish"
		}
		return audit.Insert(
			ctx, tx, actor, req, action, "items", id,
			contentAuditSummary(action, "items", id, title),
			json.RawMessage(before), json.RawMessage(after),
		)
	})
	if err != nil || !found {
		return nil, err
	}
	invalidateCatalogCache()
	return r.adminItemByID(ctx, id)
}
