package billing

import (
	"context"
	"log/slog"
	"sync"
	"sync/atomic"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// catalogCache holds the DB-backed plan list once loaded, so entitlement checks
// (pure functions called app-wide) never touch the DB per request.
var catalogCache atomic.Pointer[[]Plan]

// Catalog returns the effective plan list — the DB-backed catalog when loaded,
// otherwise the built-in default.
func Catalog() []Plan {
	plans, _ := CatalogWithStatus()
	return plans
}

// CatalogWithStatus reports whether prices came from the database-backed
// public catalog. Built-in prices keep entitlement helpers alive during an
// outage, but are not verified enough to advertise or start checkout.
func CatalogWithStatus() ([]Plan, bool) {
	if c := catalogCache.Load(); c != nil {
		return *c, true
	}
	return defaultCatalog(), false
}

func planSortOrder(id string) int {
	switch id {
	case PlanFree:
		return 0
	case PlanStarter:
		return 1
	case PlanPro:
		return 2
	default:
		return 99
	}
}

// LoadCatalog seeds plan_catalog from the built-in default when empty, then
// loads it into the in-process cache. Admin edits to plan_catalog take effect on
// the next load (see StartCatalogRefresh).
func LoadCatalog(ctx context.Context, db *database.DB) error {
	if db == nil {
		return nil
	}
	var count int
	if err := db.Pool().QueryRow(ctx, `select count(*) from public.plan_catalog`).Scan(&count); err != nil {
		return err
	}
	if count == 0 {
		for _, p := range defaultCatalog() {
			if _, err := db.Pool().Exec(ctx, `
insert into public.plan_catalog (id, name, price_cents, description, features, sort_order)
values ($1, $2, $3, $4, $5, $6) on conflict (id) do nothing`,
				p.ID, p.Name, p.PriceCents, p.Description, p.Features, planSortOrder(p.ID)); err != nil {
				slog.Warn("billing: seed plan catalog row failed", "plan", p.ID, "error", err)
			}
		}
	}
	rows, err := db.Pool().Query(ctx, `
select id, name, price_cents, coalesce(description, ''), features
from public.plan_catalog order by sort_order, price_cents`)
	if err != nil {
		return err
	}
	defer rows.Close()
	plans := make([]Plan, 0, 3)
	for rows.Next() {
		var p Plan
		if err := rows.Scan(&p.ID, &p.Name, &p.PriceCents, &p.Description, &p.Features); err != nil {
			return err
		}
		p.Features = learnCatalogFeatures(p.Features)
		p.Interval = "month"
		p.Highlight = p.ID == PlanPro
		plans = append(plans, p)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	if len(plans) > 0 {
		catalogCache.Store(&plans)
	}
	return nil
}

func learnCatalogFeatures(features []string) []string {
	out := make([]string, 0, len(features))
	for _, feature := range features {
		switch feature {
		case "jobtrace", "auto_apply":
			continue
		default:
			out = append(out, feature)
		}
	}
	return out
}

// StartCatalogRefresh loads the catalog immediately, then reloads it every few
// minutes so admin edits to plan_catalog apply without a redeploy.
func StartCatalogRefresh(ctx context.Context, db *database.DB) {
	StartCatalogRefreshWG(ctx, db, nil)
}

// StartCatalogRefreshWG is StartCatalogRefresh tracked on wg so shutdown waits
// for the refresh goroutine to exit before closing db.
func StartCatalogRefreshWG(ctx context.Context, db *database.DB, wg *sync.WaitGroup) {
	if err := LoadCatalog(ctx, db); err != nil {
		slog.Warn("billing: load plan catalog failed", "error", err)
	}
	run := func(ctx context.Context) {
		t := time.NewTicker(2 * time.Minute)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				if err := LoadCatalog(ctx, db); err != nil {
					slog.Warn("billing: refresh plan catalog failed", "error", err)
				}
			}
		}
	}
	if wg != nil {
		safe.GoWG(ctx, wg, "billing.plan_catalog.refresh", run)
		return
	}
	safe.Go(ctx, "billing.plan_catalog.refresh", run)
}
