package profile

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestExportProfileDataIncludesOwnedPrepPlanItems(t *testing.T) {
	ctx, pool := integrationPool(t)
	t.Setenv("JOBS_SERVICE_TOKEN", "")
	t.Setenv("JOBS_API_BASE_URL", "")

	const owner = "30000000-0000-4000-8000-000000000461"
	const otherOwner = "30000000-0000-4000-8000-000000000462"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from learn.prep_plans where owner_profile_id in ($1, $2)`, owner, otherOwner)
		_, err := pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, owner, otherOwner)
		if err != nil {
			t.Error(err)
		}
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1, 'prep-export-owner@example.test', 'Plan Owner', false),
       ($2, 'prep-export-other@example.test', 'Other Plan Owner', false)`, owner, otherOwner); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
with plans as (
  insert into learn.prep_plans
    (owner_profile_id, title, notes, origin, source_template_id, archived_at, created_at)
  values ($1, 'Archived plan', 'My plan notes', 'template', 'export-template', now(), now()),
         ($1, 'Empty plan', '', 'template', null, null, now() - interval '1 day'),
         ($2, 'Another account plan', '', 'template', null, null, now())
  returning id, title
)
insert into learn.prep_plan_items (plan_id, item_id, position, completed)
select p.id, i.item_id, i.position, i.completed
from plans p join (values
  ('Archived plan', 'second-item', 7, false),
  ('Archived plan', 'first-item', 2, true),
  ('Another account plan', 'another-account-item', 2, true)
) i(plan_title, item_id, position, completed) on i.plan_title = p.title`, owner, otherOwner); err != nil {
		t.Fatal(err)
	}

	data, err := newOwnedRepository(t, pool).ExportProfileData(ctx, owner)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(data["prep_plans"])
	if err != nil {
		t.Fatal(err)
	}
	type planItem struct {
		ItemID    string `json:"item_id"`
		Position  int    `json:"position"`
		Completed bool   `json:"completed"`
	}
	var plans []struct {
		Title            string     `json:"title"`
		Notes            string     `json:"notes"`
		Origin           string     `json:"origin"`
		ArchivedAt       string     `json:"archived_at"`
		SourceTemplateID string     `json:"source_template_id"`
		CreatedAt        string     `json:"created_at"`
		UpdatedAt        string     `json:"updated_at"`
		Items            []planItem `json:"items"`
	}
	if err := json.Unmarshal(raw, &plans); err != nil {
		t.Fatal(err)
	}
	if len(plans) != 2 || plans[0].Title != "Archived plan" || plans[1].Title != "Empty plan" {
		t.Fatalf("prep_plans must contain each owned plan once, got %s", raw)
	}
	archived := plans[0]
	if archived.Notes != "My plan notes" || archived.Origin != "template" || archived.ArchivedAt == "" ||
		archived.SourceTemplateID != "export-template" || archived.CreatedAt == "" || archived.UpdatedAt == "" {
		t.Fatalf("archived plan metadata missing from %s", raw)
	}
	wantItems := []planItem{{ItemID: "first-item", Position: 2, Completed: true}, {ItemID: "second-item", Position: 7}}
	if !slices.Equal(archived.Items, wantItems) {
		t.Fatalf("prep plan items = %#v, want %#v", archived.Items, wantItems)
	}
	if empty := plans[1].Items; empty == nil || len(empty) != 0 {
		t.Fatalf("empty plan should export an empty array, got %#v", empty)
	}
}
