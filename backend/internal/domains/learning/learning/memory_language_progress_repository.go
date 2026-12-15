package learning

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (r *Repository) GetMemoryLanguageProgress(
	ctx context.Context,
	ownerID string,
	version string,
) (MemoryLanguageProgressDTO, bool, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return MemoryLanguageProgressDTO{}, false, err
	}
	var progress MemoryLanguageProgressDTO
	var updatedAt pgtype.Timestamptz
	err = r.db.Pool().QueryRow(ctx, `
select content_version, completed_question_ids, revision, updated_at
from public.learner_memory_language_progress
where profile_id = $1 and content_version = $2`, uid, version).Scan(
		&progress.Version, &progress.CompletedQuestionIDs, &progress.Revision, &updatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return MemoryLanguageProgressDTO{}, false, nil
	}
	if err != nil {
		return MemoryLanguageProgressDTO{}, false, err
	}
	stamp := updatedAt.Time.UTC()
	progress.UpdatedAt = &stamp
	return progress, true, nil
}

func (r *Repository) UpsertMemoryLanguageProgress(
	ctx context.Context,
	ownerID string,
	progress MemoryLanguageProgressDTO,
	expectedRevision int64,
) (MemoryLanguageProgressDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return MemoryLanguageProgressDTO{}, err
	}
	var out MemoryLanguageProgressDTO
	var updatedAt pgtype.Timestamptz
	err = r.db.Pool().QueryRow(ctx, `
with updated as (
  update public.learner_memory_language_progress
  set completed_question_ids = $3,
      revision = revision + 1,
      updated_at = now()
  where profile_id = $1 and content_version = $2 and revision = $4
  returning content_version, completed_question_ids, revision, updated_at
), inserted as (
  insert into public.learner_memory_language_progress (
    profile_id, content_version, completed_question_ids, revision, updated_at
  )
  select $1, $2, $3, 1, now()
  where $4 = 0 and not exists (
    select 1 from public.learner_memory_language_progress
    where profile_id = $1 and content_version = $2
  )
  on conflict (profile_id, content_version) do nothing
  returning content_version, completed_question_ids, revision, updated_at
)
select content_version, completed_question_ids, revision, updated_at from updated
union all
select content_version, completed_question_ids, revision, updated_at from inserted
limit 1`,
		uid, progress.Version, progress.CompletedQuestionIDs, expectedRevision,
	).Scan(&out.Version, &out.CompletedQuestionIDs, &out.Revision, &updatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return MemoryLanguageProgressDTO{}, ErrMemoryLanguageProgressConflict
	}
	if err != nil {
		return MemoryLanguageProgressDTO{}, err
	}
	stamp := updatedAt.Time.UTC()
	out.UpdatedAt = &stamp
	return out, nil
}

func mergeMemoryLanguageProgress(
	ctx context.Context,
	tx pgx.Tx,
	uid pgtype.UUID,
	progress MemoryLanguageProgressDTO,
) (int, error) {
	if len(progress.CompletedQuestionIDs) == 0 {
		return 0, nil
	}
	var changed int
	err := tx.QueryRow(ctx, `
insert into public.learner_memory_language_progress (
  profile_id, content_version, completed_question_ids, revision, updated_at
) values ($1, $2, $3, 1, now())
on conflict (profile_id, content_version) do update
set completed_question_ids = array(
      select distinct question_id
      from unnest(
        public.learner_memory_language_progress.completed_question_ids ||
        excluded.completed_question_ids
      ) as completed(question_id)
      order by question_id
    ),
    revision = public.learner_memory_language_progress.revision + 1,
    updated_at = now()
where not public.learner_memory_language_progress.completed_question_ids @>
          excluded.completed_question_ids
returning 1`, uid, progress.Version, progress.CompletedQuestionIDs).Scan(&changed)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, nil
	}
	return changed, err
}
