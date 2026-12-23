package content

import (
	"context"
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"
)

func TestRefuseItemWithLearnerRows(t *testing.T) {
	var seenID string
	held := func(_ context.Context, _ pgx.Tx, id string) (bool, error) {
		seenID = id
		return true, nil
	}
	if err := refuseItemWithLearnerRows(context.Background(), nil, held, "two-sum"); !errors.Is(err, errItemHasLearnerRows) {
		t.Fatalf("held item: err = %v, want errItemHasLearnerRows", err)
	}
	if seenID != "two-sum" {
		t.Fatalf("id = %q, want two-sum", seenID)
	}

	free := func(context.Context, pgx.Tx, string) (bool, error) { return false, nil }
	if err := refuseItemWithLearnerRows(context.Background(), nil, free, "two-sum"); err != nil {
		t.Fatalf("item without learners: err = %v", err)
	}
	broken := func(context.Context, pgx.Tx, string) (bool, error) { return false, errors.New("boom") }
	if err := refuseItemWithLearnerRows(context.Background(), nil, broken, "two-sum"); err == nil || errors.Is(err, errItemHasLearnerRows) {
		t.Fatalf("query failure: err = %v", err)
	}
}
