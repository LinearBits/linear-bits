package learning

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// Course evidence is the one rule for "this course is complete". Course
// completion (CompleteCourseIfEligible), the course-clear reward count
// (RewardEvidence.CoursesCompleted, which certifications read) and the track
// credential (internal/app's credential adapter) all read it, so a course is
// complete in one place exactly when it is complete in the others.
//
// Every required, non-reference item under a live topic needs server-owned
// evidence: a reading needs a lesson read; a checkpoint needs a graded pass at
// 100%; a problem needs a verified run at the item's current content version or
// a passed Recall Dojo check. Type-along progress is self-reported practice and
// gates nothing. A verified run made after the learner viewed the reference
// solution is "assisted": it completes the item, and the item says so.

// Item verdict reasons.
const (
	EvidenceRead                = "read"
	EvidenceNotRead             = "not_read"
	EvidenceCheckpointPassed    = "checkpoint_passed"
	EvidenceCheckpointNotPassed = "checkpoint_not_passed"
	EvidenceVerifiedRun         = "verified_run"
	EvidenceRecallDojo          = "recall_dojo"
	EvidenceNeedsRun            = "needs_verified_run"
	EvidenceNeedsRunOrRecall    = "needs_verified_run_or_recall"
	EvidenceUnsupportedKind     = "unsupported_kind"
)

// CourseEvidenceItem is the server's verdict on one required item.
type CourseEvidenceItem struct {
	ItemID string `json:"itemId"`
	Kind   string `json:"kind"`
	// ContentVersion is the item's current catalog version.
	ContentVersion string `json:"contentVersion"`
	Complete       bool   `json:"complete"`
	Reason         string `json:"reason"`
	// Assisted marks a problem completed only by a verified run made after the
	// learner viewed its reference solution.
	Assisted bool `json:"assisted"`
	// EvidenceVersion is the content version the evidence was recorded at (the
	// version read, passed or run); empty when it predates version tracking.
	EvidenceVersion string `json:"evidenceVersion,omitempty"`
}

// CourseEvidence is the per-item verdict for one learner and course.
type CourseEvidence struct {
	CourseID string `json:"courseId"`
	// Complete holds when the course has at least one required item and every
	// required item is complete.
	Complete bool `json:"complete"`
	// CompletedAt is the latched enrollment completion, when there is one.
	CompletedAt *time.Time           `json:"completedAt,omitempty"`
	Items       []CourseEvidenceItem `json:"items"`
}

// courseEvidenceRow is one required item with the learner's stored evidence.
type courseEvidenceRow struct {
	CourseID, ItemID, Kind, ContentVersion string
	PassPct                                int
	IsRead                                 bool
	ReadVersion                            string
	BestPct                                int
	CheckpointVersion                      string
	RunPassed, RunAssisted                 bool
	RunVersion                             string
	HasRecallKey, RecallPassed             bool
	RecallVersion                          string
}

// evaluateCourseEvidenceRow is the per-item completion rule.
func evaluateCourseEvidenceRow(row courseEvidenceRow) CourseEvidenceItem {
	item := CourseEvidenceItem{ItemID: row.ItemID, Kind: row.Kind, ContentVersion: row.ContentVersion}
	switch row.Kind {
	case "reading":
		item.Complete = row.IsRead
		item.Reason = EvidenceNotRead
		if row.IsRead {
			item.Reason, item.EvidenceVersion = EvidenceRead, row.ReadVersion
		}
	case "quiz":
		item.Complete = row.BestPct >= row.PassPct
		item.Reason = EvidenceCheckpointNotPassed
		if item.Complete {
			item.Reason, item.EvidenceVersion = EvidenceCheckpointPassed, row.CheckpointVersion
		}
	case "problem":
		switch {
		case row.RunPassed && !row.RunAssisted:
			item.Complete, item.Reason, item.EvidenceVersion = true, EvidenceVerifiedRun, row.RunVersion
		case row.RecallPassed:
			item.Complete, item.Reason, item.EvidenceVersion = true, EvidenceRecallDojo, row.RecallVersion
		case row.RunPassed:
			item.Complete, item.Reason, item.EvidenceVersion = true, EvidenceVerifiedRun, row.RunVersion
			item.Assisted = true
		case row.HasRecallKey:
			item.Reason = EvidenceNeedsRunOrRecall
		default:
			item.Reason = EvidenceNeedsRun
		}
	default:
		item.Reason = EvidenceUnsupportedKind
	}
	return item
}

// courseItemsComplete is the course rule: a non-empty required set, all complete.
func courseItemsComplete(items []CourseEvidenceItem) bool {
	if len(items) == 0 {
		return false
	}
	for _, item := range items {
		if !item.Complete {
			return false
		}
	}
	return true
}

// learnerEvidence is what course evidence and rewards read about one learner:
// the catalog's required items and the learner's own rows, matched up in Go
// because content owns the catalog tables.
type learnerEvidence struct {
	items       []CourseEvidenceItemMeta
	reads       []lessonEvidence
	assessments map[string]assessmentEvidence
	runs        []runEvidence
}

type lessonEvidence struct {
	itemID, version string
	readAt          time.Time
}

type assessmentEvidence struct {
	bestPct int32
	version string
	perfect bool
}

type runEvidence struct {
	problemID, version       string
	passed, assisted, solved bool
}

// readsFor issues one statement per read, so they can share a batch. An empty courseID
// means every course.
func (e *learnerEvidence) readsFor(ctx context.Context, profileID pgtype.UUID, courseID string) []func(*Repository) error {
	return []func(*Repository) error{
		func(r *Repository) (err error) {
			e.items, err = r.catalog.CourseEvidenceCatalogItems(ctx, r.reader(), courseID)
			return err
		},
		func(r *Repository) error {
			rows, err := r.reader().Query(ctx,
				`select item_id, coalesce(content_version, ''), read_at from public.lesson_reads where profile_id = $1`, profileID)
			if err != nil {
				return err
			}
			e.reads, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (l lessonEvidence, err error) {
				err = row.Scan(&l.itemID, &l.version, &l.readAt)
				return l, err
			})
			return err
		},
		func(r *Repository) error {
			rows, err := r.reader().Query(ctx, `
select checkpoint_id, coalesce(best_pct, 0), coalesce(passed_content_version, ''),
       coalesce(best_pct = 100 and passed_at is not null, false)
from public.assessment_results where profile_id = $1`, profileID)
			if err != nil {
				return err
			}
			defer rows.Close()
			e.assessments = map[string]assessmentEvidence{}
			for rows.Next() {
				var id string
				var a assessmentEvidence
				if err := rows.Scan(&id, &a.bestPct, &a.version, &a.perfect); err != nil {
					return err
				}
				e.assessments[id] = a
			}
			return rows.Err()
		},
		func(r *Repository) error {
			rows, err := r.reader().Query(ctx, `
select problem_id, coalesce(run_passed_version, ''), coalesce(run_passed, false),
       coalesce(run_passed_assisted, false), coalesce(run_passed or mastered, false)
from public.problem_progress where profile_id = $1`, profileID)
			if err != nil {
				return err
			}
			e.runs, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (run runEvidence, err error) {
				err = row.Scan(&run.problemID, &run.version, &run.passed, &run.assisted, &run.solved)
				return run, err
			})
			return err
		},
	}
}

// courseEvidenceItems evaluates the required items of courseID (every course
// when courseID is empty), grouped by course in catalog order.
func (r *Repository) courseEvidenceItems(
	ctx context.Context, profileID pgtype.UUID, courseID string,
) (map[string][]CourseEvidenceItem, error) {
	if r.catalog == nil {
		return nil, errors.New("learning catalog port not configured")
	}
	var evidence learnerEvidence
	if err := r.together(ctx, evidence.readsFor(ctx, profileID, courseID)...); err != nil {
		return nil, err
	}
	return r.evaluateCourses(&evidence), nil
}

func (r *Repository) evaluateCourses(e *learnerEvidence) map[string][]CourseEvidenceItem {
	r.recallDojos.load()
	reads := make(map[string]string, len(e.reads))
	for _, l := range e.reads {
		reads[l.itemID] = l.version
	}
	runs := map[string][]runEvidence{}
	for _, run := range e.runs {
		if run.passed {
			runs[run.problemID] = append(runs[run.problemID], run)
		}
	}
	out := map[string][]CourseEvidenceItem{}
	keysMap := r.recallDojos.assessmentKeys
	for _, it := range e.items {
		row := courseEvidenceRow{
			CourseID:       it.CourseID,
			ItemID:         it.ItemID,
			Kind:           it.Kind,
			ContentVersion: it.ContentVersion,
			PassPct:        it.PassPct,
		}
		if ver, ok := reads[it.ItemID]; ok {
			row.IsRead = true
			row.ReadVersion = ver
		}
		if ar, ok := e.assessments[it.ItemID]; ok {
			row.BestPct = int(ar.bestPct)
			row.CheckpointVersion = ar.version
		}
		if it.Kind == "problem" {
			var matched []runEvidence
			for _, rec := range runs[it.ItemID] {
				if rec.version == it.ContentVersion {
					matched = append(matched, rec)
				}
			}
			if it.ProblemKey != it.ItemID {
				for _, rec := range runs[it.ProblemKey] {
					if rec.version == it.ContentVersion {
						matched = append(matched, rec)
					}
				}
			}
			if len(matched) > 0 {
				row.RunPassed = true
				row.RunAssisted = true
				row.RunVersion = matched[0].version
				for _, rec := range matched {
					if !rec.assisted {
						row.RunAssisted = false
					}
					if rec.version < row.RunVersion {
						row.RunVersion = rec.version
					}
				}
			}
			if recallKey, ok := keysMap[it.PluginKey]; ok {
				row.HasRecallKey = true
				if ar, found := e.assessments[recallKey]; found && ar.perfect {
					row.RecallPassed = true
					row.RecallVersion = ar.version
				}
			}
		}
		out[row.CourseID] = append(out[row.CourseID], evaluateCourseEvidenceRow(row))
	}
	return out
}

// CourseEvidence returns the learner's per-item verdict for one course.
func (r *Repository) CourseEvidence(ctx context.Context, ownerID, courseID string) (CourseEvidence, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return CourseEvidence{}, err
	}
	courseID = strings.TrimSpace(courseID)
	out := CourseEvidence{CourseID: courseID, Items: []CourseEvidenceItem{}}
	if courseID == "" {
		return out, nil
	}
	byCourse, err := r.courseEvidenceItems(ctx, uid, courseID)
	if err != nil {
		return CourseEvidence{}, err
	}
	if items := byCourse[courseID]; items != nil {
		out.Items = items
	}
	out.Complete = courseItemsComplete(out.Items)
	var completedAt pgtype.Timestamptz
	if err := r.db.Pool().QueryRow(ctx, `
		select completed_at from public.course_enrollments
		where profile_id = $1 and course_id = $2`, uid, courseID,
	).Scan(&completedAt); err != nil && !database.IsNoRows(err) {
		return CourseEvidence{}, err
	}
	if completedAt.Valid {
		t := completedAt.Time.UTC()
		out.CompletedAt = &t
	}
	return out, nil
}

// completedCourses counts the courses whose evidence is complete.
func completedCourses(byCourse map[string][]CourseEvidenceItem) int {
	n := 0
	for _, items := range byCourse {
		if courseItemsComplete(items) {
			n++
		}
	}
	return n
}

// CompleteCourseIfEligible latches course_enrollments.completed_at when the
// course evidence is complete.
func (r *Repository) CompleteCourseIfEligible(
	ctx context.Context, ownerID, courseID string,
) (*EnrollmentDTO, bool, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	courseID = strings.TrimSpace(courseID)
	if courseID == "" {
		return nil, false, nil
	}
	byCourse, err := r.courseEvidenceItems(ctx, uid, courseID)
	if err != nil {
		return nil, false, err
	}
	if !courseItemsComplete(byCourse[courseID]) {
		return nil, false, nil
	}
	var (
		enrolledAt  time.Time
		lastItemID  pgtype.Text
		progress    float32
		completedAt pgtype.Timestamptz
		updatedAt   time.Time
		outCourseID string
	)
	err = r.db.Pool().QueryRow(ctx, `
		insert into public.course_enrollments
		  (profile_id, course_id, progress, completed_at, updated_at)
		values ($1, $2, 1, now(), now())
		on conflict (profile_id, course_id) do update set
		  progress = 1,
		  completed_at = coalesce(public.course_enrollments.completed_at, now()),
		  updated_at = now()
		returning course_id, enrolled_at, last_item_id, progress, completed_at, updated_at`,
		uid, courseID,
	).Scan(&outCourseID, &enrolledAt, &lastItemID, &progress, &completedAt, &updatedAt)
	if err != nil {
		return nil, false, err
	}
	dto := EnrollmentDTO{
		CourseID:   outCourseID,
		EnrolledAt: enrolledAt.UTC(),
		Progress:   float64(progress),
		UpdatedAt:  updatedAt.UTC(),
	}
	if lastItemID.Valid && strings.TrimSpace(lastItemID.String) != "" {
		dto.LastItemID = lastItemID.String
	}
	if completedAt.Valid {
		t := completedAt.Time.UTC()
		dto.CompletedAt = &t
	}
	return &dto, true, nil
}
