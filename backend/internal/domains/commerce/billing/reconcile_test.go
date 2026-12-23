package billing

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"path"
	"sort"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// reconcileStore is a scopedStore that can also list stale rows and take the
// reconciler lock.
type reconcileStore struct {
	*scopedStore
	stale      []StaleSubscription
	listCalls  int
	lockCalls  int
	lockDenied bool
	listErr    error
	quietSince time.Time
	limit      int
}

func (s *reconcileStore) ListStaleSubscriptions(_ context.Context, quietSince time.Time, limit int) ([]StaleSubscription, error) {
	s.listCalls++
	s.quietSince = quietSince
	s.limit = limit
	return s.stale, s.listErr
}

func (s *reconcileStore) DeferSubscriptionReconcile(context.Context, string, time.Duration, time.Duration) error {
	return nil
}

func (s *reconcileStore) ClearSubscriptionReconcileRetry(context.Context, string) error { return nil }

func (s *reconcileStore) WithSubscriptionReconcileLock(ctx context.Context, fn func(context.Context) error) (bool, error) {
	s.lockCalls++
	if s.lockDenied {
		return false, nil
	}
	return true, fn(ctx)
}

func newReconcileHandler(t *testing.T, store *reconcileStore) *Handler {
	t.Helper()
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test_reconcile"})
	if h.secret == "" {
		t.Fatal("test handler has no stripe secret; the reconciler would stand down")
	}
	return h
}

// The headline repair. A customer cancels in the portal, the
// customer.subscription.deleted webhook exhausts its retries during an outage,
// and the profile stays 'active' — full Pro for somebody who stopped paying,
// forever, because nothing else ever writes that row. Stripe answering 404 for
// the subscription is the strongest possible signal that this happened, and the
// reconciler has to treat it as the repair rather than an error to log.
func TestReconcileClearsASubscriptionStripeNoLongerHas(t *testing.T) {
	installStripeTestBackend(t, missingSubscriptionBackend(true))
	store := &reconcileStore{
		scopedStore: &scopedStore{state: &BillingState{
			ProfileID: "profile-1", StripeCustomerID: "cus_1", StripeSubscriptionID: "sub_gone",
		}},
		stale: []StaleSubscription{{ProfileID: "profile-1", SubscriptionID: "sub_gone"}},
	}
	h := newReconcileHandler(t, store)

	h.reconcileOnce(context.Background(), store)

	if store.clearedCalls != 1 {
		t.Fatalf("subscription was not cleared: clearedCalls=%d — the account keeps Pro forever",
			store.clearedCalls)
	}
}

// missingSubscriptionBackend answers 404 for every subscription, and for
// customers either the customer (the key reads the right account) or 404 too
// (the key reads another account).
func missingSubscriptionBackend(customerVisible bool) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if customerVisible && strings.HasPrefix(r.URL.Path, "/v1/customers/") {
			_, _ = fmt.Fprintf(w, `{"id":%q,"object":"customer"}`, path.Base(r.URL.Path))
			return
		}
		w.WriteHeader(http.StatusNotFound)
		_, _ = w.Write([]byte(`{"error":{"type":"invalid_request_error","code":"resource_missing","message":"No such object"}}`))
	})
}

// perProfileClearStore gives every stale row its own billing state, so each
// clear is judged against its own recorded subscription.
type perProfileClearStore struct {
	*reconcileStore
	states   map[string]*BillingState
	cleared  []string
	deferred []string
}

func (s *perProfileClearStore) GetByProfileID(_ context.Context, profileID string) (*BillingState, error) {
	return s.states[profileID], nil
}

func (s *perProfileClearStore) ClearSubscription(_ context.Context, profileID string) error {
	s.cleared = append(s.cleared, profileID)
	if st := s.states[profileID]; st != nil {
		st.StripeSubscriptionID = ""
	}
	return nil
}

func (s *perProfileClearStore) DeferSubscriptionReconcile(_ context.Context, profileID string, _, _ time.Duration) error {
	s.deferred = append(s.deferred, profileID)
	return nil
}

func newPerProfileClearStore(n int) *perProfileClearStore {
	store := &perProfileClearStore{
		reconcileStore: &reconcileStore{scopedStore: &scopedStore{}},
		states:         map[string]*BillingState{},
	}
	for i := 0; i < n; i++ {
		id, sub := fmt.Sprintf("profile-%03d", i), fmt.Sprintf("sub_%03d", i)
		store.states[id] = &BillingState{ProfileID: id, StripeCustomerID: "cus_" + id, StripeSubscriptionID: sub}
		store.stale = append(store.stale, StaleSubscription{ProfileID: id, SubscriptionID: sub})
	}
	return store
}

// A STRIPE_SECRET_KEY for the wrong account or mode answers 404 for every
// subscription. That alone used to clear every paying profile a pass reached
// to Free. The key cannot see the customers either, and that is the tell: hold
// the rows and page instead of downgrading anybody.
func TestReconcileHoldsMissingSubscriptionsWhenTheKeyCannotSeeTheCustomer(t *testing.T) {
	installStripeTestBackend(t, missingSubscriptionBackend(false))
	store := newPerProfileClearStore(3)
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test_reconcile"})
	sink := &capturingAlertSink{}
	WithAlertSink(sink)(h)

	h.reconcileOnce(context.Background(), store)

	if len(store.cleared) != 0 {
		t.Fatalf("cleared %v although the key could not see their customers either", store.cleared)
	}
	if len(store.deferred) != 3 {
		t.Fatalf("deferred %v, want all 3 held rows backed off", store.deferred)
	}
	if len(sink.keys) == 0 || sink.keys[0] != "billing.reconcile.customer_not_found" {
		t.Fatalf("alerts = %v, want an operator page about the unseen customer", sink.keys)
	}
}

// Even when the customers resolve, a page that is mostly not-found is an
// incident, not a backlog of lost webhooks: at most the per-pass cap is
// cleared, the rest are held, and an operator is paged.
func TestReconcileCapsClearsPerPassAndAlerts(t *testing.T) {
	installStripeTestBackend(t, missingSubscriptionBackend(true))
	store := newPerProfileClearStore(reconcileBatch)
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test_reconcile"})
	sink := &capturingAlertSink{}
	WithAlertSink(sink)(h)

	h.reconcileOnce(context.Background(), store)

	if len(store.cleared) != reconcileMaxClearsPerPass {
		t.Fatalf("cleared %d subscriptions in one pass, want the cap of %d",
			len(store.cleared), reconcileMaxClearsPerPass)
	}
	if want := reconcileBatch - reconcileMaxClearsPerPass; len(store.deferred) != want {
		t.Fatalf("held %d rows for a later pass, want %d", len(store.deferred), want)
	}
	if len(sink.keys) != 1 || sink.keys[0] != "billing.reconcile.mass_not_found" || sink.severity[0] != "critical" {
		t.Fatalf("alerts = %v %v, want one critical mass-not-found page", sink.keys, sink.severity)
	}
}

// One unreadable subscription must not stop the pass. The likeliest cause is
// precisely the case worth continuing for, and a pass that aborts on the first
// bad row would never reach the rows behind it.
func TestReconcileContinuesPastAFailingRow(t *testing.T) {
	var seen int
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		seen++
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = w.Write([]byte(`{"error":{"type":"api_error","message":"boom"}}`))
	}))
	store := &reconcileStore{
		scopedStore: &scopedStore{state: &BillingState{ProfileID: "profile-1"}},
		stale: []StaleSubscription{
			{ProfileID: "profile-1", SubscriptionID: "sub_a"},
			{ProfileID: "profile-2", SubscriptionID: "sub_b"},
			{ProfileID: "profile-3", SubscriptionID: "sub_c"},
		},
	}
	h := newReconcileHandler(t, store)

	h.reconcileOnce(context.Background(), store)

	if seen < 3 {
		t.Fatalf("pass stopped after %d of 3 subscriptions", seen)
	}
}

// Another replica holding the lock means this pass does nothing at all — not a
// pass that runs anyway and doubles the Stripe calls.
func TestReconcileSkipsWhenAnotherReplicaHoldsTheLock(t *testing.T) {
	store := &reconcileStore{
		scopedStore: &scopedStore{state: &BillingState{ProfileID: "profile-1"}},
		stale:       []StaleSubscription{{ProfileID: "profile-1", SubscriptionID: "sub_a"}},
		lockDenied:  true,
	}
	h := newReconcileHandler(t, store)

	h.reconcileOnce(context.Background(), store)

	if store.listCalls != 0 {
		t.Fatalf("listed stale subscriptions without the lock (%d calls)", store.listCalls)
	}
}

// The window has to sit beyond Stripe's retry schedule (about three days), or
// the reconciler races the retries it exists to backstop and re-reads
// subscriptions Stripe is still working through.
func TestReconcileWindowIsPastStripesRetrySchedule(t *testing.T) {
	if reconcileStaleAfter < 72*time.Hour {
		t.Fatalf("reconcileStaleAfter is %v; Stripe retries for about 72h, so this "+
			"re-reads subscriptions that are still being delivered", reconcileStaleAfter)
	}
	store := &reconcileStore{
		scopedStore: &scopedStore{state: &BillingState{ProfileID: "profile-1"}},
	}
	h := newReconcileHandler(t, store)
	before := time.Now()
	h.reconcileOnce(context.Background(), store)

	if store.limit <= 0 {
		t.Fatalf("pass asked for %d rows; an unbounded reconcile turns a Stripe "+
			"incident into a thundering herd", store.limit)
	}
	if quiet := before.Sub(store.quietSince); quiet < 72*time.Hour {
		t.Fatalf("asked for subscriptions quiet for only %v", quiet)
	}
}

// Without Stripe configured there is nothing to reconcile against, and the
// worker must stand down rather than loop.
func TestReconcilerStandsDownWithoutStripe(t *testing.T) {
	store := &reconcileStore{scopedStore: &scopedStore{state: &BillingState{ProfileID: "profile-1"}}}
	h := NewHandler(store, nil, config.Config{})
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	done := make(chan struct{})
	go func() {
		h.RunSubscriptionReconciler(ctx)
		close(done)
	}()
	select {
	case <-done:
	case <-ctx.Done():
		t.Fatal("reconciler kept running without a Stripe key")
	}
	if store.lockCalls != 0 {
		t.Fatalf("took the reconcile lock without Stripe configured (%d calls)", store.lockCalls)
	}
}

// A store that cannot list stale rows disables the worker instead of panicking.
func TestReconcilerStandsDownWithoutAStaleLister(t *testing.T) {
	plain := &scopedStore{state: &BillingState{ProfileID: "profile-1"}}
	h := NewHandler(plain, nil, config.Config{StripeSecretKey: "sk_test_reconcile"})
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	done := make(chan struct{})
	go func() {
		h.RunSubscriptionReconciler(ctx)
		close(done)
	}()
	select {
	case <-done:
	case <-ctx.Done():
		t.Fatal("reconciler kept running against a store that cannot list stale rows")
	}
}

func TestReconcileSurfacesAListFailure(t *testing.T) {
	store := &reconcileStore{
		scopedStore: &scopedStore{state: &BillingState{ProfileID: "profile-1"}},
		listErr:     errors.New("database down"),
	}
	h := newReconcileHandler(t, store)
	// Must not panic, and must not clear anybody's subscription on a read error.
	h.reconcileOnce(context.Background(), store)
	if store.clearedCalls != 0 {
		t.Fatalf("cleared %d subscriptions after a failed list", store.clearedCalls)
	}
}

// pagedStaleStore answers ListStaleSubscriptions the way the SQL does — rows
// quiet since the cutoff, oldest stamp first with NULLs leading, capped at the
// limit — and records stamps the way MarkSubscriptionEventApplied does (forward
// only). That is the whole contract the reconciler's paging rests on, so the
// drain property can be exercised without a database.
type pagedStaleStore struct {
	*reconcileStore
	rows []*pagedStaleRow
}

type pagedStaleRow struct {
	StaleSubscription
	eventAt time.Time // zero is NULL
	retryAt time.Time // zero is NULL
}

func (s *pagedStaleStore) ListStaleSubscriptions(_ context.Context, quietSince time.Time, limit int) ([]StaleSubscription, error) {
	s.listCalls++
	var quiet []*pagedStaleRow
	now := time.Now()
	for _, row := range s.rows {
		if !row.retryAt.IsZero() && row.retryAt.After(now) {
			continue
		}
		if row.eventAt.IsZero() || row.eventAt.Before(quietSince) {
			quiet = append(quiet, row)
		}
	}
	sort.SliceStable(quiet, func(i, j int) bool {
		if ra, rb := quiet[i].retryAt, quiet[j].retryAt; !ra.Equal(rb) {
			if ra.IsZero() != rb.IsZero() {
				return ra.IsZero()
			}
			return ra.Before(rb)
		}
		a, b := quiet[i].eventAt, quiet[j].eventAt
		if a.IsZero() != b.IsZero() {
			return a.IsZero()
		}
		return a.Before(b)
	})
	if len(quiet) > limit {
		quiet = quiet[:limit]
	}
	out := make([]StaleSubscription, 0, len(quiet))
	for _, row := range quiet {
		out = append(out, row.StaleSubscription)
	}
	return out, nil
}

func (s *pagedStaleStore) MarkSubscriptionEventApplied(_ context.Context, profileID string, at time.Time) error {
	if at.IsZero() {
		return nil
	}
	for _, row := range s.rows {
		if row.ProfileID == profileID && (row.eventAt.IsZero() || row.eventAt.Before(at)) {
			row.eventAt = at.UTC()
		}
	}
	return nil
}

func (s *pagedStaleStore) DeferSubscriptionReconcile(_ context.Context, profileID string, base, _ time.Duration) error {
	for _, row := range s.rows {
		if row.ProfileID == profileID {
			row.retryAt = time.Now().Add(base)
		}
	}
	return nil
}

func (s *pagedStaleStore) ClearSubscriptionReconcileRetry(_ context.Context, profileID string) error {
	for _, row := range s.rows {
		if row.ProfileID == profileID {
			row.retryAt = time.Time{}
		}
	}
	return nil
}

func (s *pagedStaleStore) eventAt(profileID string) time.Time {
	for _, row := range s.rows {
		if row.ProfileID == profileID {
			return row.eventAt
		}
	}
	return time.Time{}
}

// stalePageFixture is reconcileBatch+1 subscriptions that have all been quiet
// for longer than the window, row 0 the oldest, so the last one is exactly the
// row a page of reconcileBatch cannot reach.
func stalePageFixture(t *testing.T, stripeStatus int) (*pagedStaleStore, *Handler, func(id string) int) {
	t.Helper()
	var mu sync.Mutex
	asked := map[string]int{}
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		asked[path.Base(r.URL.Path)]++
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		if stripeStatus != http.StatusOK {
			w.WriteHeader(stripeStatus)
			_, _ = w.Write([]byte(`{"error":{"type":"api_error","message":"boom"}}`))
			return
		}
		_, _ = fmt.Fprintf(w, `{"id":%q,"object":"subscription","status":"active","customer":"cus_1",`+
			`"metadata":{"plan_id":"pro"},"items":{"object":"list","data":[{"id":"si_1",`+
			`"object":"subscription_item","price":{"id":"price_pro","object":"price"}}]}}`,
			path.Base(r.URL.Path))
	}))
	store := &pagedStaleStore{reconcileStore: &reconcileStore{
		scopedStore: &scopedStore{state: &BillingState{ProfileID: "profile-1", StripeSubscriptionID: "sub_x"}},
	}}
	oldest := time.Now().Add(-30 * 24 * time.Hour)
	for i := 0; i <= reconcileBatch; i++ {
		store.rows = append(store.rows, &pagedStaleRow{
			StaleSubscription: StaleSubscription{
				ProfileID: fmt.Sprintf("profile-%03d", i), SubscriptionID: fmt.Sprintf("sub_%03d", i),
			},
			eventAt: oldest.Add(time.Duration(i) * time.Minute),
		})
	}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test_reconcile"})
	return store, h, func(id string) int {
		mu.Lock()
		defer mu.Unlock()
		return asked[id]
	}
}

// The reconciler pages the OLDEST quiet rows, and a successful read changed
// nothing in the query's predicate, so a still-live subscription stayed at the
// head and was re-read every pass while the rows behind it were never reached.
// A lost cancellation webhook sitting past the first page kept Pro forever.
func TestReconcileDrainsPastRowsItAlreadyAnswered(t *testing.T) {
	store, h, asked := stalePageFixture(t, http.StatusOK)
	started := time.Now()

	h.reconcileOnce(context.Background(), store)
	h.reconcileOnce(context.Background(), store)
	finished := time.Now()

	for _, row := range store.rows {
		if got := asked(row.SubscriptionID); got != 1 {
			t.Fatalf("%s was read %d times over two passes, want exactly once: a row answered "+
				"in pass one must leave the stale window so pass two reaches the rest",
				row.SubscriptionID, got)
		}
		// Stamped behind the start of the read, never ahead of it: a later stamp
		// would drop webhooks for events the read may not have seen.
		if stamp := row.eventAt; stamp.Before(started.Add(-reconcileStampLag)) ||
			stamp.After(finished.Add(-reconcileStampLag)) {
			t.Fatalf("%s stamped %v, want %v before the read (between %v and %v)",
				row.SubscriptionID, stamp, reconcileStampLag,
				started.Add(-reconcileStampLag), finished.Add(-reconcileStampLag))
		}
	}
}

// A read that failed proved nothing, so its row stays quiet and the next pass
// tries it again.
func TestReconcileLeavesAFailedRowStaleForTheNextPass(t *testing.T) {
	store, h, asked := stalePageFixture(t, http.StatusInternalServerError)
	before := store.eventAt("profile-000")

	h.reconcileOnce(context.Background(), store)

	if asked("sub_000") != 1 {
		t.Fatalf("sub_000 was read %d times, want once", asked("sub_000"))
	}
	if got := store.eventAt("profile-000"); !got.Equal(before) {
		t.Fatalf("a failed read moved the row's stamp from %v to %v; it would not be retried", before, got)
	}
}

// A failed read is never stamped, so before the retry column a full page of
// rows Stripe kept refusing held the head of every pass and no newer stale
// subscription was ever reached — a lost cancellation behind them kept Pro
// forever. The failures must back off without moving the event stamp.
func TestReconcileFailingRowsDoNotBlockNewerStaleRows(t *testing.T) {
	var mu sync.Mutex
	asked := map[string]int{}
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := path.Base(r.URL.Path)
		mu.Lock()
		asked[id]++
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		if id != "sub_newer" {
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"error":{"type":"api_error","message":"boom"}}`))
			return
		}
		_, _ = fmt.Fprintf(w, `{"id":%q,"object":"subscription","status":"active","customer":"cus_1",`+
			`"metadata":{"plan_id":"pro"},"items":{"object":"list","data":[{"id":"si_1",`+
			`"object":"subscription_item","price":{"id":"price_pro","object":"price"}}]}}`, id)
	}))
	store := &pagedStaleStore{reconcileStore: &reconcileStore{
		scopedStore: &scopedStore{state: &BillingState{ProfileID: "profile-1", StripeSubscriptionID: "sub_x"}},
	}}
	oldest := time.Now().Add(-30 * 24 * time.Hour)
	for i := 0; i < reconcileBatch; i++ {
		store.rows = append(store.rows, &pagedStaleRow{
			StaleSubscription: StaleSubscription{
				ProfileID: fmt.Sprintf("profile-%03d", i), SubscriptionID: fmt.Sprintf("sub_%03d", i),
			},
			eventAt: oldest.Add(time.Duration(i) * time.Minute),
		})
	}
	newer := &pagedStaleRow{
		StaleSubscription: StaleSubscription{ProfileID: "profile-newer", SubscriptionID: "sub_newer"},
		eventAt:           time.Now().Add(-5 * 24 * time.Hour),
	}
	store.rows = append(store.rows, newer)
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test_reconcile"})
	read := func(id string) int {
		mu.Lock()
		defer mu.Unlock()
		return asked[id]
	}

	h.reconcileOnce(context.Background(), store)
	if read("sub_newer") != 0 {
		t.Fatal("fixture broken: the newer row fit in the first page")
	}
	for _, row := range store.rows[:reconcileBatch] {
		if !row.eventAt.Before(time.Now().Add(-29 * 24 * time.Hour)) {
			t.Fatalf("%s: a failed read moved the webhook ordering stamp to %v", row.ProfileID, row.eventAt)
		}
		if !row.retryAt.After(time.Now()) {
			t.Fatalf("%s: a failed read left no backoff (retry_at %v)", row.ProfileID, row.retryAt)
		}
	}

	h.reconcileOnce(context.Background(), store)
	if got := read("sub_newer"); got != 1 {
		t.Fatalf("sub_newer read %d times after its page of failures backed off, want 1", got)
	}
	if read("sub_000") != 1 {
		t.Fatalf("sub_000 retried %d times inside its backoff, want 1 read", read("sub_000"))
	}
	newer.retryAt = time.Now().Add(-time.Minute)
	newer.eventAt = time.Now().Add(-5 * 24 * time.Hour)
	h.reconcileOnce(context.Background(), store)
	if !newer.retryAt.IsZero() {
		t.Fatalf("a successful read must clear its backoff, retry_at still %v", newer.retryAt)
	}
}

// Once its backoff expires a failed row is retried, but behind every row that
// has never failed, so repeat failures cannot retake the head of the page.
func TestReconcileQueuesDueRetriesBehindFreshStaleRows(t *testing.T) {
	store := &pagedStaleStore{reconcileStore: &reconcileStore{scopedStore: &scopedStore{}}}
	past := time.Now().Add(-time.Hour)
	store.rows = []*pagedStaleRow{
		{StaleSubscription: StaleSubscription{ProfileID: "failed-due"}, eventAt: time.Now().Add(-60 * 24 * time.Hour), retryAt: past},
		{StaleSubscription: StaleSubscription{ProfileID: "failed-waiting"}, eventAt: time.Now().Add(-60 * 24 * time.Hour), retryAt: time.Now().Add(time.Hour)},
		{StaleSubscription: StaleSubscription{ProfileID: "fresh"}, eventAt: time.Now().Add(-5 * 24 * time.Hour)},
	}
	got, _ := store.ListStaleSubscriptions(context.Background(), time.Now().Add(-reconcileStaleAfter), 10)
	if len(got) != 2 || got[0].ProfileID != "fresh" || got[1].ProfileID != "failed-due" {
		t.Fatalf("stale page = %v, want [fresh failed-due]", got)
	}
}
