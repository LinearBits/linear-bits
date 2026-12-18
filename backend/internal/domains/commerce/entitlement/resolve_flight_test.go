package entitlement

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func TestResolveCachedSharesConcurrentMiss(t *testing.T) {
	engine := &Engine{}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1", PlanID: planPro, SubscriptionStatus: "active"}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	started := make(chan struct{})
	release := make(chan struct{})
	var builds atomic.Int32
	build := func(context.Context) (*entitlementkit.Resolved, error) {
		if builds.Add(1) == 1 {
			close(started)
		}
		<-release
		return &entitlementkit.Resolved{EffectivePlan: planPro, Flags: map[string]bool{entitlementkit.FlagLearn: true}}, nil
	}

	const callers = 24
	results := make([]*entitlementkit.Resolved, callers)
	errs := make([]error, callers)
	var wg sync.WaitGroup
	start := make(chan struct{})
	for i := range results {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			results[i], errs[i] = engine.resolveCached(ctx, opts, build)
		}()
	}
	close(start)
	select {
	case <-started:
	case <-ctx.Done():
		t.Fatal("resolve build did not start")
	}
	time.Sleep(20 * time.Millisecond)
	close(release)
	wg.Wait()

	if got := builds.Load(); got != 1 {
		t.Fatalf("resolve builds = %d, want 1", got)
	}
	for i, err := range errs {
		if err != nil || results[i] == nil || !results[i].Flags[entitlementkit.FlagLearn] {
			t.Fatalf("caller %d: result = %v, error = %v", i, results[i], err)
		}
	}
	results[0].Flags[entitlementkit.FlagLearn] = false
	if !results[1].Flags[entitlementkit.FlagLearn] {
		t.Fatal("callers shared a mutable resolved result")
	}
}

func TestOtherProfilesInvalidationLeavesPendingResolveIntact(t *testing.T) {
	engine := &Engine{}
	var builds int
	result, err := engine.resolveCached(t.Context(), entitlementkit.ResolveOptions{ProfileID: "unchanged"}, func(context.Context) (*entitlementkit.Resolved, error) {
		builds++
		if builds == 1 {
			engine.InvalidateResolveCache("other")
		}
		return &entitlementkit.Resolved{EffectivePlan: planFree}, nil
	})
	if err != nil || result == nil || builds != 1 {
		t.Fatalf("unrelated update caused %d builds, result=%v err=%v", builds, result, err)
	}
}

func TestResolveDoesNotCachePlanAndGrantThatExpiredDuringLoad(t *testing.T) {
	for _, expiring := range []string{"comp", "grant"} {
		t.Run(expiring, func(t *testing.T) {
			engine := &Engine{}
			end := time.Now().Add(-time.Second)
			options := entitlementkit.ResolveOptions{ProfileID: "profile", PlanID: planPro, SubscriptionStatus: "comp", CurrentPeriodEnd: &end}
			var builds int
			build := func(context.Context) (*entitlementkit.Resolved, error) {
				builds++
				if builds == 1 {
					if expiring == "grant" {
						return &entitlementkit.Resolved{EffectivePlan: planFree, EarliestExpiry: &end, Flags: map[string]bool{entitlementkit.FlagLearn: true}}, nil
					}
					return &entitlementkit.Resolved{EffectivePlan: planPro}, nil
				}
				return &entitlementkit.Resolved{EffectivePlan: planFree}, nil
			}
			first, err := engine.resolveCached(t.Context(), options, build)
			if err != nil || first == nil || builds != 1 {
				t.Fatalf("first resolve builds=%d result=%+v err=%v", builds, first, err)
			}
			if _, _, hit := engine.cachedResolve(options); hit {
				t.Fatal("expected already-expired resolution not to be cached")
			}
			second, err := engine.resolveCached(t.Context(), options, build)
			if err != nil || second == nil || second.EffectivePlan != planFree || second.Flags[entitlementkit.FlagLearn] || builds != 2 {
				t.Fatalf("second resolve builds=%d result=%+v err=%v", builds, second, err)
			}
		})
	}
}

func TestResolveCachedDoesNotSpinUnderClockSkewWhenEarliestExpiryInPast(t *testing.T) {
	engine := &Engine{}
	past := time.Now().Add(-50 * time.Millisecond)
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-skew", PlanID: planFree, SubscriptionStatus: "active"}
	var builds atomic.Int32
	resolved, err := engine.resolveCached(t.Context(), opts, func(context.Context) (*entitlementkit.Resolved, error) {
		builds.Add(1)
		return &entitlementkit.Resolved{
			EffectivePlan:  planFree,
			EarliestExpiry: &past,
			Flags:          map[string]bool{entitlementkit.FlagLearn: true},
		}, nil
	})
	if err != nil {
		t.Fatalf("resolveCached error: %v", err)
	}
	if got := builds.Load(); got != 1 {
		t.Fatalf("expected resolveUncached to run once without spinning, ran %d times", got)
	}
	if resolved == nil || !resolved.Flags[entitlementkit.FlagLearn] {
		t.Fatalf("unexpected resolved payload: %+v", resolved)
	}
	if _, _, hit := engine.cachedResolve(opts); hit {
		t.Fatal("expected past EarliestExpiry result not to be stored in cache")
	}
}

func TestResolveCachedRetriesAfterInvalidation(t *testing.T) {
	engine := &Engine{}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1", PlanID: planPro, SubscriptionStatus: "active"}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	started := make(chan struct{})
	release := make(chan struct{})
	var builds atomic.Int32
	build := func(context.Context) (*entitlementkit.Resolved, error) {
		if builds.Add(1) == 1 {
			close(started)
			<-release
			return &entitlementkit.Resolved{EffectivePlan: "stale"}, nil
		}
		return &entitlementkit.Resolved{EffectivePlan: planPro}, nil
	}
	type outcome struct {
		resolved *entitlementkit.Resolved
		err      error
	}
	done := make(chan outcome, 1)
	go func() {
		resolved, err := engine.resolveCached(ctx, opts, build)
		done <- outcome{resolved: resolved, err: err}
	}()
	select {
	case <-started:
	case <-ctx.Done():
		t.Fatal("resolve build did not start")
	}
	engine.InvalidateResolveCache(opts.ProfileID)
	close(release)
	select {
	case got := <-done:
		if got.err != nil || got.resolved == nil || got.resolved.EffectivePlan != planPro {
			t.Fatalf("resolve after invalidation = %v, %v", got.resolved, got.err)
		}
	case <-ctx.Done():
		t.Fatal("resolve did not retry after invalidation")
	}
	if got := builds.Load(); got != 2 {
		t.Fatalf("resolve builds = %d, want 2", got)
	}
	if cached, _, ok := engine.cachedResolve(opts); !ok || cached.EffectivePlan != planPro {
		t.Fatalf("cached resolve = %v, hit = %t", cached, ok)
	}
}

func TestResolveCachedRetriesWhenLeaderCancels(t *testing.T) {
	engine := &Engine{}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1", PlanID: planPro, SubscriptionStatus: "active"}
	leaderCtx, cancelLeader := context.WithCancel(context.Background())
	followerCtx, cancelFollower := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancelFollower()
	started := make(chan struct{})
	var builds atomic.Int32
	build := func(ctx context.Context) (*entitlementkit.Resolved, error) {
		if builds.Add(1) == 1 {
			close(started)
			<-ctx.Done()
			return nil, ctx.Err()
		}
		return &entitlementkit.Resolved{EffectivePlan: planPro}, nil
	}
	leaderDone := make(chan error, 1)
	go func() {
		_, err := engine.resolveCached(leaderCtx, opts, build)
		leaderDone <- err
	}()
	select {
	case <-started:
	case <-followerCtx.Done():
		t.Fatal("leader build did not start")
	}
	type outcome struct {
		resolved *entitlementkit.Resolved
		err      error
	}
	followerDone := make(chan outcome, 1)
	go func() {
		resolved, err := engine.resolveCached(followerCtx, opts, build)
		followerDone <- outcome{resolved: resolved, err: err}
	}()
	cancelLeader()
	if err := <-leaderDone; !errors.Is(err, context.Canceled) {
		t.Fatalf("leader error = %v, want cancellation", err)
	}
	select {
	case got := <-followerDone:
		if got.err != nil || got.resolved == nil || got.resolved.EffectivePlan != planPro {
			t.Fatalf("follower resolve = %v, %v", got.resolved, got.err)
		}
	case <-followerCtx.Done():
		t.Fatal("follower did not recover from leader cancellation")
	}
	if got := builds.Load(); got != 2 {
		t.Fatalf("resolve builds = %d, want 2", got)
	}
}
