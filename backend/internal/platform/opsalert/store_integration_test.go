//go:build integration

package opsalert

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func opsalertIntegrationPool(t *testing.T) *pgxpool.Pool {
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

// A message cut inside a multi-byte character is invalid UTF-8; Postgres
// refused the whole debounce write.
func TestMarkFiredStoresALongMultiByteMessagePostgres(t *testing.T) {
	pool := opsalertIntegrationPool(t)
	ctx := context.Background()
	key := "test.multibyte." + time.Now().UTC().Format("150405.000000000")
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from platform.ops_alert_events where key = $1`, key)
	})
	store := NewPostgresStore(pool)
	if err := store.MarkFired(ctx, key, time.Now(), strings.Repeat("€", 1000)); err != nil {
		t.Fatalf("MarkFired with a long multi-byte message: %v", err)
	}
	var stored string
	if err := pool.QueryRow(ctx, `select last_message from platform.ops_alert_events where key = $1`, key).Scan(&stored); err != nil {
		t.Fatal(err)
	}
	if len(stored) > maxStoredMessage || !utf8.ValidString(stored) || stored == "" {
		t.Fatalf("stored %d bytes, valid=%v", len(stored), utf8.ValidString(stored))
	}
}

func TestClaimIsAtomicAndReleasablePostgres(t *testing.T) {
	pool := opsalertIntegrationPool(t)
	ctx := context.Background()
	key := "test.claim." + time.Now().UTC().Format("150405.000000000")
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from platform.ops_alert_events where key = $1`, key)
	})
	store := NewPostgresStore(pool)
	first := time.Now().UTC().Add(-time.Hour)
	if ok, prev, err := store.Claim(ctx, key, first, first.Add(-30*time.Minute), "first"); err != nil || !ok || !prev.IsZero() {
		t.Fatalf("first claim ok=%v prev=%v err=%v", ok, prev, err)
	}
	if ok, _, err := store.Claim(ctx, key, first.Add(time.Minute), first.Add(-29*time.Minute), "again"); err != nil || ok {
		t.Fatalf("claim inside the window ok=%v err=%v", ok, err)
	}
	later := first.Add(45 * time.Minute)
	ok, prev, err := store.Claim(ctx, key, later, later.Add(-30*time.Minute), "relapse")
	if err != nil || !ok || !prev.Equal(first.Truncate(time.Microsecond)) {
		t.Fatalf("claim after the window ok=%v prev=%v err=%v", ok, prev, err)
	}
	if err := store.Release(ctx, key, later, prev); err != nil {
		t.Fatal(err)
	}
	var (
		at    time.Time
		count int
	)
	if err := pool.QueryRow(ctx, `select last_fired_at, fire_count from platform.ops_alert_events where key = $1`, key).Scan(&at, &count); err != nil {
		t.Fatal(err)
	}
	if !at.Equal(prev) || count != 1 {
		t.Fatalf("after release last_fired_at=%v fire_count=%d, want %v and 1", at, count, prev)
	}
}

// A recovery resets the row to recoveredMark through MarkFired; counting that
// as a firing showed a probe that paged once as fired twice.
func TestRecoveryDoesNotCountAsAFiringPostgres(t *testing.T) {
	pool := opsalertIntegrationPool(t)
	ctx := context.Background()
	key := "test.recover." + time.Now().UTC().Format("150405.000000000")
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from platform.ops_alert_events where key in ($1, $2)`, key, key+".recovered")
	})
	clock := &fakeClock{at: time.Now().UTC()}
	n := newTestNotifier(&fakeSink{}, NewPostgresStore(pool), clock, true)
	if sent, err := n.Notify(ctx, Event{Key: key, Title: "down"}); !sent {
		t.Fatalf("firing not sent: %v", err)
	}
	if sent, err := n.Recover(ctx, key, "up", "back"); !sent {
		t.Fatalf("recovery not sent: %v", err)
	}
	var (
		at    time.Time
		count int
	)
	if err := pool.QueryRow(ctx, `select last_fired_at, fire_count from platform.ops_alert_events where key = $1`, key).Scan(&at, &count); err != nil {
		t.Fatal(err)
	}
	if !at.Equal(recoveredMark) || count != 1 {
		t.Fatalf("after one firing and its recovery last_fired_at=%v fire_count=%d, want the recovered mark and 1", at, count)
	}
	t.Run("pending recovery survives refusal and excludes a concurrent sender", func(t *testing.T) {
		if _, err := n.Notify(ctx, Event{Key: key, Title: "relapse"}); err != nil {
			t.Fatal(err)
		}
		store := NewPostgresStore(pool)
		started, release := make(chan struct{}), make(chan struct{})
		done := make(chan error, 1)
		go func() {
			_, err := store.RecoverFiring(ctx, key, time.Time{}, func() error { close(started); <-release; return errors.New("offline") })
			done <- err
		}()
		<-started
		attempted := false
		_, busy := store.RecoverFiring(ctx, key, time.Time{}, func() error { attempted = true; return nil })
		close(release)
		if prior := <-done; prior == nil || attempted || !errors.Is(busy, errRecoveryBusy) {
			t.Fatalf("first=%v second=%v attempted=%v", prior, busy, attempted)
		}
		if sent, err := n.Recover(ctx, key, "recovered", ""); err != nil || !sent {
			t.Fatalf("recovery retry=%v err=%v", sent, err)
		}
	})

	t.Run("a new firing proceeds while an older recovery is sent", func(t *testing.T) {
		store := NewPostgresStore(pool)
		first := clock.now().UTC().Truncate(time.Microsecond).Add(time.Minute)
		if err := store.MarkFired(ctx, key, first, "first"); err != nil {
			t.Fatal(err)
		}
		started, release := make(chan struct{}), make(chan struct{})
		done := make(chan error, 1)
		go func() {
			_, err := store.RecoverFiring(ctx, key, time.Time{}, func() error { close(started); <-release; return nil })
			done <- err
		}()
		<-started
		limited, cancel := context.WithTimeout(ctx, 300*time.Millisecond)
		newer := first.Add(time.Hour)
		won, _, claimErr := store.Claim(limited, key, newer, newer.Add(-30*time.Minute), "new incident")
		cancel()
		close(release)
		recoverErr := <-done
		last, ok, readErr := store.LastFired(ctx, key)
		if !won || claimErr != nil || recoverErr != nil || readErr != nil || !ok || !last.Equal(newer) {
			t.Fatalf("claim=%v claimErr=%v recoverErr=%v last=%v readErr=%v", won, claimErr, recoverErr, last, readErr)
		}
	})

}

func TestLastFiredManyReadsEveryKeyAtOncePostgres(t *testing.T) {
	pool := opsalertIntegrationPool(t)
	ctx := context.Background()
	prefix := "test.many." + time.Now().UTC().Format("150405.000000000")
	fired, never := prefix+".fired", prefix+".never"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from platform.ops_alert_events where key like $1`, prefix+"%")
	})
	store := NewPostgresStore(pool)
	at := time.Now().UTC().Add(-time.Hour).Truncate(time.Microsecond)
	if err := store.MarkFired(ctx, fired, at, "paged"); err != nil {
		t.Fatal(err)
	}
	got, err := store.LastFiredMany(ctx, []string{fired, never})
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || !got[fired].Equal(at) {
		t.Fatalf("LastFiredMany = %v, want only %s at %v", got, fired, at)
	}
}
