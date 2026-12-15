package app

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Integration test for interview prep plans — skipped unless DATABASE_URL is set.
func TestArcadePrepPlanFlow(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	t.Setenv("RUN_CONTENT_SEED", "true")

	ctx := context.Background()
	svc, err := Open(ctx, config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled arcade service")
	}
	defer svc.Close()

	mux := http.NewServeMux()
	svc.Register(mux)
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	guest := newGuestClient(t, ts.URL)
	if r := doJSON(t, ts.URL, http.MethodPost, "/api/prep-plans", guest, `{"title":"blocked"}`); r.status != http.StatusUnauthorized {
		t.Fatalf("guest create status: %d (want 401)", r.status)
	}
	if r := doJSONList(t, ts.URL, http.MethodGet, "/api/prep-plans", guest, ""); r.status != http.StatusUnauthorized {
		t.Fatalf("guest list status: %d (want 401)", r.status)
	}

	email := fmt.Sprintf("prep-%d@example.com", time.Now().UnixNano())
	client, profileID := newSignedInClient(t, ts.URL, email, "Prep Tester")
	// Saved plans are Pro; Free keeps its plans in the browser.
	if r := doJSONList(t, ts.URL, http.MethodGet, "/api/prep-plans", client, ""); r.status != http.StatusPaymentRequired {
		t.Fatalf("free list status: %d (want 402)", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodPost, "/api/prep-plans", client,
		`{"origin":"template","sourceTemplateId":"graphs-deep-dive"}`); r.status != http.StatusPaymentRequired {
		t.Fatalf("free create status: %d (want 402)", r.status)
	}
	setProfilePro(t, svc, profileID)

	// Manual / blank creates are rejected — only published templates may be started.
	if r := doJSON(t, ts.URL, http.MethodPost, "/api/prep-plans", client, `{"title":"Comcast interview"}`); r.status != http.StatusBadRequest {
		t.Fatalf("manual create status: %d (want 400)", r.status)
	}

	// A saved plan includes every problem in the published template.
	templateCreate := doJSON(t, ts.URL, http.MethodPost, "/api/prep-plans", client,
		`{"origin":"template","sourceTemplateId":"graphs-deep-dive"}`)
	if templateCreate.status != http.StatusOK {
		t.Fatalf("template create status: %d (want 200) body=%v", templateCreate.status, templateCreate.body)
	}
	templateItems, ok := templateCreate.body["items"].([]any)
	if !ok || len(templateItems) == 0 {
		t.Fatalf("template create: missing items: %v", templateCreate.body)
	}
	lockedCount := 0
	for _, raw := range templateItems {
		item, ok := raw.(map[string]any)
		if !ok {
			t.Fatalf("template create: item shape = %v", raw)
		}
		if locked, _ := item["locked"].(bool); locked {
			lockedCount++
		}
	}
	if lockedCount != 0 {
		t.Fatalf("published template has %d locked items among %d: %v", lockedCount,
			len(templateItems), templateItems)
	}

	companyCreate := doJSON(t, ts.URL, http.MethodPost, "/api/prep-plans", client,
		`{"origin":"template","sourceTemplateId":"company-google","title":"forged","itemIds":["forged"]}`)
	if companyCreate.status != http.StatusOK {
		t.Fatalf("company create: status=%d body=%v", companyCreate.status, companyCreate.body)
	}
	if companyCreate.body["title"] != "Google Interview Practice" || companyCreate.body["sourceTemplateId"] != "company-google" {
		t.Fatalf("company create: lost template identity: %v", companyCreate.body)
	}
	companyItems, ok := companyCreate.body["items"].([]any)
	if !ok || len(companyItems) != 12 {
		t.Fatalf("company create: want 12 published problems: %v", companyCreate.body["items"])
	}
	companyID, _ := companyCreate.body["id"].(string)
	companyFirstID := companyItems[0].(map[string]any)["itemId"].(string)
	companyUpdate := doJSON(t, ts.URL, http.MethodPut, "/api/prep-plans/"+companyID, client,
		fmt.Sprintf(`{"completedItems":[%q]}`, companyFirstID))
	if companyUpdate.status != http.StatusOK {
		t.Fatalf("company completion: status=%d body=%v", companyUpdate.status, companyUpdate.body)
	}
	companyGet := doJSON(t, ts.URL, http.MethodGet, "/api/prep-plans/"+companyID, client, "")
	if companyGet.status != http.StatusOK {
		t.Fatalf("company reload: status=%d body=%v", companyGet.status, companyGet.body)
	}
	companySavedItems := companyGet.body["items"].([]any)
	if len(companySavedItems) != 12 || companySavedItems[0].(map[string]any)["completed"] != true {
		t.Fatalf("company reload: completion or membership lost: %v", companySavedItems)
	}
	if result := doJSON(t, ts.URL, http.MethodDelete, "/api/prep-plans/"+companyID, client, ""); result.status != http.StatusOK {
		t.Fatalf("company delete: status=%d body=%v", result.status, result.body)
	}

	// Accounts can save a narrowed subset of the canonical Free Practice plan.
	create := doJSON(t, ts.URL, http.MethodPost, "/api/prep-plans", client,
		`{"origin":"template","sourceTemplateId":"free-practice","title":"forged","itemIds":["two-sum-sorted","binary-search"]}`)
	if create.status != http.StatusOK {
		t.Fatalf("create status: %d body=%v", create.status, create.body)
	}
	id, _ := create.body["id"].(string)
	if id == "" {
		t.Fatal("create: missing id")
	}
	if create.body["title"] != "Free Practice Plan" {
		t.Fatalf("create: title = %v (want template title)", create.body["title"])
	}
	items, ok := create.body["items"].([]any)
	if !ok || len(items) == 0 {
		t.Fatalf("create: expected template items, got %v", create.body["items"])
	}
	first, _ := items[0].(map[string]any)
	firstID, _ := first["itemId"].(string)
	if firstID == "" {
		t.Fatalf("create: missing first item id: %v", first)
	}

	// Content mutations are forbidden; completion-only updates are allowed.
	if r := doJSON(t, ts.URL, http.MethodPut, "/api/prep-plans/"+id, client,
		`{"title":"hijack","notes":"nope","itemIds":["two-sum"]}`); r.status != http.StatusForbidden {
		t.Fatalf("content update status: %d (want 403)", r.status)
	}
	upd := doJSON(t, ts.URL, http.MethodPut, "/api/prep-plans/"+id, client,
		fmt.Sprintf(`{"completedItems":[%q]}`, firstID))
	if upd.status != http.StatusOK {
		t.Fatalf("completion update status: %d", upd.status)
	}

	// Get — verify template membership preserved and completed flag applied.
	get := doJSON(t, ts.URL, http.MethodGet, "/api/prep-plans/"+id, client, "")
	if get.status != http.StatusOK {
		t.Fatalf("get status: %d", get.status)
	}
	gotItems, ok := get.body["items"].([]any)
	if !ok || len(gotItems) != len(items) {
		t.Fatalf("get: expected %d items, got %v", len(items), get.body["items"])
	}
	completedCount := 0
	for _, raw := range gotItems {
		it, _ := raw.(map[string]any)
		if it["completed"] == true {
			completedCount++
			if it["itemId"] != firstID {
				t.Fatalf("get: unexpected completed item %v", it["itemId"])
			}
		}
	}
	if completedCount != 1 {
		t.Fatalf("get: completedCount=%d want 1", completedCount)
	}

	// List — summary carries counts, not the items array.
	list := doJSONList(t, ts.URL, http.MethodGet, "/api/prep-plans", client, "")
	if list.status != http.StatusOK {
		t.Fatalf("list status: %d", list.status)
	}
	found := false
	for _, row := range list.body {
		if row["id"] == id {
			found = true
			if row["itemCount"] != float64(len(items)) {
				t.Fatalf("list: itemCount = %v (want %d)", row["itemCount"], len(items))
			}
			if row["completedCount"] != float64(1) {
				t.Fatalf("list: completedCount = %v (want 1)", row["completedCount"])
			}
			itemIDs, ok := row["itemIds"].([]any)
			if !ok || len(itemIDs) != len(items) {
				t.Fatalf("list: itemIds=%v want %d ordered ids", row["itemIds"], len(items))
			}
			for index, raw := range items {
				item := raw.(map[string]any)
				if itemIDs[index] != item["itemId"] {
					t.Fatalf("list: itemIds[%d]=%v want %v", index, itemIDs[index], item["itemId"])
				}
			}
			if _, has := row["items"]; has {
				t.Fatal("list: items should not be present in summary")
			}
		}
	}
	if !found {
		t.Fatal("list: created plan not returned")
	}

	// Owner guard — a different signed-in user cannot read, update, or delete.
	otherEmail := fmt.Sprintf("prep-other-%d@example.com", time.Now().UnixNano())
	other, otherID := newSignedInClient(t, ts.URL, otherEmail, "Other Prep")
	setProfilePro(t, svc, otherID)
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/prep-plans/"+id, other, ""); r.status != http.StatusNotFound {
		t.Fatalf("get by other: %d (want 404)", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodPut, "/api/prep-plans/"+id, other, `{"completedItems":[]}`); r.status != http.StatusNotFound {
		t.Fatalf("update by other: %d (want 404)", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodDelete, "/api/prep-plans/"+id, other, ""); r.status != http.StatusNotFound {
		t.Fatalf("delete by other: %d (want 404)", r.status)
	}

	// Unauthenticated — 401.
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/prep-plans", nil, ""); r.status != http.StatusUnauthorized {
		t.Fatalf("list without session: %d (want 401)", r.status)
	}

	// Missing plan — 404.
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/prep-plans/00000000-0000-0000-0000-000000000000", client, ""); r.status != http.StatusNotFound {
		t.Fatalf("get missing: %d (want 404)", r.status)
	}

	// Delete, then confirm it is gone.
	del := doJSON(t, ts.URL, http.MethodDelete, "/api/prep-plans/"+id, client, "")
	if del.status != http.StatusOK || del.body["ok"] != true {
		t.Fatalf("delete: status %d body %v", del.status, del.body)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/prep-plans/"+id, client, ""); r.status != http.StatusNotFound {
		t.Fatalf("get after delete: %d (want 404)", r.status)
	}
}
