//go:build integration

package learning

import (
	"context"
	"strconv"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// B1 parity: course completion (CompleteCourseIfEligible), the per-item
// verdict (CourseEvidence, which track credentials sign) and the course-clear
// count (RewardEvidence.CoursesCompleted, which certifications read) agree at
// every step, type-along progress changes none of them, and an assisted pass
// completes the course while staying out of attested solves.
func TestCourseEvidenceParityAcrossCompletionRewardsAndCredentials(t *testing.T) {
	pool := typeAlongTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Course evidence parity")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	suffix := strconv.FormatInt(time.Now().UnixNano(), 10)
	courseID, topicID := "parity-course-"+suffix, "parity-topic-"+suffix
	readingID, quizID := "parity-reading-"+suffix, "parity-quiz-"+suffix
	problemID, itemID := "parity-problem-"+suffix, "parity-item-"+suffix
	t.Cleanup(func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from public.course_enrollments where course_id = $1`, courseID)
		_, _ = pool.Exec(bg, `delete from public.items where course_id = $1`, courseID)
		_, _ = pool.Exec(bg, `delete from public.problems where id = $1`, problemID)
		_, _ = pool.Exec(bg, `delete from public.topics where id = $1`, topicID)
		_, _ = pool.Exec(bg, `delete from public.courses where id = $1`, courseID)
	})
	for _, stmt := range []struct {
		sql  string
		args []any
	}{
		{`insert into public.courses (id, title) values ($1, 'Parity course')`, []any{courseID}},
		{`insert into public.topics (id, course_id, title) values ($1, $2, 'Parity topic')`, []any{topicID, courseID}},
		{`insert into public.problems (id, title) values ($1, 'Parity problem')`, []any{problemID}},
		{`insert into public.items (id, course_id, topic_id, kind, title, published_at, content_version, pass_pct, sort_order) values
		   ($1, $2, $3, 'reading', 'Parity reading', now(), '4', null, 1),
		   ($4, $2, $3, 'quiz', 'Parity quiz', now(), '1', 100, 2)`, []any{readingID, courseID, topicID, quizID}},
		{`insert into public.items (id, course_id, topic_id, kind, problem_id, title, published_at, sort_order)
		  values ($1, $2, $3, 'problem', $4, 'Parity item', now(), 3)`, []any{itemID, courseID, topicID, problemID}},
	} {
		if _, err := pool.Exec(ctx, stmt.sql, stmt.args...); err != nil {
			t.Fatal(err)
		}
	}

	assertAgree := func(label string, want bool) CourseEvidence {
		t.Helper()
		ev, err := repo.CourseEvidence(ctx, owner, courseID)
		if err != nil {
			t.Fatal(err)
		}
		rewards, err := repo.RewardEvidence(ctx, owner, time.Now())
		if err != nil {
			t.Fatal(err)
		}
		_, cleared, err := repo.CompleteCourseIfEligible(ctx, owner, courseID)
		if err != nil {
			t.Fatal(err)
		}
		if ev.Complete != want || cleared != want || (rewards.CoursesCompleted == 1) != want || len(ev.Items) != 3 {
			t.Fatalf("%s: evidence=%v completion=%v coursesCompleted=%d items=%d, want all %v",
				label, ev.Complete, cleared, rewards.CoursesCompleted, len(ev.Items), want)
		}
		return ev
	}

	assertAgree("nothing done", false)
	now := time.Now().UTC()
	if _, err := repo.UpsertReads(ctx, owner, []LessonReadDTO{{ItemID: readingID, ReadAt: now}}); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.assessment_results (profile_id, checkpoint_id, best_pct, attempts, passed_at, updated_at, passed_content_version)
values ($1, $2, 100, 1, now(), now(), '1')`, owner, quizID); err != nil {
		t.Fatal(err)
	}
	// Type-along below any threshold is not an input either way.
	if _, err := pool.Exec(ctx, `
insert into public.typealong_progress (profile_id, item_id, best_progress, required, updated_at)
values ($1, $2, 0, true, now())`, owner, itemID); err != nil {
		t.Fatal(err)
	}
	assertAgree("problem unsolved", false)

	if _, err := pool.Exec(ctx, `
insert into public.problem_progress
  (profile_id, problem_id, attempts, correct, mastered, run_passed, run_passed_version, run_passed_at,
   run_passed_assisted, solution_viewed_at, updated_at)
values ($1, $2, 1, 1, true, true, '1', now(), true, now() - interval '1 minute', now())`, owner, itemID); err != nil {
		t.Fatal(err)
	}
	ev := assertAgree("assisted pass", true)
	byID := map[string]CourseEvidenceItem{}
	for _, item := range ev.Items {
		byID[item.ItemID] = item
	}
	if item := byID[itemID]; !item.Assisted || item.Reason != EvidenceVerifiedRun {
		t.Fatalf("problem verdict=%+v, want an assisted verified run", item)
	}
	if item := byID[readingID]; item.EvidenceVersion != "4" || item.Reason != EvidenceRead {
		t.Fatalf("reading verdict=%+v, want the version read (4)", item)
	}
	if item := byID[quizID]; item.EvidenceVersion != "1" || item.Reason != EvidenceCheckpointPassed {
		t.Fatalf("quiz verdict=%+v", item)
	}
	rewards, err := repo.RewardEvidence(ctx, owner, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if rewards.AttestedSolves != 0 {
		t.Fatalf("assisted pass counted as an attested solve: %d", rewards.AttestedSolves)
	}
}

// F3: a solution view recorded before the run challenge was issued makes the
// pass assisted; an unassisted pass of the same version is never replaced by
// a later assisted one.
func TestSolutionViewMarksLaterPassAssisted(t *testing.T) {
	pool := typeAlongTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Solution view assisted pass")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	suffix := strconv.FormatInt(time.Now().UnixNano(), 10)
	courseID, topicID := "peek-course-"+suffix, "peek-topic-"+suffix
	problemID, itemID := "peek-problem-"+suffix, "peek-item-"+suffix
	t.Cleanup(func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from public.items where course_id = $1`, courseID)
		_, _ = pool.Exec(bg, `delete from public.problems where id = $1`, problemID)
		_, _ = pool.Exec(bg, `delete from public.topics where id = $1`, topicID)
		_, _ = pool.Exec(bg, `delete from public.courses where id = $1`, courseID)
	})
	for _, stmt := range []struct {
		sql  string
		args []any
	}{
		{`insert into public.courses (id, title) values ($1, 'Peek course')`, []any{courseID}},
		{`insert into public.topics (id, course_id, title) values ($1, $2, 'Peek topic')`, []any{topicID, courseID}},
		{`insert into public.problems (id, title) values ($1, 'Peek problem')`, []any{problemID}},
		{`insert into public.items (id, course_id, topic_id, kind, problem_id, title, published_at)
		  values ($1, $2, $3, 'problem', $4, 'Peek item', now())`, []any{itemID, courseID, topicID, problemID}},
	} {
		if _, err := pool.Exec(ctx, stmt.sql, stmt.args...); err != nil {
			t.Fatal(err)
		}
	}
	if err := repo.RecordSolutionView(ctx, owner, problemID, ""); err != nil {
		t.Fatal(err)
	}
	var viewed bool
	if err := pool.QueryRow(ctx, `
select solution_viewed_at is not null from public.problem_progress
where profile_id = $1 and problem_id = $2`, owner, itemID).Scan(&viewed); err != nil || !viewed {
		t.Fatalf("view not stamped on the item row: viewed=%v err=%v", viewed, err)
	}

	consume := func(issuedAt time.Time) bool {
		t.Helper()
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer tx.Rollback(ctx) //nolint:errcheck
		uid, _ := database.ParseUUID(owner)
		var prior runPassPrior
		if err := tx.QueryRow(ctx, `
select run_passed, run_passed_assisted, coalesce(run_passed_version, ''), solution_viewed_at
from public.problem_progress where profile_id = $1 and problem_id = $2 for update`, uid, itemID).Scan(
			&prior.runPassed, &prior.assisted, &prior.version, &prior.solutionViewedAt); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `
update public.problem_progress set run_passed = true, run_passed_version = '1', run_passed_at = now()
where profile_id = $1 and problem_id = $2`, uid, itemID); err != nil {
			t.Fatal(err)
		}
		if err := recordRunPassProvenance(ctx, tx, uid, acceptedRunResult{
			ProblemID: itemID, ContentVersion: "1", SourceHash: make([]byte, 32),
		}, issuedAt, prior); err != nil {
			t.Fatal(err)
		}
		if err := tx.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		var assisted bool
		if err := pool.QueryRow(ctx, `
select run_passed_assisted from public.problem_progress where profile_id = $1 and problem_id = $2`,
			owner, itemID).Scan(&assisted); err != nil {
			t.Fatal(err)
		}
		return assisted
	}
	if !consume(time.Now().Add(time.Minute)) {
		t.Fatal("a pass on a challenge issued after the view was not assisted")
	}
	if _, err := pool.Exec(ctx, `
update public.problem_progress set run_passed_assisted = false where profile_id = $1 and problem_id = $2`,
		owner, itemID); err != nil {
		t.Fatal(err)
	}
	if consume(time.Now().Add(time.Minute)) {
		t.Fatal("an assisted pass replaced an unassisted pass of the same version")
	}
	evidence, err := repo.RewardEvidence(ctx, owner, time.Now())
	if err != nil || evidence.AttestedSolves != 1 {
		t.Fatalf("unassisted pass not attested: %+v err=%v", evidence.AttestedSolves, err)
	}
}
