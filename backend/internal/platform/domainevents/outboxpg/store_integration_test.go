//go:build integration

package outboxpg

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
)

func testPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	return pool
}

func cleanTopics(t *testing.T, pool *pgxpool.Pool, topics ...string) {
	t.Helper()
	ctx := context.Background()
	del := func() {
		if _, err := pool.Exec(ctx, `DELETE FROM platform.event_outbox WHERE topic = ANY($1::text[])`, topics); err != nil {
			t.Fatal(err)
		}
	}
	del()
	t.Cleanup(del)

	// Other integration packages enqueue events in the same database. Hold
	// their pending rows so Lease's SKIP LOCKED sees only this test's events.
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = tx.Rollback(ctx) })
	if _, err := tx.Exec(ctx, `
SELECT id FROM platform.event_outbox
WHERE delivered_at IS NULL AND dead_lettered_at IS NULL AND attempts < 2
FOR UPDATE`); err != nil {
		t.Fatal(err)
	}
}

func record(topic, profile string) domainevents.Record {
	return domainevents.Record{Topic: topic, ProfileID: profile, Payload: []byte(`{"Method":"password"}`), OccurredAt: time.Now().UTC()}
}

func TestLeaseGivesEachRecordToOneCallerAtATime(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	topic := "outboxpg_test.lease"
	cleanTopics(t, pool, topic)
	s := New(pool)
	for range 3 {
		if err := s.Enqueue(ctx, record(topic, "p1")); err != nil {
			t.Fatal(err)
		}
	}
	first, err := s.Lease(ctx, 2, time.Minute, 10)
	if err != nil {
		t.Fatal(err)
	}
	second, err := s.Lease(ctx, 10, time.Minute, 10)
	if err != nil {
		t.Fatal(err)
	}
	seen := map[int64]bool{}
	for _, r := range append(append([]domainevents.Record{}, first...), second...) {
		if r.Topic != topic {
			continue
		}
		if seen[r.ID] {
			t.Fatalf("record %d leased twice while its lease was live", r.ID)
		}
		seen[r.ID] = true
		if r.Attempts != 1 || string(r.Payload) == "" || r.ProfileID != "p1" {
			t.Fatalf("record = %+v", r)
		}
	}
	if len(seen) != 3 {
		t.Fatalf("leased %d of 3 records", len(seen))
	}
	for id := range seen {
		if err := s.Ack(ctx, id); err != nil {
			t.Fatal(err)
		}
	}
	again, err := s.Lease(ctx, 10, time.Minute, 10)
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range again {
		if r.Topic == topic {
			t.Fatalf("acknowledged record %d leased again", r.ID)
		}
	}
	// Delivered rows are pruned after the cutoff.
	n, err := s.Prune(ctx, time.Now().Add(time.Minute))
	if err != nil || n < 3 {
		t.Fatalf("Prune = %d, %v; want at least the 3 delivered rows", n, err)
	}
}

func TestLapsedLeaseIsReclaimedAndPoisonIsDeadLettered(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	topic := "outboxpg_test.poison"
	cleanTopics(t, pool, topic)
	s := New(pool)
	if err := s.Enqueue(ctx, record(topic, "")); err != nil {
		t.Fatal(err)
	}
	for attempt := 1; attempt <= 2; attempt++ {
		got, err := s.Lease(ctx, 10, 50*time.Millisecond, 2)
		if err != nil {
			t.Fatal(err)
		}
		var mine []domainevents.Record
		for _, r := range got {
			if r.Topic == topic {
				mine = append(mine, r)
			}
		}
		if len(mine) != 1 || mine[0].Attempts != attempt {
			t.Fatalf("attempt %d leased %+v", attempt, mine)
		}
		time.Sleep(120 * time.Millisecond) // the lease lapses: a crashed relay never acked
	}
	got, err := s.Lease(ctx, 10, time.Minute, 2)
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range got {
		if r.Topic == topic {
			t.Fatalf("a record past max attempts must be dead-lettered, not leased: %+v", r)
		}
	}
	var dead bool
	if err := pool.QueryRow(ctx, `SELECT dead_lettered_at IS NOT NULL FROM platform.event_outbox WHERE topic = $1`, topic).Scan(&dead); err != nil || !dead {
		t.Fatalf("dead-lettered = %v, %v", dead, err)
	}
}

func TestReleaseDelaysAndEnqueueTxRollsBack(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	topic := "outboxpg_test.release"
	cleanTopics(t, pool, topic)
	s := New(pool)

	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if err := EnqueueTx(ctx, tx, record(topic, "")); err != nil {
		t.Fatal(err)
	}
	if err := tx.Rollback(ctx); err != nil {
		t.Fatal(err)
	}
	var n int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM platform.event_outbox WHERE topic = $1`, topic).Scan(&n); err != nil || n != 0 {
		t.Fatalf("a rolled-back business change must not leave its event behind: count=%d err=%v", n, err)
	}

	if err := s.Enqueue(ctx, record(topic, "")); err != nil {
		t.Fatal(err)
	}
	got, err := s.Lease(ctx, 10, time.Minute, 10)
	if err != nil {
		t.Fatal(err)
	}
	var id int64
	for _, r := range got {
		if r.Topic == topic {
			id = r.ID
		}
	}
	if id == 0 {
		t.Fatal("record was not leased")
	}
	if err := s.Release(ctx, id, time.Hour, "queue full"); err != nil {
		t.Fatal(err)
	}
	got, err = s.Lease(ctx, 10, time.Minute, 10)
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range got {
		if r.ID == id {
			t.Fatal("a released record must wait out its delay")
		}
	}
}

func TestOutboxRelaysDurableEventsToSubscribers(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	cleanTopics(t, pool, domainevents.AccountCreated.Name())

	bus := domainevents.New(domainevents.Options{})
	defer bus.Close(time.Second)
	outbox := domainevents.NewOutbox(New(pool), domainevents.OutboxOptions{})
	domainevents.DurableTopics(outbox)
	outbox.Attach(bus)

	got := make(chan domainevents.Event[domainevents.AccountCreatedPayload], 1)
	domainevents.Subscribe(bus, domainevents.AccountCreated, "it", func(_ context.Context, e domainevents.Event[domainevents.AccountCreatedPayload]) { got <- e })

	if err := domainevents.PublishDurable(ctx, bus, domainevents.AccountCreated, "profile-it", domainevents.AccountCreatedPayload{Method: "provider"}); err != nil {
		t.Fatal(err)
	}
	if _, err := outbox.RunOnce(ctx); err != nil {
		t.Fatal(err)
	}
	select {
	case e := <-got:
		if e.ProfileID != "profile-it" || e.Payload.Method != "provider" {
			t.Fatalf("event = %+v", e)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("durable event was not relayed to the subscriber")
	}
	bus.Wait()
	deadline := time.Now().Add(5 * time.Second)
	for {
		var delivered bool
		if err := pool.QueryRow(ctx, `SELECT bool_and(delivered_at IS NOT NULL) FROM platform.event_outbox WHERE topic = $1`, domainevents.AccountCreated.Name()).Scan(&delivered); err == nil && delivered {
			return
		}
		if time.Now().After(deadline) {
			t.Fatal("record was not acknowledged after delivery")
		}
		time.Sleep(50 * time.Millisecond)
	}
}
