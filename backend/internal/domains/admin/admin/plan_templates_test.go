//go:build integration

package admin

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type planTemplateAdminAuth struct {
	role    string
	id      string
	modules map[string]string
}

func (a planTemplateAdminAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	id := a.id
	if id == "" {
		id = "00000000-0000-0000-0000-000000000001"
	}
	return &identitykit.Profile{ID: id, IsAdmin: true, AdminRole: a.role, AdminModules: a.modules}, 0, ""
}

func (planTemplateAdminAuth) StartImpersonation(context.Context, string) error { return nil }

func TestValidatePlanTemplateInput(t *testing.T) {
	t.Parallel()
	minutes := 90
	valid := planTemplateInput{
		ID: "graph-interview", Title: "Graph Interview", Icon: "Network",
		Accent: stringPointer("#22d3ee"), TargetMinutes: &minutes,
		ItemIDs: []string{"number-of-islands", "course-schedule"},
	}
	if err := validatePlanTemplateInput(&valid, true); err != nil {
		t.Fatalf("valid input rejected: %v", err)
	}
	if valid.ID != "graph-interview" || valid.Title != "Graph Interview" {
		t.Fatalf("input was not normalized: %#v", valid)
	}

	tests := []struct {
		name string
		in   planTemplateInput
		want string
	}{
		{"bad slug", planTemplateInput{ID: "Graph Interview", Title: "Graph"}, "lowercase slug"},
		{"blank title", planTemplateInput{ID: "graph", Title: "  "}, "title is required"},
		{"bad accent", planTemplateInput{ID: "graph", Title: "Graph", Accent: stringPointer("red")}, "hex color"},
		{"duplicate item", planTemplateInput{ID: "graph", Title: "Graph", ItemIDs: []string{"one", "one"}}, "duplicate"},
		{"empty item", planTemplateInput{ID: "graph", Title: "Graph", ItemIDs: []string{""}}, "cannot be empty"},
		{"missing revision", planTemplateInput{Title: "Graph"}, "expectedVersion"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			creating := tc.name != "missing revision"
			if err := validatePlanTemplateInput(&tc.in, creating); err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("error = %v, want text %q", err, tc.want)
			}
		})
	}
}

func stringPointer(value string) *string { return &value }

func TestValidatePublishablePlanTemplate(t *testing.T) {
	t.Parallel()
	live := &adminPlanTemplate{Stats: adminPlanTemplateStats{ItemCount: 2, ResolvedCount: 2}}
	if err := validatePublishablePlanTemplate(live); err != nil {
		t.Fatalf("live template rejected: %v", err)
	}

	for _, tc := range []struct {
		name string
		tpl  *adminPlanTemplate
		want string
	}{
		{"empty", &adminPlanTemplate{}, "at least one"},
		{"unresolved", &adminPlanTemplate{Stats: adminPlanTemplateStats{ItemCount: 2, ResolvedCount: 1}, UnresolvedItemIDs: []string{"missing-id"}}, "missing-id"},
		{"archived", &adminPlanTemplate{ArchivedAt: timePointer(), Stats: adminPlanTemplateStats{ItemCount: 1, ResolvedCount: 1}}, "restore"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if err := validatePublishablePlanTemplate(tc.tpl); err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("error = %v, want text %q", err, tc.want)
			}
		})
	}
}

func timePointer() *time.Time {
	value := time.Now()
	return &value
}

func TestPlanTemplateResourcesAreDomainManaged(t *testing.T) {
	t.Parallel()
	for _, name := range []string{"plan_templates", "plan_template_items"} {
		def := adminResourceByName[name]
		if def.MutationMode != mutationDomainOnly || def.allowsGenericMutation() {
			t.Fatalf("%s mutation mode = %q; generic writes must be locked", name, def.MutationMode)
		}
		if def.ManagedBy != "Content Studio > Plan templates" {
			t.Fatalf("%s managedBy = %q", name, def.ManagedBy)
		}
	}
}

func TestPlanTemplateRoutesRequireModuleAccessBeforeDatabase(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, planTemplateAdminAuth{role: "support"}).Register(mux)
	recorder := httptest.NewRecorder()
	mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/admin/plan-templates", nil))
	if recorder.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403; body = %s", recorder.Code, recorder.Body.String())
	}
}

func TestPlanTemplateRoutesReportUnavailableWithoutDatabase(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(closedTestDB(), nil, nil, nil, planTemplateAdminAuth{role: "owner"}).Register(mux)
	recorder := httptest.NewRecorder()
	mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/admin/plan-templates", nil))
	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body = %s", recorder.Code, recorder.Body.String())
	}
}

func TestPlanTemplateContentViewGrantAllowsReadsButNotWrites(t *testing.T) {
	t.Parallel()
	viewer := planTemplateAdminAuth{
		role:    identitykit.RoleAdmin,
		modules: map[string]string{identitykit.ModuleContent: identitykit.GrantView},
	}
	mux := http.NewServeMux()
	NewHandler(closedTestDB(), nil, nil, nil, viewer).Register(mux)
	for _, path := range []string{"/api/admin/plan-templates", "/api/admin/plan-templates/example"} {
		recorder := httptest.NewRecorder()
		mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, path, nil))
		if recorder.Code != http.StatusInternalServerError {
			t.Fatalf("viewer GET %s status=%d, want 500 after permission check", path, recorder.Code)
		}
	}
	create := httptest.NewRecorder()
	mux.ServeHTTP(create, httptest.NewRequest(http.MethodPost, "/api/admin/plan-templates", nil))
	if create.Code != http.StatusForbidden {
		t.Fatalf("viewer create status=%d, want 403", create.Code)
	}
}

func TestPlanTemplateAuditStateCarriesOrderedItemsAndRevision(t *testing.T) {
	t.Parallel()
	tpl := &adminPlanTemplate{
		ID: "graphs", Title: "Graphs", Status: "draft", Version: 7,
		Items:             []adminPlanTemplateItem{{ItemID: "bfs"}, {ItemID: "dfs"}},
		UnresolvedItemIDs: []string{"dfs"},
	}
	var state struct {
		Version           int      `json:"version"`
		ItemIDs           []string `json:"itemIds"`
		UnresolvedItemIDs []string `json:"unresolvedItemIds"`
	}
	if err := json.Unmarshal(planTemplateAuditState(tpl), &state); err != nil {
		t.Fatal(err)
	}
	if state.Version != 7 || strings.Join(state.ItemIDs, ",") != "bfs,dfs" || strings.Join(state.UnresolvedItemIDs, ",") != "dfs" {
		t.Fatalf("audit state = %#v", state)
	}
}

func TestPlanTemplateLifecycleSummaryUsesPastTense(t *testing.T) {
	t.Parallel()
	for operation, want := range map[string]string{
		"publish": "Published study-plan template graphs",
		"archive": "Archived study-plan template graphs",
		"restore": "Restored study-plan template graphs",
	} {
		if got := planTemplateLifecycleSummary(operation, "graphs"); got != want {
			t.Errorf("summary(%q) = %q, want %q", operation, got, want)
		}
	}
}

func TestPlanTemplateAggregateLifecycleIntegration(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	suffix := fmt.Sprintf("%d", time.Now().UnixNano())
	templateID := "admin-contract-" + suffix
	courseID := "admin-contract-course-" + suffix
	topicID := "admin-contract-topic-" + suffix
	itemID := "admin-contract-item-" + suffix
	problemID := "admin-contract-problem-" + suffix
	var adminID string
	if err := pool.QueryRow(ctx, `
insert into identity.users (display_name, is_anonymous)
values ('Plan template contract admin', false) returning id::text`).Scan(&adminID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1::uuid, 'admin')`, adminID); err != nil {
		t.Fatal(err)
	}
	defer pool.Exec(context.Background(), `delete from identity.user_roles where user_id = $1::uuid`, adminID) //nolint:errcheck
	defer pool.Exec(context.Background(), `delete from identity.users where id = $1::uuid`, adminID)           //nolint:errcheck
	defer pool.Exec(context.Background(), `delete from learn.plan_templates where id = $1`, templateID)        //nolint:errcheck
	defer pool.Exec(context.Background(), `delete from learn.courses where id = $1`, courseID)                 //nolint:errcheck
	defer pool.Exec(context.Background(), `delete from learn.problems where id = $1`, problemID)               //nolint:errcheck
	if _, err := pool.Exec(ctx, `insert into learn.courses (id, title) values ($1, 'Admin contract course')`, courseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into learn.topics (id, course_id, title) values ($1, $2, 'Admin contract topic')`, topicID, courseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into learn.problems (id, title, difficulty) values ($1, 'Admin contract problem', 'Easy')`, problemID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.items
  (id, course_id, topic_id, problem_id, kind, title, difficulty, estimated_minutes, published_at)
values ($1, $2, $3, $4, 'problem', 'Admin contract item', 'Easy', 20, now())`,
		itemID, courseID, topicID, problemID); err != nil {
		t.Fatal(err)
	}

	mux := http.NewServeMux()
	NewHandler(database.NewDB(pool), nil, nil, nil, planTemplateAdminAuth{role: "owner", id: adminID}, TestOwnership(database.NewDB(pool))).Register(mux)
	request := func(method, path string, body any) *httptest.ResponseRecorder {
		t.Helper()
		var payload []byte
		if body != nil {
			payload, err = json.Marshal(body)
			if err != nil {
				t.Fatal(err)
			}
		}
		recorder := httptest.NewRecorder()
		mux.ServeHTTP(recorder, httptest.NewRequest(method, path, bytes.NewReader(payload)))
		return recorder
	}

	created := request(http.MethodPost, "/api/admin/plan-templates", map[string]any{
		"id": templateID, "title": "Admin contract", "tagline": "", "icon": "BookMarked",
		"accent": nil, "targetMinutes": 20, "sortOrder": 9000, "itemIds": []string{itemID},
	})
	if created.Code != http.StatusCreated {
		t.Fatalf("create status = %d; body = %s", created.Code, created.Body.String())
	}
	var createdBody adminPlanTemplate
	if err := json.Unmarshal(created.Body.Bytes(), &createdBody); err != nil {
		t.Fatal(err)
	}
	if createdBody.Status != "draft" || createdBody.Version != 1 || createdBody.Stats.ResolvedCount != 1 {
		t.Fatalf("created = %#v", createdBody)
	}

	stale := request(http.MethodPut, "/api/admin/plan-templates/"+templateID, map[string]any{
		"title": "Stale", "tagline": "", "icon": "BookMarked", "sortOrder": 9000,
		"itemIds": []string{itemID}, "expectedVersion": 99,
	})
	if stale.Code != http.StatusConflict {
		t.Fatalf("stale status = %d; body = %s", stale.Code, stale.Body.String())
	}

	if _, err := pool.Exec(ctx, `update learn.problems set archived_at = now() where id = $1`, problemID); err != nil {
		t.Fatal(err)
	}
	unresolvedPublish := request(http.MethodPost, "/api/admin/plan-templates/"+templateID+"/publish", map[string]any{"expectedVersion": 1})
	if unresolvedPublish.Code != http.StatusConflict {
		t.Fatalf("unresolved publish status = %d; body = %s", unresolvedPublish.Code, unresolvedPublish.Body.String())
	}
	if _, err := pool.Exec(ctx, `update learn.problems set archived_at = null where id = $1`, problemID); err != nil {
		t.Fatal(err)
	}
	published := request(http.MethodPost, "/api/admin/plan-templates/"+templateID+"/publish", map[string]any{"expectedVersion": 1})
	if published.Code != http.StatusOK {
		t.Fatalf("publish status = %d; body = %s", published.Code, published.Body.String())
	}

	invalidLiveEdit := request(http.MethodPut, "/api/admin/plan-templates/"+templateID, map[string]any{
		"title": "Admin contract", "tagline": "", "icon": "BookMarked", "sortOrder": 9000,
		"itemIds": []string{}, "expectedVersion": 2,
	})
	if invalidLiveEdit.Code != http.StatusConflict {
		t.Fatalf("invalid live edit status = %d; body = %s", invalidLiveEdit.Code, invalidLiveEdit.Body.String())
	}

	archived := request(http.MethodPost, "/api/admin/plan-templates/"+templateID+"/archive", map[string]any{"expectedVersion": 2})
	if archived.Code != http.StatusOK {
		t.Fatalf("archive status = %d; body = %s", archived.Code, archived.Body.String())
	}
	deleted := request(http.MethodDelete, "/api/admin/plan-templates/"+templateID, map[string]any{"expectedVersion": 3})
	if deleted.Code != http.StatusNoContent {
		t.Fatalf("delete status = %d; body = %s", deleted.Code, deleted.Body.String())
	}

	var auditCount int
	if err := pool.QueryRow(ctx, `
select count(*)::int from platform.audit_logs
where actor_profile_id = $1::uuid and resource = 'plan_templates' and record_id = $2`,
		adminID, templateID).Scan(&auditCount); err != nil {
		t.Fatal(err)
	}
	if auditCount != 4 {
		t.Fatalf("audit rows = %d, want create+publish+archive+delete", auditCount)
	}
}
