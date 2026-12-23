//go:build integration

package learning

import (
	"context"
	"slices"
	"strconv"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Timed-assessment grading reads a plan item's pass under the item id and under
// its aliases. Both directions come from the catalog: an item's own problem id,
// and the items that name an id as their problem.
func TestAssessmentEvidenceIDsResolveAliasesBothWays(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	repo := TestRepository(database.NewDB(pool))
	suffix := strconv.FormatInt(time.Now().UnixNano(), 10)
	courseID := "evidence-course-" + suffix
	topicID := "evidence-topic-" + suffix
	problemID := "evidence-problem-" + suffix
	itemID := "evidence-item-" + suffix
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.items where course_id = $1`, courseID)
		_, _ = pool.Exec(context.Background(), `delete from public.problems where id = $1`, problemID)
		_, _ = pool.Exec(context.Background(), `delete from public.topics where id = $1`, topicID)
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = $1`, courseID)
	})
	for _, stmt := range []struct {
		sql  string
		args []any
	}{
		{`insert into public.courses (id, title) values ($1, 'Evidence course')`, []any{courseID}},
		{`insert into public.topics (id, course_id, title) values ($1, $2, 'Evidence topic')`, []any{topicID, courseID}},
		{`insert into public.problems (id, title) values ($1, 'Evidence problem')`, []any{problemID}},
		{`insert into public.items (id, course_id, topic_id, kind, problem_id, title, published_at)
		  values ($1, $2, $3, 'problem', $4, 'Evidence item', now())`, []any{itemID, courseID, topicID, problemID}},
	} {
		if _, err := pool.Exec(ctx, stmt.sql, stmt.args...); err != nil {
			t.Fatal(err)
		}
	}
	got, err := repo.assessmentEvidenceIDs(ctx, []string{itemID, problemID, "evidence-unknown-" + suffix})
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(got[itemID], []string{problemID}) || !slices.Equal(got[problemID], []string{itemID}) {
		t.Fatalf("aliases = %v", got)
	}
	if len(got) != 2 {
		t.Fatalf("an id with no catalog alias got one: %v", got)
	}
}
