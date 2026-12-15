package database

import (
	"context"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// lazyPool builds a pool that never dials: pgxpool connects on first use, so
// the pin budget can be tested without a server.
func lazyPool(t *testing.T, maxConns int32) *pgxpool.Pool {
	t.Helper()
	cfg, err := pgxpool.ParseConfig("postgres://pin:pin@127.0.0.1:1/pin?sslmode=disable")
	if err != nil {
		t.Fatal(err)
	}
	cfg.MaxConns = maxConns
	cfg.MinConns = 0
	pool, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

func TestPinBudgetLeavesRoomForTheSecondConnection(t *testing.T) {
	for _, tc := range []struct {
		maxConns int32
		want     int
	}{
		{maxConns: 1, want: 1}, // cannot work at all; never admit zero
		{maxConns: 2, want: 1},
		{maxConns: 4, want: 1},
		{maxConns: 6, want: 2},
		{maxConns: 30, want: 14},
	} {
		got := pinBudget(tc.maxConns)
		if got != tc.want {
			t.Fatalf("pinBudget(%d) = %d, want %d", tc.maxConns, got, tc.want)
		}
		// The invariant the budget exists for: every admitted caller can also get
		// its second connection.
		if tc.maxConns >= 2 && got*2 > int(tc.maxConns) {
			t.Fatalf("pinBudget(%d) = %d admits more callers than the pool can serve twice", tc.maxConns, got)
		}
	}
}

func TestAcquirePinSlotAdmitsTheBudgetAndQueuesTheRest(t *testing.T) {
	db := NewDB(lazyPool(t, 6)) // budget 2
	ctx := context.Background()

	r1, err := db.AcquirePinSlot(ctx)
	if err != nil {
		t.Fatal(err)
	}
	r2, err := db.AcquirePinSlot(ctx)
	if err != nil {
		t.Fatal(err)
	}

	waitCtx, cancel := context.WithTimeout(ctx, 50*time.Millisecond)
	defer cancel()
	if _, err := db.AcquirePinSlot(waitCtx); err == nil {
		t.Fatal("a third caller was admitted past the budget")
	}

	// A released slot admits the next caller.
	r1()
	admitted := make(chan func(), 1)
	go func() {
		release, err := db.AcquirePinSlot(ctx)
		if err != nil {
			t.Errorf("queued caller not admitted after a release: %v", err)
			admitted <- func() {}
			return
		}
		admitted <- release
	}()
	select {
	case release := <-admitted:
		release()
	case <-time.After(2 * time.Second):
		t.Fatal("queued caller was never admitted after a slot was released")
	}
	r2()
}

func TestAcquirePinSlotIsInertWithoutAPool(t *testing.T) {
	var nilDB *DB
	release, err := nilDB.AcquirePinSlot(context.Background())
	if err != nil || release == nil {
		t.Fatalf("nil DB: release=%v err=%v", release != nil, err)
	}
	release()
}
