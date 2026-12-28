package learning

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// EnrollmentProgressRow is one row of learn.course_enrollments exposed to erpbridge.
type EnrollmentProgressRow struct {
	ProfileID   string
	CourseID    string
	EnrolledAt  time.Time
	CompletedAt *time.Time
	UpdatedAt   time.Time
}

const enrollmentProgressCols = `profile_id::text, course_id, enrolled_at, completed_at, updated_at`

func scanEnrollmentProgress(row pgx.CollectableRow) (EnrollmentProgressRow, error) {
	var p EnrollmentProgressRow
	err := row.Scan(&p.ProfileID, &p.CourseID, &p.EnrolledAt, &p.CompletedAt, &p.UpdatedAt)
	return p, err
}

// EnrollmentProgressOf returns the member's enrollment in courseID, or nil when absent.
func (r *Repository) EnrollmentProgressOf(ctx context.Context, profileID, courseID string) (*EnrollmentProgressRow, error) {
	if _, perr := uuid.Parse(profileID); perr != nil || strings.TrimSpace(courseID) == "" {
		//nolint:nilerr // malformed profile UUID has no enrollment
		return nil, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
		SELECT `+enrollmentProgressCols+`
		  FROM learn.course_enrollments
		 WHERE profile_id = $1::uuid AND course_id = $2`, profileID, courseID)
	if err != nil {
		return nil, err
	}
	found, err := pgx.CollectRows(rows, scanEnrollmentProgress)
	if err != nil || len(found) == 0 {
		return nil, err
	}
	return &found[0], nil
}

// EnrollmentProgressChangedAfter pages enrollments for profileIDs after the cursor.
func (r *Repository) EnrollmentProgressChangedAfter(
	ctx context.Context,
	profileIDs []string,
	afterUpdatedAt time.Time,
	afterProfileID, afterCourseID string,
	limit int,
) ([]EnrollmentProgressRow, error) {
	if len(profileIDs) == 0 {
		return nil, nil
	}
	if afterProfileID == "" {
		afterProfileID = uuid.Nil.String()
	}
	rows, err := r.db.Pool().Query(ctx, `
		SELECT `+enrollmentProgressCols+`
		  FROM learn.course_enrollments
		 WHERE profile_id = ANY($1::uuid[])
		   AND (updated_at, profile_id, course_id) > ($2, $3::uuid, $4)
		 ORDER BY updated_at, profile_id, course_id
		 LIMIT $5`, profileIDs, afterUpdatedAt, afterProfileID, afterCourseID, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, scanEnrollmentProgress)
}

// EnrollmentProgressFor reads enrollments for the supplied (profileID, courseID) pairs.
func (r *Repository) EnrollmentProgressFor(
	ctx context.Context,
	profileIDs, courseIDs []string,
) ([]EnrollmentProgressRow, error) {
	if len(profileIDs) == 0 || len(profileIDs) != len(courseIDs) {
		return nil, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
		SELECT e.profile_id::text, e.course_id, e.enrolled_at, e.completed_at, e.updated_at
		  FROM learn.course_enrollments e
		  JOIN unnest($1::uuid[], $2::text[]) AS want(profile_id, course_id)
		    ON want.profile_id = e.profile_id AND want.course_id = e.course_id`, profileIDs, courseIDs)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, scanEnrollmentProgress)
}
