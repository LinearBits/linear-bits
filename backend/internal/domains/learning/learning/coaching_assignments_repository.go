package learning

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func (r *Repository) CreateAssignment(
	ctx context.Context,
	educatorID string,
	input AssignmentInput,
) (*Assignment, error) {
	educator, err := database.ParseUUID(educatorID)
	if err != nil {
		return nil, err
	}
	learner, err := database.ParseUUID(input.LearnerID)
	if err != nil {
		return nil, err
	}
	row := r.db.Pool().QueryRow(ctx, `
with active_share as (
  select s.learner_profile_id, s.educator_profile_id
  from public.learning_coaching_shares s
  join public.profiles p on p.id = s.learner_profile_id
  where s.learner_profile_id = $1
    and s.educator_profile_id = $2
    and ('assignments' = any(s.scopes))
    and p.is_anonymous = false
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
       p.display_name, i.title, i.item_ids, i.due_at, i.status, i.created_at, i.updated_at
from inserted i
join public.profiles p on p.id = i.educator_profile_id`,
		learner, educator, input.Title, input.ItemIDs, input.DueAt, input.Status,
	)
	out, err := scanAssignment(row)
	if database.IsNoRows(err) {
		return nil, ErrCoachingConsentRequired
	}
	return out, err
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
       p.display_name, u.title, u.item_ids, u.due_at, u.status, u.created_at, u.updated_at
from updated u
join public.profiles p on p.id = u.educator_profile_id`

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
	return out, err
}
