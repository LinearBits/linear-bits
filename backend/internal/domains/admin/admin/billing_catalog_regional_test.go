package admin

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
)

type planPriceLockTx struct {
	pgx.Tx
	calls      int
	query      string
	args       []any
	bookActive bool
	queryCalls int
}

func (tx *planPriceLockTx) Exec(_ context.Context, query string, args ...any) (pgconn.CommandTag, error) {
	tx.calls++
	tx.query = query
	tx.args = args
	return pgconn.NewCommandTag("SELECT 1"), nil
}

func (tx *planPriceLockTx) QueryRow(_ context.Context, _ string, _ ...any) pgx.Row {
	tx.queryCalls++
	return planPriceBoolRow{value: tx.bookActive}
}

type planPriceBoolRow struct{ value bool }

func (row planPriceBoolRow) Scan(dest ...any) error {
	*(dest[0].(*bool)) = row.value
	return nil
}

func TestProPriceBooksShareOneTransactionLock(t *testing.T) {
	for _, priceBook := range []string{billing.PriceBookStandard, billing.PriceBookAccess} {
		t.Run(priceBook, func(t *testing.T) {
			tx := &planPriceLockTx{}
			if err := lockProPlanPriceMutation(context.Background(), tx, billing.PlanPro); err != nil {
				t.Fatal(err)
			}
			if tx.calls != 1 || !strings.Contains(tx.query, "pg_advisory_xact_lock") ||
				len(tx.args) != 1 || tx.args[0] != proPlanPriceMutationLockKey {
				t.Fatalf("lock calls=%d query=%q args=%v", tx.calls, tx.query, tx.args)
			}
		})
	}

	tx := &planPriceLockTx{}
	if err := lockProPlanPriceMutation(context.Background(), tx, billing.PlanStarter); err != nil {
		t.Fatal(err)
	}
	if tx.calls != 0 {
		t.Fatalf("non-Pro mutation acquired the Pro price-book lock %d times", tx.calls)
	}
}

type fakeAccessBookBillingPort struct {
	H1BillingPort
	active bool
	checks int
}

func (f *fakeAccessBookBillingPort) HasActiveAccessBook(_ context.Context, _ pgx.Tx) (bool, error) {
	f.checks++
	return f.active, nil
}

func TestActiveAccessBookRejectsDeactivationAndDelete(t *testing.T) {
	for _, tc := range []struct {
		name     string
		mutation accessBookMutation
	}{
		{"upsert inactive", accessBookDeactivate},
		{"delete", accessBookDelete},
	} {
		t.Run(tc.name, func(t *testing.T) {
			port := &fakeAccessBookBillingPort{active: true}
			h := &Handler{h1: H1Ports{Billing: port}}
			err := h.guardActiveAccessBook(context.Background(), nil, billing.PriceBookAccess, tc.mutation)
			if !errors.Is(err, errActiveAccessBookMutation) || !strings.Contains(err.Error(), "REGIONAL_ACCESS_PRICING_ENABLED=false") {
				t.Fatalf("guard error=%v", err)
			}
			if port.checks != 1 {
				t.Fatalf("active-book checks=%d want 1", port.checks)
			}
		})
	}
}

func TestInactiveAccessBookAllowsPrelaunchStagingAndDelete(t *testing.T) {
	for _, mutation := range []accessBookMutation{accessBookDeactivate, accessBookDelete} {
		port := &fakeAccessBookBillingPort{active: false}
		h := &Handler{h1: H1Ports{Billing: port}}
		if err := h.guardActiveAccessBook(context.Background(), nil, billing.PriceBookAccess, mutation); err != nil {
			t.Fatal(err)
		}
	}
	port := &fakeAccessBookBillingPort{active: true}
	h := &Handler{h1: H1Ports{Billing: port}}
	if err := h.guardActiveAccessBook(context.Background(), nil, billing.PriceBookAccess, accessBookPreserve); err != nil {
		t.Fatal(err)
	}
	if port.checks != 0 {
		t.Fatalf("preserving mutation queried active state %d times", port.checks)
	}
}
