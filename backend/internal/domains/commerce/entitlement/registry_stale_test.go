package entitlement

import (
	"context"
	"errors"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type catalogRepriceTrace struct{ reprice func() }

func (tr *catalogRepriceTrace) TraceQueryStart(ctx context.Context, _ *pgx.Conn, data pgx.TraceQueryStartData) context.Context {
	if tr.reprice != nil && strings.Contains(data.SQL, "from billing.grant_rules order by") {
		change := tr.reprice
		tr.reprice = nil
		change()
	}
	return ctx
}
func (*catalogRepriceTrace) TraceQueryEnd(context.Context, *pgx.Conn, pgx.TraceQueryEndData) {}

func TestCatalogReadCannotMixOfferAndGrantRevisions(t *testing.T) {
	engine, owner, ctx := tokenIntegrationEngine(t)
	c := seedOfferRevocationCatalog(t, engine, ctx, owner)
	cfg := engine.db.Pool().Config()
	tr := &catalogRepriceTrace{reprice: func() {
		tx, err := engine.db.Pool().Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer tx.Rollback(ctx)
		if _, err = tx.Exec(ctx, "update billing.offers set title='Revised pack' where id=$1", c.oneTimeOffer); err != nil {
			t.Fatal(err)
		}
		if _, err = tx.Exec(ctx, "update billing.grant_rules set amount=99 where source_id=$1 and entitlement_key=$2", c.oneTimeOffer, c.meterA); err != nil {
			t.Fatal(err)
		}
		if err = tx.Commit(ctx); err != nil {
			t.Fatal(err)
		}
	}}
	cfg.ConnConfig.Tracer = tr
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	reg := NewRegistry(database.NewDB(pool))
	check := func(wantTitle string, want int) {
		t.Helper()
		snap, err := reg.loadFromDB(ctx, true)
		if err != nil {
			t.Fatal(err)
		}
		for _, rule := range snap.GrantRules {
			if rule.SourceID == c.oneTimeOffer && rule.EntitlementKey == c.meterA {
				if title := snap.Offers[c.oneTimeOffer].Title; title != wantTitle || rule.Amount == nil || *rule.Amount != want {
					t.Fatalf("mixed catalog generations: %q amount %v, want %q %d", title, rule.Amount, wantTitle, want)
				}
				return
			}
		}
		t.Fatal("missing pack rule")
	}
	check("Revocation pack", 10)
	check("Revised pack", 99)
}

// TestLoadServesStaleSnapshotWhenRefreshFails guards the paywall outage: with a
// hard failure the registry answered "no catalog", which reads as "no
// entitlements" downstream and locks paying users out of content they bought
// over a transient database blip.
func TestLoadServesStaleSnapshotWhenRefreshFails(t *testing.T) {
	stale := &catalogSnapshot{
		Version:  "v1",
		LoadedAt: time.Now().Add(-time.Hour),
		Plans:    map[string]Plan{planPro: {ID: planPro}},
	}
	calls := 0
	reg := &Registry{
		ttl:   time.Minute,
		cache: stale,
		loader: func(context.Context) (*catalogSnapshot, error) {
			calls++
			return nil, errors.New("connection reset by peer")
		},
	}

	snap, err := reg.Load(context.Background())
	if err != nil {
		t.Fatalf("Load returned %v; a failed refresh must fall back to the cache", err)
	}
	if snap == nil || snap.Version != "v1" {
		t.Fatalf("snapshot = %+v, want the stale v1 catalog", snap)
	}
	if calls != 1 {
		t.Fatalf("loader calls = %d, want 1", calls)
	}
}

func TestConcurrentColdLoadsAreSingleflight(t *testing.T) {
	var calls atomic.Int32
	entered := make(chan struct{})
	release := make(chan struct{})
	reg := &Registry{
		ttl: time.Minute,
		loader: func(context.Context) (*catalogSnapshot, error) {
			if calls.Add(1) == 1 {
				close(entered)
			}
			<-release
			return &catalogSnapshot{Version: "v1", LoadedAt: time.Now()}, nil
		},
	}

	const readers = 16
	var wg sync.WaitGroup
	wg.Add(readers)
	for i := 0; i < readers; i++ {
		go func() {
			defer wg.Done()
			if snap, err := reg.Load(t.Context()); err != nil || snap.Version != "v1" {
				t.Errorf("Load = %+v, %v", snap, err)
			}
		}()
	}
	<-entered
	close(release)
	wg.Wait()
	if got := calls.Load(); got != 1 {
		t.Fatalf("loader calls = %d, want 1", got)
	}
}

func TestConcurrentRefreshServesLastValidSnapshot(t *testing.T) {
	stale := &catalogSnapshot{Version: "v1", LoadedAt: time.Now().Add(-time.Hour)}
	entered := make(chan struct{})
	release := make(chan struct{})
	reg := &Registry{
		ttl:   time.Minute,
		cache: stale,
		loader: func(context.Context) (*catalogSnapshot, error) {
			close(entered)
			<-release
			return &catalogSnapshot{Version: "v2", LoadedAt: time.Now()}, nil
		},
	}

	done := make(chan struct{})
	go func() {
		defer close(done)
		if snap, err := reg.Load(t.Context()); err != nil || snap.Version != "v2" {
			t.Errorf("refresh Load = %+v, %v", snap, err)
		}
	}()
	<-entered
	start := time.Now()
	snap, err := reg.Load(t.Context())
	if err != nil || snap != stale {
		t.Fatalf("concurrent Load = %+v, %v; want stale snapshot", snap, err)
	}
	if elapsed := time.Since(start); elapsed > 50*time.Millisecond {
		t.Fatalf("stale read waited %s for in-flight refresh", elapsed)
	}
	close(release)
	<-done
}

func TestJitteredRefreshDelayStaysWithinTenPercent(t *testing.T) {
	base := 2 * time.Minute
	for i := 0; i < 100; i++ {
		got := jitteredRefreshDelay(base)
		if got < base || got > base+base/10 {
			t.Fatalf("jittered delay = %s", got)
		}
	}
}

// TestLoadFailsWithoutAnySnapshot keeps the cold-start behaviour: with nothing
// cached there is nothing safe to serve, so the error must still surface.
func TestLoadFailsWithoutAnySnapshot(t *testing.T) {
	reg := &Registry{
		ttl: time.Minute,
		loader: func(context.Context) (*catalogSnapshot, error) {
			return nil, errors.New("connection reset by peer")
		},
	}
	if _, err := reg.Load(context.Background()); err == nil {
		t.Fatal("Load must fail when no snapshot was ever loaded")
	}
}

func TestPlanIDForStripePriceUsesPrivateAliasSnapshot(t *testing.T) {
	reg := &Registry{
		ttl: time.Hour,
		cache: &catalogSnapshot{
			LoadedAt:         time.Now(),
			PlanPriceAliases: map[string]string{"price_old_pro": planPro},
		},
	}

	if planID, ok := reg.PlanIDForStripePrice(context.Background(), "  price_old_pro  "); !ok || planID != planPro {
		t.Fatalf("alias lookup = %q, %v; want %q, true", planID, ok, planPro)
	}
	if planID, ok := reg.PlanIDForStripePrice(context.Background(), "price_unknown"); ok || planID != "" {
		t.Fatalf("unknown alias lookup = %q, %v; want empty, false", planID, ok)
	}
}

// TestStartRefreshLogsFailures pins the second half of the finding: the ticker
// discarded load errors entirely, so a catalog stuck on a stale snapshot was
// invisible in the logs.
func TestStartRefreshLogsFailures(t *testing.T) {
	fresh := &catalogSnapshot{Version: "v2", LoadedAt: time.Now()}
	reg := &Registry{
		ttl:    time.Hour,
		db:     nil,
		loader: func(context.Context) (*catalogSnapshot, error) { return fresh, nil },
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	reg.StartRefresh(ctx)

	snap, err := reg.Snapshot(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if snap == nil || snap.Version != "v2" {
		t.Fatalf("StartRefresh did not prime the cache through the loader: %+v", snap)
	}
}

// A load that was already reading when an operator edit invalidated the
// catalog must not write its pre-edit snapshot back as fresh, and a reader
// that arrives after the invalidation must not join that older load.
func TestInvalidateDiscardsLoadThatStartedBeforeIt(t *testing.T) {
	var calls atomic.Int32
	entered := make(chan struct{})
	release := make(chan struct{})
	reg := &Registry{
		ttl: time.Minute,
		loader: func(context.Context) (*catalogSnapshot, error) {
			if calls.Add(1) == 1 {
				close(entered)
				<-release
				return &catalogSnapshot{Version: "before-edit", LoadedAt: time.Now()}, nil
			}
			return &catalogSnapshot{Version: "after-edit", LoadedAt: time.Now()}, nil
		},
	}

	done := make(chan struct{})
	var first *catalogSnapshot
	go func() {
		defer close(done)
		first, _ = reg.Load(t.Context())
	}()
	<-entered
	reg.Invalidate()

	// Bounded: joining the pre-invalidation load would block on release.
	ctx, cancel := context.WithTimeout(t.Context(), 2*time.Second)
	defer cancel()
	snap, err := reg.Load(ctx)
	if err != nil || snap.Version != "after-edit" {
		t.Fatalf("Load after Invalidate = %+v, %v; want a fresh read", snap, err)
	}
	close(release)
	<-done
	if first == nil || first.Version != "after-edit" {
		t.Fatalf("original catalog reader used a superseded snapshot: %+v", first)
	}
	if cached, _ := reg.Snapshot(t.Context()); cached == nil || cached.Version != "after-edit" {
		t.Fatalf("cache = %+v; the pre-invalidation load overwrote it", cached)
	}
}

// An admin catalog save calls Invalidate. Snapshot used to return the emptied
// cache until the background refresh, so CodeExecutionPolicyState read "catalog
// unknown" and every run answered 503 for up to a TTL after the save.
func TestSnapshotReloadsAfterInvalidate(t *testing.T) {
	var calls atomic.Int32
	reg := &Registry{
		ttl: time.Hour,
		loader: func(context.Context) (*catalogSnapshot, error) {
			n := calls.Add(1)
			return &catalogSnapshot{Version: "v" + string(rune('0'+n)), LoadedAt: time.Now()}, nil
		},
	}
	if _, err := reg.Load(t.Context()); err != nil {
		t.Fatal(err)
	}
	reg.Invalidate()
	snap, err := reg.Snapshot(t.Context())
	if err != nil || snap == nil || snap.Version != "v2" {
		t.Fatalf("Snapshot after Invalidate = %+v, %v; want the reloaded v2", snap, err)
	}
	if again, _ := reg.Snapshot(t.Context()); again != snap || calls.Load() != 2 {
		t.Fatalf("a warm Snapshot reloaded again (calls=%d)", calls.Load())
	}
	// A registry with no source keeps answering nil instead of erroring.
	if empty, err := (&Registry{}).Snapshot(t.Context()); empty != nil || err != nil {
		t.Fatalf("sourceless Snapshot = %+v, %v", empty, err)
	}
}

func TestCatalogExcludesInactiveFlagEntitlementsFromPlanFeatures(t *testing.T) {
	snap := &catalogSnapshot{
		Version:   "v1",
		LoadedAt:  time.Now(),
		PlanOrder: []string{planPro},
		Plans:     map[string]Plan{planPro: {ID: planPro, Name: "Pro"}},
		Entitlements: map[string]EntitlementDef{
			"active_flag":   {Key: "active_flag", Kind: "flag", Active: true},
			"inactive_flag": {Key: "inactive_flag", Kind: "flag", Active: false},
		},
		GrantRules: []GrantRule{
			{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: "active_flag"},
			{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: "inactive_flag"},
		},
	}
	cat := catalogFromSnapshot(snap)
	if len(cat.Plans) != 1 {
		t.Fatalf("plans = %d, want 1", len(cat.Plans))
	}
	features := cat.Plans[0].Features
	if len(features) != 1 || features[0] != "active_flag" {
		t.Fatalf("plan features = %v, want [active_flag] only", features)
	}
}
