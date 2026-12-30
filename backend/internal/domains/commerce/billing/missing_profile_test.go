//go:build integration

package billing

import (
	"context"
	"errors"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

type snapshotErrStore struct {
	*scopedStore
	err error
}

func (s *snapshotErrStore) UpdateSubscriptionWithPriceBook(context.Context, string, string, string, string, *time.Time, string, string) error {
	return s.err
}

func activeSubscriptionForMissingProfile() *stripe.Subscription {
	return &stripe.Subscription{
		ID: "sub_1", Status: stripe.SubscriptionStatusActive,
		Metadata: map[string]string{"plan_id": PlanPro},
		Items: &stripe.SubscriptionItemList{Data: []*stripe.SubscriptionItem{{
			Price: &stripe.Price{ID: "price_unresolved"}, CurrentPeriodEnd: time.Now().Add(30 * 24 * time.Hour).Unix(),
		}}},
	}
}

// A snapshot for a profile that no longer exists cannot succeed on any retry,
// so it is acknowledged; any other store failure still asks Stripe to retry.
func TestSubscriptionForMissingProfileIsAcknowledged(t *testing.T) {
	for _, tc := range []struct {
		name    string
		err     error
		wantErr bool
	}{
		{"missing profile", fmt.Errorf("%w: profile-1", ErrBillingProfileNotFound), false},
		{"store failure", errors.New("connection reset"), true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &snapshotErrStore{scopedStore: &scopedStore{state: &BillingState{ProfileID: "profile-1"}}, err: tc.err}
			h := NewHandler(store, nil, config.Config{})
			err := h.applySubscriptionForProfile(scopedRequest(), "profile-1", activeSubscriptionForMissingProfile(), time.Time{})
			if (err != nil) != tc.wantErr {
				t.Fatalf("err=%v wantErr=%v", err, tc.wantErr)
			}
		})
	}
}

func TestUpdateSubscriptionWithPriceBookMissingProfilePostgres(t *testing.T) {
	repo, _, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	end := time.Now().Add(30 * 24 * time.Hour)
	if err := repo.UpdateSubscriptionWithPriceBook(ctx, profileID, PlanPro, "active", "sub_present", &end, PriceBookStandard, IntervalMonth); err != nil {
		t.Fatalf("existing profile: %v", err)
	}
	const missing = "00000000-0000-4000-8000-00000000dead"
	err := repo.UpdateSubscriptionWithPriceBook(ctx, missing, PlanPro, "active", "sub_missing", &end, PriceBookStandard, IntervalMonth)
	if !errors.Is(err, ErrBillingProfileNotFound) {
		t.Fatalf("missing profile err=%v, want ErrBillingProfileNotFound", err)
	}
	_, err = repo.WithSubscriptionEvent(ctx, missing, "sub_missing", time.Now(), func(Store) error {
		t.Fatal("callback ran for a missing profile")
		return nil
	})
	if !errors.Is(err, ErrBillingProfileNotFound) {
		t.Fatalf("serializer missing profile err=%v, want ErrBillingProfileNotFound", err)
	}
}

func TestReconcileLockEndsSessionEvenWhenWorkIsCanceledPostgres(t *testing.T) {
	repo, _, _ := billingIntegrationRepository(t)
	ctx := context.Background()
	const subscriptionReconcileLockSQL = "hashtextextended('billing:subscription-reconciler', 0)"

	// Probe from an unpooled session: the pool could hand back the holding
	// session itself, where the re-entrant lock would succeed regardless.
	probe, err := pgx.Connect(ctx, os.Getenv("TEST_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	defer probe.Close(ctx)
	var got bool
	workCtx, cancel := context.WithCancel(ctx)
	defer cancel()
	ran, err := repo.WithSubscriptionReconcileLock(workCtx, func(context.Context) error {
		if err := probe.QueryRow(ctx, `select pg_try_advisory_lock(`+subscriptionReconcileLockSQL+`)`).Scan(&got); err != nil {
			return err
		}
		if got {
			t.Fatal("independent session entered during reconciliation")
		}
		cancel()
		return workCtx.Err()
	})
	if !ran || !errors.Is(err, context.Canceled) {
		t.Fatalf("canceled callback: ran=%v error=%v", ran, err)
	}
	// Postgres lets go of the lock shortly after the holding session is closed.
	for deadline := time.Now().Add(5 * time.Second); !got && time.Now().Before(deadline); time.Sleep(10 * time.Millisecond) {
		if err := probe.QueryRow(ctx, `select pg_try_advisory_lock(`+subscriptionReconcileLockSQL+`)`).Scan(&got); err != nil {
			t.Fatal(err)
		}
	}
	if !got {
		t.Fatal("reconcile lock still held after cancellation")
	}
	if _, err := probe.Exec(ctx, `select pg_advisory_unlock(`+subscriptionReconcileLockSQL+`)`); err != nil {
		t.Fatal(err)
	}

	ran, err = repo.WithSubscriptionReconcileLock(ctx, func(context.Context) error { return nil })
	if err != nil || !ran {
		t.Fatalf("lock not reusable after recovery: ran=%v err=%v", ran, err)
	}
}
