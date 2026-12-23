package learning

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

const maxEducatorEvidencePerSource = 100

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
	SaveCoachingShare(context.Context, string, string, []string) (*LearnerSharing, error)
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

func (r *Repository) ListEligibleEducators(
	ctx context.Context,
	learnerID string,
	limit int,
) ([]CoachingPeer, error) {
	if _, err := database.ParseUUID(learnerID); err != nil {
		return nil, err
	}
	if r.profiles == nil {
		return nil, errors.New("learning profile port not configured")
	}
	rows, err := r.profiles.ListEligibleEducators(ctx, learnerID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]CoachingPeer, len(rows))
	for i, p := range rows {
		out[i] = CoachingPeer{ID: p.ID, DisplayName: p.DisplayName}
	}
	return out, nil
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
	if r.profiles == nil {
		return nil, errors.New("learning profile port not configured")
	}
	rows, err := r.db.Pool().Query(ctx, `
select s.educator_profile_id::text, s.granted_at, s.updated_at, s.scopes
from public.learning_coaching_shares s
where s.learner_profile_id = $1 and cardinality(s.scopes) > 0
order by s.updated_at desc`, learner)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	raw := []LearnerSharing{}
	ids := []string{}
	for rows.Next() {
		var sharing LearnerSharing
		var grantedAt *time.Time
		var updatedAt time.Time
		if err := rows.Scan(&sharing.EducatorID, &grantedAt, &updatedAt, &sharing.Scopes); err != nil {
			return nil, err
		}
		sharing.GrantedAt = timePointer(grantedAt)
		sharing.UpdatedAt = timePointer(&updatedAt)
		raw = append(raw, sharing)
		ids = append(ids, sharing.EducatorID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	profs, err := r.profiles.CoachingProfilesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make([]LearnerSharing, 0, len(raw))
	for _, s := range raw {
		p, ok := profs[s.EducatorID]
		if !ok {
			continue
		}
		s.EducatorName = p.DisplayName
		out = append(out, s)
	}
	return out, nil
}

func (r *Repository) SaveCoachingShare(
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
	if r.profiles == nil {
		return nil, errors.New("learning profile port not configured")
	}
	edProfile, ok, err := r.profiles.EligibleEducator(ctx, educatorID)
	if err != nil {
		return nil, err
	}
	if !ok {
		if len(scopes) == 0 {
			return r.revokeCoachingShare(ctx, learner, educator, educatorID)
		}
		return nil, ErrEducatorNotEligible
	}
	educatorName := edProfile.DisplayName
	learnerExists, err := r.profiles.NonAnonymousProfileExists(ctx, learnerID)
	if err != nil {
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
func (r *Repository) revokeCoachingShare(ctx context.Context, learner, educator pgtype.UUID, educatorID string) (*LearnerSharing, error) {
	var sharing LearnerSharing
	var grantedAt *time.Time
	var updatedAt time.Time
	err := r.db.Pool().QueryRow(ctx, `
update public.learning_coaching_shares s
set scopes = '{}', granted_at = null, updated_at = now()
where s.learner_profile_id = $1 and s.educator_profile_id = $2
returning s.educator_profile_id::text, s.granted_at, s.updated_at, s.scopes`,
		learner, educator,
	).Scan(&sharing.EducatorID, &grantedAt, &updatedAt, &sharing.Scopes)
	if database.IsNoRows(err) {
		return nil, ErrEducatorNotEligible
	}
	if err != nil {
		return nil, err
	}
	profs, err := r.profiles.CoachingProfilesByIDs(ctx, []string{educatorID})
	if err != nil {
		return nil, err
	}
	if p, ok := profs[educatorID]; ok {
		sharing.EducatorName = p.DisplayName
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
       ''::text, a.title, a.item_ids, a.due_at, a.status, a.created_at, a.updated_at
from public.learning_assignments a`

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
	if err := r.hydrateAssignments(ctx, page); err != nil {
		return nil, nil, err
	}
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
       ''::text, u.title, u.item_ids, u.due_at, u.status, u.created_at, u.updated_at
from updated u`, assignment, learner, status)
	out, err := scanAssignment(row)
	if database.IsNoRows(err) {
		return nil, ErrAssignmentNotFound
	}
	if err != nil {
		return nil, err
	}
	return r.hydrateAssignment(ctx, out)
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
	if r.profiles == nil {
		return nil, errors.New("learning profile port not configured")
	}
	rows, err := r.db.Pool().Query(ctx, `
select s.learner_profile_id::text, s.scopes
from public.learning_coaching_shares s
where s.educator_profile_id = $1
  and cardinality(s.scopes) > 0`, educator)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	raw := []CoachingPeer{}
	ids := []string{}
	for rows.Next() {
		var learner CoachingPeer
		if err := rows.Scan(&learner.ID, &learner.SharingScopes); err != nil {
			return nil, err
		}
		raw = append(raw, learner)
		ids = append(ids, learner.ID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	profs, err := r.profiles.CoachingProfilesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make([]CoachingPeer, 0, len(raw))
	for _, l := range raw {
		p, ok := profs[l.ID]
		if !ok || p.IsAnonymous {
			continue
		}
		l.DisplayName = p.DisplayName
		out = append(out, l)
	}
	slices.SortFunc(out, func(a, b CoachingPeer) int {
		if a.DisplayName != b.DisplayName {
			if a.DisplayName < b.DisplayName {
				return -1
			}
			return 1
		}
		if a.ID < b.ID {
			return -1
		}
		if a.ID > b.ID {
			return 1
		}
		return 0
	})
	if limit > 0 && len(out) > limit {
		out = out[:limit]
	}
	return out, nil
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
	if r.profiles == nil {
		return CoachingPeer{}, LearnerSharing{}, errors.New("learning profile port not configured")
	}
	var learner CoachingPeer
	var sharing LearnerSharing
	var grantedAt, updatedAt *time.Time
	err = r.db.Pool().QueryRow(ctx, `
select s.learner_profile_id::text, coalesce(s.scopes, '{}'::text[]),
       s.granted_at, s.updated_at
from public.learning_coaching_shares s
where s.educator_profile_id = $1
  and s.learner_profile_id = $2
  and cardinality(s.scopes) > 0`,
		educator, learnerIDValue,
	).Scan(&learner.ID, &learner.SharingScopes, &grantedAt, &updatedAt)
	if database.IsNoRows(err) {
		return CoachingPeer{}, LearnerSharing{}, ErrCoachingConsentRequired
	}
	if err != nil {
		return CoachingPeer{}, LearnerSharing{}, err
	}
	profs, err := r.profiles.CoachingProfilesByIDs(ctx, []string{learner.ID})
	if err != nil {
		return CoachingPeer{}, LearnerSharing{}, err
	}
	p, ok := profs[learner.ID]
	if !ok || p.IsAnonymous {
		return CoachingPeer{}, LearnerSharing{}, ErrCoachingConsentRequired
	}
	learner.DisplayName = p.DisplayName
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
