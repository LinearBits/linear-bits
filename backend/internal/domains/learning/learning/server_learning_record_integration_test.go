//go:build integration

package learning

import (
	"context"
	"crypto/sha256"
	"errors"
	"strconv"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// B4/B5: the upsert reports which reads it inserted, with the reading's
// course; a re-push of the same read is not a new lesson.
func TestUpsertReadsReportingInsertedNamesNewReadsAndTheirCourse(t *testing.T) {
	pool := typeAlongTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Inserted reads")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	suffix := strconv.FormatInt(time.Now().UnixNano(), 10)
	courseID, topicID, readingID := "reads-course-"+suffix, "reads-topic-"+suffix, "reads-reading-"+suffix
	t.Cleanup(func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from public.items where course_id = $1`, courseID)
		_, _ = pool.Exec(bg, `delete from public.topics where id = $1`, topicID)
		_, _ = pool.Exec(bg, `delete from public.courses where id = $1`, courseID)
	})
	for _, stmt := range []struct {
		sql  string
		args []any
	}{
		{`insert into public.courses (id, title) values ($1, 'Reads course')`, []any{courseID}},
		{`insert into public.topics (id, course_id, title) values ($1, $2, 'Reads topic')`, []any{topicID, courseID}},
		{`insert into public.items (id, course_id, topic_id, kind, title, published_at, content_version, sort_order)
		  values ($1, $2, $3, 'reading', 'Reads reading', now(), '1', 1)`, []any{readingID, courseID, topicID}},
	} {
		if _, err := pool.Exec(ctx, stmt.sql, stmt.args...); err != nil {
			t.Fatal(err)
		}
	}
	read := []LessonReadDTO{{ItemID: readingID, ReadAt: time.Now().UTC().Add(-time.Minute)}}
	merged, inserted, err := repo.UpsertReadsReportingInserted(ctx, owner, read)
	if err != nil || len(merged) != 1 {
		t.Fatalf("first push merged=%v err=%v", merged, err)
	}
	if len(inserted) != 1 || inserted[0] != (insertedLessonRead{ItemID: readingID, CourseID: courseID}) {
		t.Fatalf("inserted = %+v, want the read in %s", inserted, courseID)
	}
	if _, again, err := repo.UpsertReadsReportingInserted(ctx, owner, read); err != nil || len(again) != 0 {
		t.Fatalf("a re-push reported %+v err=%v", again, err)
	}
}

// C10: two devices' increments add up under the per-learner lock, and a
// retried increment id adds nothing.
func TestUpsertProgressWithIncrementsAddsUpAcrossDevices(t *testing.T) {
	pool := typeAlongTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Progress increments")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	push := func(id string, attempts int) ([]ProblemProgressDTO, []AppliedProgressIncrement) {
		t.Helper()
		rows := []ProblemProgressDTO{{ProblemID: "two-sum", Attempts: attempts, Correct: 1, UpdatedAt: time.Now().UTC()}}
		merged, applied, err := repo.UpsertProgressWithIncrements(ctx, owner, rows,
			map[string]progressIncrement{"two-sum": {ID: id, Attempts: 1, Correct: 1}})
		if err != nil {
			t.Fatal(err)
		}
		return merged, applied
	}
	const deviceA, deviceB = "0f8b6c1e-1111-4111-8111-00000000000a", "0f8b6c1e-2222-4222-8222-00000000000b"
	push(deviceA, 1)
	merged, applied := push(deviceB, 1)
	if len(merged) != 1 || merged[0].Attempts != 2 || merged[0].Correct != 2 {
		t.Fatalf("after two devices = %+v, want 2 attempts and 2 correct", merged)
	}
	if len(applied) != 1 || applied[0].Attempts != 1 {
		t.Fatalf("applied = %+v", applied)
	}
	merged, applied = push(deviceA, 1)
	if merged[0].Attempts != 2 || applied[0].IncrementID != deviceA || applied[0].Attempts != 1 {
		t.Fatalf("a retried increment = %+v applied %+v", merged, applied)
	}
}

// C1/C2/B12: the certificate day streak is the learner's streak — activity
// days on the stored zone's calendar, bridged by a freeze.
func TestRewardEvidenceUsesTheLearnersStreak(t *testing.T) {
	pool := openLearningLogicTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Server streak")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	loc, err := time.LoadLocation("Etc/GMT+7")
	if err != nil {
		t.Fatal(err)
	}
	if err := repo.SaveActivityTimeZone(ctx, owner, loc.String()); err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	today := civilDay(now, loc)
	at := func(daysAgo, hour int) time.Time {
		d := today.AddDate(0, 0, -daysAgo)
		return time.Date(d.Year(), d.Month(), d.Day(), hour, 0, 0, 0, loc)
	}
	for _, stamp := range []time.Time{at(4, 21), at(3, 21), at(1, 8)} {
		if err := repo.RecordActivityDay(ctx, owner, ActivityLessonRead, stamp); err != nil {
			t.Fatal(err)
		}
	}
	if err := repo.UseStreakFreeze(ctx, owner, today.AddDate(0, 0, -2), "starter", 1, now, loc); err != nil {
		t.Fatal(err)
	}
	evidence, err := repo.RewardEvidence(ctx, owner, now)
	if err != nil {
		t.Fatal(err)
	}
	if evidence.StudyDayStreak != 3 || evidence.BestStudyDayStreak != 3 {
		t.Fatalf("study-day streak = %d best %d, want 3 local days bridged by the freeze",
			evidence.StudyDayStreak, evidence.BestStudyDayStreak)
	}
	counts, err := repo.ListActivityDayCounts(ctx, owner, today.AddDate(0, 0, -10), loc)
	if err != nil || len(counts) != 3 || counts[0].Date != today.AddDate(0, 0, -1).Format(dayLayout) {
		t.Fatalf("day counts = %+v err=%v", counts, err)
	}
	if zone, err := repo.ActivityTimeZone(ctx, owner); err != nil || zone != "Etc/GMT+7" {
		t.Fatalf("zone = %q err=%v", zone, err)
	}
}

// Extra scope: a challenge binds one source, a released challenge cannot be
// bound again, releases are capped, and a solution viewed before issue makes
// the pass assisted.
func TestRunChallengeStatesBindReleaseAndAssisted(t *testing.T) {
	pool := openLearningLogicTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Run challenge states")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	now := time.Now().UTC().Truncate(time.Second)
	issue := func(nonce string) []byte {
		t.Helper()
		hash := runChallengeNonceHash(owner, nonce)
		if _, err := repo.CreateRunChallenge(ctx, runChallengeRecord{
			NonceHash: hash, ProfileID: owner, ProblemID: "two-sum", ContentVersion: "1",
			PolicyVersion: runPolicyV2, Language: "go", IssuedAt: now, ExpiresAt: now.Add(runChallengeTTL),
		}, 50); err != nil {
			t.Fatal(err)
		}
		return hash
	}
	source := sha256.Sum256([]byte("package main"))
	other := sha256.Sum256([]byte("package other"))
	first := issue("0123456789abcdef")
	if err := repo.BindRunChallengeSource(ctx, owner, first, source[:]); err != nil {
		t.Fatal(err)
	}
	if err := repo.BindRunChallengeSource(ctx, owner, first, source[:]); err != nil {
		t.Fatalf("same source: %v", err)
	}
	if err := repo.BindRunChallengeSource(ctx, owner, first, other[:]); !errors.Is(err, ErrRunChallengeMismatch) {
		t.Fatalf("other source: %v", err)
	}
	if err := repo.BindRunChallengeSource(ctx, owner, first, nil); !errors.Is(err, ErrRunChallengeMismatch) {
		t.Fatalf("unbound retry of a bound challenge: %v", err)
	}
	if release, err := repo.ReleaseRunChallenge(ctx, owner, first, "judge-busy", now, 2); err != nil || !release.Released {
		t.Fatalf("release = %+v err=%v", release, err)
	}
	if released, err := repo.RunChallengeReleased(ctx, owner, first); err != nil || !released {
		t.Fatalf("released = %v err=%v", released, err)
	}
	if err := repo.BindRunChallengeSource(ctx, owner, first, source[:]); !errors.Is(err, errRunChallengeReleased) {
		t.Fatalf("re-issuing a released challenge: %v", err)
	}
	if release, err := repo.ReleaseRunChallenge(ctx, owner, first, "judge-busy", now, 2); err != nil || !release.Released {
		t.Fatalf("idempotent release = %+v err=%v", release, err)
	}
	second, third := issue("1123456789abcdef"), issue("2123456789abcdef")
	if release, _ := repo.ReleaseRunChallenge(ctx, owner, second, "runner-unavailable", now, 2); !release.Released {
		t.Fatal("second release refused")
	}
	if release, _ := repo.ReleaseRunChallenge(ctx, owner, third, "runner-unavailable", now, 2); release.Released || !release.Limited {
		t.Fatalf("release over the cap = %+v", release)
	}
	if _, err := repo.ReleaseRunChallenge(ctx, owner, runChallengeNonceHash(owner, "ffffffffffffffff"), "judge-busy", now, 2); !errors.Is(err, ErrRunChallengeMissing) {
		t.Fatalf("unknown challenge: %v", err)
	}

	if assisted, err := repo.RunPassAssisted(ctx, owner, third); err != nil || assisted {
		t.Fatalf("assisted before any view = %v err=%v", assisted, err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.problem_progress (profile_id, problem_id, solution_viewed_at, updated_at)
values ($1::uuid, 'two-sum', $2, now())`, owner, now.Add(-time.Minute)); err != nil {
		t.Fatal(err)
	}
	if assisted, err := repo.RunPassAssisted(ctx, owner, third); err != nil || !assisted {
		t.Fatalf("assisted after a view = %v err=%v", assisted, err)
	}
}

// C5: a server-graded quiz pick is the learner's quiz attempt and the day's
// activity; a retried attempt id stores nothing new.
func TestRecordPracticeAnswerStoresAQuizAttempt(t *testing.T) {
	pool := openLearningLogicTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Practice answers")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	now := time.Now().UTC()
	answer := PracticeAnswer{AttemptID: "quiz-attempt-integration-1", ProblemID: "two-sum", Correct: true,
		Prompt: "Which?", Picked: "Hash map", Answer: "Hash map", At: now}
	if recorded, err := repo.RecordPracticeAnswer(ctx, owner, answer); err != nil || !recorded {
		t.Fatalf("recorded = %v err=%v", recorded, err)
	}
	var kind, source string
	var correct bool
	if err := pool.QueryRow(ctx, `
select kind, correct, coalesce(detail->>'source', '') from public.problem_attempts
where profile_id = $1::uuid and id = $2::uuid`, owner, mustPracticeAnswerAttemptID(t, owner, answer.AttemptID)).Scan(&kind, &correct, &source); err != nil {
		t.Fatal(err)
	}
	if kind != "quiz" || !correct || source != practiceAnswerSource {
		t.Fatalf("attempt kind=%s correct=%v source=%s", kind, correct, source)
	}
	days, err := repo.ListActivityDays(ctx, owner, utcDay(now).AddDate(0, 0, -1), time.UTC)
	if err != nil || len(days) != 1 {
		t.Fatalf("activity days = %v err=%v", days, err)
	}
	answer.Correct = false
	if recorded, err := repo.RecordPracticeAnswer(ctx, owner, answer); err != nil || recorded {
		t.Fatalf("a conflicting retry recorded = %v err=%v", recorded, err)
	}
}

func mustPracticeAnswerAttemptID(t *testing.T, owner, clientID string) string {
	t.Helper()
	id, err := practiceAnswerAttemptID(owner, clientID)
	if err != nil {
		t.Fatal(err)
	}
	return id
}
