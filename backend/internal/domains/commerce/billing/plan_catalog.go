package billing

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/safe"
)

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

// LoadCatalog seeds billing.plan_catalog from the built-in default when empty.
// Runtime pricing reads go through the entitlement engine registry. db must be non-nil.
func LoadCatalog(ctx context.Context, db *database.DB) error {
	var count int
	if err := db.Pool().QueryRow(ctx, `select count(*) from billing.plan_catalog`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	for _, p := range defaultCatalog() {
		if _, err := db.Pool().Exec(ctx, `
insert into billing.plan_catalog (id, name, price_cents, description, features, sort_order)
values ($1, $2, $3, $4, $5, $6) on conflict (id) do nothing`,
			p.ID, p.Name, p.PriceCents, p.Description, p.Features, planSortOrder(p.ID)); err != nil {
			slog.WarnContext(ctx, "billing: seed plan catalog row failed", "plan", p.ID, "error", err)
		}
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

// StartCatalogRefresh ensures billing.plan_catalog is seeded, retrying in the
// background until the table is populated or ctx is canceled.
func StartCatalogRefresh(ctx context.Context, db *database.DB) {
	StartCatalogRefreshWG(ctx, db, nil)
}

// StartCatalogRefreshWG is StartCatalogRefresh tracked on wg so shutdown waits
// for the goroutine to exit before closing db.
func StartCatalogRefreshWG(ctx context.Context, db *database.DB, wg *sync.WaitGroup) {
	if err := LoadCatalog(ctx, db); err == nil {
		return
	} else {
		slog.WarnContext(ctx, "billing: seed plan catalog failed", "error", err)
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
					slog.WarnContext(ctx, "billing: seed plan catalog failed", "error", err)
					continue
				}
				return
			}
		}
	}
	if wg != nil {
		safe.GoWG(ctx, wg, "billing.plan_catalog.refresh", run)
		return
	}
	safe.Go(ctx, "billing.plan_catalog.refresh", run)
}
