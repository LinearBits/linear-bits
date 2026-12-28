package erpbridge

import (
	"context"
	"log/slog"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

// LearningPort is the ERP side of "learning at work": the training an
// employer assigned moves with the member's Linear Learn progress, and
// verifiable credentials mirror into HR employee certifications.
type LearningPort interface {
	SyncLearnCourseProgress(ctx context.Context, progress erp.LearnCourseProgress) (erp.LearnSyncResult, error)
	LearnLinkedProfileIDs(ctx context.Context) ([]string, error)
	OpenLearnAssignments(ctx context.Context, after erp.LearnAssignment, limit int) ([]erp.LearnAssignment, error)
	ImportLearnCourses(ctx context.Context, req erp.ImportLearnCoursesRequest) (*erp.ImportLearnCoursesResult, error)
}

// certificationSyncPort is an optional extension of LearningPort implemented by
// *erp.Runtime to mirror Learn credentials into people.employee_certifications.
type certificationSyncPort interface {
	SyncEmployeeCertification(ctx context.Context, cert erp.EmployeeCertificationSync) (int, error)
}

type credentialSyncStore interface {
	LearnCredentialByID(ctx context.Context, credentialID string) (*LearnCredentialRow, error)
	LearnCredentialsForProfiles(ctx context.Context, profileIDs []string) ([]LearnCredentialRow, error)
}

// learnProgressStore reads Learn progress and keeps the catch-up watermark.
type learnProgressStore interface {
	LearnProgressOf(ctx context.Context, profileID, courseID string) (*LearnProgress, error)
	LearnProgressChangedAfter(ctx context.Context, profileIDs []string, after learnCursor, limit int) ([]LearnProgress, error)
	LearnProgressFor(ctx context.Context, pairs []erp.LearnAssignment) ([]LearnProgress, error)
	SyncWatermark(ctx context.Context, source string) (time.Time, bool, error)
	SaveSyncWatermark(ctx context.Context, source string, at time.Time) error
}

const (
	learnWatermarkSource = "course_enrollments"
	// learnCatchUpOverlap re-reads enrolments stamped this long before the
	// watermark: a write stamps updated_at when its transaction starts and
	// becomes visible when it commits, so it can land behind a scan that has
	// already passed it. A sync is idempotent, so reading a row twice is
	// harmless.
	learnCatchUpOverlap  = 2 * time.Minute
	learnCatchUpPage     = 500
	learnCatchUpInterval = 5 * time.Minute
	// learnReconcileEvery runs the full pass over open LEARN assignments every
	// this many catch-up ticks (and on the first): it finds an assignment made
	// after the member had already progressed, which no Learn change reports.
	learnReconcileEvery = 12
	learnReconcilePage  = 500
)

// learnSync records Linear Learn progress on employer-assigned training: on
// each course event (best effort, the in-process bus drops when full) and from
// a durable catch-up that reads course_enrollments past a watermark, plus a
// periodic pass over every open LEARN assignment.
type learnSync struct {
	erp   LearningPort
	store learnProgressStore
	now   func() time.Time
}

func newLearnSync(rt LearningPort, store learnProgressStore) *learnSync {
	if rt == nil || store == nil {
		return nil
	}
	return &learnSync{erp: rt, store: store, now: time.Now}
}

func progressOf(p LearnProgress) erp.LearnCourseProgress {
	started := p.EnrolledAt
	return erp.LearnCourseProgress{ProfileID: p.ProfileID, CourseID: p.CourseID, StartedAt: &started, CompletedAt: p.CompletedAt}
}

// onCourseActivity syncs one member's course after a Learn event: their
// enrolment when they have one, else the event itself as the start.
func (s *learnSync) onCourseActivity(ctx context.Context, profileID, courseID string, at time.Time) {
	if s == nil || profileID == "" || courseID == "" {
		return
	}
	progress := erp.LearnCourseProgress{ProfileID: profileID, CourseID: courseID, StartedAt: &at}
	row, err := s.store.LearnProgressOf(ctx, profileID, courseID)
	if err != nil {
		slog.WarnContext(ctx, "erpbridge: read learn progress failed", "course_id", courseID, "error", err)
		return
	}
	if row != nil {
		progress = progressOf(*row)
	}
	if _, err := s.erp.SyncLearnCourseProgress(ctx, progress); err != nil {
		slog.WarnContext(ctx, "erpbridge: learn progress sync failed; the catch-up will retry", "course_id", courseID, "error", err)
	}
}

// subscribe syncs on course completion and on every completed lesson (a
// course in progress).
func (s *learnSync) subscribe(bus *domainevents.Bus) {
	if s == nil || bus == nil {
		return
	}
	domainevents.Subscribe(bus, domainevents.CourseCompleted, "erp_learning_sync.course_completed",
		func(ctx context.Context, e domainevents.Event[domainevents.CourseCompletedPayload]) {
			s.onCourseActivity(ctx, e.ProfileID, e.Payload.CourseID, e.OccurredAt)
		})
	// Learning announces each newly stored lesson read with its course
	// (learning/events.go publishLessonsCompleted); a lesson with no course
	// has no training record to sync.
	domainevents.Subscribe(bus, domainevents.LessonCompleted, "erp_learning_sync.lesson_completed",
		func(ctx context.Context, e domainevents.Event[domainevents.LessonCompletedPayload]) {
			s.onCourseActivity(ctx, e.ProfileID, e.Payload.CourseID, e.OccurredAt)
		})
	domainevents.Subscribe(bus, domainevents.CredentialIssued, "erp_learning_sync.credential_issued",
		func(ctx context.Context, e domainevents.Event[domainevents.CredentialIssuedPayload]) {
			s.onCredentialActivity(ctx, e.ProfileID, e.Payload)
		})
}

func (s *learnSync) onCredentialActivity(ctx context.Context, profileID string, p domainevents.CredentialIssuedPayload) {
	if s == nil || profileID == "" || p.CredentialID == "" {
		return
	}
	certPort, ok := s.erp.(certificationSyncPort)
	if !ok {
		return
	}
	status := "active"
	if p.Revoked {
		status = "revoked"
	}
	syncReq := erp.EmployeeCertificationSync{
		ProfileID:         profileID,
		CredentialID:      p.CredentialID,
		CertificationSlug: p.SubjectKind + ":" + p.SubjectID,
		Title:             p.SubjectID,
		Issuer:            "LinearBits Learn",
		VerificationCode:  p.PublicSlug,
		Status:            status,
	}
	if credStore, ok := s.store.(credentialSyncStore); ok {
		if row, err := credStore.LearnCredentialByID(ctx, p.CredentialID); err != nil {
			slog.WarnContext(ctx, "erpbridge: read credential for HR sync failed", "credential_id", p.CredentialID, "error", err)
		} else if row != nil {
			syncReq = credentialSyncOf(*row)
		}
	}
	if syncReq.CertificationSlug == ":" || syncReq.CertificationSlug == "" {
		return
	}
	if _, err := certPort.SyncEmployeeCertification(ctx, syncReq); err != nil {
		slog.WarnContext(ctx, "erpbridge: employee certification sync failed", "credential_id", p.CredentialID, "error", err)
	}
}

func credentialSyncOf(row LearnCredentialRow) erp.EmployeeCertificationSync {
	slug := row.SubjectKind + ":" + row.SubjectID
	if row.SubjectKind == "" {
		slug = row.SubjectID
	}
	return erp.EmployeeCertificationSync{
		ProfileID:         row.ProfileID,
		CredentialID:      row.CredentialID,
		CertificationSlug: slug,
		Title:             row.Title,
		Issuer:            "LinearBits Learn",
		VerificationCode:  row.PublicSlug,
		IssuedAt:          row.IssuedAt,
		Status:            row.Status,
		Metadata: map[string]any{
			"subjectKind": row.SubjectKind,
			"subjectId":   row.SubjectID,
		},
	}
}

// catchUp syncs every enrolment of a member with open LEARN assignments that
// changed since the watermark, then moves the watermark past them. A row whose
// sync fails holds the watermark before it, so the next run retries it.
func (s *learnSync) catchUp(ctx context.Context) (int, error) {
	started := s.now()
	watermark, _, err := s.store.SyncWatermark(ctx, learnWatermarkSource)
	if err != nil {
		return 0, err
	}
	profiles, err := s.erp.LearnLinkedProfileIDs(ctx)
	if err != nil {
		return 0, err
	}
	next := started
	synced := 0
	if len(profiles) > 0 {
		cursor := learnCursor{}
		if !watermark.IsZero() {
			cursor.updatedAt = watermark.Add(-learnCatchUpOverlap)
		}
		var held *time.Time
		for {
			rows, err := s.store.LearnProgressChangedAfter(ctx, profiles, cursor, learnCatchUpPage)
			if err != nil {
				return synced, err
			}
			for _, row := range rows {
				if _, err := s.erp.SyncLearnCourseProgress(ctx, progressOf(row)); err != nil {
					slog.WarnContext(ctx, "erpbridge: learn catch-up sync failed; will retry", "course_id", row.CourseID, "error", err)
					if held == nil {
						at := row.UpdatedAt.Add(-time.Microsecond)
						held = &at
					}
					continue
				}
				synced++
			}
			if len(rows) < learnCatchUpPage {
				break
			}
			last := rows[len(rows)-1]
			cursor = learnCursor{updatedAt: last.UpdatedAt, profileID: last.ProfileID, courseID: last.CourseID}
		}
		if held != nil && held.Add(learnCatchUpOverlap).Before(next) {
			next = held.Add(learnCatchUpOverlap)
		}
	}
	if next.After(watermark) || watermark.IsZero() {
		if err := s.store.SaveSyncWatermark(ctx, learnWatermarkSource, next); err != nil {
			return synced, err
		}
	}
	return synced, nil
}

// reconcile visits every open LEARN assignment and syncs the member's Learn
// enrolment for it.
func (s *learnSync) reconcile(ctx context.Context) (int, error) {
	synced := 0
	after := erp.LearnAssignment{}
	for {
		page, err := s.erp.OpenLearnAssignments(ctx, after, learnReconcilePage)
		if err != nil {
			return synced, err
		}
		if len(page) == 0 {
			break
		}
		rows, err := s.store.LearnProgressFor(ctx, page)
		if err != nil {
			return synced, err
		}
		for _, row := range rows {
			if ctx.Err() != nil {
				return synced, ctx.Err()
			}
			if _, err := s.erp.SyncLearnCourseProgress(ctx, progressOf(row)); err != nil {
				slog.WarnContext(ctx, "erpbridge: learn reconcile sync failed", "course_id", row.CourseID, "error", err)
				continue
			}
			synced++
		}
		if len(page) < learnReconcilePage {
			break
		}
		after = page[len(page)-1]
	}
	if certPort, ok := s.erp.(certificationSyncPort); ok {
		if credStore, ok := s.store.(credentialSyncStore); ok {
			profiles, err := s.erp.LearnLinkedProfileIDs(ctx)
			if err != nil {
				return synced, err
			}
			if len(profiles) > 0 {
				if paged, ok := credStore.(interface {
					LearnCredentialsForProfilesPage(context.Context, []string, time.Time, string, int) ([]LearnCredentialRow, error)
				}); ok {
					var afterAt time.Time
					var afterID string
					for {
						creds, err := paged.LearnCredentialsForProfilesPage(ctx, profiles, afterAt, afterID, learnReconcilePage)
						if err != nil {
							return synced, err
						}
						for _, cred := range creds {
							if ctx.Err() != nil {
								return synced, ctx.Err()
							}
							n, err := certPort.SyncEmployeeCertification(ctx, credentialSyncOf(cred))
							if err != nil {
								slog.WarnContext(ctx, "erpbridge: credential reconcile sync failed", "credential_id", cred.CredentialID, "error", err)
								continue
							}
							synced += n
						}
						if len(creds) < learnReconcilePage {
							break
						}
						last := creds[len(creds)-1]
						afterAt, afterID = last.IssuedAt, last.CredentialID
					}
				} else {
					creds, err := credStore.LearnCredentialsForProfiles(ctx, profiles)
					if err != nil {
						return synced, err
					}
					for _, cred := range creds {
						if ctx.Err() != nil {
							return synced, ctx.Err()
						}
						n, err := certPort.SyncEmployeeCertification(ctx, credentialSyncOf(cred))
						if err != nil {
							slog.WarnContext(ctx, "erpbridge: credential reconcile sync failed", "credential_id", cred.CredentialID, "error", err)
							continue
						}
						synced += n
					}
				}
			}
		}
	}
	return synced, nil
}

// run is the catch-up worker: a catch-up every interval, with the
// assignment pass on the first tick and every learnReconcileEvery after.
func (s *learnSync) run(ctx context.Context) {
	if s == nil {
		return
	}
	ticker := time.NewTicker(learnCatchUpInterval)
	defer ticker.Stop()
	for tick := 0; ; tick++ {
		if tick%learnReconcileEvery == 0 {
			if n, err := s.reconcile(ctx); err != nil {
				slog.WarnContext(ctx, "erpbridge: learn assignment reconcile failed", "error", err)
			} else if n > 0 {
				slog.InfoContext(ctx, "erpbridge: learn assignment reconcile", "synced", n)
			}
		}
		if n, err := s.catchUp(ctx); err != nil {
			slog.WarnContext(ctx, "erpbridge: learn progress catch-up failed", "error", err)
		} else if n > 0 {
			slog.InfoContext(ctx, "erpbridge: learn progress catch-up", "synced", n)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
