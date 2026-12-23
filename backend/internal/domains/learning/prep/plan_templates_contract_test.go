//go:build integration

package prep_test

import (
	"context"
	"os"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// planTemplateIDs mirrors the 8 templates seeded by migration 076_plan_templates.sql
// (transcribed from web/src/shell/learn/plans/data/planTemplates.ts).
var planTemplateIDs = []string{
	"big-tech-interview",
	"hard-interview",
	"graphs-deep-dive",
	"dynamic-programming-bootcamp",
	"backtracking-patterns",
	"binary-search-mastery",
	"two-pointers-sliding-window",
	"trees-heaps-essentials",
}

func planTemplatesTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		url = os.Getenv("TEST_DATABASE_URL")
	}
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	if err := database.SeedContent(ctx, pool); err != nil {
		t.Fatal(err)
	}
	return pool
}

func TestPlanTemplateSeedsExistAndArePublished(t *testing.T) {
	pool := planTemplatesTestPool(t)
	ctx := context.Background()

	rows, err := pool.Query(ctx,
		`select id from public.plan_templates where published_at is not null order by sort_order asc, id asc`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	seeded := map[string]bool{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			t.Fatal(err)
		}
		seeded[id] = true
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	for _, id := range planTemplateIDs {
		if !seeded[id] {
			t.Errorf("template %q is missing or unpublished", id)
		}
	}
	if len(seeded) < len(planTemplateIDs) {
		t.Fatalf("published templates=%d want at least %d", len(seeded), len(planTemplateIDs))
	}

	var emptyTemplates int
	if err := pool.QueryRow(ctx, `
select count(*)::int
from public.plan_templates t
where t.published_at is not null
  and not exists (select 1 from public.plan_template_items ti where ti.template_id = t.id)`,
	).Scan(&emptyTemplates); err != nil {
		t.Fatal(err)
	}
	if emptyTemplates != 0 {
		t.Fatalf("published templates without items: %d", emptyTemplates)
	}
}

func TestPlanTemplateItemsResolveToPublishedItems(t *testing.T) {
	pool := planTemplatesTestPool(t)
	ctx := context.Background()

	// Same publish gate as ContentItems: a live, published item, and for
	// problem-kind items a non-archived joined problems row.
	rows, err := pool.Query(ctx, `
select ti.template_id, ti.item_id
from public.plan_template_items ti
left join public.items i
  on i.id = ti.item_id and i.archived_at is null and i.published_at is not null
left join public.problems p on p.id = i.problem_id
where i.id is null
   or (
     i.kind = 'problem'
     and (i.problem_id is null or p.id is null or p.archived_at is not null)
   )
order by ti.template_id, ti.position`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	for rows.Next() {
		var templateID, itemID string
		if err := rows.Scan(&templateID, &itemID); err != nil {
			t.Fatal(err)
		}
		t.Errorf("template %q item %q does not resolve to a published item", templateID, itemID)
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
}

func TestCompanyInterviewPracticeTemplatesArePublished(t *testing.T) {
	pool := planTemplatesTestPool(t)
	ctx := context.Background()
	for _, companyID := range []string{
		"google", "meta", "amazon", "microsoft", "apple", "adobe", "bloomberg",
		"uber", "airbnb", "linkedin", "salesforce", "oracle", "nvidia",
	} {
		var count, distinctCount int
		var title, tagline string
		err := pool.QueryRow(ctx, `
select t.title, t.tagline, count(ti.item_id)::int, count(distinct ti.item_id)::int
from public.plan_templates t
join public.plan_template_items ti on ti.template_id = t.id
where t.id = $1 and t.published_at is not null and t.archived_at is null
group by t.id`, "company-"+companyID).Scan(&title, &tagline, &count, &distinctCount)
		if err != nil {
			t.Fatalf("company %q template: %v", companyID, err)
		}
		if count != 12 || distinctCount != 12 {
			t.Errorf("company %q items=%d distinct=%d, want 12 each", companyID, count, distinctCount)
		}
		if !strings.Contains(title, "Interview Practice") || !strings.Contains(tagline, "reported") {
			t.Errorf("company %q must describe reported interview practice: %q %q", companyID, title, tagline)
		}
	}
}

func TestRestoredPlanTemplateMembershipsUsePublishedCoreItems(t *testing.T) {
	pool := planTemplatesTestPool(t)
	ctx := context.Background()

	for _, tc := range []struct {
		templateID string
		position   int
		itemID     string
	}{
		{"big-tech-interview", 7, "merge-intervals-core"},
		{"big-tech-interview", 8, "validate-parentheses-core"},
		{"big-tech-interview", 26, "lru-cache-core"},
		{"binary-search-mastery", 9, "sorted-matrix-search-core"},
		{"two-pointers-sliding-window", 1, "three-sum-core"},
	} {
		var itemID string
		if err := pool.QueryRow(ctx, `
select item_id
from public.plan_template_items
where template_id = $1 and position = $2`, tc.templateID, tc.position).Scan(&itemID); err != nil {
			t.Fatalf("template %q position %d: %v", tc.templateID, tc.position, err)
		}
		if itemID != tc.itemID {
			t.Fatalf("template %q position %d item = %q, want %q", tc.templateID, tc.position, itemID, tc.itemID)
		}
	}
}

// TestPlanTemplateStatsIgnoresOrphanedItemMinutes pins the finding-4 fix: an
// item id that resolves to nothing contributes zero estimated minutes, not a
// phantom 15-minute default. Reads through the server's own wiring.
func TestPlanTemplateStatsIgnoresOrphanedItemMinutes(t *testing.T) {
	pool := planTemplatesTestPool(t)
	ctx := context.Background()

	const tpl = "contract-orphan-minutes"
	if _, err := pool.Exec(ctx,
		`insert into public.plan_templates (id, title, published_at) values ($1, 'Orphan minutes contract', now())
		 on conflict (id) do nothing`, tpl); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		// on delete cascade removes the template's items too.
		_, _ = pool.Exec(context.Background(), `delete from public.plan_templates where id = $1`, tpl)
	})
	if _, err := pool.Exec(ctx,
		`insert into public.plan_template_items (template_id, item_id, position)
		 values ($1, 'contract-nonexistent-item', 0) on conflict do nothing`, tpl); err != nil {
		t.Fatal(err)
	}

	templates, err := app.NewPrepRepository(database.NewDB(pool)).ListPlanTemplates(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var found bool
	for _, template := range templates {
		if template.ID != tpl {
			continue
		}
		found = true
		s := template.Stats
		if s.ItemCount != 1 || s.ResolvedCount != 0 {
			t.Fatalf("orphan template stats: itemCount=%d resolvedCount=%d, want 1/0", s.ItemCount, s.ResolvedCount)
		}
		if s.EstimatedMinutes != 0 {
			t.Fatalf("orphaned item contributed phantom minutes: estimatedMinutes=%d, want 0", s.EstimatedMinutes)
		}
	}
	if !found {
		t.Fatalf("template %q not returned by ListPlanTemplates", tpl)
	}
}
