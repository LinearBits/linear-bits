package learning

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// ReorderMemorySceneDisplay rewrites sort_order = i*10 for every submitted
// scene, inside one transaction locked by lockMemorySceneProblem (the same
// per-problem advisory lock content edits and retire/restore use, so a
// reorder cannot race a scene being retired out from under it). Mirrors
// handleReorderAdminPlanTemplates: the submission must account for every
// existing display row (a client sends the full desired order), and each
// item's expectedVersion is checked against its locked row (0 = no row yet).
func (r *Repository) ReorderMemorySceneDisplay(
	ctx context.Context,
	topicID string,
	problemID string,
	items []memorySceneDisplayOrderItem,
	audit memorySceneAuditContext,
) error {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return errorsSceneRetirementStoreUnavailable()
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockMemorySceneProblem(ctx, tx, problemID); err != nil {
		return err
	}
	q := postgres.New(tx)
	existingRows, err := q.ListMemorySceneDisplayForProblemForUpdate(ctx, problemID)
	if err != nil {
		return err
	}
	existing := make(map[string]postgres.MemorySceneDisplay, len(existingRows))
	for _, row := range existingRows {
		existing[row.SceneID] = row
	}
	submitted := make(map[string]bool, len(items))
	for _, item := range items {
		submitted[item.SceneID] = true
		row, ok := existing[item.SceneID]
		switch {
		case ok && row.Version != item.ExpectedVersion:
			return errMemorySceneDisplayConflict
		case !ok && item.ExpectedVersion != 0:
			return errMemorySceneDisplayConflict
		}
	}
	// A retired scene keeps its display row (restoring it restores its place),
	// but the handler only accepts active scenes, so requiring it here would
	// make every later reorder of the problem fail.
	retired, err := retiredMemorySceneIDs(ctx, tx, problemID)
	if err != nil {
		return err
	}
	// The front illustration's row only pins the platform default; it is not
	// a scene the handler accepts in an order, so it is exempt the same way.
	for sceneID := range existing {
		if displayRowMustBeResubmitted(problemID, sceneID, submitted, retired) {
			return errMemorySceneDisplayConflict
		}
	}

	actorProfileID, err := database.ParseUUID(audit.ActorProfileID)
	if err != nil {
		return err
	}
	actorEmail := database.OptionalText(nullIfEmptyString(audit.ActorEmail))

	beforeOrder := make([]string, len(existingRows))
	for i, row := range existingRows {
		beforeOrder[i] = row.SceneID
	}
	afterOrder := make([]string, len(items))
	for i, item := range items {
		isDefault := false
		version := int64(1)
		if row, ok := existing[item.SceneID]; ok {
			isDefault = row.IsDefault
			version = row.Version + 1
		}
		saved, err := q.UpsertMemorySceneDisplay(ctx, postgres.UpsertMemorySceneDisplayParams{
			TopicID: topicID, ProblemID: problemID, SceneID: item.SceneID,
			SortOrder: pgtype.Int4{Int32: int32(i * 10), Valid: true},
			IsDefault: isDefault, Version: version,
			UpdatedByProfileID: actorProfileID, UpdatedByEmail: actorEmail,
		})
		if err != nil {
			return err
		}
		afterOrder[i] = saved.SceneID
	}

	if err := insertMemorySceneDisplayAudit(
		ctx, tx, "reorder", problemID, problemID,
		map[string]any{"order": beforeOrder}, map[string]any{"order": afterOrder}, audit,
	); err != nil {
		return err
	}
	if err := notifyMemorySceneChange(ctx, tx, problemID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// SetDefaultMemoryScene clears is_default on every other display row for the
// problem and upserts the target scene's row to is_default=true, inside one
// transaction — the atomic "only one default survives" guarantee, backstopped
// by memory_scene_display_one_default_per_problem.
func (r *Repository) SetDefaultMemoryScene(
	ctx context.Context,
	topicID string,
	problemID string,
	sceneID string,
	expectedVersion int64,
	audit memorySceneAuditContext,
) error {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return errorsSceneRetirementStoreUnavailable()
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockMemorySceneProblem(ctx, tx, problemID); err != nil {
		return err
	}
	q := postgres.New(tx)
	existingRows, err := q.ListMemorySceneDisplayForProblemForUpdate(ctx, problemID)
	if err != nil {
		return err
	}
	var target *postgres.MemorySceneDisplay
	for i := range existingRows {
		if existingRows[i].SceneID == sceneID {
			target = &existingRows[i]
			break
		}
	}
	switch {
	case target != nil && target.Version != expectedVersion:
		return errMemorySceneDisplayConflict
	case target == nil && expectedVersion != 0:
		return errMemorySceneDisplayConflict
	}

	actorProfileID, err := database.ParseUUID(audit.ActorProfileID)
	if err != nil {
		return err
	}
	actorEmail := database.OptionalText(nullIfEmptyString(audit.ActorEmail))

	if err := q.ClearMemorySceneDefault(ctx, postgres.ClearMemorySceneDefaultParams{
		UpdatedByProfileID: actorProfileID, UpdatedByEmail: actorEmail,
		ProblemID: problemID, SceneID: sceneID,
	}); err != nil {
		return err
	}

	sortOrder := pgtype.Int4{}
	version := int64(1)
	if target != nil {
		sortOrder = target.SortOrder
		version = target.Version + 1
	}
	if _, err := q.UpsertMemorySceneDisplay(ctx, postgres.UpsertMemorySceneDisplayParams{
		TopicID: topicID, ProblemID: problemID, SceneID: sceneID,
		SortOrder: sortOrder, IsDefault: true, Version: version,
		UpdatedByProfileID: actorProfileID, UpdatedByEmail: actorEmail,
	}); err != nil {
		return err
	}

	if err := insertMemorySceneDisplayAudit(
		ctx, tx, "set_default", problemID, problemID+"/"+sceneID,
		map[string]any{}, map[string]any{"sceneId": sceneID}, audit,
	); err != nil {
		return err
	}
	if err := notifyMemorySceneChange(ctx, tx, problemID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func insertMemorySceneDisplayAudit(
	ctx context.Context,
	tx pgx.Tx,
	action string,
	problemID string,
	recordID string,
	before any,
	after any,
	audit memorySceneAuditContext,
) error {
	beforeJSON, err := json.Marshal(before)
	if err != nil {
		return err
	}
	afterJSON, err := json.Marshal(after)
	if err != nil {
		return err
	}
	summary := fmt.Sprintf("%s memory scene display for %s", action, problemID)
	if audit.Reason != "" {
		summary += ": " + audit.Reason
	}
	_, err = tx.Exec(ctx, `
insert into kernel.audit_logs
  (tenant_id, source_domain, actor_profile_id, actor_id, actor_email, user_email, actor_role, role_type,
   action, resource, record_id, entity_id, summary, before_json, after_json, ip_address, user_agent, request_id)
values
  (kernel.system_tenant_id(), 'pad_admin', $1::uuid, $1::text, $2, $2, $3, $3,
   $4, 'memory_scene_display', $5, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11)`,
		audit.ActorProfileID, sceneNullIfEmpty(audit.ActorEmail), sceneNullIfEmpty(audit.ActorRole),
		action, recordID, summary,
		string(beforeJSON), string(afterJSON),
		sceneNullIfEmpty(audit.IP), sceneNullIfEmpty(audit.UserAgent), sceneNullIfEmpty(audit.RequestID),
	)
	return err
}

var _ memorySceneStore = (*Repository)(nil)

func retiredMemorySceneIDs(ctx context.Context, tx pgx.Tx, problemID string) (map[string]bool, error) {
	rows, err := tx.Query(ctx, `
select scene_id from public.memory_scene_retirements where problem_id = $1`, problemID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]bool{}
	for rows.Next() {
		var sceneID string
		if err := rows.Scan(&sceneID); err != nil {
			return nil, err
		}
		out[sceneID] = true
	}
	return out, rows.Err()
}

// displayRowMustBeResubmitted reports whether a stored display row that a
// reorder leaves out makes the order stale. Rows the handler can never accept
// in an order are exempt: retired scenes, the front illustration's pin, and
// removed illustrations, which adminMemorySceneProblems never offers. A row
// kept for a removed illustration otherwise made every reorder of its problem
// a permanent 409.
func displayRowMustBeResubmitted(problemID, sceneID string, submitted, retired map[string]bool) bool {
	return !submitted[sceneID] && !retired[sceneID] && sceneID != platformFrontSceneID &&
		!isRemovedIllustration(problemID, sceneID)
}
