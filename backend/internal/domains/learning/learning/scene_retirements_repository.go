package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
)

func (r *Repository) ListMemorySceneRetirements(
	ctx context.Context,
) ([]memorySceneRetirement, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errorsSceneRetirementStoreUnavailable()
	}
	rows, err := r.db.Pool().Query(ctx, `
select topic_id, problem_id, scene_id, retired_at,
       retired_by_profile_id::text, retired_by_email
from public.memory_scene_retirements
order by topic_id, problem_id, scene_id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]memorySceneRetirement, 0)
	for rows.Next() {
		var row memorySceneRetirement
		if err := rows.Scan(
			&row.TopicID,
			&row.ProblemID,
			&row.SceneID,
			&row.DeletedAt,
			&row.DeletedByID,
			&row.DeletedByEmail,
		); err != nil {
			return nil, err
		}
		row.DeletedAt = row.DeletedAt.UTC()
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

func errorsSceneRetirementStoreUnavailable() error {
	return fmt.Errorf("memory scene retirement store unavailable")
}

func (r *Repository) RetireMemoryScene(
	ctx context.Context,
	topicID string,
	problemID string,
	sceneID string,
	audit memorySceneAuditContext,
) (bool, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return false, errorsSceneRetirementStoreUnavailable()
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockMemorySceneProblem(ctx, tx, problemID); err != nil {
		return false, err
	}

	var alreadyRetired bool
	if err := tx.QueryRow(ctx, `
select exists(
  select 1 from public.memory_scene_retirements
  where problem_id = $1 and scene_id = $2
)`, problemID, sceneID).Scan(&alreadyRetired); err != nil {
		return false, err
	}
	if alreadyRetired {
		if err := tx.Commit(ctx); err != nil {
			return false, err
		}
		return false, nil
	}
	if _, err := tx.Exec(ctx, `
insert into public.memory_scene_retirements
  (topic_id, problem_id, scene_id, retired_by_profile_id, retired_by_email)
values ($1, $2, $3, $4::uuid, $5)`,
		topicID, problemID, sceneID, audit.ActorProfileID, sceneNullIfEmpty(audit.ActorEmail),
	); err != nil {
		return false, err
	}
	if err := insertMemorySceneAudit(
		ctx, tx, memorySceneAuditAction(audit, "delete"), topicID, problemID, sceneID,
		false, true, audit,
	); err != nil {
		return false, err
	}
	if err := notifyMemorySceneChange(ctx, tx, problemID); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

func (r *Repository) RestoreMemoryScene(
	ctx context.Context,
	topicID string,
	problemID string,
	sceneID string,
	audit memorySceneAuditContext,
) (bool, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return false, errorsSceneRetirementStoreUnavailable()
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockMemorySceneProblem(ctx, tx, problemID); err != nil {
		return false, err
	}
	tag, err := tx.Exec(ctx, `
delete from public.memory_scene_retirements
where problem_id = $1 and scene_id = $2`, problemID, sceneID)
	if err != nil {
		return false, err
	}
	if tag.RowsAffected() == 0 {
		if err := tx.Commit(ctx); err != nil {
			return false, err
		}
		return false, nil
	}
	if err := insertMemorySceneAudit(
		ctx, tx, memorySceneAuditAction(audit, "restore"), topicID, problemID, sceneID,
		true, false, audit,
	); err != nil {
		return false, err
	}
	if err := notifyMemorySceneChange(ctx, tx, problemID); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

func lockMemorySceneProblem(ctx context.Context, tx pgx.Tx, problemID string) error {
	// There is no row to lock for an active scene. A transaction-scoped advisory
	// lock serializes every retire/restore for one problem, so two admins cannot
	// both observe two active scenes and retire both of them.
	_, err := tx.Exec(
		ctx,
		`select pg_advisory_xact_lock(hashtextextended($1, 0))`,
		"linear-pad:memory-scenes:"+problemID,
	)
	return err
}

func insertMemorySceneAudit(
	ctx context.Context,
	tx pgx.Tx,
	action string,
	topicID string,
	problemID string,
	sceneID string,
	beforeDeleted bool,
	afterDeleted bool,
	audit memorySceneAuditContext,
) error {
	before, err := json.Marshal(map[string]any{
		"topicId": topicID, "problemId": problemID, "sceneId": sceneID,
		"deleted": beforeDeleted, "published": !beforeDeleted,
	})
	if err != nil {
		return err
	}
	after, err := json.Marshal(map[string]any{
		"topicId": topicID, "problemId": problemID, "sceneId": sceneID,
		"deleted": afterDeleted, "published": !afterDeleted,
	})
	if err != nil {
		return err
	}
	verb := map[string]string{
		"delete": "Deleted", "restore": "Restored",
		"unpublish": "Unpublished", "publish": "Published",
	}[action]
	if verb == "" {
		verb = "Changed"
	}
	summary := fmt.Sprintf("%s memory scene %s from %s", verb, sceneID, problemID)
	if audit.Reason != "" {
		summary += ": " + audit.Reason
	}
	_, err = tx.Exec(ctx, `
insert into kernel.audit_logs
  (tenant_id, source_domain, actor_profile_id, actor_id, actor_email, user_email, actor_role, role_type,
   action, resource, record_id, entity_id, summary, before_json, after_json, ip_address, user_agent, request_id)
values
  (kernel.system_tenant_id(), 'pad_admin', $1::uuid, $1::text, $2, $2, $3, $3,
   $4, 'memory_scenes', $5, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11)`,
		audit.ActorProfileID,
		sceneNullIfEmpty(audit.ActorEmail),
		sceneNullIfEmpty(audit.ActorRole),
		action,
		problemID+"/"+sceneID,
		summary,
		string(before),
		string(after),
		sceneNullIfEmpty(audit.IP),
		sceneNullIfEmpty(audit.UserAgent),
		sceneNullIfEmpty(audit.RequestID),
	)
	return err
}

// memorySceneAuditAction is the verb a retire/restore is logged under: the
// caller's explicit Action when set, else fallback.
func memorySceneAuditAction(audit memorySceneAuditContext, fallback string) string {
	if audit.Action != "" {
		return audit.Action
	}
	return fallback
}

func sceneNullIfEmpty(value string) any {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	return value
}
