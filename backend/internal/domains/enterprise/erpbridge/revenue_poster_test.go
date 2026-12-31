package erpbridge

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

type fakeRevenueStore struct {
	rows     map[string]*RevenuePosting
	posted   map[string]string
	failures map[string]string
	retryAt  map[string]time.Time
	enqueued int
}

func newFakeRevenueStore(rows ...RevenuePosting) *fakeRevenueStore {
	f := &fakeRevenueStore{rows: map[string]*RevenuePosting{}, posted: map[string]string{}, failures: map[string]string{}, retryAt: map[string]time.Time{}}
	for i := range rows {
		row := rows[i]
		f.rows[row.StripeObjectID+"/"+row.Kind] = &row
	}
	return f
}

func (f *fakeRevenueStore) EnqueueRevenuePostings(context.Context, time.Time) (int64, error) {
	f.enqueued++
	return 0, nil
}

func (f *fakeRevenueStore) DueRevenuePostings(_ context.Context, limit int) ([]RevenuePosting, error) {
	out := []RevenuePosting{}
	for _, kind := range []string{"charge", "refund"} {
		for key, row := range f.rows {
			if row.Kind != kind || f.posted[key] != "" {
				continue
			}
			if at, ok := f.retryAt[key]; ok && at.After(time.Now()) {
				continue
			}
			out = append(out, *row)
		}
	}
	if len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}

func (f *fakeRevenueStore) RevenueSourceOf(_ context.Context, p RevenuePosting) (RevenueSource, error) {
	return RevenueSource{ProfileID: memberA, Email: "buyer@example.com", DisplayName: "Buyer", OfferName: "Interview pack"}, nil
}

func (f *fakeRevenueStore) MarkRevenuePosted(_ context.Context, p RevenuePosting, invoiceID, _ string) error {
	f.posted[p.StripeObjectID+"/"+p.Kind] = invoiceID
	return nil
}

func (f *fakeRevenueStore) MarkRevenueFailed(_ context.Context, p RevenuePosting, cause string, retryAt time.Time) error {
	key := p.StripeObjectID + "/" + p.Kind
	f.failures[key] = cause
	f.retryAt[key] = retryAt
	f.rows[key].Attempts++
	return nil
}

var revenueCfg = RevenuePosterConfig{Enabled: true, TenantCode: "LINEARBITS", CompanyCode: "LB-PLATFORM"}

func TestRevenuePosterBooksChargesBeforeRefunds(t *testing.T) {
	store := newFakeRevenueStore(
		RevenuePosting{StripeObjectID: "cs_1", Kind: "refund", ChargeObjectID: "cs_1", AmountMinor: 1700, Currency: "usd"},
		RevenuePosting{StripeObjectID: "cs_1", Kind: "charge", AmountMinor: 1700, Currency: "usd"},
	)
	rt := &stubRuntime{}
	p := newRevenuePoster(rt, store, revenueCfg)

	n, err := p.tick(context.Background())
	if err != nil || n != 2 {
		t.Fatalf("tick = %d, %v; want both booked", n, err)
	}
	if rt.posted[0].Kind != "charge" || rt.posted[1].Kind != "refund" || rt.posted[1].ChargeObjectID != "cs_1" {
		t.Fatalf("posted %+v", rt.posted)
	}
	ev := rt.posted[0]
	if ev.TenantCode != "LINEARBITS" || ev.CompanyCode != "LB-PLATFORM" || ev.CustomerEmail != "buyer@example.com" || ev.ProfileID != memberA || ev.Currency != "usd" {
		t.Fatalf("charge event %+v", ev)
	}
	if store.posted["cs_1/charge"] != "inv-cs_1" {
		t.Fatalf("ledger not marked: %+v", store.posted)
	}
}

func TestRevenuePosterBacksOffAFailedPosting(t *testing.T) {
	store := newFakeRevenueStore(RevenuePosting{StripeObjectID: "cs_2", Kind: "charge", AmountMinor: 500, Currency: "usd"})
	rt := &stubRuntime{postErr: func(erp.PlatformRevenueEvent) error { return errors.New("closed period") }}
	p := newRevenuePoster(rt, store, revenueCfg)
	now := time.Date(2026, 11, 30, 10, 0, 0, 0, time.UTC)
	p.now = func() time.Time { return now }

	if n, err := p.tick(context.Background()); err != nil || n != 0 {
		t.Fatalf("tick = %d, %v", n, err)
	}
	if store.failures["cs_2/charge"] != "closed period" || !store.retryAt["cs_2/charge"].Equal(now.Add(time.Minute)) {
		t.Fatalf("failure not recorded with a minute's backoff: %+v %+v", store.failures, store.retryAt)
	}
	for attempts, want := range map[int]time.Duration{0: time.Minute, 1: 2 * time.Minute, 5: 32 * time.Minute, 30: 6 * time.Hour} {
		if got := revenueRetryDelay(attempts); got != want {
			t.Errorf("revenueRetryDelay(%d) = %v, want %v", attempts, got, want)
		}
	}
}

func TestRevenuePosterStandsDownWithoutTheCompany(t *testing.T) {
	store := newFakeRevenueStore(RevenuePosting{StripeObjectID: "cs_3", Kind: "charge", AmountMinor: 500, Currency: "usd"})
	rt := &stubRuntime{revenueReadyErr: fmt.Errorf("%w: no company LB-PLATFORM", erp.ErrPlatformRevenueUnavailable)}
	p := newRevenuePoster(rt, store, revenueCfg)

	for range 3 {
		if n, err := p.tick(context.Background()); err != nil || n != 0 {
			t.Fatalf("tick = %d, %v; want a quiet no-op", n, err)
		}
	}
	if len(rt.posted) != 0 || store.enqueued != 0 || store.rows["cs_3/charge"].Attempts != 0 {
		t.Fatalf("a missing company must not enqueue, post or spend attempts: posted=%d enqueued=%d", len(rt.posted), store.enqueued)
	}
	if p.ready == nil || *p.ready {
		t.Fatal("readiness not recorded as unavailable")
	}

	if newRevenuePoster(rt, store, RevenuePosterConfig{Enabled: false}) != nil {
		t.Fatal("ERP_PLATFORM_REVENUE_ENABLED=false must build no poster")
	}
	h := NewHandlerWithRepo(nil, nil, stubSessions{}, WithRevenuePoster(revenueCfg))
	started := 0
	h.StartWorkers(context.Background(), func(string, func(context.Context)) { started++ })
	if started != 0 {
		t.Fatalf("without an ERP runtime no worker starts, got %d", started)
	}
}

func TestRevenueFailureTextIsStorableText(t *testing.T) {
	long := strings.Repeat("x", 999) + "é and more" + "\x00"
	got := revenueFailureText(long)
	if len(got) > 1000 || !utf8.ValidString(got) || strings.ContainsRune(got, 0) {
		t.Fatalf("revenueFailureText left %d bytes, valid=%v", len(got), utf8.ValidString(got))
	}
	if got := revenueFailureText("bad \xff byte\x00"); !utf8.ValidString(got) || strings.ContainsRune(got, 0) {
		t.Fatalf("revenueFailureText(%q) is not storable", got)
	}
}

type fakeRefundFeed struct {
	refunds []RevenueRefund
}

func (f fakeRefundFeed) ListSucceededRefundsSince(context.Context, time.Time) ([]RevenueRefund, error) {
	return f.refunds, nil
}

func (f *fakeRevenueStore) EnqueueRefundPostings(_ context.Context, refunds []RevenueRefund) (int64, error) {
	var added int64
	for _, rf := range refunds {
		key := rf.StripeRefundID + "/refund"
		if _, exists := f.rows[key]; exists {
			continue
		}
		f.rows[key] = &RevenuePosting{
			StripeObjectID: rf.StripeRefundID,
			Kind:           "refund",
			ChargeObjectID: rf.StripeChargeID,
			AmountMinor:    rf.AmountCents,
			Currency:       rf.Currency,
			OccurredAt:     rf.OccurredAt,
		}
		added++
	}
	return added, nil
}

func TestRevenuePosterBooksPartialRefundsWithRecordedTimestamp(t *testing.T) {
	recordedAt := time.Date(2026, 12, 10, 15, 30, 0, 0, time.UTC)
	store := newFakeRevenueStore()
	rt := &stubRuntime{}
	cfg := revenueCfg
	cfg.RefundFeed = fakeRefundFeed{refunds: []RevenueRefund{{
		StripeRefundID: "re_partial_1",
		StripeChargeID: "ch_orig_1",
		AmountCents:    450,
		Currency:       "usd",
		OccurredAt:     recordedAt,
		ProfileID:      memberA,
		Email:          "partial@example.com",
		DisplayName:    "Partial Buyer",
	}}}
	p := newRevenuePoster(rt, store, cfg)

	n, err := p.tick(context.Background())
	if err != nil || n != 1 {
		t.Fatalf("tick = %d, %v; want 1 partial refund booked", n, err)
	}
	ev := rt.posted[0]
	if ev.Kind != erp.PlatformRevenueRefund || ev.StripeObjectID != "re_partial_1" || ev.ChargeObjectID != "ch_orig_1" || ev.AmountMinor != 450 {
		t.Fatalf("unexpected partial refund event: %+v", ev)
	}
	if !ev.OccurredAt.Equal(recordedAt) {
		t.Fatalf("OccurredAt = %v, want %v", ev.OccurredAt, recordedAt)
	}
}

func TestDedupeRefundPostingsDropsSyntheticDuplicate(t *testing.T) {
	due := []RevenuePosting{
		{StripeObjectID: "cs_1", Kind: "charge", AmountMinor: 1000, Currency: "usd"},
		{StripeObjectID: "cs_1", Kind: "refund", ChargeObjectID: "cs_1", AmountMinor: 1000, Currency: "usd"},
		{StripeObjectID: "re_1", Kind: "refund", ChargeObjectID: "cs_1", AmountMinor: 600, Currency: "usd"},
		{StripeObjectID: "re_2", Kind: "refund", ChargeObjectID: "cs_1", AmountMinor: 400, Currency: "usd"},
		{StripeObjectID: "cs_2", Kind: "refund", ChargeObjectID: "cs_2", AmountMinor: 500, Currency: "usd"},
	}
	got := dedupeRefundPostings(due)
	if len(got) != 4 {
		t.Fatalf("dedupeRefundPostings len = %d, want 4: %+v", len(got), got)
	}
	for _, row := range got {
		if row.Kind == "refund" && row.StripeObjectID == "cs_1" {
			t.Fatalf("synthetic duplicate cs_1 refund was not dropped: %+v", got)
		}
	}
	hasCS2, hasRE1, hasRE2 := false, false, false
	for _, row := range got {
		switch row.StripeObjectID + "/" + row.Kind {
		case "cs_2/refund":
			hasCS2 = true
		case "re_1/refund":
			hasRE1 = true
		case "re_2/refund":
			hasRE2 = true
		}
	}
	if !hasCS2 || !hasRE1 || !hasRE2 {
		t.Fatalf("expected cs_2, re_1, re_2 retained, got %+v", got)
	}
}

type alreadyPostedRevenueStore struct {
	*fakeRevenueStore
	alreadyPostedKey string
}

func (s *alreadyPostedRevenueStore) MarkRevenuePosted(ctx context.Context, p RevenuePosting, invoiceID, invoiceNumber string) error {
	if p.StripeObjectID+"/"+p.Kind == s.alreadyPostedKey {
		return ErrRevenuePostingNotPending
	}
	return s.fakeRevenueStore.MarkRevenuePosted(ctx, p, invoiceID, invoiceNumber)
}

func TestRevenuePosterSkipsAlreadyPostedRowWithoutAbortingBatch(t *testing.T) {
	base := newFakeRevenueStore(
		RevenuePosting{StripeObjectID: "cs_a", Kind: "charge", AmountMinor: 1000, Currency: "usd"},
		RevenuePosting{StripeObjectID: "cs_b", Kind: "charge", AmountMinor: 2000, Currency: "usd"},
	)
	store := &alreadyPostedRevenueStore{fakeRevenueStore: base, alreadyPostedKey: "cs_a/charge"}
	p := newRevenuePoster(&stubRuntime{}, store, revenueCfg)

	n, err := p.tick(context.Background())
	if err != nil {
		t.Fatalf("tick returned unexpected error: %v", err)
	}
	if n != 1 {
		t.Fatalf("tick posted = %d, want 1 (cs_b only)", n)
	}
	if base.posted["cs_b/charge"] != "inv-cs_b" {
		t.Fatalf("expected cs_b to be marked posted, got %+v", base.posted)
	}
}
