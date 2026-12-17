package learning

import (
	"context"
	"encoding/json"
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
}

func (s *stubAIMCPBridge) CoachTools(_ context.Context, _ *identitykit.Profile) ([]LearningAIMCPTool, error) {
	return s.tools, nil
}

func (s *stubAIMCPBridge) ExecuteCoachTool(_ context.Context, _ *identitykit.Profile, source, name string, args map[string]any, confirmed bool) (LearningAIMCPCallResult, error) {
	s.execCalls++
	s.lastSource = source
	s.lastName = name
	s.lastConf = confirmed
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
