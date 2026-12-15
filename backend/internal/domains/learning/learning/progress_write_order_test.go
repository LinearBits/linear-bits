package learning

import (
	"context"
	"errors"
	"slices"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

// recordingBatch records the problem id of every queued progress upsert and
// answers each with a row echoing that id.
type recordingBatch struct{ problemIDs []string }

func (r *recordingBatch) SendBatch(_ context.Context, b *pgx.Batch) pgx.BatchResults {
	ids := make([]string, 0, len(b.QueuedQueries))
	for _, q := range b.QueuedQueries {
		ids = append(ids, q.Arguments[1].(string))
	}
	r.problemIDs = append(r.problemIDs, ids...)
	return &echoResults{ids: ids}
}

type echoResults struct {
	ids  []string
	next int
}

func (e *echoResults) Exec() (pgconn.CommandTag, error) {
	return pgconn.CommandTag{}, errors.New("unused")
}
func (e *echoResults) Query() (pgx.Rows, error) { return nil, errors.New("unused") }
func (e *echoResults) QueryRow() pgx.Row {
	id := e.ids[e.next]
	e.next++
	return echoRow(id)
}
func (e *echoResults) Close() error { return nil }
func (e *echoResults) Tx() pgx.Tx   { return nil }

type echoRow string

func (r echoRow) Scan(dest ...any) error {
	*(dest[0].(*string)) = string(r)
	return nil
}

func TestUpsertProgressRowsWritesInProblemIDOrder(t *testing.T) {
	items := []ProblemProgressDTO{
		{ProblemID: "two-sum-sorted"},
		{ProblemID: "prep-arrays-two-sum"},
		{ProblemID: "merge-intervals-core"},
		{ProblemID: "prep-arrays-two-sum"},
	}
	conn := &recordingBatch{}
	out, err := upsertProgressRows(context.Background(), conn, pgtype.UUID{}, items)
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"merge-intervals-core", "prep-arrays-two-sum", "prep-arrays-two-sum", "two-sum-sorted"}
	if !slices.Equal(conn.problemIDs, want) {
		t.Fatalf("write order = %v, want %v (one lock order for every writer)", conn.problemIDs, want)
	}
	if len(out) != len(items) {
		t.Fatalf("got %d rows, want %d", len(out), len(items))
	}
	for i := range items {
		if out[i].ProblemID != items[i].ProblemID {
			t.Fatalf("row %d = %q, want caller's order %q", i, out[i].ProblemID, items[i].ProblemID)
		}
	}
}
