package learning

import (
	"context"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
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

// courseEvidenceQuery lists the required items of one course ($2) or of every
// course ($2 null) with the learner's ($1) evidence for each. $3 maps a
// problem's plugin id to its Recall Dojo assessment key.
const courseEvidenceQuery = `
	select i.course_id, i.id, i.kind,
	       coalesce(i.content_version, '1'),
	       case when i.kind = 'quiz' then 100 else coalesce(i.pass_pct, 100) end,
	       lr.item_id is not null,
	       coalesce(lr.content_version, ''),
	       coalesce(ar.best_pct, 0),
	       coalesce(ar.passed_content_version, ''),
	       coalesce(run.passed, false),
	       coalesce(run.assisted, false),
	       coalesce(run.version, ''),
	       ($3::jsonb ->> coalesce(nullif(p.plugin_id, ''), p.id, '')) is not null,
	       recall.checkpoint_id is not null,
	       coalesce(recall.passed_content_version, '')
	from public.items i
	join public.courses c on c.id = i.course_id and c.archived_at is null
	left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id
	left join public.problems p on p.id = coalesce(nullif(i.problem_id, ''), i.id)
	left join public.lesson_reads lr on lr.profile_id = $1 and lr.item_id = i.id
	left join public.assessment_results ar on ar.profile_id = $1 and ar.checkpoint_id = i.id
	-- A verified run latches under the catalog item id the runner challenged;
	-- client-pushed rows use the canonical problem id. The run is assisted only
	-- when every current-version pass on either row is.
	left join lateral (
	  select true as passed,
	         bool_and(pp.run_passed_assisted) as assisted,
	         min(pp.run_passed_version) as version
	  from public.problem_progress pp
	  where pp.profile_id = $1
	    and pp.problem_id in (i.id, coalesce(nullif(i.problem_id, ''), i.id))
	    and pp.run_passed
	    and coalesce(pp.run_passed_version, '') = coalesce(i.content_version, '1')
	  having count(*) > 0
	) run on i.kind = 'problem'
	left join public.assessment_results recall
	  on i.kind = 'problem'
	 and recall.profile_id = $1
	 and recall.checkpoint_id = ($3::jsonb ->> coalesce(nullif(p.plugin_id, ''), p.id, ''))
	 and recall.best_pct = 100 and recall.passed_at is not null
	where ($2::text is null or i.course_id = $2::text)
	  and i.archived_at is null
	  and i.published_at is not null
	  and t.id is not null and t.archived_at is null
	  and (i.kind <> 'problem' or (p.id is not null and p.archived_at is null))
	  and coalesce(
	        i.required_for_completion,
	        coalesce(i.curriculum_role, case
	          when i.kind = 'reading' then 'core'
	          when i.kind = 'quiz' then 'assessment'
	          when i.kind = 'problem' and coalesce(i.topic_id, '') like 'prep-%-all' then 'reference'
	          else 'core'
	        end) in ('core', 'assessment')
	      )
	  and coalesce(i.curriculum_role, case
	        when i.kind = 'reading' then 'core'
	        when i.kind = 'quiz' then 'assessment'
	        when i.kind = 'problem' and coalesce(i.topic_id, '') like 'prep-%-all' then 'reference'
	        else 'core'
	      end) <> 'reference'
	order by i.course_id, t.sort_order, t.id, i.sort_order, i.id`

// courseEvidenceItems evaluates the required items of courseID (every course
// when courseID is nil), grouped by course in catalog order.
func (r *Repository) courseEvidenceItems(
	ctx context.Context, profileID pgtype.UUID, courseID *string,
) (map[string][]CourseEvidenceItem, error) {
	r.recallDojos.load()
	rows, err := r.reader().Query(ctx, courseEvidenceQuery, profileID, courseID, r.recallDojos.assessmentKeys)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string][]CourseEvidenceItem{}
	for rows.Next() {
		var (
			row              courseEvidenceRow
			passPct, bestPct int32
		)
		if err := rows.Scan(
			&row.CourseID, &row.ItemID, &row.Kind, &row.ContentVersion, &passPct,
			&row.IsRead, &row.ReadVersion, &bestPct, &row.CheckpointVersion,
			&row.RunPassed, &row.RunAssisted, &row.RunVersion,
			&row.HasRecallKey, &row.RecallPassed, &row.RecallVersion,
		); err != nil {
			return nil, err
		}
		row.PassPct, row.BestPct = int(passPct), int(bestPct)
		out[row.CourseID] = append(out[row.CourseID], evaluateCourseEvidenceRow(row))
	}
	return out, rows.Err()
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
	byCourse, err := r.courseEvidenceItems(ctx, uid, &courseID)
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

// completedCourseCount counts the courses whose evidence is complete.
func (r *Repository) completedCourseCount(ctx context.Context, profileID pgtype.UUID) (int, error) {
	byCourse, err := r.courseEvidenceItems(ctx, profileID, nil)
	if err != nil {
		return 0, err
	}
	n := 0
	for _, items := range byCourse {
		if courseItemsComplete(items) {
			n++
		}
	}
	return n, nil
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
	byCourse, err := r.courseEvidenceItems(ctx, uid, &courseID)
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
