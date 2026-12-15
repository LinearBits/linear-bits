package credential

import (
	"context"
	"strconv"
	"strings"
	"testing"
	"time"
)

// A verified run latches under the catalog item id the runner challenged,
// while client-pushed rows use the canonical problem id. The problem evidence
// query must accept either id (learning's course evidence does the same for
// track credentials), and prefer an unassisted pass.
func TestEvidenceQueriesAcceptItemAndProblemIDs(t *testing.T) {
	t.Parallel()
	problem := strings.ToLower(problemEvidenceQuery)
	for _, want := range []string{
		"where nullif(i.problem_id, '') = $2",
		"from public.items i where i.id = $2",
		"order by pp.run_passed desc, pp.run_passed_assisted asc",
	} {
		if !strings.Contains(problem, want) {
			t.Errorf("problem evidence query is missing %q", want)
		}
	}
	for _, counter := range []string{"best_streak", "attempts", "correct", "mastered"} {
		if strings.Contains(problem, counter) {
			t.Errorf("problem evidence reads client counter %q", counter)
		}
	}
}

func TestEvidenceAcceptsRunUnderEitherIDPostgres(t *testing.T) {
	repo, profileID := credentialIntegrationRepository(t)
	pool := repo.db.Pool()
	ctx := context.Background()
	suffix := strconv.FormatInt(time.Now().UnixNano(), 10)
	courseID := "cred-alias-course-" + suffix
	topicID := "cred-alias-topic-" + suffix
	problemID := "cred-alias-problem-" + suffix
	itemID := "cred-alias-item-" + suffix
	t.Cleanup(func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from public.problem_progress where profile_id = $1::uuid`, profileID)
		_, _ = pool.Exec(bg, `delete from public.items where course_id = $1`, courseID)
		_, _ = pool.Exec(bg, `delete from public.problems where id = $1`, problemID)
		_, _ = pool.Exec(bg, `delete from public.topics where id = $1`, topicID)
		_, _ = pool.Exec(bg, `delete from public.courses where id = $1`, courseID)
	})
	for _, stmt := range []struct {
		sql  string
		args []any
	}{
		{`insert into public.courses (id, title) values ($1, 'Alias course')`, []any{courseID}},
		{`insert into public.topics (id, course_id, title) values ($1, $2, 'Alias topic')`, []any{topicID, courseID}},
		{`insert into public.problems (id, title) values ($1, 'Alias problem')`, []any{problemID}},
		{`insert into public.items (id, course_id, topic_id, kind, problem_id, title, published_at)
		  values ($1, $2, $3, 'problem', $4, 'Alias item', now())`, []any{itemID, courseID, topicID, problemID}},
	} {
		if _, err := pool.Exec(ctx, stmt.sql, stmt.args...); err != nil {
			t.Fatal(err)
		}
	}

	for _, latchedUnder := range []string{itemID, problemID} {
		if _, err := pool.Exec(ctx, `delete from public.problem_progress where profile_id = $1::uuid`, profileID); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `
insert into public.problem_progress
  (profile_id, problem_id, attempts, correct, mastered, run_passed, run_passed_version, run_passed_at, updated_at)
values ($1::uuid, $2, 1, 1, true, true, '1', now(), now())`, profileID, latchedUnder); err != nil {
			t.Fatal(err)
		}
		for _, requested := range []string{itemID, problemID} {
			in, found, err := repo.GetProblemEvidence(ctx, profileID, requested)
			if err != nil || !found || !in.RunPassed || in.RunPassedVersion != "1" {
				t.Fatalf("run under %s, requested %s: found=%v in=%+v err=%v", latchedUnder, requested, found, in, err)
			}
			if in.ProblemID != requested {
				t.Fatalf("evidence subject = %q, want the requested %q", in.ProblemID, requested)
			}
		}
	}
}
