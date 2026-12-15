package content

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
)

type learnerRowsResult struct {
	held bool
	err  error
}

func (r learnerRowsResult) Scan(dest ...any) error {
	if r.err != nil {
		return r.err
	}
	*dest[0].(*bool) = r.held
	return nil
}

type learnerRowsQuerier struct {
	result learnerRowsResult
	sql    string
	args   []any
}

func (q *learnerRowsQuerier) QueryRow(_ context.Context, sql string, args ...any) pgx.Row {
	q.sql, q.args = sql, args
	return q.result
}

func TestRefuseItemWithLearnerRows(t *testing.T) {
	held := &learnerRowsQuerier{result: learnerRowsResult{held: true}}
	if err := refuseItemWithLearnerRows(context.Background(), held, "two-sum"); !errors.Is(err, errItemHasLearnerRows) {
		t.Fatalf("held item: err = %v, want errItemHasLearnerRows", err)
	}
	if len(held.args) != 1 || held.args[0] != "two-sum" {
		t.Fatalf("args = %v", held.args)
	}
	for _, table := range []string{
		"public.lesson_reads", "public.assessment_results", "public.bookmarks",
		"public.learning_notes", "public.code_drafts", "public.course_enrollments",
	} {
		if !strings.Contains(held.sql, table) {
			t.Errorf("guard does not check %s", table)
		}
	}

	free := &learnerRowsQuerier{}
	if err := refuseItemWithLearnerRows(context.Background(), free, "two-sum"); err != nil {
		t.Fatalf("item without learners: err = %v", err)
	}
	broken := &learnerRowsQuerier{result: learnerRowsResult{err: errors.New("boom")}}
	if err := refuseItemWithLearnerRows(context.Background(), broken, "two-sum"); err == nil || errors.Is(err, errItemHasLearnerRows) {
		t.Fatalf("query failure: err = %v", err)
	}
}
