//go:build integration

package outboxpg

import (
	"context"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
)

func TestEnqueueTxNotifyWakesListenOnlyOnCommit(t *testing.T) {
	pool := testPool(t)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	cleanTopic(t, pool, "test.commit")
	cleanTopic(t, pool, "test.rollback")

	store := New(pool)
	listenCtx, stopListen := context.WithCancel(ctx)
	defer stopListen()
	var wakes atomic.Int64
	wakeCh := make(chan struct{}, 4)
	go store.Listen(listenCtx, func() {
		wakes.Add(1)
		select {
		case wakeCh <- struct{}{}:
		default:
		}
	})

	// Wait for the initial subscribe wake.
	select {
	case <-wakeCh:
	case <-time.After(3 * time.Second):
		t.Fatal("Listen did not emit initial subscribe wake")
	}

	// Rolled-back EnqueueTx must NOT fire NOTIFY.
	rbTx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	rec := domainevents.Record{
		Topic:      "test.rollback",
		ProfileID:  "p-1",
		Payload:    []byte(`{"x":1}`),
		OccurredAt: time.Now().UTC(),
	}
	if err := EnqueueTx(ctx, rbTx, rec); err != nil {
		t.Fatal(err)
	}
	if err := rbTx.Rollback(ctx); err != nil {
		t.Fatal(err)
	}
	select {
	case <-wakeCh:
		t.Fatal("rolled-back EnqueueTx fired a NOTIFY wakeup")
	case <-time.After(150 * time.Millisecond):
	}

	// Committed EnqueueTx MUST fire NOTIFY rapidly.
	start := time.Now()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	rec.Topic = "test.commit"
	if err := EnqueueTx(ctx, tx, rec); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	select {
	case <-wakeCh:
		if elapsed := time.Since(start); elapsed > time.Second {
			t.Fatalf("commit wake took %s, expected sub-second", elapsed)
		}
		t.Logf("LISTEN/NOTIFY commit wake latency: %s (total wakes=%d)", time.Since(start), wakes.Load())
	case <-time.After(2 * time.Second):
		t.Fatal("committed EnqueueTx did not wake Listen")
	}

	// Confirm Lease + Ack end-to-end against PG18.
	leased, err := store.Lease(ctx, 10, 30*time.Second, 5)
	if err != nil {
		t.Fatalf("Lease: %v", err)
	}
	if len(leased) != 1 || leased[0].Topic != "test.commit" {
		t.Fatalf("leased=%+v, want single test.commit row", leased)
	}
	if err := store.Ack(ctx, leased[0].ID); err != nil {
		t.Fatalf("Ack: %v", err)
	}
}
