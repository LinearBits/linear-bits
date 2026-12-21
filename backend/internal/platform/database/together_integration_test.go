//go:build integration

package database

import (
	"context"
	"errors"
	"slices"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database/dbtest"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestTogetherRunsReadsInOrderInOneRoundTrip(t *testing.T) {
	ctx := context.Background()
	config := dbtest.ScratchConfig(t, "together_test")
	trips := dbtest.CountRoundTrips(config)
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if _, err := pool.Exec(ctx, `create table seen (n int); insert into seen values (1), (2)`); err != nil {
		t.Fatal(err)
	}

	var numbers []int
	var count int
	var missing error
	skipped := false
	run := func() error {
		numbers, count, missing = nil, 0, nil
		return Together(ctx, pool,
			func(q postgres.DBTX) error {
				rows, err := q.Query(ctx, `select n from seen where n >= $1 order by n`, 1)
				if err != nil {
					return err
				}
				numbers, err = pgx.CollectRows(rows, pgx.RowTo[int])
				return err
			},
			func(postgres.DBTX) error { skipped = true; return nil },
			func(q postgres.DBTX) error {
				var n int
				if err := q.QueryRow(ctx, `select n from seen where n = $1`, 99).Scan(&n); !errors.Is(err, pgx.ErrNoRows) {
					return err
				}
				missing = pgx.ErrNoRows
				return nil
			},
			func(q postgres.DBTX) error {
				return q.QueryRow(ctx, `select count(*) from seen`).Scan(&count)
			},
		)
	}
	if err := run(); err != nil {
		t.Fatal(err)
	}
	if n := trips.During(func() { err = run() }); err != nil || n != 1 {
		t.Fatalf("three reads made %d round trips (err %v), want 1", n, err)
	}
	if !slices.Equal(numbers, []int{1, 2}) || count != 2 || !errors.Is(missing, pgx.ErrNoRows) || !skipped {
		t.Fatalf("numbers=%v count=%d missing=%v skipped=%v", numbers, count, missing, skipped)
	}

	err = Together(ctx, pool,
		func(q postgres.DBTX) error {
			return q.QueryRow(ctx, `select 1/n from seen where n - $1 = 0 or 1/(n-n) = 1`, 5).Scan(&count)
		},
		func(q postgres.DBTX) error { return q.QueryRow(ctx, `select count(*) from seen`).Scan(&count) },
	)
	if err == nil {
		t.Fatal("a failed read was reported as success")
	}
	refused := errors.New("refused")
	if err := Together(ctx, pool, func(postgres.DBTX) error { return refused }); !errors.Is(err, refused) {
		t.Fatalf("a read that stops before its statement returned %v", err)
	}
	if err := run(); err != nil {
		t.Fatalf("the pool did not recover from a failed batch: %v", err)
	}
	if got := pool.Stat().AcquiredConns(); got != 0 {
		t.Fatalf("%d connections still held", got)
	}
}
