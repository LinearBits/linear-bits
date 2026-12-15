package admin_test

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
)

// A bulk delete keeps each row's before-image, as a single delete does, so a
// mistaken selection can be rebuilt from the audit trail.
func TestResourceBulkDeleteAuditsBeforeImages(t *testing.T) {
	const actorID = "52000000-0000-4000-8000-000000000204"
	c := newCatalogWriteHarness(t, actorID)
	ctx := context.Background()
	ids := []string{"p3-bulk-audit-a", "p3-bulk-audit-b"}
	cleanup := func() {
		_, _ = c.pool.Exec(ctx, `delete from public.achievements where id = any($1)`, ids)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := c.pool.Exec(ctx, `
insert into public.achievements (id, title, description, points)
values ($1, 'Alpha', 'first', 11), ($2, 'Beta', 'second', 22)`, ids[0], ids[1]); err != nil {
		t.Fatal(err)
	}

	rec := c.do(t, http.MethodPost, "/api/admin/resources/achievements/bulk",
		`{"op":"delete","ids":["p3-bulk-audit-a","p3-bulk-audit-b"]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("bulk delete status=%d body=%s", rec.Code, rec.Body.String())
	}
	var raw []byte
	if err := c.pool.QueryRow(ctx, `
select before_json from kernel.audit_logs
where actor_profile_id = $1 and resource = 'achievements' and action = 'delete'
order by seq_id desc limit 1`, actorID).Scan(&raw); err != nil {
		t.Fatal(err)
	}
	var before struct {
		IDs  []string `json:"ids"`
		Rows []struct {
			ID     string `json:"id"`
			Title  string `json:"title"`
			Points int    `json:"points"`
		} `json:"rows"`
	}
	if err := json.Unmarshal(raw, &before); err != nil {
		t.Fatal(err)
	}
	if len(before.IDs) != 2 || len(before.Rows) != 2 ||
		before.Rows[0].Title != "Alpha" || before.Rows[1].Points != 22 {
		t.Fatalf("audit before=%s, want both ids and both full rows", raw)
	}
}

// Achievements, tags, courses and others expose their key as an editable field.
// A rename was read back by the old key from the path: 200 with a null body
// and an audit row with no after-image.
func TestResourceUpdateRenamingTheKeyReturnsTheRenamedRow(t *testing.T) {
	const actorID = "52000000-0000-4000-8000-000000000205"
	c := newCatalogWriteHarness(t, actorID)
	ctx := context.Background()
	ids := []string{"p3-rename-before", "p3-rename-after"}
	cleanup := func() {
		_, _ = c.pool.Exec(ctx, `delete from public.achievements where id = any($1)`, ids)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := c.pool.Exec(ctx, `
insert into public.achievements (id, title, description, points)
values ($1, 'Rename me', 'before', 5)`, ids[0]); err != nil {
		t.Fatal(err)
	}

	rec := c.do(t, http.MethodPatch, "/api/admin/resources/achievements/"+ids[0], `{"id":"`+ids[1]+`"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("rename status=%d body=%s", rec.Code, rec.Body.String())
	}
	var row struct {
		ID    string `json:"id"`
		Title string `json:"title"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &row); err != nil || row.ID != ids[1] || row.Title != "Rename me" {
		t.Fatalf("rename body=%s, want the renamed row", rec.Body.String())
	}
	var after []byte
	if err := c.pool.QueryRow(ctx, `
select after_json from kernel.audit_logs
where actor_profile_id = $1 and resource = 'achievements' and action = 'update'
order by seq_id desc limit 1`, actorID).Scan(&after); err != nil {
		t.Fatal(err)
	}
	if len(after) == 0 || string(after) == "null" {
		t.Fatal("audit after-image is empty for a key rename")
	}
}
