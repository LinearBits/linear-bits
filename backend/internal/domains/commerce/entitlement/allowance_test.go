package entitlement

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func TestAllowancePeriodRef(t *testing.T) {
	// Thursday 2026-01-01 15:04 UTC: ISO week 1 of 2026 starts Monday 2025-12-29.
	now := time.Date(2026, 1, 1, 15, 4, 0, 0, time.UTC)
	cases := []struct {
		period, ref string
		resets      time.Time
	}{
		{"day", "day:2026-01-01", time.Date(2026, 1, 2, 0, 0, 0, 0, time.UTC)},
		{"week", "week:2026-W01", time.Date(2026, 1, 5, 0, 0, 0, 0, time.UTC)},
		{"month", "month:2026-01", time.Date(2026, 2, 1, 0, 0, 0, 0, time.UTC)},
		{"billing_cycle", "month:2026-01", time.Date(2026, 2, 1, 0, 0, 0, 0, time.UTC)},
	}
	for _, tc := range cases {
		ref, resets := AllowancePeriodRef(tc.period, now)
		if ref != tc.ref || resets == nil || !resets.Equal(tc.resets) {
			t.Errorf("%s: got %q %v, want %q %v", tc.period, ref, resets, tc.ref, tc.resets)
		}
	}
	if ref, resets := AllowancePeriodRef("never", now); ref != "life" || resets != nil {
		t.Errorf("never: got %q %v", ref, resets)
	}
	// A Monday starts its own week; Sunday still belongs to the previous one.
	monday := time.Date(2026, 10, 19, 0, 0, 0, 0, time.UTC)
	sunday := monday.Add(-time.Second)
	if a, _ := AllowancePeriodRef("week", monday); a != "week:2026-W43" {
		t.Errorf("monday = %q", a)
	}
	if a, _ := AllowancePeriodRef("week", sunday); a != "week:2026-W42" {
		t.Errorf("sunday = %q", a)
	}
	// Non-UTC input keys by its UTC day.
	cairo := time.FixedZone("EET", 2*3600)
	if a, _ := AllowancePeriodRef("day", time.Date(2026, 10, 19, 1, 0, 0, 0, cairo)); a != "day:2026-10-18" {
		t.Errorf("zoned day = %q", a)
	}
}

func TestAllowanceBodyOmitsResetForNever(t *testing.T) {
	body := entitlementkit.Allowance{Key: "k", Limit: 3, Remaining: 1, Period: "never"}.Body()
	if _, ok := body["resets_at"]; ok {
		t.Fatalf("never-period body carries resets_at: %v", body)
	}
	if body["remaining"] != 1 || body["limit"] != 3 {
		t.Fatalf("body = %v", body)
	}
	if got := (entitlementkit.Allowance{Key: "k", Unlimited: true}).Body(); got["unlimited"] != true || len(got) != 2 {
		t.Fatalf("unlimited body = %v", got)
	}
}

// The seeded Free and Pro allowances differ for boards and hosted debugging.
func TestSpendAllowanceAgainstSeededCatalog(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	opts := freeTokenOptions(ownerID)
	now := time.Date(2026, 10, 18, 12, 0, 0, 0, time.UTC)

	a, known, err := e.AllowanceFor(ctx, opts, entitlementkit.MeterInterviewBoards, now)
	if err != nil || !known || a.Unlimited || a.Limit != 1 || a.Remaining != 1 || a.Period != "never" {
		t.Fatalf("AllowanceFor = %+v known=%v err=%v", a, known, err)
	}
	if got, allowed, known, err := e.SpendAllowance(ctx, opts, entitlementkit.MeterInterviewBoards, 1, "test", "a", now); err != nil || !allowed || !known || got.Remaining != 0 {
		t.Fatalf("first board = %+v allowed=%v known=%v err=%v", got, allowed, known, err)
	}
	// Retrying ref "a" is free and still allowed.
	if got, allowed, _, err := e.SpendAllowance(ctx, opts, entitlementkit.MeterInterviewBoards, 1, "test", "a", now); err != nil || !allowed || got.Remaining != 0 {
		t.Fatalf("retry = %+v allowed=%v err=%v", got, allowed, err)
	}
	got, allowed, known, err := e.SpendAllowance(ctx, opts, entitlementkit.MeterInterviewBoards, 1, "test", "f", now)
	if err != nil || allowed || !known || got.Remaining != 0 || got.ResetsAt != nil {
		t.Fatalf("over limit = %+v allowed=%v known=%v err=%v", got, allowed, known, err)
	}
	// The second board remains refused next month until an active seat is released.
	next := now.AddDate(0, 1, 0)
	if got, allowed, _, err := e.SpendAllowance(ctx, opts, entitlementkit.MeterInterviewBoards, 1, "test", "f", next); err != nil || allowed || got.Remaining != 0 {
		t.Fatalf("next month = %+v allowed=%v err=%v", got, allowed, err)
	}

	if value, allowed, known, err := e.SpendAllowance(ctx, opts, entitlementkit.MeterDebugTraces, 1, "test", "free", now); err != nil || allowed || !known || value.Limit != 0 || value.Remaining != 0 {
		t.Fatalf("free debug = %+v allowed=%v known=%v err=%v", value, allowed, known, err)
	}
	// Free gets a daily taste of the hosted runner (20261122021735_free_hosted_run_taste).
	if value, allowed, known, err := e.SpendAllowance(ctx, opts, entitlementkit.MeterSandboxRuns, 1, "test", "free", now); err != nil || !allowed || !known || value.Limit != 3 || value.Remaining != 2 || value.Period != "day" {
		t.Fatalf("free sandbox_runs = %+v allowed=%v known=%v err=%v", value, allowed, known, err)
	}

	pro := entitlementkit.ResolveOptions{ProfileID: ownerID, PlanID: "pro", SubscriptionStatus: "active"}
	if got, allowed, known, err := e.SpendAllowance(ctx, pro, entitlementkit.MeterInterviewBoards, 1, "test", "p", now); err != nil || !allowed || !known || got.Unlimited || got.Limit != 10 {
		t.Fatalf("pro = %+v allowed=%v known=%v err=%v", got, allowed, known, err)
	}
	debug, allowed, known, err := e.SpendAllowance(ctx, pro, entitlementkit.MeterDebugTraces, 200, "test", "debug", now)
	if err != nil || !allowed || !known || debug.Limit != 200 || debug.Remaining != 0 {
		t.Fatalf("pro debug = %+v allowed=%v known=%v err=%v", debug, allowed, known, err)
	}
	if got, allowed, _, err := e.SpendAllowance(ctx, pro, entitlementkit.MeterDebugTraces, 200, "test", "debug", now); err != nil || !allowed || !got.Replayed || got.Remaining != 0 {
		t.Fatalf("debug retry = %+v allowed=%v err=%v", got, allowed, err)
	}
	if got, allowed, _, err := e.SpendAllowance(ctx, pro, entitlementkit.MeterDebugTraces, 1, "test", "next-debug", now); err != nil || allowed || got.Remaining != 0 {
		t.Fatalf("exhausted debug = %+v allowed=%v err=%v", got, allowed, err)
	}
	if got, allowed, known, err := e.SpendAllowance(ctx, pro, entitlementkit.MeterSandboxRuns, 1, "test", "run", now); err != nil || !allowed || !known || got.Limit != 100 || got.Remaining != 98 {
		t.Fatalf("hosted run after the free taste = %+v allowed=%v known=%v err=%v", got, allowed, known, err)
	}
}

func TestCountAllowance(t *testing.T) {
	var e *Engine
	if _, allowed, known, err := e.CountAllowance(t.Context(), entitlementkit.ResolveOptions{}, entitlementkit.MeterSavedSearches, 99); err != nil || known || !allowed {
		t.Fatalf("nil engine: allowed=%v known=%v err=%v", allowed, known, err)
	}
}

func TestBookingLinksAndHostedAIAllowanceSeeds(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	opts := freeTokenOptions(ownerID)

	if a, allowed, known, err := e.CountAllowance(ctx, opts, entitlementkit.MeterBookingLinks, 0); err != nil || !known || !allowed || a.Limit != 1 || a.Period != "never" {
		t.Fatalf("first link = %+v allowed=%v known=%v err=%v", a, allowed, known, err)
	}
	if a, allowed, known, err := e.CountAllowance(ctx, opts, entitlementkit.MeterBookingLinks, 1); err != nil || !known || allowed || a.Remaining != 0 {
		t.Fatalf("second link = %+v allowed=%v known=%v err=%v", a, allowed, known, err)
	}
	pro := entitlementkit.ResolveOptions{ProfileID: ownerID, PlanID: "pro", SubscriptionStatus: "active"}
	if a, allowed, _, err := e.CountAllowance(ctx, pro, entitlementkit.MeterBookingLinks, 24); err != nil || !allowed || a.Unlimited || a.Limit != 25 || a.Remaining != 1 {
		t.Fatalf("pro links = %+v allowed=%v err=%v", a, allowed, err)
	}
	if a, allowed, _, err := e.CountAllowance(ctx, pro, entitlementkit.MeterBookingLinks, 25); err != nil || allowed || a.Remaining != 0 {
		t.Fatalf("pro links exhausted = %+v allowed=%v err=%v", a, allowed, err)
	}

	if ai, known, err := e.AllowanceFor(ctx, opts, entitlementkit.MeterAIRequests, time.Now()); err != nil || !known || ai.Unlimited || ai.Limit != 0 || ai.Period != "day" {
		t.Fatalf("free ai = %+v known=%v err=%v", ai, known, err)
	}
	if ai, known, err := e.AllowanceFor(ctx, pro, entitlementkit.MeterAIRequests, time.Now()); err != nil || !known || ai.Unlimited || ai.Limit != 20 || ai.Period != "day" {
		t.Fatalf("pro ai = %+v known=%v err=%v", ai, known, err)
	}
}

// Migration 305: Free admits one board guest and claims no certificates
// until an operator offers some; an inactive top-up offer adds nothing.
func TestGuestCapAndCertificateClaimSeeds(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	opts := freeTokenOptions(ownerID)

	if a, allowed, known, err := e.CountAllowance(ctx, opts, entitlementkit.MeterBoardGuests, 0); err != nil || !known || !allowed || a.Limit != 1 {
		t.Fatalf("first guest = %+v allowed=%v known=%v err=%v", a, allowed, known, err)
	}
	if _, allowed, _, err := e.CountAllowance(ctx, opts, entitlementkit.MeterBoardGuests, 1); err != nil || allowed {
		t.Fatalf("second guest allowed=%v err=%v", allowed, err)
	}
	if offered, err := e.AllowanceOffered(ctx, opts, entitlementkit.MeterCertificateClaims); err != nil || offered {
		t.Fatalf("free claims offered=%v err=%v", offered, err)
	}
	pro := entitlementkit.ResolveOptions{ProfileID: ownerID, PlanID: "pro", SubscriptionStatus: "active"}
	if a, allowed, known, err := e.CountAllowance(ctx, pro, entitlementkit.MeterBoardGuests, 8); err != nil || !known || !allowed || a.Limit != 9 {
		t.Fatalf("ninth pro guest = %+v allowed=%v known=%v err=%v", a, allowed, known, err)
	}
	if _, allowed, _, err := e.CountAllowance(ctx, pro, entitlementkit.MeterBoardGuests, 9); err != nil || allowed {
		t.Fatalf("tenth pro guest allowed=%v err=%v", allowed, err)
	}
	if offered, err := e.AllowanceOffered(ctx, pro, entitlementkit.MeterCertificateClaims); err != nil || !offered {
		t.Fatalf("pro claims offered=%v err=%v", offered, err)
	}
}

// A limit change inside a period moves the balance by the difference only: a
// raise after spending adds what was added rather than refilling the spent
// allowance, and a downgrade (forever, on a "never" meter) takes back what is
// left of the larger allowance without touching purchased credit.
func TestAllowanceClaimsMoveByTheDifferencePostgres(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	spends := 0
	claim := func(meter, ref string, limit, want int) {
		t.Helper()
		if err := e.ClaimAllowance(ctx, ownerID, meter, ref, limit); err != nil {
			t.Fatal(err)
		}
		if got, err := e.Balance(ctx, ownerID, meter, 0); err != nil || got != want {
			t.Fatalf("%s claim %s at %d: balance=%d err=%v, want %d", meter, ref, limit, got, err, want)
		}
	}
	spend := func(meter string, n int) {
		t.Helper()
		spends++
		if res, err := e.Spend(ctx, ownerID, meter, n, "test", fmt.Sprintf("spend-%d", spends)); err != nil || !res.OK {
			t.Fatalf("spend %d: %+v err=%v", n, res, err)
		}
	}

	// A +5 top-up on a spent-out month adds 5, not a fresh 105.
	claim(entitlementkit.MeterPrintablePacks, "month:2001-01", 100, 100)
	spend(entitlementkit.MeterPrintablePacks, 100)
	claim(entitlementkit.MeterPrintablePacks, "month:2001-01", 105, 5)
	claim(entitlementkit.MeterPrintablePacks, "month:2001-01", 105, 5)

	claim(entitlementkit.MeterTimedAssessments, "life", 100, 100)
	spend(entitlementkit.MeterTimedAssessments, 30)
	if _, err := e.Refund(ctx, ownerID, entitlementkit.MeterTimedAssessments, 3, "purchase", "cs_life_pack"); err != nil {
		t.Fatal(err)
	}
	claim(entitlementkit.MeterTimedAssessments, "life", 2, 3)    // 30 used is past 2; the pack stays
	claim(entitlementkit.MeterTimedAssessments, "life", 2, 3)    // idempotent
	claim(entitlementkit.MeterTimedAssessments, "life", 100, 73) // the 70 never spent come back, no more
	spend(entitlementkit.MeterTimedAssessments, 73)
	claim(entitlementkit.MeterTimedAssessments, "life", 2, 0)
	claim(entitlementkit.MeterTimedAssessments, "life", 100, 0) // a downgrade-upgrade flap refills nothing
}

// A plan allowance of 0 still spends credit the account bought or was given.
func TestZeroAllowanceSpendsPurchasedCreditPostgres(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	opts := freeTokenOptions(ownerID)
	now := time.Date(2026, 10, 18, 12, 0, 0, 0, time.UTC)
	if _, err := e.Refund(ctx, ownerID, entitlementkit.MeterCertificateClaims, 3, "purchase", "cs_cert_pack"); err != nil {
		t.Fatal(err)
	}
	if offered, err := e.AllowanceOffered(ctx, opts, entitlementkit.MeterCertificateClaims); err != nil || !offered {
		t.Fatalf("offered=%v err=%v with 3 purchased claims", offered, err)
	}
	a, allowed, known, err := e.SpendAllowance(ctx, opts, entitlementkit.MeterCertificateClaims, 1, "certificate_claim", "cert:a", now)
	if err != nil || !known || !allowed || a.Limit != 0 || a.Remaining != 2 {
		t.Fatalf("spend = %+v allowed=%v known=%v err=%v", a, allowed, known, err)
	}
	if a, known, err := e.AllowanceFor(ctx, opts, entitlementkit.MeterCertificateClaims, now); err != nil || !known || a.Remaining != 2 {
		t.Fatalf("AllowanceFor = %+v known=%v err=%v", a, known, err)
	}
}

// A cold registry whose catalog load fails read as "no allowance", and
// CountAllowance turned that into allowed: a Free host could open boards past
// the cap while the database blipped.
func TestCountAllowanceFailsClosedWhenTheCatalogCannotLoad(t *testing.T) {
	e := &Engine{Registry: NewRegistry(nil), resolveCache: map[string]resolveCacheEntry{}}
	_, allowed, _, err := e.CountAllowance(context.Background(), entitlementkit.ResolveOptions{ProfileID: "p", PlanID: "free"}, entitlementkit.MeterInterviewBoards, 99)
	if allowed || !errors.Is(err, ErrAllowanceUnavailable) {
		t.Fatalf("allowed=%v err=%v, want refusal with ErrAllowanceUnavailable", allowed, err)
	}
}
