package learning

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (r *Repository) ListMemoryScenePreferences(
	ctx context.Context,
	ownerID string,
	limit int,
) ([]MemoryScenePreferenceDTO, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errorsSceneRetirementStoreUnavailable()
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 || limit > maxMemoryScenePreferencesPush {
		limit = maxMemoryScenePreferencesPush
	}
	rows, err := r.db.Pool().Query(ctx, `
select problem_id, scene_id, reaction, is_default, updated_at
from (
  select p.problem_id,
         p.scene_id,
         coalesce(c.reaction, '') as reaction,
         p.is_default,
         p.updated_at
  from public.memory_scene_preferences p
  left join public.content_reactions c
    on c.profile_id = p.profile_id
   and c.entity_type = 'scene'
   and c.entity_id = p.problem_id || ':' || p.scene_id
  where p.profile_id = $1
  union all
  select split_part(c.entity_id, ':', 1),
         split_part(c.entity_id, ':', 2),
         c.reaction,
         false,
         c.updated_at
  from public.content_reactions c
  where c.profile_id = $1
    and c.entity_type = 'scene'
    and split_part(c.entity_id, ':', 2) <> ''
    and split_part(c.entity_id, ':', 3) = ''
    and not exists (
      select 1
      from public.memory_scene_preferences p
      where p.profile_id = c.profile_id
        and p.problem_id || ':' || p.scene_id = c.entity_id
    )
) prefs
order by updated_at desc, problem_id, scene_id
limit $2`, uid, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]MemoryScenePreferenceDTO, 0)
	for rows.Next() {
		var dto MemoryScenePreferenceDTO
		var updatedAt time.Time
		if err := rows.Scan(
			&dto.ProblemID,
			&dto.SceneID,
			&dto.Reaction,
			&dto.IsDefault,
			&updatedAt,
		); err != nil {
			return nil, err
		}
		dto.UpdatedAt = updatedAt.UTC()
		out = append(out, dto)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

func (r *Repository) UpsertMemoryScenePreferences(
	ctx context.Context,
	ownerID string,
	prefs []MemoryScenePreferenceDTO,
) ([]MemoryScenePreferenceDTO, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errorsSceneRetirementStoreUnavailable()
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(
		ctx,
		`select pg_advisory_xact_lock(hashtextextended($1, 0))`,
		"linear-pad:memory-scene-prefs:"+ownerID,
	); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(
		ctx,
		`select pg_advisory_xact_lock(hashtextextended($1, 0))`,
		"linear-pad:content-reactions:"+ownerID,
	); err != nil {
		return nil, err
	}
	out, err := upsertMemoryScenePreferenceRows(ctx, tx, uid, prefs)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

func upsertMemoryScenePreferenceRows(
	ctx context.Context,
	tx pgx.Tx,
	uid pgtype.UUID,
	prefs []MemoryScenePreferenceDTO,
) ([]MemoryScenePreferenceDTO, error) {
	if len(prefs) == 0 {
		return nil, nil
	}
	// Deduplicate by (problem_id, scene_id) keeping the last-write-wins entry
	// in case a direct repository caller bypassed the HTTP handler's batch dedup.
	type prefKey struct {
		problemID string
		sceneID   string
	}
	dedupIdx := make(map[prefKey]int, len(prefs))
	deduped := make([]MemoryScenePreferenceDTO, 0, len(prefs))
	for _, p := range prefs {
		k := prefKey{problemID: p.ProblemID, sceneID: p.SceneID}
		if idx, exists := dedupIdx[k]; exists {
			if !p.UpdatedAt.Before(deduped[idx].UpdatedAt) {
				deduped[idx] = p
			}
			continue
		}
		dedupIdx[k] = len(deduped)
		deduped = append(deduped, p)
	}

	// If multiple rows for the same problemId claim IsDefault=true in a single
	// batch, keep IsDefault=true only on the one with the latest UpdatedAt.
	latestDefault := make(map[string]int)
	for i := range deduped {
		if !deduped[i].IsDefault {
			continue
		}
		pid := deduped[i].ProblemID
		if prevIdx, exists := latestDefault[pid]; !exists || !deduped[i].UpdatedAt.Before(deduped[prevIdx].UpdatedAt) {
			if exists {
				deduped[prevIdx].IsDefault = false
			}
			latestDefault[pid] = i
		} else {
			deduped[i].IsDefault = false
		}
	}

	problemIDs := make([]string, len(deduped))
	sceneIDs := make([]string, len(deduped))
	reactions := make([]string, len(deduped))
	isDefaults := make([]bool, len(deduped))
	updatedAts := make([]time.Time, len(deduped))
	for i, p := range deduped {
		problemIDs[i] = p.ProblemID
		sceneIDs[i] = p.SceneID
		reactions[i] = p.Reaction
		isDefaults[i] = p.IsDefault
		updatedAts[i] = p.UpdatedAt.UTC()
	}

	// Pipelined in one pgx.Batch round-trip: command 1 clears any superseded
	// default row so the partial unique index sees the demotion before command 2
	// inserts or updates the incoming batch.
	batch := &pgx.Batch{}
	batch.Queue(`
with raw_input as (
  select ord::int as ord,
         problem_id,
         scene_id,
         is_default,
         updated_at
  from unnest($2::text[], $3::text[], $4::bool[], $5::timestamptz[])
       with ordinality as u(problem_id, scene_id, is_default, updated_at, ord)
),
evaluated as (
  select r.ord,
         r.problem_id,
         r.scene_id,
         r.is_default,
         r.updated_at,
         (e.scene_id is null or r.updated_at >= e.updated_at) as applies
  from raw_input r
  left join public.memory_scene_preferences e
    on e.profile_id = $1
   and e.problem_id = r.problem_id
   and e.scene_id = r.scene_id
),
winning_pins as (
  select c.problem_id,
         c.scene_id,
         c.updated_at
  from evaluated c
  where c.applies
    and c.is_default
    and not exists (
      select 1
      from public.memory_scene_preferences d
      where d.profile_id = $1
        and d.problem_id = c.problem_id
        and d.is_default = true
        and d.scene_id <> c.scene_id
        and d.updated_at > c.updated_at
    )
)
update public.memory_scene_preferences m
set is_default = false,
    updated_at = case
      when exists (
        select 1 from evaluated ev
        where ev.problem_id = m.problem_id
          and ev.scene_id = m.scene_id
          and ev.applies
      ) then m.updated_at
      else greatest(m.updated_at, w.updated_at)
    end
from winning_pins w
where m.profile_id = $1
  and m.problem_id = w.problem_id
  and m.is_default = true
  and m.scene_id <> w.scene_id`,
		uid, problemIDs, sceneIDs, isDefaults, updatedAts,
	)

	batch.Queue(`
with raw_input as (
  select ord::int as ord,
         problem_id,
         scene_id,
         reaction,
         is_default,
         updated_at
  from unnest($2::text[], $3::text[], $4::text[], $5::bool[], $6::timestamptz[])
       with ordinality as u(problem_id, scene_id, reaction, is_default, updated_at, ord)
),
evaluated as (
  select r.ord,
         r.problem_id,
         r.scene_id,
         r.reaction,
         r.is_default,
         r.updated_at,
         (e.scene_id is null or r.updated_at >= e.updated_at) as applies
  from raw_input r
  left join public.memory_scene_preferences e
    on e.profile_id = $1
   and e.problem_id = r.problem_id
   and e.scene_id = r.scene_id
),
winning_pins as (
  select c.ord,
         c.problem_id,
         c.scene_id,
         c.updated_at
  from evaluated c
  where c.applies
    and c.is_default
    and not exists (
      select 1
      from public.memory_scene_preferences d
      where d.profile_id = $1
        and d.problem_id = c.problem_id
        and d.is_default = true
        and d.scene_id <> c.scene_id
        and d.updated_at > c.updated_at
    )
),
-- A preference push can carry a vote the learner made before the reaction
-- bar existed. Copy it once. A later push must not replace the bar's vote.
copy_candidates as (
  select ev.ord,
         ev.problem_id,
         ev.scene_id,
         ev.reaction,
         ev.updated_at,
         row_number() over (order by ev.ord) as copy_rank
  from evaluated ev
  where ev.applies
    and ev.reaction <> ''
    and not exists (
      select 1
      from public.content_reactions cr
      where cr.profile_id = $1
        and cr.entity_type = 'scene'
        and cr.entity_id = ev.problem_id || ':' || ev.scene_id
    )
),
copied as (
  insert into public.content_reactions
    (profile_id, entity_type, entity_id, reaction, updated_at)
  select $1,
         'scene',
         cc.problem_id || ':' || cc.scene_id,
         cc.reaction,
         cc.updated_at
  from copy_candidates cc
  -- A copied vote counts against the same per-account cap a direct vote does;
  -- rank against remaining headroom so a single batch cannot overshoot $7.
  where cc.copy_rank <= greatest($7 - (select count(*) from public.content_reactions held where held.profile_id = $1), 0)
  on conflict (profile_id, entity_type, entity_id) do nothing
  returning entity_id, reaction
),
upserted as (
  insert into public.memory_scene_preferences
    (profile_id, problem_id, scene_id, reaction, is_default, updated_at)
  select $1,
         ev.problem_id,
         ev.scene_id,
         '',
         (w.ord is not null),
         ev.updated_at
  from evaluated ev
  left join winning_pins w on w.ord = ev.ord
  order by ev.ord
  on conflict (profile_id, problem_id, scene_id) do update
  set reaction   = case when excluded.updated_at >= memory_scene_preferences.updated_at then '' else memory_scene_preferences.reaction end,
      is_default = case when excluded.updated_at >= memory_scene_preferences.updated_at then excluded.is_default else memory_scene_preferences.is_default end,
      updated_at = greatest(
                     memory_scene_preferences.updated_at,
                     excluded.updated_at,
                     coalesce(
                       (select wp.updated_at from winning_pins wp
                        where wp.problem_id = memory_scene_preferences.problem_id
                          and wp.scene_id <> memory_scene_preferences.scene_id),
                       excluded.updated_at
                     )
                   )
  returning problem_id, scene_id, reaction, is_default, updated_at
)
select u.problem_id,
       u.scene_id,
       coalesce(cp.reaction, c.reaction, ''),
       u.is_default,
       u.updated_at
from raw_input r
join upserted u
  on u.problem_id = r.problem_id
 and u.scene_id = r.scene_id
left join copied cp
  on cp.entity_id = u.problem_id || ':' || u.scene_id
left join public.content_reactions c
  on c.profile_id = $1
 and c.entity_type = 'scene'
 and c.entity_id = u.problem_id || ':' || u.scene_id
order by r.ord`,
		uid, problemIDs, sceneIDs, reactions, isDefaults, updatedAts, maxContentReactionsPerAccount,
	)

	br := tx.SendBatch(ctx, batch)
	if _, err := br.Exec(); err != nil {
		_ = br.Close()
		return nil, err
	}
	rows, err := br.Query()
	if err != nil {
		_ = br.Close()
		return nil, err
	}
	out := make([]MemoryScenePreferenceDTO, 0, len(deduped))
	for rows.Next() {
		var saved MemoryScenePreferenceDTO
		var updatedAt time.Time
		if err := rows.Scan(
			&saved.ProblemID,
			&saved.SceneID,
			&saved.Reaction,
			&saved.IsDefault,
			&updatedAt,
		); err != nil {
			rows.Close()
			_ = br.Close()
			return nil, err
		}
		saved.UpdatedAt = updatedAt.UTC()
		out = append(out, saved)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		_ = br.Close()
		return nil, err
	}
	rows.Close()
	if err := br.Close(); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `
delete from public.memory_scene_preferences p
using (
  select problem_id, scene_id
  from public.memory_scene_preferences
  where profile_id = $1
  order by is_default desc, updated_at desc, problem_id, scene_id
  offset $2
) doomed
where p.profile_id = $1
  and p.problem_id = doomed.problem_id
  and p.scene_id = doomed.scene_id`,
		uid, maxMemoryScenePreferencesPush,
	); err != nil {
		return nil, err
	}
	return out, nil
}
