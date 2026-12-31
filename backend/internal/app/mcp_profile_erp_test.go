package app

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

type fakeProfileSettings struct {
	raw     json.RawMessage
	profile *identitykit.Profile
}

func (f fakeProfileSettings) GetProfileSettings(context.Context, string) (json.RawMessage, error) {
	return f.raw, nil
}

func (f fakeProfileSettings) ProfileByID(context.Context, string) (*identitykit.Profile, error) {
	return f.profile, nil
}

type fakeEntitlements struct {
	resolved *entitlementkit.Resolved
	lastOpts *entitlementkit.ResolveOptions
}

func (f *fakeEntitlements) Resolve(_ context.Context, opts entitlementkit.ResolveOptions) (*entitlementkit.Resolved, error) {
	cp := opts
	f.lastOpts = &cp
	return f.resolved, nil
}

type fakeERPEntities struct {
	mcpSources
	created *erp.ERPEntityWriteParams
	updated *erp.ERPEntityWriteParams
	listed  *erp.ERPEntityListParams
}

func (f *fakeERPEntities) SupportsEntityAccess(context.Context) bool { return !f.disabled }
func (f *fakeERPEntities) ListWorkspaceEntities(_ context.Context, _, _, tenantID, _ string) ([]erp.ERPEntityDescriptor, error) {
	return []erp.ERPEntityDescriptor{{Entity: "Customer", Module: "customers", CanRead: true, CanCreate: true, CanEdit: true}}, nil
}
func (f *fakeERPEntities) DescribeWorkspaceEntity(_ context.Context, _, _, _, _, entity string) (*erp.ERPEntitySchema, error) {
	return &erp.ERPEntitySchema{ERPEntityDescriptor: erp.ERPEntityDescriptor{Entity: entity, CanRead: true, CanCreate: true, CanEdit: true}, WritableFields: []string{"full_name", "email"}}, nil
}
func (f *fakeERPEntities) ListWorkspaceRecords(_ context.Context, _, _ string, params erp.ERPEntityListParams) (*erp.ERPEntityListResult, error) {
	cp := params
	f.listed = &cp
	return &erp.ERPEntityListResult{Entity: params.Entity, TenantID: params.TenantID, CompanyID: params.CompanyID, Records: []map[string]any{{"id": "c-1", "full_name": "Acme"}}, Total: 1, Limit: params.Limit}, nil
}
func (f *fakeERPEntities) GetWorkspaceRecord(_ context.Context, _, _, tenantID, companyID, entity, id string) (*erp.ERPEntityRecordResult, error) {
	return &erp.ERPEntityRecordResult{Entity: entity, TenantID: tenantID, CompanyID: companyID, Record: map[string]any{"id": id, "full_name": "Acme"}}, nil
}
func (f *fakeERPEntities) CreateWorkspaceRecord(_ context.Context, _, _ string, params erp.ERPEntityWriteParams) (*erp.ERPEntityRecordResult, error) {
	cp := params
	f.created = &cp
	return &erp.ERPEntityRecordResult{Entity: params.Entity, TenantID: params.TenantID, CompanyID: params.CompanyID, Record: map[string]any{"id": "c-new", "full_name": params.Data["full_name"]}}, nil
}
func (f *fakeERPEntities) UpdateWorkspaceRecord(_ context.Context, _, _ string, params erp.ERPEntityWriteParams) (*erp.ERPEntityRecordResult, error) {
	cp := params
	f.updated = &cp
	return &erp.ERPEntityRecordResult{Entity: params.Entity, TenantID: params.TenantID, CompanyID: params.CompanyID, Record: map[string]any{"id": params.ID, "status": params.Data["status"]}}, nil
}

func TestPlatformMCPProfileAndERPEntities(t *testing.T) {
	ctx := context.Background()
	now := time.Now().UTC()
	p := &jobcontract.Profile{
		ID:                 "profile-1",
		DisplayName:        "Ada Lovelace",
		Username:           "ada",
		Email:              "ada@example.test",
		EmailVerifiedAt:    &now,
		PlanID:             "pro",
		SubscriptionStatus: "active",
		AccountStatus:      "active",
	}
	erpFake := &fakeERPEntities{}
	host := platformMCP{
		flags: featureflags.StaticGate{},
		profileSettings: fakeProfileSettings{
			raw: json.RawMessage(`{"bio":"Systems engineer","timezone":"UTC","apiKey":"must-not-leak","secretToken":"nope"}`),
			profile: &identitykit.Profile{
				ID: "profile-1", DisplayName: "Ada Lovelace", Username: "ada", Email: "ada@example.test",
				EmailVerifiedAt: &now, PlanID: "pro", SubscriptionStatus: "active", AccountStatus: "active",
				XP: 420, Level: 4,
			},
		},
		entitlements: &fakeEntitlements{resolved: &entitlementkit.Resolved{EffectivePlan: "pro", Flags: map[string]bool{"ai_apply": true, "disabled_flag": false}, Limits: map[string]int{"job_applies": 200}}},
		erp:          erpFake,
	}
	call := func(scopes []string, tool, args string) string {
		t.Helper()
		s := mcp.Server{Scopes: scopes, Tools: host.tools(ctx, p)}
		rec := httptest.NewRecorder()
		body := `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"` + tool + `","arguments":` + args + `}}`
		s.ServeHTTP(rec, httptest.NewRequest("POST", "/api/mcp", strings.NewReader(body)))
		return rec.Body.String()
	}

	// profile:read returns safe profile + entitlements + safe preferences only
	profOut := call([]string{profileRead}, "get_my_profile", `{}`)
	for _, want := range []string{"Ada Lovelace", "ada@example.test", `"emailVerified":true`, `"effectivePlan":"pro"`, `"ai_apply"`, "Systems engineer", `"xp":420`, `"level":4`} {
		if !strings.Contains(profOut, want) {
			t.Fatalf("get_my_profile missing %q in %s", want, profOut)
		}
	}
	for _, forbidden := range []string{"must-not-leak", "secretToken", "disabled_flag"} {
		if strings.Contains(profOut, forbidden) {
			t.Fatalf("get_my_profile leaked %q in %s", forbidden, profOut)
		}
	}
	// Wrong scope cannot call get_my_profile
	if out := call([]string{learnRead}, "get_my_profile", `{}`); !strings.Contains(out, "-32602") {
		t.Fatalf("expected learn:read to be denied get_my_profile: %s", out)
	}

	// erp:read allows discovery/list/get, blocks writes
	if out := call([]string{erpRead}, "list_erp_entities", `{"tenantId":"`+testTenant+`"}`); !strings.Contains(out, "Customer") {
		t.Fatalf("list_erp_entities failed: %s", out)
	}
	if out := call([]string{erpRead}, "describe_erp_entity", `{"tenantId":"`+testTenant+`","entity":"Customer"}`); !strings.Contains(out, "full_name") {
		t.Fatalf("describe_erp_entity failed: %s", out)
	}
	if out := call([]string{erpRead}, "list_erp_records", `{"tenantId":"`+testTenant+`","entity":"Customer","filters":{"status":"active"},"limit":10}`); !strings.Contains(out, "Acme") {
		t.Fatalf("list_erp_records failed: %s", out)
	}
	if erpFake.listed == nil || erpFake.listed.Filters["status"] != "active" {
		t.Fatalf("expected filters forwarded: %+v", erpFake.listed)
	}
	if out := call([]string{erpRead}, "get_erp_record", `{"tenantId":"`+testTenant+`","entity":"Customer","id":"c-1"}`); !strings.Contains(out, "Acme") {
		t.Fatalf("get_erp_record failed: %s", out)
	}
	if out := call([]string{erpRead}, "create_erp_record", `{"tenantId":"`+testTenant+`","entity":"Customer","data":{"full_name":"Bob"}}`); !strings.Contains(out, `"isError":true`) || erpFake.created != nil {
		t.Fatalf("erp:read must block create_erp_record: %s", out)
	}

	// erp:write enables create/update
	if out := call([]string{erpRead, erpWrite}, "create_erp_record", `{"tenantId":"`+testTenant+`","entity":"Customer","data":{"full_name":"Bob"}}`); !strings.Contains(out, "c-new") || erpFake.created == nil {
		t.Fatalf("create_erp_record failed: %s", out)
	}
	if out := call([]string{erpRead, erpWrite}, "update_erp_record", `{"tenantId":"`+testTenant+`","entity":"Customer","id":"c-new","data":{"status":"active"}}`); !strings.Contains(out, "active") || erpFake.updated == nil {
		t.Fatalf("update_erp_record failed: %s", out)
	}
	// Unverified email blocks ERP entity tools
	p.EmailVerifiedAt = nil
	if out := call([]string{erpRead, erpWrite}, "list_erp_entities", `{"tenantId":"`+testTenant+`"}`); !strings.Contains(out, "-32602") {
		t.Fatalf("unverified email must not expose ERP entity tools: %s", out)
	}
}

func TestPlatformMCPProfileUsesFreshProfileAndEmailVerification(t *testing.T) {
	ctx := context.Background()
	verifiedAt := time.Now().UTC()
	stale := &jobcontract.Profile{
		ID:                 "profile-fresh",
		DisplayName:        "Ada",
		Email:              "ada@example.test",
		EmailVerifiedAt:    &verifiedAt,
		PlanID:             "pro",
		SubscriptionStatus: "active",
		AccountStatus:      "active",
	}
	ent := &fakeEntitlements{resolved: &entitlementkit.Resolved{EffectivePlan: "free"}}
	host := platformMCP{
		flags: featureflags.StaticGate{},
		profileSettings: fakeProfileSettings{
			profile: &identitykit.Profile{
				ID:                 "profile-fresh",
				DisplayName:        "Ada",
				Email:              "ada@example.test",
				EmailVerifiedAt:    nil,
				PlanID:             "free",
				SubscriptionStatus: "canceled",
				AccountStatus:      "active",
				IsAdmin:            false,
			},
		},
		entitlements: ent,
	}
	s := mcp.Server{Scopes: []string{profileRead}, Tools: host.tools(ctx, stale)}
	rec := httptest.NewRecorder()
	s.ServeHTTP(rec, httptest.NewRequest("POST", "/api/mcp", strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_my_profile","arguments":{}}}`)))
	if ent.lastOpts == nil || ent.lastOpts.PlanID != "free" || ent.lastOpts.SubscriptionStatus != "canceled" {
		t.Fatalf("entitlements.Resolve received stale opts: %+v", ent.lastOpts)
	}
	if !strings.Contains(rec.Body.String(), `"emailVerified":false`) {
		t.Fatalf("stale EmailVerifiedAt leaked onto fresh profile: %s", rec.Body.String())
	}
}
