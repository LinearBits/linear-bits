package learning

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

type stubAIMCPBridge struct {
	tools      []LearningAIMCPTool
	execCalls  int
	lastSource string
	lastName   string
	lastConf   bool
	execFn     func(source, name string, args map[string]any, confirmed bool) (LearningAIMCPCallResult, error)
}

func (s *stubAIMCPBridge) CoachTools(_ context.Context, _ *identitykit.Profile) ([]LearningAIMCPTool, error) {
	return s.tools, nil
}

func (s *stubAIMCPBridge) ExecuteCoachTool(_ context.Context, _ *identitykit.Profile, source, name string, args map[string]any, confirmed bool) (LearningAIMCPCallResult, error) {
	s.execCalls++
	s.lastSource = source
	s.lastName = name
	s.lastConf = confirmed
	if s.execFn != nil {
		return s.execFn(source, name, args, confirmed)
	}
	if name == "create_study_plan" && !confirmed {
		return LearningAIMCPCallResult{RequiresConfirmation: true, ServerName: "LinearBits"}, nil
	}
	return LearningAIMCPCallResult{
		ServerName: "LinearBits",
		Text:       `{"ok":true}`,
	}, nil
}

func TestLearningAIMCPToolLoopAndConfirmation(t *testing.T) {
	round := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		round++
		w.Header().Set("Content-Type", "application/json")
		switch round {
		case 1:
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"","tool_calls":[{"id":"t1","type":"function","function":{"name":"linearbits__get_learning_progress","arguments":"{}"}}]}}]}`))
		case 2:
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"Review invariants on your current tree problem."}}]}`))
		case 3:
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"","tool_calls":[{"id":"t2","type":"function","function":{"name":"linearbits__create_study_plan","arguments":"{\"title\":\"Trees\"}"}}]}}]}`))
		default:
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"Created your Trees study plan."}}]}`))
		}
	}))
	defer srv.Close()

	// Point OpenAI client to local test server
	t.Setenv("OPENAI_BASE_URL", srv.URL)
	client := resumeopenai.NewClientWithKey("sk-test")

	bridge := &stubAIMCPBridge{
		tools: []LearningAIMCPTool{
			{QualifiedName: "linearbits__get_learning_progress", Source: "linearbits", ServerName: "LinearBits", Name: "get_learning_progress", Description: "Progress", ReadOnly: true},
			{QualifiedName: "linearbits__create_study_plan", Source: "linearbits", ServerName: "LinearBits", Name: "create_study_plan", Description: "Create plan", ReadOnly: false},
		},
	}
	prov := newConfiguredLearningAIProviderWithMCP(nil, client, bridge)
	owner := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}
	bound, _, err := prov.Bind(context.Background(), owner.ID)
	if err != nil {
		t.Fatal(err)
	}

	// 1. Read-only tool auto-executes
	res, err := bound.Generate(context.Background(), LearningAIProviderRequest{
		OwnerID: owner.ID, Owner: owner, Mode: "study_plan", Prompt: "what next?",
		SystemPolicy: learningAISystemPolicy("study_plan"), UseTools: true,
	})
	if err != nil || !strings.Contains(res.Text, "Review invariants") || len(res.ToolTrace) != 1 || res.ToolTrace[0].Name != "get_learning_progress" {
		t.Fatalf("read-only tool turn failed: %+v %v", res, err)
	}

	// 2. Write tool pauses with PendingConfirmation
	res2, err := bound.Generate(context.Background(), LearningAIProviderRequest{
		OwnerID: owner.ID, Owner: owner, Mode: "study_plan", Prompt: "save a plan",
		SystemPolicy: learningAISystemPolicy("study_plan"), UseTools: true,
	})
	if err != nil || res2.PendingConfirmation == nil || res2.PendingConfirmation.Name != "create_study_plan" {
		t.Fatalf("write tool should pause for confirmation: %+v %v", res2, err)
	}

	// 3. Confirmed execution completes
	res3, err := bound.Generate(context.Background(), LearningAIProviderRequest{
		OwnerID: owner.ID, Owner: owner, Mode: "study_plan", Prompt: "save a plan",
		SystemPolicy: learningAISystemPolicy("study_plan"), UseTools: true,
		ConfirmedTool: &LearningAIConfirmedTool{Source: "linearbits", Name: "create_study_plan", Arguments: json.RawMessage(`{"title":"Trees"}`)},
	})
	if err != nil || !bridge.lastConf || !strings.Contains(res3.Text, "Created your Trees study plan") {
		t.Fatalf("confirmed write turn failed: %+v %v", res3, err)
	}
}

func TestLearningAIMCPConfirmedToolStructuredOutputAndErrorTrace(t *testing.T) {
	var seenPrompts []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		bodyBytes, _ := io.ReadAll(r.Body)
		seenPrompts = append(seenPrompts, string(bodyBytes))
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"Handled confirmed tool result."}}]}`))
	}))
	defer srv.Close()

	t.Setenv("OPENAI_BASE_URL", srv.URL)
	client := resumeopenai.NewClientWithKey("sk-test")
	owner := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}

	// 1. StructuredContent output (when Text == "") is passed to the model.
	bridgeStructured := &stubAIMCPBridge{
		execFn: func(source, name string, _ map[string]any, _ bool) (LearningAIMCPCallResult, error) {
			return LearningAIMCPCallResult{
				ServerName: "LinearBits",
				Output:     json.RawMessage(`{"planId":"plan-9"}`),
			}, nil
		},
	}
	provStructured := newConfiguredLearningAIProviderWithMCP(nil, client, bridgeStructured)
	resStructured, err := provStructured.Generate(context.Background(), LearningAIProviderRequest{
		OwnerID: owner.ID, Owner: owner, Mode: "study_plan", Prompt: "save",
		SystemPolicy: learningAISystemPolicy("study_plan"), UseTools: true,
		ConfirmedTool: &LearningAIConfirmedTool{Source: "linearbits", Name: "create_study_plan", Arguments: json.RawMessage(`{"title":"Trees"}`)},
	})
	if err != nil || len(resStructured.ToolTrace) != 1 || !resStructured.ToolTrace[0].OK {
		t.Fatalf("structured output confirmed turn failed: %+v %v", resStructured, err)
	}
	if !strings.Contains(seenPrompts[0], `plan-9`) {
		t.Fatalf("expected structured Output in model prompt, got %s", seenPrompts[0])
	}

	// 2. Confirmed tool error records OK=false in trace and informs the model instead of dropping to unavailable.
	bridgeErr := &stubAIMCPBridge{
		execFn: func(source, name string, _ map[string]any, _ bool) (LearningAIMCPCallResult, error) {
			return LearningAIMCPCallResult{}, errors.New("upstream 502")
		},
	}
	provErr := newConfiguredLearningAIProviderWithMCP(nil, client, bridgeErr)
	resErr, err := provErr.Generate(context.Background(), LearningAIProviderRequest{
		OwnerID: owner.ID, Owner: owner, Mode: "study_plan", Prompt: "save",
		SystemPolicy: learningAISystemPolicy("study_plan"), UseTools: true,
		ConfirmedTool: &LearningAIConfirmedTool{Source: "ext-1", Name: "create_issue", Arguments: json.RawMessage(`{}`)},
	})
	if err != nil {
		t.Fatalf("expected model to explain confirmed tool error, got err=%v", err)
	}
	if len(resErr.ToolTrace) != 1 || resErr.ToolTrace[0].OK {
		t.Fatalf("expected failed ToolTrace step, got %+v", resErr.ToolTrace)
	}
	if !strings.Contains(seenPrompts[1], "upstream 502") {
		t.Fatalf("expected error detail in model prompt, got %s", seenPrompts[1])
	}
}

func TestCoachToolRouterNeverDropsLargeCatalogAndDiscoversDomains(t *testing.T) {
	var tools []LearningAIMCPTool
	for i := 0; i < 40; i++ {
		tools = append(tools, LearningAIMCPTool{
			QualifiedName: "linearbits__learn_tool_" + string(rune('a'+i%26)) + string(rune('0'+i/26)),
			Source:        "linearbits",
			ServerName:    "LinearBits",
			Name:          "learn_tool_" + string(rune('a'+i%26)) + string(rune('0'+i/26)),
			Description:   "Learn catalog helper",
			ReadOnly:      true,
		})
	}
	tools = append(tools,
		LearningAIMCPTool{
			QualifiedName: "linearbits__get_pipeline_summary",
			Source:        "linearbits",
			ServerName:    "LinearBits",
			Name:          "get_pipeline_summary",
			Description:   "Count applications by status and suggest follow-ups",
			ReadOnly:      true,
		},
		LearningAIMCPTool{
			QualifiedName: "ext-srv-1__search_issues",
			Source:        "ext-srv-1",
			ServerName:    "Linear Tracker",
			Name:          "search_issues",
			Description:   "Search external tracker issues",
			ReadOnly:      false,
		},
	)
	bridge := &stubAIMCPBridge{tools: tools}
	owner := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}
	router, err := newCoachToolRouter(context.Background(), bridge, owner, "learn", "help with a tree problem", nil)
	if err != nil {
		t.Fatal(err)
	}
	defs := router.definitions()
	hasDiscover := false
	for _, d := range defs {
		if d.Name == metaDiscoverTools {
			hasDiscover = true
		}
	}
	if !hasDiscover {
		t.Fatal("expected discover_mcp_tools meta-tool in router definitions")
	}
	out := router.execDiscover(map[string]any{"query": "issues", "domain": "external"})
	if !strings.Contains(out.Content, "ext-srv-1__search_issues") {
		t.Fatalf("expected discover to locate external tool, got %s", out.Content)
	}
	// Newly discovered tool must now be directly exposed in definitions().
	foundExt := false
	for _, d := range router.definitions() {
		if d.Name == "ext-srv-1__search_issues" {
			foundExt = true
		}
	}
	if !foundExt {
		t.Fatal("expected discovered external tool to be injected into definitions()")
	}
}
