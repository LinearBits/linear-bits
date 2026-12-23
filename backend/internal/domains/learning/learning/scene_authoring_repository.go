package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (r *Repository) ListMemorySceneState(ctx context.Context) (memorySceneState, error) {
	return r.listMemorySceneState(ctx, "")
}

func (r *Repository) ListMemorySceneStateForTopic(ctx context.Context, topicID string) (memorySceneState, error) {
	return r.listMemorySceneState(ctx, topicID)
}

func (r *Repository) listMemorySceneState(ctx context.Context, topicID string) (memorySceneState, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return memorySceneState{}, errorsSceneRetirementStoreUnavailable()
	}
	tx, err := r.db.Pool().BeginTx(ctx, pgx.TxOptions{
		IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly,
	})
	if err != nil {
		return memorySceneState{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	state := memorySceneState{}
	retirements, err := tx.Query(ctx, `
select topic_id, problem_id, scene_id, retired_at,
       retired_by_profile_id::text, retired_by_email
from public.memory_scene_retirements
where $1 = '' or topic_id = $1
order by topic_id, problem_id, scene_id`, topicID)
	if err != nil {
		return memorySceneState{}, err
	}
	for retirements.Next() {
		var row memorySceneRetirement
		if err := retirements.Scan(
			&row.TopicID, &row.ProblemID, &row.SceneID, &row.DeletedAt,
			&row.DeletedByID, &row.DeletedByEmail,
		); err != nil {
			retirements.Close()
			return memorySceneState{}, err
		}
		row.DeletedAt = row.DeletedAt.UTC()
		state.Retirements = append(state.Retirements, row)
	}
	if err := retirements.Err(); err != nil {
		retirements.Close()
		return memorySceneState{}, err
	}
	retirements.Close()

	overrides, err := tx.Query(ctx, `
select topic_id, problem_id, scene_id, source, title, trigger_text, story,
       art_src, motif_ids, version, created_at, updated_at,
       updated_by_profile_id::text, updated_by_email
from public.memory_scene_overrides
where $1 = '' or topic_id = $1
order by topic_id, problem_id, scene_id`, topicID)
	if err != nil {
		return memorySceneState{}, err
	}
	for overrides.Next() {
		var row memorySceneOverride
		if err := overrides.Scan(
			&row.TopicID, &row.ProblemID, &row.SceneID, &row.Source,
			&row.Title, &row.Trigger, &row.Story, &row.ArtSrc, &row.MotifIDs,
			&row.Version, &row.CreatedAt, &row.UpdatedAt,
			&row.UpdatedByID, &row.UpdatedByEmail,
		); err != nil {
			overrides.Close()
			return memorySceneState{}, err
		}
		row.CreatedAt = row.CreatedAt.UTC()
		row.UpdatedAt = row.UpdatedAt.UTC()
		state.Overrides = append(state.Overrides, row)
	}
	if err := overrides.Err(); err != nil {
		overrides.Close()
		return memorySceneState{}, err
	}
	overrides.Close()

	displayRows, err := tx.Query(ctx, `
select topic_id, problem_id, scene_id, sort_order, is_default, version, updated_at,
       updated_by_profile_id::text, updated_by_email
from public.memory_scene_display
where $1 = '' or topic_id = $1
order by problem_id, scene_id`, topicID)
	if err != nil {
		return memorySceneState{}, err
	}
	for displayRows.Next() {
		var row memorySceneDisplayRow
		var sortOrder pgtype.Int4
		if err := displayRows.Scan(
			&row.TopicID, &row.ProblemID, &row.SceneID, &sortOrder, &row.IsDefault,
			&row.Version, &row.UpdatedAt, &row.UpdatedByID, &row.UpdatedByEmail,
		); err != nil {
			displayRows.Close()
			return memorySceneState{}, err
		}
		row.SortOrder = intPtr(sortOrder)
		row.UpdatedAt = row.UpdatedAt.UTC()
		state.Display = append(state.Display, row)
	}
	if err := displayRows.Err(); err != nil {
		displayRows.Close()
		return memorySceneState{}, err
	}
	displayRows.Close()

	var topicProblemIDs []string
	if topicID != "" {
		seenProblems := make(map[string]struct{})
		if r.sceneBook.load() == nil {
			for _, p := range r.sceneBook.problems {
				if p.TopicID == topicID {
					seenProblems[p.ProblemID] = struct{}{}
				}
			}
		}
		for _, r := range state.Retirements {
			seenProblems[r.ProblemID] = struct{}{}
		}
		for _, o := range state.Overrides {
			seenProblems[o.ProblemID] = struct{}{}
		}
		for _, d := range state.Display {
			seenProblems[d.ProblemID] = struct{}{}
		}
		if len(seenProblems) > 0 {
			topicProblemIDs = make([]string, 0, len(seenProblems))
			for pid := range seenProblems {
				topicProblemIDs = append(topicProblemIDs, pid)
			}
		}
	}

	// content_reactions_scene_tally_idx (migration 346) is keyed on these
	// expressions, so a topic read is an index range scan and the whole-book
	// read walks the index in GROUP BY order. The topic filter is a separate
	// statement: an OR on "no filter" kept a generic plan from using the index.
	tallySQL := `
select split_part(entity_id, ':', 1),
       split_part(entity_id, ':', 2),
       reaction,
       count(*)::int
from public.content_reactions
where entity_type = 'scene'
  and reaction <> ''
  and split_part(entity_id, ':', 2) <> ''
  and split_part(entity_id, ':', 3) = ''
%s
group by 1, 2, 3
order by 1, 2, 3`
	var reactionRows pgx.Rows
	if len(topicProblemIDs) > 0 {
		reactionRows, err = tx.Query(ctx, fmt.Sprintf(tallySQL,
			"  and split_part(entity_id, ':', 1) = any($1::text[])"), topicProblemIDs)
	} else {
		reactionRows, err = tx.Query(ctx, fmt.Sprintf(tallySQL, ""))
	}
	if err != nil {
		return memorySceneState{}, err
	}
	for reactionRows.Next() {
		var problemID, sceneID, reaction string
		var count int
		if err := reactionRows.Scan(&problemID, &sceneID, &reaction, &count); err != nil {
			reactionRows.Close()
			return memorySceneState{}, err
		}
		weight, ok := sceneReactionWeight(reaction)
		if !ok || count <= 0 {
			continue
		}
		if state.Reactions == nil {
			state.Reactions = make(map[string]map[string]memorySceneReactionSummary)
		}
		if state.Reactions[problemID] == nil {
			state.Reactions[problemID] = make(map[string]memorySceneReactionSummary)
		}
		summary := state.Reactions[problemID][sceneID]
		if summary.Counts == nil {
			summary.Counts = make(map[string]int)
		}
		summary.Counts[reaction] = count
		summary.Score += weight * count
		state.Reactions[problemID][sceneID] = summary
	}
	if err := reactionRows.Err(); err != nil {
		reactionRows.Close()
		return memorySceneState{}, err
	}
	reactionRows.Close()

	if err := tx.Commit(ctx); err != nil {
		return memorySceneState{}, err
	}
	return state, nil
}

// CreateMemoryScene inserts an admin-created scene. published=false creates it
// unpublished: the retirement row lands in the same transaction as the scene,
// so a draft is never visible to a learner, not even for one request.
func (r *Repository) CreateMemoryScene(
	ctx context.Context,
	override memorySceneOverride,
	published bool,
	audit memorySceneAuditContext,
) (memorySceneOverride, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return memorySceneOverride{}, errorsSceneRetirementStoreUnavailable()
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return memorySceneOverride{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockMemorySceneProblem(ctx, tx, override.ProblemID); err != nil {
		return memorySceneOverride{}, err
	}
	var retired bool
	if err := tx.QueryRow(ctx, `
select exists(
  select 1 from public.memory_scene_retirements where problem_id = $1 and scene_id = $2
)`, override.ProblemID, override.SceneID).Scan(&retired); err != nil {
		return memorySceneOverride{}, err
	}
	if retired {
		return memorySceneOverride{}, errMemorySceneConflict
	}
	err = tx.QueryRow(ctx, `
insert into public.memory_scene_overrides
  (topic_id, problem_id, scene_id, source, title, trigger_text, story,
   art_src, motif_ids, created_by_profile_id, created_by_email,
   updated_by_profile_id, updated_by_email)
values ($1, $2, $3, 'admin_created', $4, $5, $6, $7, $8,
        $9::uuid, $10, $9::uuid, $10)
on conflict (problem_id, scene_id) do nothing
returning version, created_at, updated_at, updated_by_profile_id::text, updated_by_email`,
		override.TopicID, override.ProblemID, override.SceneID,
		override.Title, override.Trigger, override.Story, override.ArtSrc,
		override.MotifIDs, audit.ActorProfileID, sceneNullIfEmpty(audit.ActorEmail),
	).Scan(
		&override.Version, &override.CreatedAt, &override.UpdatedAt,
		&override.UpdatedByID, &override.UpdatedByEmail,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return memorySceneOverride{}, errMemorySceneConflict
	}
	if err != nil {
		return memorySceneOverride{}, err
	}
	if !published {
		if _, err := tx.Exec(ctx, `
insert into public.memory_scene_retirements
  (topic_id, problem_id, scene_id, retired_by_profile_id, retired_by_email)
values ($1, $2, $3, $4::uuid, $5)`,
			override.TopicID, override.ProblemID, override.SceneID,
			audit.ActorProfileID, sceneNullIfEmpty(audit.ActorEmail),
		); err != nil {
			return memorySceneOverride{}, err
		}
	}
	if err := insertMemorySceneWriteAudit(
		ctx, tx, "create", nil, override, &published, audit,
	); err != nil {
		return memorySceneOverride{}, err
	}
	if err := notifyMemorySceneChange(ctx, tx, override.ProblemID); err != nil {
		return memorySceneOverride{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return memorySceneOverride{}, err
	}
	return override, nil
}

func (r *Repository) UpdateMemoryScene(
	ctx context.Context,
	before memorySceneOverride,
	after memorySceneOverride,
	expectedVersion int64,
	audit memorySceneAuditContext,
) (memorySceneOverride, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return memorySceneOverride{}, errorsSceneRetirementStoreUnavailable()
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return memorySceneOverride{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockMemorySceneProblem(ctx, tx, after.ProblemID); err != nil {
		return memorySceneOverride{}, err
	}
	if expectedVersion == 0 {
		err = tx.QueryRow(ctx, `
insert into public.memory_scene_overrides
  (topic_id, problem_id, scene_id, source, title, trigger_text, story,
   art_src, motif_ids, created_by_profile_id, created_by_email,
   updated_by_profile_id, updated_by_email)
values ($1, $2, $3, 'embedded_override', $4, $5, $6, $7, $8,
        $9::uuid, $10, $9::uuid, $10)
on conflict (problem_id, scene_id) do nothing
returning version, created_at, updated_at, updated_by_profile_id::text, updated_by_email`,
			after.TopicID, after.ProblemID, after.SceneID,
			after.Title, after.Trigger, after.Story, after.ArtSrc, after.MotifIDs,
			audit.ActorProfileID, sceneNullIfEmpty(audit.ActorEmail),
		).Scan(
			&after.Version, &after.CreatedAt, &after.UpdatedAt,
			&after.UpdatedByID, &after.UpdatedByEmail,
		)
	} else {
		err = tx.QueryRow(ctx, `
update public.memory_scene_overrides
set title = $4,
    trigger_text = $5,
    story = $6,
    art_src = $7,
    motif_ids = $8,
    version = version + 1,
    updated_at = now(),
    updated_by_profile_id = $9::uuid,
    updated_by_email = $10
where problem_id = $1 and scene_id = $2 and source = $3 and version = $11
returning version, created_at, updated_at, updated_by_profile_id::text, updated_by_email`,
			after.ProblemID, after.SceneID, after.Source,
			after.Title, after.Trigger, after.Story, after.ArtSrc, after.MotifIDs,
			audit.ActorProfileID, sceneNullIfEmpty(audit.ActorEmail), expectedVersion,
		).Scan(
			&after.Version, &after.CreatedAt, &after.UpdatedAt,
			&after.UpdatedByID, &after.UpdatedByEmail,
		)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		var exists bool
		if scanErr := tx.QueryRow(ctx, `
select exists(
  select 1 from public.memory_scene_overrides where problem_id = $1 and scene_id = $2
)`, after.ProblemID, after.SceneID).Scan(&exists); scanErr != nil {
			return memorySceneOverride{}, scanErr
		}
		if exists {
			return memorySceneOverride{}, errMemorySceneConflict
		}
		if expectedVersion == 0 {
			return memorySceneOverride{}, errMemorySceneConflict
		}
		return memorySceneOverride{}, errMemorySceneNotFound
	}
	if err != nil {
		return memorySceneOverride{}, err
	}
	if err := insertMemorySceneWriteAudit(ctx, tx, "update", &before, after, nil, audit); err != nil {
		return memorySceneOverride{}, err
	}
	if err := notifyMemorySceneChange(ctx, tx, after.ProblemID); err != nil {
		return memorySceneOverride{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return memorySceneOverride{}, err
	}
	return after, nil
}

func insertMemorySceneWriteAudit(
	ctx context.Context,
	tx pgx.Tx,
	action string,
	before *memorySceneOverride,
	after memorySceneOverride,
	published *bool,
	audit memorySceneAuditContext,
) error {
	var beforeJSON []byte
	var err error
	if before != nil {
		beforeJSON, err = json.Marshal(memorySceneAuditValue(*before))
		if err != nil {
			return err
		}
	}
	afterValue := memorySceneAuditValue(after)
	if published != nil {
		afterValue["published"] = *published
	}
	afterJSON, err := json.Marshal(afterValue)
	if err != nil {
		return err
	}
	summary := fmt.Sprintf("%s memory scene %s for %s", action, after.SceneID, after.ProblemID)
	if published != nil && !*published {
		summary += " (unpublished draft)"
	}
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
		audit.ActorProfileID, sceneNullIfEmpty(audit.ActorEmail), sceneNullIfEmpty(audit.ActorRole),
		action, after.ProblemID+"/"+after.SceneID, summary,
		sceneJSONOrNil(beforeJSON), string(afterJSON),
		sceneNullIfEmpty(audit.IP), sceneNullIfEmpty(audit.UserAgent),
		sceneNullIfEmpty(audit.RequestID),
	)
	return err
}

func memorySceneAuditValue(scene memorySceneOverride) map[string]any {
	return map[string]any{
		"topicId": scene.TopicID, "problemId": scene.ProblemID, "sceneId": scene.SceneID,
		"source": scene.Source, "title": scene.Title, "trigger": scene.Trigger,
		"story": scene.Story, "artSrc": scene.ArtSrc, "motifIds": scene.MotifIDs,
		"version": scene.Version,
	}
}

func sceneJSONOrNil(value []byte) any {
	if len(value) == 0 {
		return nil
	}
	return string(value)
}

func notifyMemorySceneChange(ctx context.Context, tx pgx.Tx, problemID string) error {
	_, err := tx.Exec(ctx, `select pg_notify('memory_scene_catalog_changed', $1)`, problemID)
	return err
}

var _ memorySceneStore = (*Repository)(nil)
