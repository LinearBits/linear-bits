//go:build integration

package database

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestNormalizedPriceAuthorityMigration(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}

	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	if err := Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	t.Run("Regional Access rows stage and activate atomically", func(t *testing.T) {
		tx := beginProPriceTestTx(t, ctx, pool)
		defer tx.Rollback(ctx) //nolint:errcheck

		result, err := tx.Exec(ctx, `
update billing.plan_prices
set price_cents = case interval
      when 'week' then 200
      when 'month' then 600
      when 'year' then 3000
    end,
    currency = 'usd',
    stripe_price_id = case interval
      when 'week' then 'price_test_access_week_v1'
      when 'month' then 'price_test_access_month_v1'
      when 'year' then 'price_test_access_year_v1'
    end,
    trial_days = 0,
    visible = true,
    active = false
where plan_id = 'pro' and price_book = 'access' and interval in ('week', 'month', 'year')`)
		if err != nil {
			t.Fatal(err)
		}
		if result.RowsAffected() != 3 {
			t.Fatalf("staged Access cycle rows = %d, want 3", result.RowsAffected())
		}
		if _, err := tx.Exec(ctx, `set constraints all immediate`); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `set constraints all deferred`); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `
update billing.plan_prices
set active = true
where plan_id = 'pro' and price_book = 'access' and interval in ('week', 'month', 'year')`); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `set constraints all immediate`); err != nil {
			t.Fatal(err)
		}
	})

	t.Run("staged cycles leave projected prices empty", func(t *testing.T) {
		tx := beginProPriceTestTx(t, ctx, pool)
		defer tx.Rollback(ctx) //nolint:errcheck
		stageProPrices(t, ctx, tx)
		if _, err := tx.Exec(ctx, `set constraints all immediate`); err != nil {
			t.Fatal(err)
		}
		assertProjectedProPrices(t, ctx, tx, 0, 0)
	})

	t.Run("activated cycles project the monthly price", func(t *testing.T) {
		tx := beginProPriceTestTx(t, ctx, pool)
		defer tx.Rollback(ctx) //nolint:errcheck
		stageProPrices(t, ctx, tx)
		activateProPrices(t, ctx, tx)
		if _, err := tx.Exec(ctx, `set constraints all immediate`); err != nil {
			t.Fatal(err)
		}
		assertProjectedProPrices(t, ctx, tx, 1700, 1700)
	})

	t.Run("normalized price rotation archives the displaced ID", func(t *testing.T) {
		tx := beginProPriceTestTx(t, ctx, pool)
		defer tx.Rollback(ctx) //nolint:errcheck
		stageProPrices(t, ctx, tx)
		activateProPrices(t, ctx, tx)
		if _, err := tx.Exec(ctx, `set constraints all immediate`); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `set constraints all deferred`); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `
update billing.plan_prices
set stripe_price_id = 'price_test_month_v3'
where plan_id = 'pro' and price_book = 'standard' and interval = 'month'`); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `set constraints all immediate`); err != nil {
			t.Fatal(err)
		}

		if !proPriceAliasExists(t, ctx, tx, "price_test_month_v2", "month") {
			t.Fatal("displaced normalized monthly ID was not archived")
		}
	})

	t.Run("a deleted cycle archives its Stripe ID", func(t *testing.T) {
		tx := beginProPriceTestTx(t, ctx, pool)
		defer tx.Rollback(ctx) //nolint:errcheck
		stageProPrices(t, ctx, tx)
		activateProPrices(t, ctx, tx)
		if _, err := tx.Exec(ctx, `set constraints all immediate`); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `set constraints all deferred`); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `
delete from billing.plan_prices
where plan_id = 'pro' and price_book = 'standard' and interval = 'week'`); err != nil {
			t.Fatal(err)
		}

		if _, err := tx.Exec(ctx, `set constraints all immediate`); err != nil {
			t.Fatal(err)
		}
		if !proPriceAliasExists(t, ctx, tx, "price_test_week_v2", "week") {
			t.Fatal("deleted weekly ID was not archived")
		}
	})

	t.Run("active normalized prices require a Stripe price id", func(t *testing.T) {
		tx := beginProPriceTestTx(t, ctx, pool)
		defer tx.Rollback(ctx) //nolint:errcheck
		if _, err := tx.Exec(ctx, `
insert into billing.plans (id, name, price_cents)
values ('test_unconfigured_plan', 'Unconfigured plan', 0)`); err != nil {
			t.Fatal(err)
		}
		_, err := tx.Exec(ctx, `
insert into billing.plan_prices (plan_id, interval, price_cents, stripe_price_id, active)
values ('test_unconfigured_plan', 'month', 100, null, true)`)
		assertPostgresErrorCode(t, err, "23514")
	})

	t.Run("active offers require a Stripe price id", func(t *testing.T) {
		tx := beginProPriceTestTx(t, ctx, pool)
		defer tx.Rollback(ctx) //nolint:errcheck
		_, err := tx.Exec(ctx, `
insert into billing.offers (id, kind, title, stripe_price_id, active)
values ('test_unconfigured_offer', 'product_one_time', 'Unconfigured offer', null, true)`)
		assertPostgresErrorCode(t, err, "23514")
	})

	t.Run("alias IDs must be stored without surrounding whitespace", func(t *testing.T) {
		tx := beginProPriceTestTx(t, ctx, pool)
		defer tx.Rollback(ctx) //nolint:errcheck
		_, err := tx.Exec(ctx, `
insert into billing.plan_price_aliases (stripe_price_id, plan_id, interval)
values (' price_test_spaced ', 'pro', 'month')`)
		assertPostgresErrorCode(t, err, "23514")
	})

	t.Run("alias IDs cannot collide with an offer", func(t *testing.T) {
		tx := beginProPriceTestTx(t, ctx, pool)
		defer tx.Rollback(ctx) //nolint:errcheck
		if _, err := tx.Exec(ctx, `
insert into billing.offers (id, kind, title, stripe_price_id)
values ('test_price_alias_collision', 'product_one_time', 'Alias collision fixture', 'price_test_collision')`); err != nil {
			t.Fatal(err)
		}
		_, err := tx.Exec(ctx, `
select billing.remember_plan_price_alias_for_book('price_test_collision', 'pro', 'month', 'standard')`)
		assertPostgresErrorCode(t, err, "23514")
	})
}

func beginProPriceTestTx(t *testing.T, ctx context.Context, pool *pgxpool.Pool) pgx.Tx {
	t.Helper()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	return tx
}

func stageProPrices(t *testing.T, ctx context.Context, tx pgx.Tx) {
	t.Helper()
	result, err := tx.Exec(ctx, `
update billing.plan_prices
set price_cents = case interval
      when 'week' then 700
      when 'month' then 1700
      when 'year' then 7900
    end,
    currency = 'usd',
    stripe_price_id = null,
    trial_days = case when interval = 'week' then 0 else 7 end,
    visible = true,
    active = false
where plan_id = 'pro' and price_book = 'standard' and interval in ('week', 'month', 'year')`)
	if err != nil {
		t.Fatal(err)
	}
	if result.RowsAffected() != 3 {
		t.Fatalf("staged Pro cycle rows = %d, want 3", result.RowsAffected())
	}
	if _, err := tx.Exec(ctx, `delete from billing.plan_price_aliases where plan_id = 'pro' and price_book = 'standard'`); err != nil {
		t.Fatal(err)
	}
}

func activateProPrices(t *testing.T, ctx context.Context, tx pgx.Tx) {
	t.Helper()
	result, err := tx.Exec(ctx, `
update billing.plan_prices
set stripe_price_id = case interval
      when 'week' then 'price_test_week_v2'
      when 'month' then 'price_test_month_v2'
      when 'year' then 'price_test_year_v2'
    end,
    active = true
where plan_id = 'pro' and price_book = 'standard' and interval in ('week', 'month', 'year')`)
	if err != nil {
		t.Fatal(err)
	}
	if result.RowsAffected() != 3 {
		t.Fatalf("activated Pro cycle rows = %d, want 3", result.RowsAffected())
	}
}

func assertProjectedProPrices(t *testing.T, ctx context.Context, tx pgx.Tx, wantPlan, wantPublic int) {
	t.Helper()
	var plan, public int
	if err := tx.QueryRow(ctx, `
select p.price_cents, c.price_cents
from billing.plans p
join billing.plan_catalog c on c.id = p.id
where p.id = 'pro'`).Scan(&plan, &public); err != nil {
		t.Fatal(err)
	}
	if plan != wantPlan || public != wantPublic {
		t.Fatalf("projected Pro cents = plan %d, public %d; want %d, %d", plan, public, wantPlan, wantPublic)
	}
}

func assertPostgresErrorCode(t *testing.T, err error, wantCode string) *pgconn.PgError {
	t.Helper()
	if err == nil {
		t.Fatalf("database operation succeeded; want SQLSTATE %s", wantCode)
	}
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != wantCode {
		t.Fatalf("database operation error = %v, want SQLSTATE %s", err, wantCode)
	}
	return pgErr
}

func proPriceAliasExists(t *testing.T, ctx context.Context, tx pgx.Tx, priceID, interval string) bool {
	t.Helper()
	var exists bool
	if err := tx.QueryRow(ctx, `
select exists (
  select 1 from billing.plan_price_aliases
  where stripe_price_id = $1 and plan_id = 'pro' and interval = $2
)`, priceID, interval).Scan(&exists); err != nil {
		t.Fatal(err)
	}
	return exists
}
