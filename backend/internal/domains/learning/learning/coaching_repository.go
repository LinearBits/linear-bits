package learning

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

var (
	ErrCoachingConsentRequired = errors.New("learner has not shared coaching evidence")
	ErrEducatorNotEligible     = errors.New("educator is not eligible for coaching")
	ErrLearnerNotFound         = errors.New("learner not found")
	ErrAssignmentNotFound      = errors.New("assignment not found")
	ErrCoachingNoteNotFound    = errors.New("coaching note not found")
)

type AssignmentInput struct {
	LearnerID string
	Title     string
	ItemIDs   []string
	DueAt     *time.Time
	Status    string
}

type CoachingStore interface {
	ListEligibleEducators(context.Context, string, int) ([]CoachingPeer, error)
	ListCoachingShares(context.Context, string) ([]LearnerSharing, error)
	SetCoachingShare(context.Context, string, string, []string) (*LearnerSharing, error)
	ListLearnerAssignments(context.Context, string) ([]Assignment, error)
	UpdateLearnerAssignmentStatus(context.Context, string, string, string) (*Assignment, error)
	ListEducatorLearners(context.Context, string, int) ([]CoachingPeer, error)
	GetEducatorLearner(context.Context, string, string) (*EducatorLearnerDetail, error)
	CreateAssignment(context.Context, string, AssignmentInput) (*Assignment, error)
	UpdateAssignment(context.Context, string, string, AssignmentInput) (*Assignment, error)
	CreateCoachingNote(context.Context, string, string, string) (*CoachingNote, error)
	UpdateCoachingNote(context.Context, string, string, string) (*CoachingNote, error)
	DeleteCoachingNote(context.Context, string, string) (bool, error)
}

// eligibleEducatorSQL is the "can be granted a coaching share" predicate,
// factored out so ListEligibleEducators and SetCoachingShare can never drift
// on who counts as an eligible educator.
const eligibleEducatorSQL = `is_anonymous = false and (is_admin = true or admin_role in ('admin', 'editor'))`

const maxEducatorEvidencePerSource = 100

func (r *Repository) ListEligibleEducators(
	ctx context.Context,
	learnerID string,
	limit int,
) ([]CoachingPeer, error) {
	learner, err := database.ParseUUID(learnerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
select id::text, display_name
from public.profiles
where id <> $1
  and `+eligibleEducatorSQL+`
order by display_name, id
limit $2`, learner, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CoachingPeer{}
	for rows.Next() {
		var educator CoachingPeer
		if err := rows.Scan(&educator.ID, &educator.DisplayName); err != nil {
			return nil, err
		}
		out = append(out, educator)
	}
	return out, rows.Err()
}

func timePointer(value *time.Time) *time.Time {
	if value == nil {
		return nil
	}
	utcValue := value.UTC()
	return &utcValue
}

func (r *Repository) ListCoachingShares(ctx context.Context, learnerID string) ([]LearnerSharing, error) {
	learner, err := database.ParseUUID(learnerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
select s.educator_profile_id::text, p.display_name, s.granted_at, s.updated_at, s.scopes
from public.learning_coaching_shares s
join public.profiles p on p.id = s.educator_profile_id
where s.learner_profile_id = $1 and cardinality(s.scopes) > 0
order by s.updated_at desc`, learner)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []LearnerSharing{}
	for rows.Next() {
		var sharing LearnerSharing
		var grantedAt *time.Time
		var updatedAt time.Time
		if err := rows.Scan(
			&sharing.EducatorID, &sharing.EducatorName, &grantedAt, &updatedAt, &sharing.Scopes,
		); err != nil {
			return nil, err
		}
		sharing.GrantedAt = timePointer(grantedAt)
		sharing.UpdatedAt = timePointer(&updatedAt)
		out = append(out, sharing)
	}
	return out, rows.Err()
}

func (r *Repository) SetCoachingShare(
	ctx context.Context,
	learnerID, educatorID string,
	scopes []string,
) (*LearnerSharing, error) {
	learner, err := database.ParseUUID(learnerID)
	if err != nil {
		return nil, err
	}
	educator, err := database.ParseUUID(educatorID)
	if err != nil {
		return nil, err
	}
	var educatorName string
	err = r.db.Pool().QueryRow(ctx, `
select display_name
from public.profiles
where id = $1 and `+eligibleEducatorSQL, educator).Scan(&educatorName)
	if database.IsNoRows(err) {
		// Revoking is the learner's exit and must not depend on the educator's
		// current role: a demoted educator's share stayed granted (DELETE
		// answered 400), and a later re-promotion reopened the learner's data.
		if len(scopes) == 0 {
			return r.revokeCoachingShare(ctx, learner, educator)
		}
		return nil, ErrEducatorNotEligible
	}
	if err != nil {
		return nil, err
	}
	var learnerExists bool
	if err := r.db.Pool().QueryRow(ctx,
		`select exists(select 1 from public.profiles where id = $1 and is_anonymous = false)`,
		learner,
	).Scan(&learnerExists); err != nil {
		return nil, err
	}
	if !learnerExists {
		return nil, ErrLearnerNotFound
	}

	var sharing LearnerSharing
	var grantedAt *time.Time
	var updatedAt time.Time
	err = r.db.Pool().QueryRow(ctx, `
insert into public.learning_coaching_shares
  (learner_profile_id, educator_profile_id, scopes, granted_at, updated_at)
values ($1, $2, $3, case when cardinality($3::text[]) > 0 then now() else null end, now())
on conflict (learner_profile_id, educator_profile_id) do update set
  scopes = excluded.scopes,
  granted_at = case
    when cardinality(excluded.scopes) = 0 then null
    when public.learning_coaching_shares.granted_at is null then now()
    else public.learning_coaching_shares.granted_at
  end,
  updated_at = now()
returning educator_profile_id::text, granted_at, updated_at, scopes`,
		learner, educator, scopes,
	).Scan(&sharing.EducatorID, &grantedAt, &updatedAt, &sharing.Scopes)
	if err != nil {
		return nil, err
	}
	if sharing.Scopes == nil {
		sharing.Scopes = []string{}
	}
	sharing.EducatorName = educatorName
	sharing.GrantedAt = timePointer(grantedAt)
	sharing.UpdatedAt = timePointer(&updatedAt)
	return &sharing, nil
}

// revokeCoachingShare clears an existing share whatever the educator's role.
// With no share to clear there is nothing to revoke, so an educator who is not
// eligible still reads as ErrEducatorNotEligible.
func (r *Repository) revokeCoachingShare(ctx context.Context, learner, educator pgtype.UUID) (*LearnerSharing, error) {
	var sharing LearnerSharing
	var grantedAt *time.Time
	var updatedAt time.Time
	err := r.db.Pool().QueryRow(ctx, `
update public.learning_coaching_shares s
set scopes = '{}', granted_at = null, updated_at = now()
from public.profiles p
where s.learner_profile_id = $1 and s.educator_profile_id = $2
  and p.id = s.educator_profile_id
returning s.educator_profile_id::text, p.display_name, s.granted_at, s.updated_at, s.scopes`,
		learner, educator,
	).Scan(&sharing.EducatorID, &sharing.EducatorName, &grantedAt, &updatedAt, &sharing.Scopes)
	if database.IsNoRows(err) {
		return nil, ErrEducatorNotEligible
	}
	if err != nil {
		return nil, err
	}
	if sharing.Scopes == nil {
		sharing.Scopes = []string{}
	}
	sharing.GrantedAt = timePointer(grantedAt)
	sharing.UpdatedAt = timePointer(&updatedAt)
	return &sharing, nil
}

func scanAssignment(row interface {
	Scan(...any) error
}) (*Assignment, error) {
	var assignment Assignment
	var assignedAt, updatedAt time.Time
	err := row.Scan(
		&assignment.ID,
		&assignment.LearnerID,
		&assignment.CreatedBy,
		&assignment.CreatedByName,
		&assignment.Title,
		&assignment.ItemIDs,
		&assignment.DueAt,
		&assignment.Status,
		&assignedAt,
		&updatedAt,
	)
	if err != nil {
		return nil, err
	}
	assignment.ContractVersion = LearningContractVersion
	assignment.AssignedAt = assignedAt.UTC()
	assignment.DueAt = timePointer(assignment.DueAt)
	assignment.UpdatedAt = updatedAt.UTC()
	return &assignment, nil
}

const assignmentSelect = `
select a.id::text, a.learner_profile_id::text, a.educator_profile_id::text,
       p.display_name, a.title, a.item_ids, a.due_at, a.status, a.created_at, a.updated_at
from public.learning_assignments a
join public.profiles p on p.id = a.educator_profile_id`

func normalizeCoachingPageLimit(limit int) int {
	if limit <= 0 {
		return defaultLimit
	}
	if limit > maxLimit {
		return maxLimit
	}
	return limit
}

func assignmentPageResult(
	assignments []Assignment,
	limit int,
) ([]Assignment, *assignmentPageCursor) {
	if len(assignments) <= limit {
		return assignments, nil
	}
	assignments = assignments[:limit]
	last := assignments[len(assignments)-1]
	return assignments, &assignmentPageCursor{
		AssignedAt: last.AssignedAt.UTC(), ID: last.ID,
	}
}

func (r *Repository) listAssignmentsPage(
	ctx context.Context,
	learnerID, educatorID string,
	cursor *assignmentPageCursor,
	limit int,
) ([]Assignment, *assignmentPageCursor, error) {
	learner, err := database.ParseUUID(learnerID)
	if err != nil {
		return nil, nil, err
	}
	if educatorID != "" {
		if _, err := database.ParseUUID(educatorID); err != nil {
			return nil, nil, err
		}
	}
	limit = normalizeCoachingPageLimit(limit)
	var (
		cursorAssignedAt *time.Time
		cursorID         any
	)
	if cursor != nil {
		assignedAt := cursor.AssignedAt.UTC()
		id, err := database.ParseUUID(cursor.ID)
		if err != nil {
			return nil, nil, err
		}
		cursorAssignedAt = &assignedAt
		cursorID = id
	}
	rows, err := r.db.Pool().Query(ctx, assignmentSelect+`
where a.learner_profile_id = $1
  and (nullif($2::text, '') is null or a.educator_profile_id = nullif($2::text, '')::uuid)
  and ($3::timestamptz is null
    or a.created_at < $3::timestamptz
    or (a.created_at = $3::timestamptz and a.id < $4::uuid))
order by a.created_at desc, a.id desc
limit $5`,
		learner, educatorID, cursorAssignedAt, cursorID, int32(limit+1),
	)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	out := make([]Assignment, 0, limit+1)
	for rows.Next() {
		assignment, err := scanAssignment(rows)
		if err != nil {
			return nil, nil, err
		}
		out = append(out, *assignment)
	}
	if err := rows.Err(); err != nil {
		return nil, nil, err
	}
	page, next := assignmentPageResult(out, limit)
	return page, next, nil
}

func (r *Repository) ListLearnerAssignmentsPage(
	ctx context.Context,
	learnerID string,
	cursor *assignmentPageCursor,
	limit int,
) ([]Assignment, *assignmentPageCursor, error) {
	return r.listAssignmentsPage(ctx, learnerID, "", cursor, limit)
}

func (r *Repository) ListLearnerAssignments(ctx context.Context, learnerID string) ([]Assignment, error) {
	assignments, _, err := r.ListLearnerAssignmentsPage(ctx, learnerID, nil, maxLimit)
	return assignments, err
}

func (r *Repository) UpdateLearnerAssignmentStatus(
	ctx context.Context,
	learnerID, assignmentID, status string,
) (*Assignment, error) {
	learner, err := database.ParseUUID(learnerID)
	if err != nil {
		return nil, err
	}
	assignment, err := database.ParseUUID(assignmentID)
	if err != nil {
		return nil, err
	}
	row := r.db.Pool().QueryRow(ctx, `
with updated as (
  update public.learning_assignments
  set status = $3, updated_at = now()
  where id = $1 and learner_profile_id = $2 and status <> 'cancelled' and status <> 'completed'
  returning *
)
select u.id::text, u.learner_profile_id::text, u.educator_profile_id::text,
       p.display_name, u.title, u.item_ids, u.due_at, u.status, u.created_at, u.updated_at
from updated u
join public.profiles p on p.id = u.educator_profile_id`, assignment, learner, status)
	out, err := scanAssignment(row)
	if database.IsNoRows(err) {
		return nil, ErrAssignmentNotFound
	}
	return out, err
}

func (r *Repository) ListEducatorLearners(
	ctx context.Context,
	educatorID string,
	limit int,
) ([]CoachingPeer, error) {
	educator, err := database.ParseUUID(educatorID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
select p.id::text, p.display_name, s.scopes
from public.learning_coaching_shares s
join public.profiles p on p.id = s.learner_profile_id
where s.educator_profile_id = $1
  and cardinality(s.scopes) > 0
  and p.is_anonymous = false
order by p.display_name, p.id
limit $2`, educator, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CoachingPeer{}
	for rows.Next() {
		var learner CoachingPeer
		if err := rows.Scan(&learner.ID, &learner.DisplayName, &learner.SharingScopes); err != nil {
			return nil, err
		}
		out = append(out, learner)
	}
	return out, rows.Err()
}

func (r *Repository) educatorLearner(
	ctx context.Context,
	educatorID, learnerID string,
) (CoachingPeer, LearnerSharing, error) {
	educator, err := database.ParseUUID(educatorID)
	if err != nil {
		return CoachingPeer{}, LearnerSharing{}, err
	}
	learnerIDValue, err := database.ParseUUID(learnerID)
	if err != nil {
		return CoachingPeer{}, LearnerSharing{}, err
	}
	var learner CoachingPeer
	var sharing LearnerSharing
	var grantedAt, updatedAt *time.Time
	err = r.db.Pool().QueryRow(ctx, `
select p.id::text, p.display_name, coalesce(s.scopes, '{}'::text[]),
       s.granted_at, s.updated_at
from public.learning_coaching_shares s
join public.profiles p on p.id = s.learner_profile_id
where s.educator_profile_id = $1
  and s.learner_profile_id = $2
  and cardinality(s.scopes) > 0
  and p.is_anonymous = false`,
		educator, learnerIDValue,
	).Scan(&learner.ID, &learner.DisplayName, &learner.SharingScopes, &grantedAt, &updatedAt)
	if database.IsNoRows(err) {
		return CoachingPeer{}, LearnerSharing{}, ErrCoachingConsentRequired
	}
	if err != nil {
		return CoachingPeer{}, LearnerSharing{}, err
	}
	sharing = LearnerSharing{
		EducatorID: educatorID, GrantedAt: timePointer(grantedAt),
		UpdatedAt: timePointer(updatedAt), Scopes: learner.SharingScopes,
	}
	return learner, sharing, nil
}

func (r *Repository) listEducatorAssignmentsPage(
	ctx context.Context,
	educatorID, learnerID string,
	cursor *assignmentPageCursor,
	limit int,
) ([]Assignment, *assignmentPageCursor, error) {
	return r.listAssignmentsPage(ctx, learnerID, educatorID, cursor, limit)
}

func (r *Repository) GetEducatorLearner(
	ctx context.Context,
	educatorID, learnerID string,
) (*EducatorLearnerDetail, error) {
	detail, _, _, err := r.GetEducatorLearnerPage(
		ctx, educatorID, learnerID, nil, nil, maxLimit,
	)
	return detail, err
}

func (r *Repository) GetEducatorLearnerPage(
	ctx context.Context,
	educatorID, learnerID string,
	assignmentsCursor *assignmentPageCursor,
	notesCursor *coachingNotePageCursor,
	limit int,
) (
	*EducatorLearnerDetail,
	*assignmentPageCursor,
	*coachingNotePageCursor,
	error,
) {
	learner, sharing, err := r.educatorLearner(ctx, educatorID, learnerID)
	if err != nil {
		return nil, nil, nil, err
	}
	var assignments []Assignment
	var assignmentsNext *assignmentPageCursor
	if hasScope(sharing.Scopes, "assignments") {
		assignments, assignmentsNext, err = r.listEducatorAssignmentsPage(
			ctx, educatorID, learnerID, assignmentsCursor, limit,
		)
		if err != nil {
			return nil, nil, nil, err
		}
	} else {
		assignments = []Assignment{}
	}
	detail := &EducatorLearnerDetail{
		ContractVersion: LearningContractVersion,
		Learner:         learner,
		Sharing:         sharing,
		Assignments:     assignments,
		CoachingNotes:   []CoachingNote{},
	}
	if len(sharing.Scopes) == 0 {
		return detail, assignmentsNext, nil, nil
	}
	var notesNext *coachingNotePageCursor
	if hasScope(sharing.Scopes, "notes") {
		notes, next, err := r.listCoachingNotesPage(
			ctx, educatorID, learnerID, notesCursor, limit,
		)
		if err != nil {
			return nil, nil, nil, err
		}
		detail.CoachingNotes = notes
		notesNext = next
	}
	snapshot, err := r.learnerSnapshot(ctx, learner, sharing)
	if err != nil {
		return nil, nil, nil, err
	}
	detail.Snapshot = snapshot
	return detail, assignmentsNext, notesNext, nil
}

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
		return nil, ErrCoachingConsentRequired
	}
	return out, err
}
