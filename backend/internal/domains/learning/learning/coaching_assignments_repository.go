package learning

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func (r *Repository) hydrateAssignment(ctx context.Context, a *Assignment) (*Assignment, error) {
	if a == nil || r.profiles == nil {
		return a, nil
	}
	profs, err := r.profiles.CoachingProfilesByIDs(ctx, []string{a.CreatedBy})
	if err != nil {
		return nil, err
	}
	if p, ok := profs[a.CreatedBy]; ok {
		a.CreatedByName = p.DisplayName
	}
	return a, nil
}

func (r *Repository) hydrateAssignments(ctx context.Context, items []Assignment) error {
	if len(items) == 0 || r.profiles == nil {
		return nil
	}
	ids := make([]string, len(items))
	for i := range items {
		ids[i] = items[i].CreatedBy
	}
	profs, err := r.profiles.CoachingProfilesByIDs(ctx, ids)
	if err != nil {
		return err
	}
	for i := range items {
		if p, ok := profs[items[i].CreatedBy]; ok {
			items[i].CreatedByName = p.DisplayName
		}
	}
	return nil
}

func (r *Repository) CreateAssignment(
	ctx context.Context,
	educatorID string,
	input AssignmentInput,
) (*Assignment, error) {
	if r.profiles == nil {
		return nil, errors.New("learning profile port not configured")
	}
	educator, err := database.ParseUUID(educatorID)
	if err != nil {
		return nil, err
	}
	learner, err := database.ParseUUID(input.LearnerID)
	if err != nil {
		return nil, err
	}
	learnerExists, err := r.profiles.NonAnonymousProfileExists(ctx, input.LearnerID)
	if err != nil {
		return nil, err
	}
	if !learnerExists {
		return nil, ErrCoachingConsentRequired
	}
	row := r.db.Pool().QueryRow(ctx, `
with active_share as (
  select s.learner_profile_id, s.educator_profile_id
  from public.learning_coaching_shares s
  where s.learner_profile_id = $1
    and s.educator_profile_id = $2
    and ('assignments' = any(s.scopes))
  for update of s
),
inserted as (
  insert into public.learning_assignments
    (learner_profile_id, educator_profile_id, title, item_ids, due_at, status)
  select $1, $2, $3, $4, $5, $6
  from active_share
  returning *
)
select i.id::text, i.learner_profile_id::text, i.educator_profile_id::text,
       ''::text, i.title, i.item_ids, i.due_at, i.status, i.created_at, i.updated_at
from inserted i`,
		learner, educator, input.Title, input.ItemIDs, input.DueAt, input.Status,
	)
	out, err := scanAssignment(row)
	if database.IsNoRows(err) {
		return nil, ErrCoachingConsentRequired
	}
	if err != nil {
		return nil, err
	}
	return r.hydrateAssignment(ctx, out)
}

const updateAssignmentSQL = `
with target as (
  select a.id, a.learner_profile_id, a.educator_profile_id
  from public.learning_assignments a
  where a.id = $1 and a.educator_profile_id = $2
),
active_share as (
  select s.learner_profile_id, s.educator_profile_id
  from public.learning_coaching_shares s
  join target t
    on t.learner_profile_id = s.learner_profile_id
   and t.educator_profile_id = s.educator_profile_id
	where ('assignments' = any(s.scopes))
  for update of s
),
updated as (
  update public.learning_assignments a
  set title = $3, item_ids = $4, due_at = $5, status = coalesce(nullif($6::text, ''), a.status), updated_at = now()
  from active_share s, target t
  where a.id = t.id
    and a.educator_profile_id = $2
    and a.status not in ('completed', 'cancelled')
    and s.learner_profile_id = a.learner_profile_id
    and s.educator_profile_id = a.educator_profile_id
  returning a.*
)
select u.id::text, u.learner_profile_id::text, u.educator_profile_id::text,
       ''::text, u.title, u.item_ids, u.due_at, u.status, u.created_at, u.updated_at
from updated u`

func (r *Repository) UpdateAssignment(
	ctx context.Context,
	educatorID, assignmentID string,
	input AssignmentInput,
) (*Assignment, error) {
	educator, err := database.ParseUUID(educatorID)
	if err != nil {
		return nil, err
	}
	assignment, err := database.ParseUUID(assignmentID)
	if err != nil {
		return nil, err
	}
	row := r.db.Pool().QueryRow(ctx, updateAssignmentSQL,
		assignment, educator, input.Title, input.ItemIDs, input.DueAt, input.Status,
	)
	out, err := scanAssignment(row)
	if database.IsNoRows(err) {
		var status string
		checkErr := r.db.Pool().QueryRow(ctx,
			`select status from public.learning_assignments where id = $1 and educator_profile_id = $2`,
			assignment, educator,
		).Scan(&status)
		if database.IsNoRows(checkErr) {
			return nil, ErrAssignmentNotFound
		}
		if checkErr != nil {
			return nil, checkErr
		}
		if status == "completed" || status == "cancelled" {
			return nil, ErrAssignmentNotFound
		}
		return nil, ErrCoachingConsentRequired
	}
	if err != nil {
		return nil, err
	}
	return r.hydrateAssignment(ctx, out)
}
