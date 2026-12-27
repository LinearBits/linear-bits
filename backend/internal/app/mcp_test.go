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
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	hostmcp "github.com/LinearBits/linear-bits/internal/domains/enterprise/mcp"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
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
		{Kind: "course", Title: "Data structures", URL: "/learn/map/data", Subtitle: "private"},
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
	canvasUpdateErr  error
	problemArchived  bool
}

func (f *mcpExtendedFake) SkillMastery(context.Context, string, int) ([]learning.SkillMasteryStat, error) {
	return []learning.SkillMasteryStat{{SkillID: "graphs", MasteryPct: 80, EvidenceCount: 4}}, nil
}
func (f *mcpExtendedFake) ApplyBookmarkDelta(_ context.Context, _ string, add, _ []string) ([]string, error) {
	f.bookmarked = append(f.bookmarked, add...)
	return f.bookmarked, nil
}
func (f *mcpExtendedFake) ContentCatalog(context.Context) ([]content.ContentCourse, error) {
	return []content.ContentCourse{{
		ID:    "dsa",
		Title: "DSA",
		Topics: []content.ContentTopic{
			{ID: "t1", Title: "Trees", Items: []content.ContentItem{{ID: "p1", Title: "Invert Tree", Published: true}}},
			{ID: "t-arch", Title: "Legacy Topic", Archived: true, Items: []content.ContentItem{{ID: "p-arch", Title: "Hidden Item", Published: true}}},
		},
	}}, nil
}
func (f *mcpExtendedFake) PublicContentItemByID(_ context.Context, id string) (*content.ContentItem, error) {
	if id == "binary-search-checkpoint" {
		return &content.ContentItem{
			ID: id, Title: "Binary Search Checkpoint", Kind: "quiz", Published: true,
			LessonBody: json.RawMessage(`{"questions":[{"id":"q1","prompt":"Check binary search understanding.","correctChoiceId":"a","choices":[{"id":"a","text":"A","correct":true},{"id":"b","text":"B","correct":false}]}]}`),
		}, nil
	}
	if id == "missing-linked-problem" {
		problemID := "missing-problem"
		return &content.ContentItem{ID: id, Title: "Unavailable Problem", Kind: "problem", ProblemID: &problemID, Published: true}, nil
	}
	return &content.ContentItem{ID: "l1", Title: "Intro", Kind: "lesson", Published: true}, nil
}
func (f *mcpExtendedFake) ContentProblemByIDWithSecrets(_ context.Context, id string, includeSecrets bool) (*content.ContentProblem, error) {
	if id == "binary-search-checkpoint" || id == "missing-linked-problem" {
		return nil, nil
	}
	if f.problemArchived {
		return &content.ContentProblem{ID: id, Title: "Old Problem", Archived: true}, nil
	}
	var sols []content.ContentSolution
	if includeSecrets {
		sols = []content.ContentSolution{
			{Language: "go", File: "solution.go", Code: "func twoSum() {}", IsPrimary: true},
			{Language: "python", File: "solution.py", Code: "def two_sum(): pass"},
		}
	}
	return &content.ContentProblem{
		ID:         id,
		Title:      "Two Sum",
		Difficulty: "easy",
		Summary:    "Find two indices.",
		Narrative:  "Given nums and target...",
		Gist:       "Use a hash map.",
		SourceURL:  "https://example.test/two-sum",
		Solutions:  sols,
		Extra:      json.RawMessage(`{"pieces":["secret assemble piece"]}`),
	}, nil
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
	if f.canvasUpdateErr != nil {
		return time.Time{}, true, f.canvasUpdateErr
	}
	f.canvasDoc = doc
	return time.Now(), true, nil
}
func (f *mcpExtendedFake) ListBookings(context.Context, string) ([]calendly.Booking, error) {
	return []calendly.Booking{{ID: "bk-1", InviteeName: "Ada Lovelace", Status: "confirmed", ManageToken: "cancel-secret"}}, nil
}
func (f *mcpExtendedFake) OpenTimes(_ context.Context, ownerID string, q calendly.OpenTimesQuery) (*calendly.OpenTimes, error) {
	link := calendly.EventType{ID: "et-1", OwnerProfileID: ownerID, PublicToken: "tok-1", Title: "Intro", DurationMinutes: 30, Location: "https://meet.google.com/private-room"}
	switch q.EventTypeID {
	case "":
		return &calendly.OpenTimes{Choices: []calendly.EventType{link}}, nil
	case "gone":
		return nil, calendly.ErrEventTypeNotFound
	}
	return &calendly.OpenTimes{EventType: &link, Timezone: q.Timezone, Days: []calendly.OpenDay{{
		Date: "2027-01-05", Weekday: "Tuesday", Starts: []string{"2027-01-05T09:00:00-05:00"},
	}}}, nil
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
		content: ext, prep: ext, canvas: ext, calendly: ext, openTimes: ext, feedback: ext, credentials: base,
		appURL: "https://app.example.test",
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
	recArchivedCourse := httptest.NewRecorder()
	s.ServeHTTP(recArchivedCourse, httptest.NewRequest("POST", "/api/mcp", strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_course_overview","arguments":{"courseId":"dsa"}}}`)))
	if strings.Contains(recArchivedCourse.Body.String(), "Hidden Item") || strings.Contains(recArchivedCourse.Body.String(), "Legacy Topic") {
		t.Fatalf("get_course_overview leaked archived topic: %s", recArchivedCourse.Body.String())
	}
	recArchivedRes := httptest.NewRecorder()
	s.ServeHTTP(recArchivedRes, httptest.NewRequest("POST", "/api/mcp", strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"resources/read","params":{"uri":"linearbits://learn/course/dsa"}}`)))
	if strings.Contains(recArchivedRes.Body.String(), "Hidden Item") || strings.Contains(recArchivedRes.Body.String(), "Legacy Topic") {
		t.Fatalf("course resource leaked archived topic: %s", recArchivedRes.Body.String())
	}
	exec("tools/call", `{"name":"get_problem","arguments":{"problemId":"p1"}}`, `"func twoSum() {}"`)
	exec("tools/call", `{"name":"get_problem_solutions","arguments":{"problemId":"p1","language":"python"}}`, `"def two_sum(): pass"`)
	exec("tools/call", `{"name":"get_skill_mastery","arguments":{}}`, `"graphs"`)
	exec("tools/call", `{"name":"create_study_plan","arguments":{"title":"Graph Sprint","itemIds":["p1"]}}`, `"Graph Sprint"`)
	exec("tools/call", `{"name":"save_problem_bookmark","arguments":{"itemId":"p1","bookmarked":true}}`, `"count":1`)
	exec("tools/call", `{"name":"append_canvas_note","arguments":{"canvasId":"c1","note":"Check LRU"}}`, `"noteCount":1`)
	exec("tools/call", `{"name":"get_availability","arguments":{}}`, `"chooseFrom":[{"eventTypeId":"et-1"`)
	exec("tools/call", `{"name":"get_availability","arguments":{"eventTypeId":"gone"}}`, `not live`)
	exec("tools/call", `{"name":"get_availability","arguments":{"eventTypeId":"et-1","timezone":"America/New_York"}}`, `"starts":["2027-01-05T09:00:00-05:00"]`)
	exec("tools/call", `{"name":"get_availability","arguments":{"eventTypeId":"et-1"}}`, `"url":"https://app.example.test/book/tok-1"`)
	exec("tools/call", `{"name":"list_bookings","arguments":{}}`, `"inviteeName":"Ada Lovelace"`)
	recBookings := httptest.NewRecorder()
	s.ServeHTTP(recBookings, httptest.NewRequest("POST", "/api/mcp", strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_bookings","arguments":{}}}`)))
	if body := recBookings.Body.String(); strings.Contains(body, "cancel-secret") || strings.Contains(body, "manageToken") {
		t.Fatalf("list_bookings exposed the manage token: %s", body)
	}
	recOpen := httptest.NewRecorder()
	s.ServeHTTP(recOpen, httptest.NewRequest("POST", "/api/mcp", strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_availability","arguments":{"eventTypeId":"et-1"}}}`)))
	if strings.Contains(recOpen.Body.String(), "private-room") {
		t.Fatalf("get_availability exposed the private meeting link: %s", recOpen.Body.String())
	}
	exec("resources/read", `{"uri":"linearbits://learn/course/dsa"}`, `Invert Tree`)
	exec("resources/read", `{"uri":"linearbits://workspace/canvas/c1"}`, `System Design`)
	recCanvas := httptest.NewRecorder()
	s.ServeHTTP(recCanvas, httptest.NewRequest("POST", "/api/mcp", strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"resources/read","params":{"uri":"linearbits://workspace/canvas/c1"}}`)))
	if strings.Contains(recCanvas.Body.String(), "ownerProfileId") {
		t.Fatalf("canvas resource exposed ownerProfileId: %s", recCanvas.Body.String())
	}
	exec("prompts/get", `{"name":"debug_problem","arguments":{"problemId":"p1","symptom":"TLE"}}`, `TLE`)
	exec("completion/complete", `{"ref":{"type":"ref/prompt","name":"continue_learning"},"argument":{"name":"courseId","value":"d"}}`, `"dsa"`)
}

type stubMCPContentGate struct{}

func (stubMCPContentGate) ItemLockedForProfile(_ context.Context, p *identitykit.Profile, _ *content.ContentItem) bool {
	return p == nil || p.PlanID != "pro" || p.SubscriptionStatus != "active"
}

func (stubMCPContentGate) ProblemLockedForProfile(_ context.Context, p *identitykit.Profile, _ string) bool {
	return p == nil || p.PlanID != "pro" || p.SubscriptionStatus != "active"
}

func (stubMCPContentGate) GateProblemForProfile(_ context.Context, _ *identitykit.Profile, prob *content.ContentProblem) *content.ContentProblem {
	return prob
}

// openProblemGate opens every problem and leaves the language rule to the real
// content handler, as production does for a signed-in Free account.
type openProblemGate struct{ *content.Handler }

func (openProblemGate) ItemLockedForProfile(context.Context, *identitykit.Profile, *content.ContentItem) bool {
	return false
}

func (openProblemGate) ProblemLockedForProfile(context.Context, *identitykit.Profile, string) bool {
	return false
}

type placedProblemStore struct{ content.Store }

func (placedProblemStore) PublicItemIDsByProblemID(context.Context, string) ([]string, error) {
	return []string{"item-1"}, nil
}

func TestPlatformMCPWithholdsProSolutionLanguagesFromFree(t *testing.T) {
	ext := &mcpExtendedFake{}
	handler := content.NewHandler(
		placedProblemStore{},
		nil,
		content.WithFreeSolutionLanguages(func(context.Context) []string { return []string{"python"} }),
		content.WithEntitlementEngine(entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
			{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagExtraSolutions},
		}, map[string]entitlement.EntitlementDef{
			entitlementkit.FlagExtraSolutions:  {Key: entitlementkit.FlagExtraSolutions, Kind: "flag", Active: true},
			entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
		})),
	)
	host := platformMCP{
		flags: featureflags.StaticGate{featureflags.Learn: true}, content: ext, contentGate: openProblemGate{handler},
	}
	call := func(plan, tool, args string) string {
		t.Helper()
		p := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", PlanID: plan, SubscriptionStatus: "active"}
		server := mcp.Server{Scopes: []string{learnRead}, Tools: host.catalog(t.Context(), p).Tools}
		rec := httptest.NewRecorder()
		server.ServeHTTP(rec, httptest.NewRequest("POST", "/api/mcp", strings.NewReader(
			`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"`+tool+`","arguments":`+args+`}}`)))
		return rec.Body.String()
	}
	for _, tool := range []string{"get_problem", "get_problem_solutions"} {
		free := call("free", tool, `{"problemId":"p1"}`)
		if strings.Contains(free, "func twoSum") || !strings.Contains(free, "def two_sum") || !strings.Contains(free, "proSolutionLanguages") {
			t.Errorf("%s for Free = %s; want Python only, with Go named as Pro", tool, free)
		}
		if pro := call("pro", tool, `{"problemId":"p1"}`); !strings.Contains(pro, "func twoSum") {
			t.Errorf("%s for Pro = %s; want the Go solution", tool, pro)
		}
	}
	if got := call("free", "get_problem_solutions", `{"problemId":"p1","language":"go"}`); !strings.Contains(got, "come with Pro") || strings.Contains(got, "func twoSum") {
		t.Errorf("Go for Free = %s; want a Pro refusal", got)
	}
}

func TestPlatformMCPPreservesSubscriptionStatusAndRedactsProblemExtra(t *testing.T) {
	ctx := context.Background()
	ext := &mcpExtendedFake{canvasDoc: json.RawMessage(`{"notes":[]}`), canvasUpdated: time.Now()}
	flags := featureflags.StaticGate{featureflags.Learn: true, featureflags.Plans: true, featureflags.StudyCanvas: true}
	host := platformMCP{
		flags:         flags,
		content:       ext,
		contentGate:   stubMCPContentGate{},
		learningExtra: ext,
		prep:          ext,
		canvas:        ext,
	}

	pro := &identitykit.Profile{
		ID:                 "pro-user",
		PlanID:             "pro",
		SubscriptionStatus: "active",
	}
	proCat := host.catalog(ctx, pro)
	proServer := mcp.Server{Scopes: []string{learnRead, learnWrite}, Tools: proCat.Tools}

	callTool := func(srv mcp.Server, body string) string {
		t.Helper()
		rec := httptest.NewRecorder()
		srv.ServeHTTP(rec, httptest.NewRequest("POST", "/api/mcp", strings.NewReader(body)))
		return rec.Body.String()
	}

	probOut := callTool(proServer, `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_problem","arguments":{"problemId":"two-sum"}}}`)
	if !strings.Contains(probOut, `"narrative":"Given nums and target..."`) {
		t.Fatalf("expected active Pro subscriber to read public narrative, got: %s", probOut)
	}
	if strings.Contains(probOut, "secret assemble piece") || strings.Contains(probOut, `"extra"`) {
		t.Fatalf("get_problem leaked secret extra puzzle pieces: %s", probOut)
	}

	lessonOut := callTool(proServer, `{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_lesson","arguments":{"itemId":"l1"}}}`)
	if !strings.Contains(lessonOut, `"title":"Intro"`) {
		t.Fatalf("expected active Pro subscriber to read lesson, got: %s", lessonOut)
	}

	lapsed := &identitykit.Profile{
		ID:                 "lapsed-user",
		PlanID:             "pro",
		SubscriptionStatus: "canceled",
	}
	lapsedCat := host.catalog(ctx, lapsed)
	lapsedServer := mcp.Server{Scopes: []string{learnRead}, Tools: lapsedCat.Tools}
	deniedOut := callTool(lapsedServer, `{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get_problem","arguments":{"problemId":"two-sum"}}}`)
	if !strings.Contains(deniedOut, "active plan upgrade") {
		t.Fatalf("expected canceled Pro profile to stay gated, got: %s", deniedOut)
	}

	// Unguarded direct Run calls with missing arguments must never panic.
	for _, tool := range proCat.Tools {
		if tool.Name == "get_problem" || tool.Name == "get_lesson" || tool.Name == "save_problem_bookmark" || tool.Name == "create_study_plan" {
			_, err := tool.Run(ctx, map[string]any{})
			if err == nil {
				t.Fatalf("expected empty args error for %s", tool.Name)
			}
		}
	}

	// Anonymous profiles must be rejected on member-scoped tools and resources.
	anon := &identitykit.Profile{ID: "anon-user", IsAnonymous: true}
	anonCat := host.catalog(ctx, anon)
	anonServer := mcp.Server{
		Scopes:            []string{learnRead, learnWrite, workspaceRead, workspaceWrite},
		Tools:             anonCat.Tools,
		ResourceTemplates: anonCat.ResourceTemplates,
	}
	for _, req := range []struct{ method, params string }{
		{"tools/call", `{"name":"get_skill_mastery","arguments":{}}`},
		{"tools/call", `{"name":"save_problem_bookmark","arguments":{"itemId":"p1","bookmarked":true}}`},
		{"tools/call", `{"name":"create_canvas","arguments":{"title":"Anon Canvas"}}`},
		{"resources/read", `{"uri":"linearbits://workspace/canvas/c1"}`},
	} {
		out := callTool(anonServer, `{"jsonrpc":"2.0","id":4,"method":"`+req.method+`","params":`+req.params+`}`)
		if !strings.Contains(out, "Sign in required") {
			t.Fatalf("expected anonymous rejection for %s %s, got: %s", req.method, req.params, out)
		}
	}

	// Archived problem returns "Problem not found." even for lapsed subscribers.
	ext.problemArchived = true
	archivedOut := callTool(lapsedServer, `{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"get_problem","arguments":{"problemId":"two-sum"}}}`)
	if !strings.Contains(archivedOut, "Problem not found") {
		t.Fatalf("expected archived problem to report not found, got: %s", archivedOut)
	}
	ext.problemArchived = false

	// append_canvas_note protects non-object docs and turns StaleCanvasError into UserError.
	ext.canvasDoc = json.RawMessage(`["not-an-object"]`)
	badDocOut := callTool(mcp.Server{Scopes: []string{workspaceWrite}, Tools: host.catalog(ctx, &identitykit.Profile{ID: "caller"}).Tools},
		`{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"append_canvas_note","arguments":{"canvasId":"c1","note":"Hello"}}}`)
	if !strings.Contains(badDocOut, "does not support appending notes") || string(ext.canvasDoc) != `["not-an-object"]` {
		t.Fatalf("expected non-object canvas doc preservation, got: %s (doc=%s)", badDocOut, string(ext.canvasDoc))
	}
	ext.canvasDoc = json.RawMessage(`{"notes":[]}`)
	ext.canvasUpdateErr = &canvas.StaleCanvasError{UpdatedAt: time.Now()}
	staleOut := callTool(mcp.Server{Scopes: []string{workspaceWrite}, Tools: host.catalog(ctx, &identitykit.Profile{ID: "caller"}).Tools},
		`{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"append_canvas_note","arguments":{"canvasId":"c1","note":"Hello"}}}`)
	if !strings.Contains(staleOut, "updated elsewhere") {
		t.Fatalf("expected StaleCanvasError user error, got: %s", staleOut)
	}

	// ChatGPT Connectors / Deep Research `search` and `fetch` tools work with full URLs & content gates.
	connectorHost := host
	connectorHost.appURL = "https://linearbits.com"
	connectorHost.search = &mcpSources{}
	connectorHost.flags = featureflags.StaticGate{
		featureflags.GlobalSearch: true,
		featureflags.Learn:        true,
		featureflags.Plans:        true,
		featureflags.StudyCanvas:  true,
	}
	connectorServer := mcp.Server{
		Scopes: []string{learnRead},
		Tools:  connectorHost.catalog(ctx, pro).Tools,
	}
	searchOut := callTool(connectorServer, `{"jsonrpc":"2.0","id":8,"method":"tools/call","params":{"name":"search","arguments":{"query":"data"}}}`)
	if !strings.Contains(searchOut, `"results"`) || !strings.Contains(searchOut, `"https://linearbits.com/learn/map/data"`) || strings.Contains(searchOut, "private") {
		t.Fatalf("connector search returned unexpected output: %s", searchOut)
	}
	fetchCourse := callTool(connectorServer, `{"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"fetch","arguments":{"id":"course:dsa"}}}`)
	if !strings.Contains(fetchCourse, `"id":"course:dsa"`) || !strings.Contains(fetchCourse, `"https://linearbits.com/learn/map/dsa"`) {
		t.Fatalf("connector fetch course returned unexpected output: %s", fetchCourse)
	}
	fetchLesson := callTool(connectorServer, `{"jsonrpc":"2.0","id":12,"method":"tools/call","params":{"name":"fetch","arguments":{"id":"lesson:l1"}}}`)
	if !strings.Contains(fetchLesson, `"https://linearbits.com/learn/studio?item=l1"`) {
		t.Fatalf("connector fetch lesson returned unexpected output: %s", fetchLesson)
	}
	fetchProblem := callTool(connectorServer, `{"jsonrpc":"2.0","id":10,"method":"tools/call","params":{"name":"fetch","arguments":{"id":"problem:two-sum"}}}`)
	if !strings.Contains(fetchProblem, `"id":"problem:two-sum"`) || !strings.Contains(fetchProblem, "Two Sum") ||
		!strings.Contains(fetchProblem, `"https://linearbits.com/learn/studio?item=two-sum"`) {
		t.Fatalf("connector fetch problem returned unexpected output: %s", fetchProblem)
	}
	fetchCheckpoint := callTool(connectorServer, `{"jsonrpc":"2.0","id":101,"method":"tools/call","params":{"name":"fetch","arguments":{"id":"problem:binary-search-checkpoint"}}}`)
	if !strings.Contains(fetchCheckpoint, `"id":"problem:binary-search-checkpoint"`) || !strings.Contains(fetchCheckpoint, "Check binary search understanding.") ||
		!strings.Contains(fetchCheckpoint, `"https://linearbits.com/learn/studio?item=binary-search-checkpoint"`) {
		t.Fatalf("connector fetch must resolve catalog items without a problem row: %s", fetchCheckpoint)
	}
	if strings.Contains(fetchCheckpoint, "correctChoiceId") || strings.Contains(fetchCheckpoint, `\"correct\":true`) {
		t.Fatalf("connector fetch leaked a checkpoint answer key: %s", fetchCheckpoint)
	}
	missingProblem := callTool(connectorServer, `{"jsonrpc":"2.0","id":102,"method":"tools/call","params":{"name":"fetch","arguments":{"id":"problem:missing-linked-problem"}}}`)
	if !strings.Contains(missingProblem, "Problem not found") {
		t.Fatalf("connector fetch must respect missing linked problems: %s", missingProblem)
	}
	lapsedConnector := mcp.Server{
		Scopes: []string{learnRead},
		Tools:  connectorHost.catalog(ctx, &identitykit.Profile{ID: "lapsed-user"}).Tools,
	}
	lockedFetch := callTool(lapsedConnector, `{"jsonrpc":"2.0","id":11,"method":"tools/call","params":{"name":"fetch","arguments":{"id":"problem:two-sum"}}}`)
	if !strings.Contains(lockedFetch, "active plan upgrade") {
		t.Fatalf("connector fetch must enforce content gate: %s", lockedFetch)
	}
	lockedCheckpoint := callTool(lapsedConnector, `{"jsonrpc":"2.0","id":103,"method":"tools/call","params":{"name":"fetch","arguments":{"id":"problem:binary-search-checkpoint"}}}`)
	if !strings.Contains(lockedCheckpoint, "active plan upgrade") {
		t.Fatalf("connector fetch must enforce the checkpoint content gate: %s", lockedCheckpoint)
	}

	// Credentials resource filters revoked/foreign credentials and omits internal signing fields.
	credHost := platformMCP{flags: featureflags.StaticGate{featureflags.Learn: true, featureflags.Credentials: true}, learning: &mcpSources{}, credentials: &mcpSources{}}
	credCat := credHost.catalog(ctx, pro)
	credServer := mcp.Server{Scopes: []string{learnRead}, Resources: credCat.Resources}
	credOut := callTool(credServer, `{"jsonrpc":"2.0","id":12,"method":"resources/read","params":{"uri":"linearbits://learn/credentials"}}`)
	if !strings.Contains(credOut, "earned") || strings.Contains(credOut, "private") {
		t.Fatalf("credentials resource leaked revoked/foreign/signing fields: %s", credOut)
	}

	// create_canvas omits empty note entry; append_canvas_note rejects non-array notes.
	ext.canvasDoc = nil
	callTool(mcp.Server{Scopes: []string{workspaceWrite}, Tools: host.catalog(ctx, &identitykit.Profile{ID: "caller"}).Tools},
		`{"jsonrpc":"2.0","id":13,"method":"tools/call","params":{"name":"create_canvas","arguments":{"title":"Empty Notes"}}}`)
	if string(ext.canvasDoc) != `{"notes":[]}` {
		t.Fatalf("expected create_canvas without note to store empty notes array, got %s", string(ext.canvasDoc))
	}
	ext.canvasDoc = json.RawMessage(`{"notes":"not-an-array"}`)
	badNotesOut := callTool(mcp.Server{Scopes: []string{workspaceWrite}, Tools: host.catalog(ctx, &identitykit.Profile{ID: "caller"}).Tools},
		`{"jsonrpc":"2.0","id":14,"method":"tools/call","params":{"name":"append_canvas_note","arguments":{"canvasId":"c1","note":"Hello"}}}`)
	if !strings.Contains(badNotesOut, "does not support appending notes") || string(ext.canvasDoc) != `{"notes":"not-an-array"}` {
		t.Fatalf("expected non-array notes preservation, got %s (doc=%s)", badNotesOut, string(ext.canvasDoc))
	}

	// dedupeCatalog drops duplicate tool/resource/template/prompt entries (first wins).
	deduped := dedupeCatalog(hostmcp.Catalog{
		Tools: []mcp.Tool{
			{Name: "get_problem", Description: "host"},
			{Name: "get_problem", Description: "dup"},
			{Name: "list_applications", Description: "jobs"},
		},
		Resources: []mcp.Resource{
			{URI: "linearbits://learn/progress"},
			{URI: "linearbits://learn/progress"},
		},
		ResourceTemplates: []mcp.ResourceTemplate{
			{URITemplate: "linearbits://learn/plan/{id}"},
			{URITemplate: "linearbits://learn/plan/{id}"},
		},
		Prompts: []mcp.Prompt{
			{Name: "continue_learning"},
			{Name: "continue_learning"},
		},
	})
	if len(deduped.Tools) != 2 || deduped.Tools[0].Description != "host" || len(deduped.Resources) != 1 || len(deduped.ResourceTemplates) != 1 || len(deduped.Prompts) != 1 {
		t.Fatalf("dedupeCatalog failed: %+v", deduped)
	}
}
