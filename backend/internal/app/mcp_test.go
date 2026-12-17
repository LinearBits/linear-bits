package app

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/collab/canvas"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

const testTenant = "395b4dbc-2574-4014-a18c-d82178f1344a"

type mcpSources struct {
	member, email, tenant, query string
	kinds                        []string
	limit                        int
	disabled                     bool
}

func (s *mcpSources) SearchKinds(_ context.Context, member, q string, limit int, kinds []string) ([]search.Hit, error) {
	s.member, s.query, s.limit, s.kinds = member, q, limit, kinds
	return []search.Hit{
		{Kind: "course", Title: "Data structures", URL: "/learn/course/data", Subtitle: "private"},
		{Kind: "room", Title: "Workshop", URL: "/room/private", Subtitle: "private"},
		{Kind: "interview", Title: "Hidden interview"},
		{Kind: "person", Title: "private"},
	}, nil
}
func (s *mcpSources) ListEnrollments(_ context.Context, member string, limit int) ([]learning.EnrollmentDTO, error) {
	s.member, s.limit = member, limit
	return []learning.EnrollmentDTO{{CourseID: "data", Progress: 0.5}}, nil
}
func (s *mcpSources) CourseEvidence(_ context.Context, member, course string) (learning.CourseEvidence, error) {
	s.member = member
	return learning.CourseEvidence{CourseID: course, Items: []learning.CourseEvidenceItem{
		{ItemID: "done", Complete: true}, {ItemID: "read", Kind: "reading"}, {ItemID: "later"},
	}}, nil
}
func (s *mcpSources) List(_ context.Context, member string) ([]credential.Credential, error) {
	s.member = member
	return []credential.Credential{
		{ProfileID: member, Status: credential.StatusRevoked, SubjectID: "private"},
		{ProfileID: "another", Status: credential.StatusIssued, SubjectID: "private"},
		{ProfileID: member, Status: credential.StatusIssued, SubjectID: "earned", SigningKeyID: "private"},
	}, nil
}
func (s *mcpSources) Available(context.Context) bool { return !s.disabled }
func (s *mcpSources) MemberWorkspaces(_ context.Context, member, email string) ([]erp.WorkspaceSummary, error) {
	s.member, s.email = member, email
	return []erp.WorkspaceSummary{{TenantID: testTenant, TenantName: "Engineering", Email: "private", ERPUserID: "private"}}, nil
}
func (s *mcpSources) SearchWorkspaceEntities(_ context.Context, member, email, tenant, q string, limit int) ([]erp.ERPSearchHit, error) {
	s.member, s.email, s.tenant, s.query, s.limit = member, email, tenant, q, limit
	return []erp.ERPSearchHit{
		{TenantID: "another", Title: "private"},
		{TenantID: tenant, Title: "Invoice", URL: "//private", Subtitle: "private"},
	}, nil
}

func TestPlatformMCPAccess(t *testing.T) {
	ctx := context.Background()
	now := time.Now()
	p := &jobcontract.Profile{ID: "caller", Email: "verified@example.test", EmailVerifiedAt: &now}
	fake := &mcpSources{}
	flags := featureflags.StaticGate{featureflags.GlobalSearch: true, featureflags.Learn: true, featureflags.StudyCanvas: true, featureflags.Credentials: true, featureflags.Interview: false}
	host := platformMCP{flags: flags, learning: fake, credentials: fake, erp: fake, search: fake}
	call := func(scope, tool, args, want string) {
		t.Helper()
		s := mcp.Server{Scopes: []string{scope}, Tools: host.tools(ctx, p)}
		rec := httptest.NewRecorder()
		body := `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"` + tool + `","arguments":` + args + `}}`
		s.ServeHTTP(rec, httptest.NewRequest("POST", "/api/mcp", strings.NewReader(body)))
		out := rec.Body.String()
		if !json.Valid(rec.Body.Bytes()) || !strings.Contains(out, want) || strings.Contains(out, "private") || strings.Contains(out, "Hidden interview") || strings.Contains(out, "later") {
			t.Fatalf("%s returned %s", tool, out)
		}
	}
	call("jobs:read", "search_workspace", `{"query":"test"}`, "-32602")
	call(workspaceRead, "search_workspace", `{"query":"aa","kind":"interview"}`, `"isError":true`)
	call(learnRead, "search_learning", `{"query":"aa","kind":"room"}`, `"isError":true`)
	call(erpRead, "search_erp", `{"query":"test"}`, `"isError":true`)
	if fake.member != "" {
		t.Fatal("unauthorized call reached a data source")
	}
	call(workspaceRead, "search_workspace", `{"query":" workshop ","limit":3}`, "Workshop")
	if fake.member != p.ID || fake.limit != 3 || fake.query != "workshop" || slices.Contains(fake.kinds, "interview") || slices.Contains(fake.kinds, "course") {
		t.Fatalf("workspace scope: %+v", fake)
	}
	call(learnRead, "search_learning", `{"query":"data","kind":"course"}`, "Data structures")
	if !slices.Equal(fake.kinds, []string{"course"}) {
		t.Fatal(fake.kinds)
	}
	call(learnRead, "get_learning_progress", `{}`, `"progress":0.5`)
	call(learnRead, "get_course_evidence", `{"courseId":"data","limit":1}`, `"itemId":"read"`)
	call(learnRead, "list_credentials", `{}`, "earned")
	call(erpRead, "list_erp_workspaces", `{}`, "Engineering")
	call(erpRead, "search_erp", `{"tenantId":"`+testTenant+`","query":"inv"}`, "Invoice")
	if fake.tenant != testTenant || fake.email != p.Email || fake.member != p.ID || fake.limit != 10 {
		t.Fatal("ERP request was not member-scoped")
	}
	p.EmailVerifiedAt = nil
	call(erpRead, "list_erp_workspaces", `{}`, "-32602")
	p.EmailVerifiedAt = &now
	fake.disabled = true
	call(erpRead, "list_erp_workspaces", `{}`, "-32602")
	flags[featureflags.Credentials] = false
	flags[featureflags.GlobalSearch] = false
	call(learnRead, "list_credentials", `{}`, "-32602")
	call(workspaceRead, "search_workspace", `{"query":"test"}`, "-32602")
}

type mcpExtendedFake struct {
	createdPlanTitle string
	bookmarked       []string
	canvasDoc        json.RawMessage
	canvasUpdated    time.Time
}

func (f *mcpExtendedFake) SkillMastery(context.Context, string, int) ([]learning.SkillMasteryStat, error) {
	return []learning.SkillMasteryStat{{SkillID: "graphs", MasteryPct: 80, EvidenceCount: 4}}, nil
}
func (f *mcpExtendedFake) ApplyBookmarkDelta(_ context.Context, _ string, add, _ []string) ([]string, error) {
	f.bookmarked = append(f.bookmarked, add...)
	return f.bookmarked, nil
}
func (f *mcpExtendedFake) ContentCatalog(context.Context) ([]content.ContentCourse, error) {
	return []content.ContentCourse{{ID: "dsa", Title: "DSA", Topics: []content.ContentTopic{{ID: "t1", Title: "Trees", Items: []content.ContentItem{{ID: "p1", Title: "Invert Tree", Published: true}}}}}}, nil
}
func (f *mcpExtendedFake) PublicContentItemByID(context.Context, string) (*content.ContentItem, error) {
	return &content.ContentItem{ID: "l1", Title: "Intro", Kind: "lesson", Published: true}, nil
}
func (f *mcpExtendedFake) ContentProblemByIDWithSecrets(context.Context, string, bool) (*content.ContentProblem, error) {
	return &content.ContentProblem{ID: "p1", Title: "Two Sum", Difficulty: "easy"}, nil
}
func (f *mcpExtendedFake) ListPrepPlans(context.Context, string) ([]prep.PrepPlanSummary, error) {
	return []prep.PrepPlanSummary{{ID: "plan-1", Title: "Weekly"}}, nil
}
func (f *mcpExtendedFake) GetPrepPlan(context.Context, string, string) (*prep.PrepPlan, error) {
	return &prep.PrepPlan{ID: "plan-1", Title: "Weekly"}, nil
}
func (f *mcpExtendedFake) CreatePrepPlan(_ context.Context, _, title, _ string, _ *string, _ json.RawMessage, itemIDs []string) (*prep.PrepPlan, error) {
	f.createdPlanTitle = title
	return &prep.PrepPlan{ID: "plan-2", Title: title}, nil
}
func (f *mcpExtendedFake) ListCanvases(context.Context, string, *canvas.CanvasCursor) ([]map[string]any, error) {
	return []map[string]any{{"id": "c1", "title": "System Design"}}, nil
}
func (f *mcpExtendedFake) GetCanvas(_ context.Context, id string) (*canvas.Canvas, error) {
	owner := "caller"
	return &canvas.Canvas{ID: id, OwnerProfileID: &owner, Title: "System Design", Doc: f.canvasDoc, UpdatedAt: f.canvasUpdated}, nil
}
func (f *mcpExtendedFake) CreateCanvas(_ context.Context, _, title string, doc json.RawMessage, _ *string) (string, time.Time, error) {
	f.canvasDoc = doc
	return "c2", time.Now(), nil
}
func (f *mcpExtendedFake) UpdateCanvas(_ context.Context, _, _ string, doc json.RawMessage, _, _ *string, _ *time.Time) (time.Time, bool, error) {
	f.canvasDoc = doc
	return time.Now(), true, nil
}
func (f *mcpExtendedFake) ListBookings(context.Context, string) ([]calendly.Booking, error) {
	return []calendly.Booking{}, nil
}
func (f *mcpExtendedFake) ListForProfile(context.Context, string, int) ([]feedback.Item, error) {
	return []feedback.Item{}, nil
}

func TestPlatformMCPExtendedCatalogResourcesAndPrompts(t *testing.T) {
	ctx := context.Background()
	p := &identitykit.Profile{ID: "caller", Email: "verified@example.test"}
	base := &mcpSources{}
	ext := &mcpExtendedFake{canvasDoc: json.RawMessage(`{"notes":[]}`), canvasUpdated: time.Now()}
	flags := featureflags.StaticGate{
		featureflags.Learn: true, featureflags.Plans: true, featureflags.StudyCanvas: true,
		featureflags.Interview: true, featureflags.Feedback: true, featureflags.GlobalSearch: true,
	}
	host := platformMCP{
		flags: flags, search: base, learning: base, learningExtra: ext,
		content: ext, prep: ext, canvas: ext, calendly: ext, feedback: ext, credentials: base,
	}
	cat := host.catalog(ctx, p)
	s := mcp.Server{
		Scopes:            []string{learnRead, learnWrite, workspaceRead, workspaceWrite},
		Tools:             cat.Tools,
		Resources:         cat.Resources,
		ResourceTemplates: cat.ResourceTemplates,
		Prompts:           cat.Prompts,
	}
	exec := func(method, params, want string) {
		t.Helper()
		rec := httptest.NewRecorder()
		body := `{"jsonrpc":"2.0","id":1,"method":"` + method + `","params":` + params + `}`
		s.ServeHTTP(rec, httptest.NewRequest("POST", "/api/mcp", strings.NewReader(body)))
		if !strings.Contains(rec.Body.String(), want) {
			t.Fatalf("%s returned %s, want %s", method, rec.Body.String(), want)
		}
	}
	exec("tools/call", `{"name":"get_course_overview","arguments":{"courseId":"dsa"}}`, `"Invert Tree"`)
	exec("tools/call", `{"name":"get_problem","arguments":{"problemId":"p1"}}`, `"Two Sum"`)
	exec("tools/call", `{"name":"get_skill_mastery","arguments":{}}`, `"graphs"`)
	exec("tools/call", `{"name":"create_study_plan","arguments":{"title":"Graph Sprint","itemIds":["p1"]}}`, `"Graph Sprint"`)
	exec("tools/call", `{"name":"save_problem_bookmark","arguments":{"itemId":"p1","bookmarked":true}}`, `"count":1`)
	exec("tools/call", `{"name":"append_canvas_note","arguments":{"canvasId":"c1","note":"Check LRU"}}`, `"noteCount":1`)
	exec("resources/read", `{"uri":"linearbits://learn/course/dsa"}`, `Invert Tree`)
	exec("prompts/get", `{"name":"debug_problem","arguments":{"problemId":"p1","symptom":"TLE"}}`, `TLE`)
	exec("completion/complete", `{"ref":{"type":"ref/prompt","name":"continue_learning"},"argument":{"name":"courseId","value":"d"}}`, `"dsa"`)
}
