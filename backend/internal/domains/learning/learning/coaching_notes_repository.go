package learning

import (
	"context"
	"sort"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func scanCoachingNote(row interface {
	Scan(...any) error
}) (*CoachingNote, error) {
	var note CoachingNote
	err := row.Scan(
		&note.ID, &note.LearnerID, &note.EducatorID, &note.Body,
		&note.CreatedAt, &note.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	note.ContractVersion = LearningContractVersion
	note.CreatedAt = note.CreatedAt.UTC()
	note.UpdatedAt = note.UpdatedAt.UTC()
	return &note, nil
}

func (r *Repository) listCoachingNotesPage(
	ctx context.Context,
	educatorID, learnerID string,
	cursor *coachingNotePageCursor,
	limit int,
) ([]CoachingNote, *coachingNotePageCursor, error) {
	educator, err := database.ParseUUID(educatorID)
	if err != nil {
		return nil, nil, err
	}
	learner, err := database.ParseUUID(learnerID)
	if err != nil {
		return nil, nil, err
	}
	limit = normalizeCoachingPageLimit(limit)
	var cursorCreatedAt *time.Time
	var cursorID any
	if cursor != nil {
		createdAt := cursor.CreatedAt.UTC()
		id, err := database.ParseUUID(cursor.ID)
		if err != nil {
			return nil, nil, err
		}
		cursorCreatedAt = &createdAt
		cursorID = id
	}
	rows, err := r.db.Pool().Query(ctx, `
select n.id::text, n.learner_profile_id::text, n.educator_profile_id::text,
       n.body, n.created_at, n.updated_at
from public.learning_coaching_notes n
join public.learning_coaching_shares s
  on s.learner_profile_id = n.learner_profile_id
 and s.educator_profile_id = n.educator_profile_id
 and 'notes' = any(s.scopes)
where n.educator_profile_id = $1 and n.learner_profile_id = $2
  and ($3::timestamptz is null
    or n.created_at < $3::timestamptz
    or (n.created_at = $3::timestamptz and n.id < $4::uuid))
order by n.created_at desc, n.id desc
limit $5`, educator, learner, cursorCreatedAt, cursorID, int32(limit+1))
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	out := make([]CoachingNote, 0, limit+1)
	for rows.Next() {
		note, err := scanCoachingNote(rows)
		if err != nil {
			return nil, nil, err
		}
		out = append(out, *note)
	}
	if err := rows.Err(); err != nil {
		return nil, nil, err
	}
	if len(out) <= limit {
		return out, nil, nil
	}
	out = out[:limit]
	last := out[len(out)-1]
	return out, &coachingNotePageCursor{CreatedAt: last.CreatedAt.UTC(), ID: last.ID}, nil
}

const createCoachingNoteSQL = `
with active_share as (
  select learner_profile_id, educator_profile_id
  from public.learning_coaching_shares
  where learner_profile_id = $1 and educator_profile_id = $2
    and 'notes' = any(scopes)
  for update
), inserted as (
  insert into public.learning_coaching_notes (learner_profile_id, educator_profile_id, body)
  select learner_profile_id, educator_profile_id, $3
  from active_share
  returning id, learner_profile_id, educator_profile_id, body, created_at, updated_at
)
select id::text, learner_profile_id::text, educator_profile_id::text,
       body, created_at, updated_at
from inserted`

func (r *Repository) CreateCoachingNote(
	ctx context.Context,
	educatorID, learnerID, body string,
) (*CoachingNote, error) {
	educator, err := database.ParseUUID(educatorID)
	if err != nil {
		return nil, err
	}
	learner, err := database.ParseUUID(learnerID)
	if err != nil {
		return nil, err
	}
	note, err := scanCoachingNote(r.db.Pool().QueryRow(
		ctx, createCoachingNoteSQL, learner, educator, body,
	))
	if database.IsNoRows(err) {
		return nil, ErrCoachingConsentRequired
	}
	return note, err
}

func (r *Repository) UpdateCoachingNote(
	ctx context.Context,
	educatorID, noteID, body string,
) (*CoachingNote, error) {
	educator, err := database.ParseUUID(educatorID)
	if err != nil {
		return nil, err
	}
	note, err := database.ParseUUID(noteID)
	if err != nil {
		return nil, err
	}
	out, err := scanCoachingNote(r.db.Pool().QueryRow(ctx, `
update public.learning_coaching_notes n
set body = $3, updated_at = now()
from public.learning_coaching_shares s
where n.id = $1 and n.educator_profile_id = $2
  and s.learner_profile_id = n.learner_profile_id
  and s.educator_profile_id = n.educator_profile_id
  and 'notes' = any(s.scopes)
returning n.id::text, n.learner_profile_id::text, n.educator_profile_id::text,
          n.body, n.created_at, n.updated_at`, note, educator, body))
	if database.IsNoRows(err) {
		return nil, ErrCoachingConsentRequired
	}
	return out, err
}

func (r *Repository) DeleteCoachingNote(
	ctx context.Context,
	educatorID, noteID string,
) (bool, error) {
	educator, err := database.ParseUUID(educatorID)
	if err != nil {
		return false, err
	}
	note, err := database.ParseUUID(noteID)
	if err != nil {
		return false, err
	}
	// Same active-share predicate as update: revoked / missing notes scope must
	// not delete coaching notes.
	command, err := r.db.Pool().Exec(ctx, `
delete from public.learning_coaching_notes n
using public.learning_coaching_shares s
where n.id = $1 and n.educator_profile_id = $2
  and s.learner_profile_id = n.learner_profile_id
  and s.educator_profile_id = n.educator_profile_id
  and 'notes' = any(s.scopes)`, note, educator)
	if err != nil {
		return false, err
	}
	return command.RowsAffected() > 0, nil
}

func hasScope(scopes []string, expected string) bool {
	for _, scope := range scopes {
		if scope == expected {
			return true
		}
	}
	return false
}

func (r *Repository) learnerSnapshot(
	ctx context.Context,
	learner CoachingPeer,
	sharing LearnerSharing,
) (*LearnerSnapshot, error) {
	learnerID, err := database.ParseUUID(learner.ID)
	if err != nil {
		return nil, err
	}
	snapshot := &LearnerSnapshot{
		ContractVersion: LearningContractVersion,
		LearnerID:       learner.ID, LearnerName: learner.DisplayName,
		GeneratedAt: time.Now().UTC(), Sharing: sharing,
		CompletedItemIDs: []string{}, Skills: []LearnerSkillSnapshot{},
		EvidenceTimeline: []LearningEvidence{},
	}
	completed := map[string]bool{}

	if hasScope(sharing.Scopes, "progress") {
		var completedIDs []string
		if err := r.db.Pool().QueryRow(ctx, `
select coalesce(array_agg(item_id order by item_id), '{}'::text[])
from (
  select item_id from public.lesson_reads where profile_id = $1
  union
  select problem_id from public.problem_progress where profile_id = $1 and mastered
) completed`, learnerID).Scan(&completedIDs); err != nil {
			return nil, err
		}
		for _, itemID := range completedIDs {
			completed[itemID] = true
		}

		err = func() error {
			rows, err := r.db.Pool().Query(ctx, `
select 'lesson:' || item_id as evidence_id, 'lesson_read', item_id,
       read_at as occurred_at, null::int, null::boolean, null::timestamptz
from public.lesson_reads where profile_id = $1
union all
select 'practice:' || problem_id, 'practice', problem_id,
       coalesce(last_attempt_at, updated_at), null::int, mastered, null::timestamptz
from public.problem_progress where profile_id = $1
  and problem_id not like 'dojo:%'
order by occurred_at desc, evidence_id
limit $2`, learnerID, maxEducatorEvidencePerSource)
			if err != nil {
				return err
			}
			defer rows.Close()
			for rows.Next() {
				var evidence LearningEvidence
				if err := rows.Scan(
					&evidence.ID, &evidence.Kind, &evidence.ItemID, &evidence.OccurredAt,
					&evidence.ScorePct, &evidence.Mastered, &evidence.DueAt,
				); err != nil {
					return err
				}
				evidence.OccurredAt = evidence.OccurredAt.UTC()
				snapshot.EvidenceTimeline = append(snapshot.EvidenceTimeline, evidence)
			}
			return rows.Err()
		}()
		if err != nil {
			return nil, err
		}

		err = func() error {
			skillRows, err := r.db.Pool().Query(ctx, `
select skill_id,
       round(avg(score))::int as mastery_pct,
       count(*)::int as evidence_count,
       max(created_at) as last_practiced_at
from public.learning_skill_evidence
where profile_id = $1
group by skill_id
order by mastery_pct asc, evidence_count desc, skill_id
limit 20`, learnerID)
			if err != nil {
				return err
			}
			defer skillRows.Close()
			for skillRows.Next() {
				var skill LearnerSkillSnapshot
				if err := skillRows.Scan(
					&skill.SkillID, &skill.MasteryPct, &skill.EvidenceCount, &skill.LastPracticedAt,
				); err != nil {
					return err
				}
				skill.LastPracticedAt = timePointer(skill.LastPracticedAt)
				snapshot.Skills = append(snapshot.Skills, skill)
			}
			return skillRows.Err()
		}()
		if err != nil {
			return nil, err
		}
	}

	if hasScope(sharing.Scopes, "assessments") {
		var completedIDs []string
		if err := r.db.Pool().QueryRow(ctx, `
select coalesce(array_agg(checkpoint_id order by checkpoint_id), '{}'::text[])
from public.assessment_results
where profile_id = $1 and passed_at is not null
  and checkpoint_id not like 'recall-dojo:%' and checkpoint_id not like 'mock:%'`, learnerID).Scan(&completedIDs); err != nil {
			return nil, err
		}
		for _, itemID := range completedIDs {
			completed[itemID] = true
		}

		err = func() error {
			rows, err := r.db.Pool().Query(ctx, `
select 'assessment:' || checkpoint_id, checkpoint_id, updated_at, best_pct, passed_at is not null
from public.assessment_results
where profile_id = $1
  and checkpoint_id not like 'recall-dojo:%' and checkpoint_id not like 'mock:%'
order by updated_at desc, checkpoint_id
limit $2`, learnerID, maxEducatorEvidencePerSource)
			if err != nil {
				return err
			}
			defer rows.Close()
			for rows.Next() {
				var evidence LearningEvidence
				evidence.Kind = "assessment"
				if err := rows.Scan(
					&evidence.ID, &evidence.ItemID, &evidence.OccurredAt,
					&evidence.ScorePct, &evidence.Mastered,
				); err != nil {
					return err
				}
				evidence.OccurredAt = evidence.OccurredAt.UTC()
				snapshot.EvidenceTimeline = append(snapshot.EvidenceTimeline, evidence)
			}
			return rows.Err()
		}()
		if err != nil {
			return nil, err
		}
	}

	if hasScope(sharing.Scopes, "reviews") {
		if err := r.db.Pool().QueryRow(ctx, `
select count(*)::int from public.review_schedule
where profile_id = $1 and due <= now()`, learnerID).Scan(&snapshot.ReviewBacklog); err != nil {
			return nil, err
		}

		err = func() error {
			rows, err := r.db.Pool().Query(ctx, `
select 'review:' || problem_id, problem_id, updated_at, due
from public.review_schedule
where profile_id = $1
order by updated_at desc, problem_id
limit $2`, learnerID, maxEducatorEvidencePerSource)
			if err != nil {
				return err
			}
			defer rows.Close()
			for rows.Next() {
				var evidence LearningEvidence
				evidence.Kind = "review"
				if err := rows.Scan(
					&evidence.ID, &evidence.ItemID, &evidence.OccurredAt, &evidence.DueAt,
				); err != nil {
					return err
				}
				evidence.OccurredAt = evidence.OccurredAt.UTC()
				evidence.DueAt = timePointer(evidence.DueAt)
				snapshot.EvidenceTimeline = append(snapshot.EvidenceTimeline, evidence)
			}
			return rows.Err()
		}()
		if err != nil {
			return nil, err
		}
	}

	for itemID := range completed {
		snapshot.CompletedItemIDs = append(snapshot.CompletedItemIDs, itemID)
	}
	sort.Strings(snapshot.CompletedItemIDs)
	sort.Slice(snapshot.EvidenceTimeline, func(i, j int) bool {
		return snapshot.EvidenceTimeline[i].OccurredAt.After(snapshot.EvidenceTimeline[j].OccurredAt)
	})
	if len(snapshot.EvidenceTimeline) > 100 {
		snapshot.EvidenceTimeline = snapshot.EvidenceTimeline[:100]
	}
	return snapshot, nil
}

var _ CoachingStore = (*Repository)(nil)
