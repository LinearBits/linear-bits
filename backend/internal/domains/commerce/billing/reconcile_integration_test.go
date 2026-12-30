//go:build integration

package billing

import (
	"context"
	"fmt"
	"net/http"
	"path"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestSubscriptionReconcilerCanQuerySingleConnectionPool(t *testing.T) {
	_, base, _ := billingIntegrationRepository(t)
	cfg := base.Config()
	cfg.MaxConns = 1
	cfg.MinConns = 0
	ctx, cancel := context.WithTimeout(t.Context(), 2*time.Second)
	defer cancel()
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	repo := newOwnedRepository(database.NewDB(pool))
	ran, err := repo.WithSubscriptionReconcileLock(ctx, func(ctx context.Context) error {
		_, err := repo.ListStaleSubscriptions(ctx, time.Now(), 2)
		return err
	})
	if !ran || err != nil {
		t.Fatalf("cannot reconcile recorded subscriptions: ran=%v err=%v", ran, err)
	}
}

func TestClosureCancelsEveryLinkedAddonSubscription(t *testing.T) {
	repo, pool, owner := billingIntegrationRepository(t)
	ctx := t.Context()
	if _, err := pool.Exec(ctx, `insert into billing.offers(id,kind,title,active) select $1||n,'addon_recurring','Closure fixture',false from generate_series(1,52) n`, owner); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.subscription_items where profile_id=$1`, owner)
		_, _ = pool.Exec(context.Background(), `delete from billing.offers where left(id,length($1))=$1`, owner)
	})
	if _, err := pool.Exec(ctx, `insert into billing.subscription_items(profile_id,offer_id,stripe_subscription_id,current_period_end)
	select $1::uuid,$1::uuid::text||n,'sub_fixture_'||n,now()+interval '1 month' from generate_series(1,52) n`, owner); err != nil {
		t.Fatal(err)
	}
	cancels := installSubscriptionCancelBackend(t)
	h := NewHandler(repo, nil, config.Config{StripeSecretKey: "sk_test"})
	done, err := h.CancelForAccountClosure(ctx, owner)
	if err != nil || !done {
		t.Fatalf("closure=%v %v", done, err)
	}
	if calls := len(cancels()); calls != 52 {
		t.Fatalf("provider canceled %d of 52 subscriptions", calls)
	}
}

// The reconciler pages the oldest quiet rows and relies on two facts about the
// SQL: stamping a row with the freshness mark takes it out of the stale window,
// and a stamp never moves backwards (a late older write must not re-open it).
func TestStampedSubscriptionLeavesTheStaleWindowPostgres(t *testing.T) {
	repo, pool, _ := billingIntegrationRepository(t)
	ctx := context.Background()
	now := time.Now().UTC()

	// One row that was never stamped, then two quiet for different lengths.
	var never, tenDays, fiveDays string
	for _, row := range []struct {
		id      *string
		eventAt *time.Time
	}{
		{&never, nil},
		{&tenDays, ptrTime(now.Add(-10 * 24 * time.Hour))},
		{&fiveDays, ptrTime(now.Add(-5 * 24 * time.Hour))},
	} {
		if err := pool.QueryRow(ctx, `
insert into identity.users (display_name) values ('Reconcile paging test') returning id::text`).Scan(row.id); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, stripe_subscription_id, subscription_status, stripe_subscription_event_at)
values ($1::uuid, 'sub_page_' || gen_random_uuid()::text, 'active', $2)`, *row.id, row.eventAt); err != nil {
			t.Fatal(err)
		}
		id := *row.id
		t.Cleanup(func() {
			_, _ = pool.Exec(context.Background(), `delete from billing.accounts where user_id = $1::uuid`, id)
			_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1::uuid`, id)
		})
	}
	mine := map[string]bool{never: true, tenDays: true, fiveDays: true}
	window := func() []string {
		t.Helper()
		// Wide limit: the shared test database may hold other quiet rows.
		stale, err := repo.ListStaleSubscriptions(ctx, time.Now().Add(-reconcileStaleAfter), 100000)
		if err != nil {
			t.Fatal(err)
		}
		var out []string
		for _, row := range stale {
			if mine[row.ProfileID] {
				out = append(out, row.ProfileID)
			}
		}
		return out
	}
	same := func(got, want []string) bool {
		if len(got) != len(want) {
			return false
		}
		for i := range got {
			if got[i] != want[i] {
				return false
			}
		}
		return true
	}

	if got, want := window(), []string{never, tenDays, fiveDays}; !same(got, want) {
		t.Fatalf("stale window = %v, want never-stamped first then oldest first: %v", got, want)
	}
	if err := repo.MarkSubscriptionEventApplied(ctx, never, now.Add(-reconcileStampLag)); err != nil {
		t.Fatal(err)
	}
	if got, want := window(), []string{tenDays, fiveDays}; !same(got, want) {
		t.Fatalf("after stamping the head, window = %v, want %v: the next page must reach the rest", got, want)
	}
	// A late, older stamp must not put the row back at the head of the queue.
	if err := repo.MarkSubscriptionEventApplied(ctx, never, now.Add(-30*24*time.Hour)); err != nil {
		t.Fatal(err)
	}
	if got, want := window(), []string{tenDays, fiveDays}; !same(got, want) {
		t.Fatalf("an older stamp re-opened the row: window = %v, want %v", got, want)
	}
}

func ptrTime(t time.Time) *time.Time { return &t }

// A failed re-read is never stamped, so before stripe_reconcile_retry_at a page
// of subscriptions Stripe kept refusing held the head of every pass and a newer
// stale subscription behind them — a lost cancellation — was never reached.
func TestFailingSubscriptionsDoNotBlockNewerStaleOnePostgres(t *testing.T) {
	repo, pool, _ := billingIntegrationRepository(t)
	ctx := context.Background()
	now := time.Now().UTC()
	tag := fmt.Sprintf("%d", now.UnixNano())
	newerSub := "sub_newer_" + tag
	newerCustomer := "cus_newer_" + tag

	var mu sync.Mutex
	asked := map[string]int{}
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := path.Base(r.URL.Path)
		mu.Lock()
		asked[id]++
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		if id != newerSub {
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"error":{"type":"api_error","message":"boom"}}`))
			return
		}
		_, _ = fmt.Fprintf(w, `{"id":%q,"object":"subscription","status":"active","customer":%q,`+
			`"metadata":{"plan_id":"pro"},"items":{"object":"list","data":[{"id":"si_1",`+
			`"object":"subscription_item","price":{"id":"price_pro","object":"price"}}]}}`,
			id, newerCustomer)
	}))
	read := func(id string) int {
		mu.Lock()
		defer mu.Unlock()
		return asked[id]
	}

	insert := func(sub, customer string, eventAt time.Time) string {
		t.Helper()
		var id string
		if err := pool.QueryRow(ctx, `
insert into identity.users (display_name) values ('Reconcile backoff test') returning id::text`).Scan(&id); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, stripe_customer_id, stripe_subscription_id, subscription_status, plan_id, stripe_subscription_event_at)
values ($1::uuid, nullif($2, ''), $3, 'active', 'pro', $4)`, id, customer, sub, eventAt); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(context.Background(), `delete from billing.accounts where user_id = $1::uuid`, id)
			_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1::uuid`, id)
		})
		return id
	}
	failing := reconcileBatch + 20
	oldest := now.Add(-30 * 24 * time.Hour)
	failingIDs := make([]string, 0, failing)
	for i := 0; i < failing; i++ {
		failingIDs = append(failingIDs,
			insert(fmt.Sprintf("sub_fail_%s_%03d", tag, i), "", oldest.Add(time.Duration(i)*time.Minute)))
	}
	newerID := insert(newerSub, newerCustomer, now.Add(-5*24*time.Hour))

	h := NewHandler(repo, nil, config.Config{StripeSecretKey: "sk_test_reconcile"})
	for pass := 0; pass < 3 && read(newerSub) == 0; pass++ {
		h.reconcileOnce(ctx, repo)
	}
	if read(newerSub) == 0 {
		t.Fatalf("newer stale subscription never read; %d failing rows still block it", failing)
	}
	var newerStamp *time.Time
	var newerRetry *time.Time
	if err := pool.QueryRow(ctx, `
select stripe_subscription_event_at, stripe_reconcile_retry_at from billing.accounts where user_id = $1::uuid`,
		newerID).Scan(&newerStamp, &newerRetry); err != nil {
		t.Fatal(err)
	}
	if newerStamp == nil || newerStamp.Before(now.Add(-time.Hour)) || newerRetry != nil {
		t.Fatalf("newer row not reconciled: stamp=%v retry_at=%v", newerStamp, newerRetry)
	}
	for i, id := range failingIDs {
		if got := read(fmt.Sprintf("sub_fail_%s_%03d", tag, i)); got != 1 {
			t.Fatalf("failing row %d read %d times, want once: it must back off, not be retried every pass", i, got)
		}
		var eventAt, retryAt *time.Time
		var failures int
		if err := pool.QueryRow(ctx, `
select stripe_subscription_event_at, stripe_reconcile_retry_at, stripe_reconcile_failures
from billing.accounts where user_id = $1::uuid`, id).Scan(&eventAt, &retryAt, &failures); err != nil {
			t.Fatal(err)
		}
		want := oldest.Add(time.Duration(i) * time.Minute)
		if eventAt == nil || !eventAt.Equal(want.Truncate(time.Microsecond)) {
			t.Fatalf("failing row %d: webhook ordering stamp moved to %v, want %v", i, eventAt, want)
		}
		if retryAt == nil || !retryAt.After(time.Now()) || failures != 1 {
			t.Fatalf("failing row %d: retry_at=%v failures=%d, want a future backoff after one failure", i, retryAt, failures)
		}
	}

	// Consecutive failures double the backoff, capped.
	if err := repo.DeferSubscriptionReconcile(ctx, failingIDs[0], reconcileRetryBase, reconcileRetryMax); err != nil {
		t.Fatal(err)
	}
	var delay time.Duration
	var secs float64
	if err := pool.QueryRow(ctx, `
select extract(epoch from stripe_reconcile_retry_at - now())::float8
from billing.accounts where user_id = $1::uuid`, failingIDs[0]).Scan(&secs); err != nil {
		t.Fatal(err)
	}
	delay = time.Duration(secs * float64(time.Second))
	if want := 2 * reconcileRetryBase; delay < want-time.Minute || delay > want+time.Minute {
		t.Fatalf("second failure backs off %v, want about %v", delay, want)
	}

	// A due retry queues behind a row that has never failed.
	if _, err := pool.Exec(ctx, `
update billing.accounts set stripe_reconcile_retry_at = now() - interval '1 minute' where user_id = $1::uuid`,
		failingIDs[1]); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
update billing.accounts set stripe_subscription_event_at = now() - interval '5 days' where user_id = $1::uuid`,
		newerID); err != nil {
		t.Fatal(err)
	}
	stale, err := repo.ListStaleSubscriptions(ctx, time.Now().Add(-reconcileStaleAfter), 100000)
	if err != nil {
		t.Fatal(err)
	}
	pos := map[string]int{}
	for i, row := range stale {
		pos[row.ProfileID] = i + 1
	}
	if pos[newerID] == 0 || pos[failingIDs[1]] == 0 || pos[newerID] > pos[failingIDs[1]] {
		t.Fatalf("positions newer=%d dueRetry=%d, want the never-failed row first", pos[newerID], pos[failingIDs[1]])
	}
	if pos[failingIDs[2]] != 0 {
		t.Fatal("a row inside its backoff was listed")
	}

	if err := repo.ClearSubscriptionReconcileRetry(ctx, failingIDs[1]); err != nil {
		t.Fatal(err)
	}
	var cleared *time.Time
	var failures int
	if err := pool.QueryRow(ctx, `
select stripe_reconcile_retry_at, stripe_reconcile_failures from billing.accounts where user_id = $1::uuid`,
		failingIDs[1]).Scan(&cleared, &failures); err != nil {
		t.Fatal(err)
	}
	if cleared != nil || failures != 0 {
		t.Fatalf("after clearing: retry_at=%v failures=%d, want null and 0", cleared, failures)
	}
}
