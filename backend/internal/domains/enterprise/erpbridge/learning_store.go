package erpbridge

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

// LearnProgress is a member's enrolment in one Linear Learn course
// (learn.course_enrollments).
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

// LearnProgressOf is the member's enrolment in the course, nil when they have
// none.
func (r *Repository) LearnProgressOf(ctx context.Context, profileID, courseID string) (*LearnProgress, error) {
	if _, perr := uuid.Parse(profileID); perr != nil || strings.TrimSpace(courseID) == "" {
		//nolint:nilerr // malformed profile UUID has no enrollment
		return nil, nil
	}
	if r.ports.Enrollments == nil {
		return nil, errors.New("erpbridge: enrollment ownership port not configured")
	}
	return r.ports.Enrollments.ProgressOf(ctx, profileID, courseID)
}

// LearnProgressChangedAfter pages the enrolments of the given members that
// changed after the cursor, oldest change first.
func (r *Repository) LearnProgressChangedAfter(ctx context.Context, profileIDs []string, after learnCursor, limit int) ([]LearnProgress, error) {
	if len(profileIDs) == 0 {
		return nil, nil
	}
	if r.ports.Enrollments == nil {
		return nil, errors.New("erpbridge: enrollment ownership port not configured")
	}
	return r.ports.Enrollments.ProgressChangedAfter(ctx, profileIDs, after.updatedAt, after.profileID, after.courseID, limit)
}

// LearnProgressFor reads the enrolments, where they exist, of the given
// member and course pairs.
func (r *Repository) LearnProgressFor(ctx context.Context, pairs []erp.LearnAssignment) ([]LearnProgress, error) {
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
	if r.ports.Enrollments == nil {
		return nil, errors.New("erpbridge: enrollment ownership port not configured")
	}
	return r.ports.Enrollments.ProgressFor(ctx, profiles, courses)
}

// SyncWatermark is how far the named catch-up has read; ok is false before
// its first run.
func (r *Repository) SyncWatermark(ctx context.Context, source string) (time.Time, bool, error) {
	var at time.Time
	err := r.db.Pool().QueryRow(ctx, `SELECT watermark FROM platform.erp_learning_sync_watermarks WHERE source = $1`, source).Scan(&at)
	if database.IsNoRows(err) {
		return time.Time{}, false, nil
	}
	if err != nil {
		return time.Time{}, false, err
	}
	return at, true, nil
}

// SaveSyncWatermark records how far the named catch-up has read.
func (r *Repository) SaveSyncWatermark(ctx context.Context, source string, at time.Time) error {
	_, err := r.db.Pool().Exec(ctx, `
		INSERT INTO platform.erp_learning_sync_watermarks (source, watermark, updated_at)
		VALUES ($1, $2, now())
		ON CONFLICT (source) DO UPDATE SET watermark = excluded.watermark, updated_at = now()`, source, at)
	return err
}

// LearnCatalogCourses describes the requested Learn courses as an ERP
// training import needs them, from Pad's course catalog. Unknown and archived
// courses are left out.
func (r *Repository) LearnCatalogCourses(ctx context.Context, courseIDs []string) ([]erp.LearnCatalogCourse, error) {
	if len(courseIDs) == 0 {
		return nil, nil
	}
	if r.ports.Catalog == nil {
		return nil, errors.New("erpbridge: catalog ownership port not configured")
	}
	return r.ports.Catalog.LearnCatalogCourses(ctx, courseIDs)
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

func (r *Repository) hydrateCredentialTitles(ctx context.Context, rows []CredentialRow) ([]LearnCredentialRow, error) {
	if len(rows) == 0 {
		return nil, nil
	}
	var missing []string
	seen := make(map[string]struct{})
	for _, c := range rows {
		if c.EvidenceTitle == "" && c.SubjectID != "" {
			if _, dup := seen[c.SubjectID]; !dup {
				seen[c.SubjectID] = struct{}{}
				missing = append(missing, c.SubjectID)
			}
		}
	}
	var titles map[string]string
	if len(missing) > 0 && r.ports.Catalog != nil {
		var err error
		titles, err = r.ports.Catalog.CourseTitlesByIDs(ctx, missing)
		if err != nil {
			return nil, err
		}
	}
	out := make([]LearnCredentialRow, len(rows))
	for i, c := range rows {
		title := c.EvidenceTitle
		if title == "" {
			title = titles[c.SubjectID]
		}
		if title == "" {
			title = c.SubjectID
		}
		out[i] = LearnCredentialRow{
			CredentialID: c.CredentialID,
			ProfileID:    c.ProfileID,
			SubjectKind:  c.SubjectKind,
			SubjectID:    c.SubjectID,
			Title:        title,
			PublicSlug:   c.PublicSlug,
			Status:       c.Status,
			IssuedAt:     c.IssuedAt,
			RevokedAt:    c.RevokedAt,
		}
	}
	return out, nil
}

// LearnCredentialByID reads one Learn credential with its evidence metadata.
func (r *Repository) LearnCredentialByID(ctx context.Context, credentialID string) (*LearnCredentialRow, error) {
	if _, err := uuid.Parse(strings.TrimSpace(credentialID)); err != nil {
		//nolint:nilerr // malformed credential UUID is not found
		return nil, nil
	}
	if r.ports.Credentials == nil {
		return nil, errors.New("erpbridge: credential ownership port not configured")
	}
	row, err := r.ports.Credentials.CredentialByID(ctx, credentialID)
	if err != nil || row == nil {
		return nil, err
	}
	hydrated, err := r.hydrateCredentialTitles(ctx, []CredentialRow{*row})
	if err != nil || len(hydrated) == 0 {
		return nil, err
	}
	return &hydrated[0], nil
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
	if len(profileIDs) == 0 {
		return nil, nil
	}
	if r.ports.Credentials == nil {
		return nil, errors.New("erpbridge: credential ownership port not configured")
	}
	rows, err := r.ports.Credentials.CredentialsForProfilesPage(ctx, profileIDs, afterIssuedAt, afterID, limit)
	if err != nil {
		return nil, err
	}
	return r.hydrateCredentialTitles(ctx, rows)
}
