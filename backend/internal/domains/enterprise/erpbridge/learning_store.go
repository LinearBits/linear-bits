package erpbridge

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// LearnProgress is a member's enrolment in one Linear Learn course
// (public.course_enrollments).
type LearnProgress struct {
	ProfileID   string
	CourseID    string
	EnrolledAt  time.Time
	CompletedAt *time.Time
	UpdatedAt   time.Time
}

// learnCursor orders Learn enrolments by when they last changed.
type learnCursor struct {
	updatedAt time.Time
	profileID string
	courseID  string
}

var errNoDatabase = errors.New("pad database unavailable")

func (r *Repository) pool() (*database.DB, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errNoDatabase
	}
	return r.db, nil
}

const learnProgressColumns = `profile_id::text, course_id, enrolled_at, completed_at, updated_at`

func scanLearnProgress(row pgx.CollectableRow) (LearnProgress, error) {
	var p LearnProgress
	err := row.Scan(&p.ProfileID, &p.CourseID, &p.EnrolledAt, &p.CompletedAt, &p.UpdatedAt)
	return p, err
}

// LearnProgressOf is the member's enrolment in the course, nil when they have
// none.
func (r *Repository) LearnProgressOf(ctx context.Context, profileID, courseID string) (*LearnProgress, error) {
	db, err := r.pool()
	if err != nil {
		return nil, err
	}
	if _, perr := uuid.Parse(profileID); perr != nil || strings.TrimSpace(courseID) == "" {
		return nil, nil
	}
	rows, err := db.Pool().Query(ctx, `
		SELECT `+learnProgressColumns+`
		  FROM public.course_enrollments
		 WHERE profile_id = $1::uuid AND course_id = $2`, profileID, courseID)
	if err != nil {
		return nil, err
	}
	found, err := pgx.CollectRows(rows, scanLearnProgress)
	if err != nil || len(found) == 0 {
		return nil, err
	}
	return &found[0], nil
}

// LearnProgressChangedAfter pages the enrolments of the given members that
// changed after the cursor, oldest change first.
func (r *Repository) LearnProgressChangedAfter(ctx context.Context, profileIDs []string, after learnCursor, limit int) ([]LearnProgress, error) {
	db, err := r.pool()
	if err != nil {
		return nil, err
	}
	if len(profileIDs) == 0 {
		return nil, nil
	}
	afterProfile := after.profileID
	if afterProfile == "" {
		afterProfile = uuid.Nil.String()
	}
	rows, err := db.Pool().Query(ctx, `
		SELECT `+learnProgressColumns+`
		  FROM public.course_enrollments
		 WHERE profile_id = ANY($1::uuid[])
		   AND (updated_at, profile_id, course_id) > ($2, $3::uuid, $4)
		 ORDER BY updated_at, profile_id, course_id
		 LIMIT $5`, profileIDs, after.updatedAt, afterProfile, after.courseID, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, scanLearnProgress)
}

// LearnProgressFor reads the enrolments, where they exist, of the given
// member and course pairs.
func (r *Repository) LearnProgressFor(ctx context.Context, pairs []erp.LearnAssignment) ([]LearnProgress, error) {
	db, err := r.pool()
	if err != nil {
		return nil, err
	}
	profiles := make([]string, 0, len(pairs))
	courses := make([]string, 0, len(pairs))
	for _, p := range pairs {
		if _, perr := uuid.Parse(p.ProfileID); perr != nil || strings.TrimSpace(p.CourseID) == "" {
			continue
		}
		profiles = append(profiles, p.ProfileID)
		courses = append(courses, p.CourseID)
	}
	if len(profiles) == 0 {
		return nil, nil
	}
	rows, err := db.Pool().Query(ctx, `
		SELECT e.profile_id::text, e.course_id, e.enrolled_at, e.completed_at, e.updated_at
		  FROM public.course_enrollments e
		  JOIN unnest($1::uuid[], $2::text[]) AS want(profile_id, course_id)
		    ON want.profile_id = e.profile_id AND want.course_id = e.course_id`, profiles, courses)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, scanLearnProgress)
}

// SyncWatermark is how far the named catch-up has read; ok is false before
// its first run.
func (r *Repository) SyncWatermark(ctx context.Context, source string) (time.Time, bool, error) {
	db, err := r.pool()
	if err != nil {
		return time.Time{}, false, err
	}
	var at time.Time
	err = db.Pool().QueryRow(ctx, `SELECT watermark FROM public.erp_learning_sync_watermarks WHERE source = $1`, source).Scan(&at)
	if database.IsNoRows(err) {
		return time.Time{}, false, nil
	}
	if err != nil {
		return time.Time{}, false, err
	}
	return at, true, nil
}

// SetSyncWatermark records how far the named catch-up has read.
func (r *Repository) SetSyncWatermark(ctx context.Context, source string, at time.Time) error {
	db, err := r.pool()
	if err != nil {
		return err
	}
	_, err = db.Pool().Exec(ctx, `
		INSERT INTO public.erp_learning_sync_watermarks (source, watermark, updated_at)
		VALUES ($1, $2, now())
		ON CONFLICT (source) DO UPDATE SET watermark = excluded.watermark, updated_at = now()`, source, at)
	return err
}

// LearnCatalogCourses describes the requested Learn courses as an ERP
// training import needs them, from Pad's course catalog. Unknown and archived
// courses are left out.
func (r *Repository) LearnCatalogCourses(ctx context.Context, courseIDs []string) ([]erp.LearnCatalogCourse, error) {
	db, err := r.pool()
	if err != nil {
		return nil, err
	}
	if len(courseIDs) == 0 {
		return nil, nil
	}
	rows, err := db.Pool().Query(ctx, `
		SELECT c.id, c.title, COALESCE(c.summary, ''),
		       (SELECT count(*) FROM public.topics t WHERE t.course_id = c.id AND t.archived_at IS NULL),
		       COALESCE(items.n, 0), COALESCE(items.minutes, 0)
		  FROM public.courses c
		  LEFT JOIN LATERAL (
		    SELECT count(*) AS n, sum(COALESCE(NULLIF(i.estimated_minutes, 0), 20)) AS minutes
		      FROM public.items i
		      JOIN public.topics t ON t.id = i.topic_id AND t.archived_at IS NULL
		     WHERE t.course_id = c.id AND i.archived_at IS NULL
		  ) items ON true
		 WHERE c.id = ANY($1::text[]) AND c.archived_at IS NULL`, courseIDs)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (erp.LearnCatalogCourse, error) {
		var c erp.LearnCatalogCourse
		var topics, items, minutes int64
		if err := row.Scan(&c.ID, &c.Title, &c.Summary, &topics, &items, &minutes); err != nil {
			return c, err
		}
		c.TopicCount, c.ItemCount = int(topics), int(items)
		hours := float64(minutes) / 60
		c.EstimatedHours = max(1, float64(int(hours*2+0.5))/2)
		return c, nil
	})
}

// LearnCredentialRow is one LinearBits Learn verifiable credential ready to
// mirror into ERP HR people.employee_certifications.
type LearnCredentialRow struct {
	CredentialID string
	ProfileID    string
	SubjectKind  string
	SubjectID    string
	Title        string
	PublicSlug   string
	Status       string
	IssuedAt     time.Time
	RevokedAt    *time.Time
}

// LearnCredentialByID reads one Learn credential with its evidence metadata.
func (r *Repository) LearnCredentialByID(ctx context.Context, credentialID string) (*LearnCredentialRow, error) {
	db, err := r.pool()
	if err != nil {
		return nil, err
	}
	if _, err := uuid.Parse(strings.TrimSpace(credentialID)); err != nil {
		return nil, nil
	}
	var row LearnCredentialRow
	err = db.Pool().QueryRow(ctx, `
		SELECT c.id::text,
		       c.profile_id::text,
		       c.subject_kind,
		       e.subject_id,
		       COALESCE(
		         NULLIF(e.evidence->>'title', ''),
		         NULLIF(e.evidence->>'name', ''),
		         NULLIF(co.title, ''),
		         e.subject_id
		       ),
		       c.public_slug,
		       CASE WHEN c.status = 'revoked' OR c.revoked_at IS NOT NULL THEN 'revoked' ELSE 'active' END,
		       c.issued_at,
		       c.revoked_at
		  FROM public.credentials c
		  JOIN public.credential_evidence e ON e.id = c.evidence_id
		  LEFT JOIN public.courses co ON co.id = e.subject_id
		 WHERE c.id = $1::uuid`, credentialID).Scan(
		&row.CredentialID,
		&row.ProfileID,
		&row.SubjectKind,
		&row.SubjectID,
		&row.Title,
		&row.PublicSlug,
		&row.Status,
		&row.IssuedAt,
		&row.RevokedAt,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &row, nil
}

// LearnCredentialsForProfiles lists Learn credentials held by the given profiles.
func (r *Repository) LearnCredentialsForProfiles(ctx context.Context, profileIDs []string) ([]LearnCredentialRow, error) {
	return r.LearnCredentialsForProfilesPage(ctx, profileIDs, time.Time{}, "", 0)
}

// LearnCredentialsForProfilesPage lists up to limit Learn credentials ordered by
// (issued_at ASC, id ASC) after (afterIssuedAt, afterID). When limit <= 0, no cap
// is applied (for small single-call lookups).
func (r *Repository) LearnCredentialsForProfilesPage(
	ctx context.Context,
	profileIDs []string,
	afterIssuedAt time.Time,
	afterID string,
	limit int,
) ([]LearnCredentialRow, error) {
	db, err := r.pool()
	if err != nil {
		return nil, err
	}
	if len(profileIDs) == 0 {
		return nil, nil
	}
	query := `
		SELECT c.id::text,
		       c.profile_id::text,
		       c.subject_kind,
		       e.subject_id,
		       COALESCE(
		         NULLIF(e.evidence->>'title', ''),
		         NULLIF(e.evidence->>'name', ''),
		         NULLIF(co.title, ''),
		         e.subject_id
		       ),
		       c.public_slug,
		       CASE WHEN c.status = 'revoked' OR c.revoked_at IS NOT NULL THEN 'revoked' ELSE 'active' END,
		       c.issued_at,
		       c.revoked_at
		  FROM public.credentials c
		  JOIN public.credential_evidence e ON e.id = c.evidence_id
		  LEFT JOIN public.courses co ON co.id = e.subject_id
		 WHERE c.profile_id = ANY($1::uuid[])`
	args := []any{profileIDs}
	if afterID != "" {
		query += ` AND (c.issued_at, c.id) > ($2::timestamptz, $3::uuid)`
		args = append(args, afterIssuedAt, afterID)
	}
	query += ` ORDER BY c.issued_at ASC, c.id ASC`
	if limit > 0 {
		args = append(args, limit)
		query += fmt.Sprintf(` LIMIT $%d`, len(args))
	}
	rows, err := db.Pool().Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (LearnCredentialRow, error) {
		var c LearnCredentialRow
		err := row.Scan(&c.CredentialID, &c.ProfileID, &c.SubjectKind, &c.SubjectID, &c.Title, &c.PublicSlug, &c.Status, &c.IssuedAt, &c.RevokedAt)
		return c, err
	})
}
