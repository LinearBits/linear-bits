//go:build integration

package learning

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The client mirrors its whole progress / review / enrollment / assessment map
// on every push. A row the merge would not change must not be rewritten: no new
// tuple (xmin stays) and updated_at keeps meaning "last real change", which the
// updated_at keyset pages and the resume-pointer check both read.

func rowVersion(t *testing.T, pool *pgxpool.Pool, query string, args ...any) (string, time.Time) {
	t.Helper()
	var (
		xmin    string
		updated time.Time
	)
	if err := pool.QueryRow(context.Background(), query, args...).Scan(&xmin, &updated); err != nil {
		t.Fatal(err)
	}
	return xmin, updated
}

func TestEnrollmentResumePushRechecksAfterWaitingForConcurrentWriter(t *testing.T) {
	pool := softLatchTestPool(t)
	owner := softLatchTestOwner(t, pool, "Enrollment reload ordering")
	repo := TestRepository(database.NewDB(pool))
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	const course = "ordered-course"
	push := func(pointer string, updatedAt time.Time) ([]EnrollmentDTO, error) {
		return repo.UpsertEnrollments(ctx, owner, []EnrollmentDTO{
			{CourseID: course, LastItemID: pointer, UpdatedAt: updatedAt},
		})
	}
	if _, err := push("first", time.Time{}); err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC()
	const write = `update public.course_enrollments set last_item_id = $3, updated_at = $4
		where profile_id = $1 and course_id = $2`
	if _, err := pool.Exec(ctx, write, owner, course, "first", now.Add(-time.Hour)); err != nil {
		t.Fatal(err)
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, write, owner, course, "newer", now); err != nil {
		t.Fatal(err)
	}

	type response struct {
		rows []EnrollmentDTO
		err  error
	}
	done := make(chan response, 1)
	go func() {
		rows, err := push("from-stale-device", now.Add(-10*time.Minute))
		done <- response{rows, err}
	}()
	for {
		var blocked bool
		err := pool.QueryRow(ctx, `select exists (select 1 from pg_stat_activity
			where datname = current_database() and wait_event_type = 'Lock'
				and query like '-- name: UpsertEnrollment :one%')`).Scan(&blocked)
		if err != nil {
			t.Fatal(err)
		}
		if blocked {
			break
		}
		select {
		case result := <-done:
			t.Fatalf("stale write did not wait for the current one: %+v", result)
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		case <-time.After(5 * time.Millisecond):
		}
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	select {
	case result := <-done:
		if result.err != nil || len(result.rows) != 1 || result.rows[0].LastItemID != "newer" {
			t.Fatalf("stale write acknowledged %+v, error %v", result.rows, result.err)
		}
	case <-ctx.Done():
		t.Fatal(ctx.Err())
	}
	for _, move := range []struct {
		pointer string
		stamp   time.Time
	}{
		{"within-clock-skew", now.Add(-90 * time.Second)},
		{"legacy-client", time.Time{}},
	} {
		rows, err := push(move.pointer, move.stamp)
		if err != nil || len(rows) != 1 || rows[0].LastItemID != move.pointer {
			t.Fatalf("%s write acknowledged %+v, error %v", move.pointer, rows, err)
		}
	}
}

func TestEnrollmentBatchPreservesResponseOrderWhileSortingLocks(t *testing.T) {
	pool := softLatchTestPool(t)
	owner := softLatchTestOwner(t, pool, "Enrollment batch ordering")
	repo := TestRepository(database.NewDB(pool))
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	const earlier = "first-course"
	const later = "second-course"
	items := []EnrollmentDTO{{CourseID: later, LastItemID: "old"}, {CourseID: earlier, LastItemID: "old"}}
	if _, err := repo.UpsertEnrollments(ctx, owner, items); err != nil {
		t.Fatal(err)
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	const lock = `select course_id from public.course_enrollments
		where profile_id = $1 and course_id = $2 for update`
	if _, err := tx.Exec(ctx, lock, owner, later); err != nil {
		t.Fatal(err)
	}

	items[0].LastItemID, items[1].LastItemID = "next", "next"
	done := make(chan error, 1)
	go func() {
		rows, err := repo.UpsertEnrollments(ctx, owner, items)
		if err == nil && (len(rows) != 2 || rows[0].CourseID != later || rows[1].CourseID != earlier) {
			err = errors.New("response did not preserve input course order")
		}
		done <- err
	}()
	for {
		var blocked bool
		err := pool.QueryRow(ctx, `select exists (select 1 from pg_stat_activity
			where datname = current_database() and wait_event_type = 'Lock'
				and query like '-- name: UpsertEnrollment :one%')`).Scan(&blocked)
		if err != nil {
			t.Fatal(err)
		}
		if blocked {
			break
		}
		select {
		case err := <-done:
			t.Fatalf("batch did not wait for the locked enrollment: %v", err)
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		case <-time.After(5 * time.Millisecond):
		}
	}
	var lockError *pgconn.PgError
	_, err = pool.Exec(ctx, lock+" nowait", owner, earlier)
	if !errors.As(err, &lockError) || lockError.Code != "55P03" {
		t.Fatalf("while waiting for the later course, the batch held no lock on the earlier course: %v", err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	select {
	case err := <-done:
		if err != nil {
			t.Fatal(err)
		}
	case <-ctx.Done():
		t.Fatal(ctx.Err())
	}
}

func TestGuestImportKeepsNewerStoredResumePointer(t *testing.T) {
	pool := softLatchTestPool(t)
	owner := softLatchTestOwner(t, pool, "Guest import enrollment")
	repo := TestRepository(database.NewDB(pool))
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if _, err := repo.UpsertEnrollments(ctx, owner, []EnrollmentDTO{
		{CourseID: "guest-resume-current", LastItemID: "later-lesson"},
	}); err != nil {
		t.Fatal(err)
	}
	stale := time.Now().Add(-time.Hour)
	if _, err := repo.ImportGuestSnapshot(ctx, owner, GuestSnapshot{Enrollments: []EnrollmentDTO{
		{CourseID: "guest-resume-current", LastItemID: "earlier-lesson", UpdatedAt: stale},
		{CourseID: "guest-resume-new", LastItemID: "first-lesson", UpdatedAt: stale},
	}}); err != nil {
		t.Fatal(err)
	}
	rows, err := repo.ListEnrollments(ctx, owner, 2)
	if err != nil {
		t.Fatal(err)
	}
	pointers := make(map[string]string, len(rows))
	for _, row := range rows {
		pointers[row.CourseID] = row.LastItemID
	}
	if pointers["guest-resume-current"] != "later-lesson" || pointers["guest-resume-new"] != "first-lesson" {
		t.Fatalf("unexpected resume pointers after import: %+v", pointers)
	}
}

func TestSyncUpsertsSkipRowsTheMergeWouldNotChange(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	owner := softLatchTestOwner(t, pool, "Sync upsert guard")
	repo := TestRepository(database.NewDB(pool))
	at := time.Now().UTC().Add(-time.Hour).Truncate(time.Millisecond)

	t.Run("progress", func(t *testing.T) {
		row := ProblemProgressDTO{ProblemID: "guard-p1", Attempts: 3, Correct: 2, Streak: 1, BestStreak: 2, LastAttemptAt: &at}
		if _, err := repo.UpsertProgress(ctx, owner, []ProblemProgressDTO{row}); err != nil {
			t.Fatal(err)
		}
		const q = `select xmin::text, updated_at from public.problem_progress where profile_id = $1 and problem_id = 'guard-p1'`
		xmin, updated := rowVersion(t, pool, q, owner)
		// An older, weaker copy merges to the same row.
		older := at.Add(-time.Minute)
		got, err := repo.UpsertProgress(ctx, owner, []ProblemProgressDTO{
			row,
			{ProblemID: "guard-p1", Attempts: 1, Correct: 1, LastAttemptAt: &older},
		})
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 2 || got[0].Attempts != 3 || got[0].Correct != 2 || got[1].Attempts != 3 ||
			!got[0].UpdatedAt.Equal(updated) {
			t.Fatalf("unchanged push did not echo the stored row: %+v", got)
		}
		if x, u := rowVersion(t, pool, q, owner); x != xmin || !u.Equal(updated) {
			t.Fatalf("unchanged push rewrote the row: xmin %s->%s updated_at %v->%v", xmin, x, updated, u)
		}
		row.Attempts = 4
		got, err = repo.UpsertProgress(ctx, owner, []ProblemProgressDTO{row})
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 1 || got[0].Attempts != 4 || !got[0].UpdatedAt.After(updated) {
			t.Fatalf("a real change did not land: %+v", got)
		}
	})

	t.Run("reviews", func(t *testing.T) {
		due := at.Add(24 * time.Hour)
		card := ReviewCardDTO{ProblemID: "guard-r1", Due: due, IntervalDays: 1, Reps: 2, Fsrs: json.RawMessage(`{"s":1}`)}
		if _, err := repo.UpsertReviews(ctx, owner, []ReviewCardDTO{card}); err != nil {
			t.Fatal(err)
		}
		const q = `select xmin::text, updated_at from public.review_schedule where profile_id = $1 and problem_id = 'guard-r1'`
		xmin, updated := rowVersion(t, pool, q, owner)
		// The same card, and a losing card with an empty blob, change nothing.
		got, err := repo.UpsertReviews(ctx, owner, []ReviewCardDTO{
			card,
			{ProblemID: "guard-r1", Due: due, IntervalDays: 1, Reps: 1},
		})
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 2 || got[1].Reps != 2 || string(got[1].Fsrs) != `{"s": 1}` {
			t.Fatalf("unchanged push did not echo the stored card: %+v", got)
		}
		if x, u := rowVersion(t, pool, q, owner); x != xmin || !u.Equal(updated) {
			t.Fatalf("unchanged push rewrote the card: xmin %s->%s updated_at %v->%v", xmin, x, updated, u)
		}
		// A tie that brings a different blob still replaces it.
		card.Fsrs = json.RawMessage(`{"s":2}`)
		got, err = repo.UpsertReviews(ctx, owner, []ReviewCardDTO{card})
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 1 || string(got[0].Fsrs) != `{"s": 2}` || !got[0].UpdatedAt.After(updated) {
			t.Fatalf("a tied card's new blob did not land: %+v", got)
		}
	})

	t.Run("enrollments", func(t *testing.T) {
		row := EnrollmentDTO{CourseID: "guard-course", LastItemID: "lesson-2", Progress: 0.5}
		if _, err := repo.UpsertEnrollments(ctx, owner, []EnrollmentDTO{row}); err != nil {
			t.Fatal(err)
		}
		const q = `select xmin::text, updated_at from public.course_enrollments where profile_id = $1 and course_id = 'guard-course'`
		xmin, updated := rowVersion(t, pool, q, owner)
		got, err := repo.UpsertEnrollments(ctx, owner, []EnrollmentDTO{
			row,
			{CourseID: "guard-course", Progress: 0.25},
		})
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 2 || got[1].LastItemID != "lesson-2" || got[1].Progress != 0.5 {
			t.Fatalf("unchanged push did not echo the stored enrollment: %+v", got)
		}
		if x, u := rowVersion(t, pool, q, owner); x != xmin || !u.Equal(updated) {
			t.Fatalf("unchanged push rewrote the enrollment: xmin %s->%s updated_at %v->%v", xmin, x, updated, u)
		}
		row.LastItemID = "lesson-3"
		got, err = repo.UpsertEnrollments(ctx, owner, []EnrollmentDTO{row})
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 1 || got[0].LastItemID != "lesson-3" || !got[0].UpdatedAt.After(updated) {
			t.Fatalf("a moved resume pointer did not land: %+v", got)
		}
	})

	t.Run("assessments", func(t *testing.T) {
		passed := at
		row := AssessmentResultDTO{CheckpointID: "guard-check", BestPct: 80, Attempts: 2, PassedAt: &passed}
		if _, err := repo.UpsertAssessments(ctx, owner, []AssessmentResultDTO{row}); err != nil {
			t.Fatal(err)
		}
		const q = `select xmin::text, updated_at from public.assessment_results where profile_id = $1 and checkpoint_id = 'guard-check'`
		xmin, updated := rowVersion(t, pool, q, owner)
		got, err := repo.UpsertAssessments(ctx, owner, []AssessmentResultDTO{
			row,
			{CheckpointID: "guard-check", BestPct: 40, Attempts: 1},
		})
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 2 || got[1].BestPct != 80 || got[1].Attempts != 2 || got[1].PassedAt == nil {
			t.Fatalf("unchanged push did not echo the stored result: %+v", got)
		}
		if x, u := rowVersion(t, pool, q, owner); x != xmin || !u.Equal(updated) {
			t.Fatalf("unchanged push rewrote the result: xmin %s->%s updated_at %v->%v", xmin, x, updated, u)
		}
		// The grader's question set is a change even at the same score.
		row.CorrectQuestionIds = []string{"q1"}
		got, err = repo.UpsertAssessments(ctx, owner, []AssessmentResultDTO{row})
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 1 || len(got[0].CorrectQuestionIds) != 1 || !got[0].UpdatedAt.After(updated) {
			t.Fatalf("a graded question set did not land: %+v", got)
		}
	})
}

// Two pushes inserting the same new row at once: the second waits on the
// first's insert and then finds nothing to change, and its fallback select
// cannot see a row committed after its snapshot. The batch must still return
// the row rather than fail the whole sync.
func TestGuardedUpsertBatchReturnsARowAConcurrentPushInserted(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	owner := softLatchTestOwner(t, pool, "Sync upsert race")
	uid, err := database.ParseUUID(owner)
	if err != nil {
		t.Fatal(err)
	}
	args := []sqlcgen.UpsertProblemProgressParams{{
		ProfileID: uid, ProblemID: "guard-race", Attempts: 2, Correct: 1, Streak: 1, BestStreak: 1,
	}}
	first, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer first.Rollback(ctx) //nolint:errcheck
	if _, err := sqlcgen.UpsertProblemProgressBatch(ctx, first, args); err != nil {
		t.Fatal(err)
	}
	type result struct {
		rows []sqlcgen.UpsertProblemProgressRow
		err  error
	}
	done := make(chan result, 1)
	go func() {
		second, err := pool.Begin(ctx)
		if err != nil {
			done <- result{err: err}
			return
		}
		defer second.Rollback(ctx) //nolint:errcheck
		rows, err := sqlcgen.UpsertProblemProgressBatch(ctx, second, args)
		if err == nil {
			err = second.Commit(ctx)
		}
		done <- result{rows: rows, err: err}
	}()
	// Let the second push block on the first one's uncommitted insert.
	time.Sleep(300 * time.Millisecond)
	if err := first.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	got := <-done
	if got.err != nil {
		t.Fatalf("concurrent identical insert failed the batch: %v", got.err)
	}
	if len(got.rows) != 1 || got.rows[0].ProblemID != "guard-race" || got.rows[0].Attempts != 2 {
		t.Fatalf("rows = %+v", got.rows)
	}
}
