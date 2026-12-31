package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

type memoryCoachThreadStore struct {
	coachingTestStore
	mu       sync.Mutex
	threads  map[string]*AICoachThread
	messages map[string][]AICoachMessage
	nextSeq  int
}

func newMemoryCoachThreadStore() *memoryCoachThreadStore {
	return &memoryCoachThreadStore{
		threads:  map[string]*AICoachThread{},
		messages: map[string][]AICoachMessage{},
	}
}

func (s *memoryCoachThreadStore) ListAICoachThreads(_ context.Context, _ string, _ int) ([]AICoachThread, error) {
	out := make([]AICoachThread, 0, len(s.threads))
	for _, t := range s.threads {
		out = append(out, *t)
	}
	return out, nil
}

func (s *memoryCoachThreadStore) CreateAICoachThread(_ context.Context, _, title, contextKind string, contextItemID *string, contextMeta json.RawMessage) (AICoachThread, error) {
	s.nextSeq++
	id := fmt.Sprintf("00000000-0000-4000-8000-%012d", s.nextSeq)
	if strings.TrimSpace(title) == "" {
		title = "New conversation"
	}
	now := time.Now().UTC()
	t := AICoachThread{
		ID: id, Title: title, ContextKind: normalizeCoachContextKind(contextKind),
		ContextItemID: contextItemID, ContextMeta: contextMeta, CreatedAt: now, UpdatedAt: now,
	}
	s.threads[id] = &t
	return t, nil
}

func (s *memoryCoachThreadStore) GetAICoachThread(_ context.Context, _, threadID string) (*AICoachThread, []AICoachMessage, error) {
	t, ok := s.threads[threadID]
	if !ok {
		return nil, nil, nil
	}
	cp := *t
	return &cp, append([]AICoachMessage(nil), s.messages[threadID]...), nil
}

func (s *memoryCoachThreadStore) UpdateAICoachThread(_ context.Context, _, threadID string, title, contextKind, contextItemID *string, clearItem bool, meta json.RawMessage) (*AICoachThread, error) {
	t, ok := s.threads[threadID]
	if !ok {
		return nil, nil
	}
	if title != nil {
		t.Title = *title
	}
	if contextKind != nil {
		t.ContextKind = normalizeCoachContextKind(*contextKind)
	}
	if clearItem {
		t.ContextItemID = nil
	} else if contextItemID != nil {
		t.ContextItemID = contextItemID
	}
	if len(meta) > 0 {
		t.ContextMeta = meta
	}
	cp := *t
	return &cp, nil
}

func (s *memoryCoachThreadStore) DeleteAICoachThread(_ context.Context, _, threadID string) (bool, error) {
	if _, ok := s.threads[threadID]; !ok {
		return false, nil
	}
	delete(s.threads, threadID)
	delete(s.messages, threadID)
	return true, nil
}

func (s *memoryCoachThreadStore) ClaimAICoachPendingConfirmation(_ context.Context, _, threadID, toolCallID string) (*AICoachThread, *LearningAIPendingToolConfirmation, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	t, ok := s.threads[threadID]
	if !ok {
		return nil, nil, false, nil
	}
	pending := t.PendingConfirmation
	if pending == nil {
		cp := *t
		return &cp, nil, false, nil
	}
	if pending.ToolCallID != "" && strings.TrimSpace(toolCallID) != pending.ToolCallID {
		cp := *t
		return &cp, nil, true, nil
	}
	claimed := *pending
	t.PendingConfirmation = nil
	t.UpdatedAt = time.Now().UTC()
	cp := *t
	return &cp, &claimed, false, nil
}

func (s *memoryCoachThreadStore) AppendAICoachMessages(_ context.Context, _, threadID string, msgs []AICoachMessageInput, pending *LearningAIPendingToolConfirmation, setPending bool, autoTitle string) ([]AICoachMessage, *AICoachThread, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	t, ok := s.threads[threadID]
	if !ok {
		return nil, nil, nil
	}
	var out []AICoachMessage
	for _, m := range msgs {
		s.nextSeq++
		msg := AICoachMessage{
			ID: fmt.Sprintf("msg-%d", s.nextSeq), ThreadID: threadID,
			Seq: len(s.messages[threadID]) + 1, Role: m.Role, Content: m.Content,
			ToolCallID: m.ToolCallID, ToolName: m.ToolName, ToolCalls: m.ToolCalls,
			ToolTrace: m.ToolTrace, Citations: m.Citations, Provider: m.Provider,
			Model: m.Model, IsError: m.IsError, CreatedAt: time.Now().UTC(),
		}
		s.messages[threadID] = append(s.messages[threadID], msg)
		out = append(out, msg)
	}
	if t.Title == "New conversation" && autoTitle != "" {
		t.Title = autoTitle
	}
	if setPending {
		t.PendingConfirmation = pending
	}
	t.UpdatedAt = time.Now().UTC()
	cp := *t
	return out, &cp, nil
}

func TestAICoachChatThreadsStreamAndConfirmationResume(t *testing.T) {
	round := 0
	var seenToolMsg bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		round++
		var payload struct {
			Stream   bool `json:"stream"`
			Messages []struct {
				Role       string `json:"role"`
				ToolCallID string `json:"tool_call_id"`
				Content    any    `json:"content"`
			} `json:"messages"`
		}
		_ = json.NewDecoder(r.Body).Decode(&payload)
		if round == 3 {
			for _, m := range payload.Messages {
				if m.Role == "tool" && m.ToolCallID == "call_plan" {
					seenToolMsg = true
				}
			}
		}
		if !payload.Stream {
			w.Header().Set("Content-Type", "application/json")
			fmt.Fprint(w, `{"choices":[{"message":{"content":"Created your Graphs plan!"}}]}`)
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		switch round {
		case 1:
			fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"call_prog\",\"type\":\"function\",\"function\":{\"name\":\"linearbits__get_learning_progress\",\"arguments\":\"{}\"}}]}}]}\n\n")
			fmt.Fprint(w, "data: [DONE]\n\n")
		case 2:
			fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"call_plan\",\"type\":\"function\",\"function\":{\"name\":\"linearbits__create_study_plan\",\"arguments\":\"{\\\"title\\\":\\\"Graphs\\\"}\"}}]}}]}\n\n")
			fmt.Fprint(w, "data: [DONE]\n\n")
		default:
			fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"Created your Graphs plan!\"}}]}\n\n")
			fmt.Fprint(w, "data: [DONE]\n\n")
		}
	}))
	defer srv.Close()

	t.Setenv("OPENAI_BASE_URL", srv.URL)
	client := resumeopenai.NewClientWithKey("sk-test")
	store := newMemoryCoachThreadStore()
	owner := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", IsAnonymous: false}
	h := newAIEnabledHandler(store, coachingTestAuth{profile: owner})
	h.ConfigureAI(nil, nil, client, 20)
	h.ConfigureAIMCP(&stubAIMCPBridge{
		tools: []LearningAIMCPTool{
			{QualifiedName: "linearbits__get_learning_progress", Source: "linearbits", ServerName: "LinearBits", Name: "get_learning_progress", Description: "progress", ReadOnly: true},
			{QualifiedName: "linearbits__create_study_plan", Source: "linearbits", ServerName: "LinearBits", Name: "create_study_plan", Description: "create plan", ReadOnly: false},
		},
	})
	mux := http.NewServeMux()
	h.RegisterCoachChat(mux)

	// 1. Status endpoint exposes provider + MCP count with no secrets.
	statusRec := httptest.NewRecorder()
	mux.ServeHTTP(statusRec, httptest.NewRequest(http.MethodGet, "/api/ai-coach/status", nil))
	if statusRec.Code != http.StatusOK || !strings.Contains(statusRec.Body.String(), `"toolCount":2`) || strings.Contains(statusRec.Body.String(), "sk-test") {
		t.Fatalf("unexpected status response: code=%d body=%s", statusRec.Code, statusRec.Body.String())
	}

	// 2. Create thread
	createRec := httptest.NewRecorder()
	mux.ServeHTTP(createRec, httptest.NewRequest(http.MethodPost, "/api/ai-coach/threads", strings.NewReader(`{"contextKind":"learn"}`)))
	if createRec.Code != http.StatusCreated {
		t.Fatalf("create thread failed: %d %s", createRec.Code, createRec.Body.String())
	}
	var created AICoachThread
	_ = json.NewDecoder(createRec.Body).Decode(&created)

	// 3. Send SSE message -> auto-runs read tool, pauses on write tool.
	msgReq := httptest.NewRequest(http.MethodPost, "/api/ai-coach/messages", strings.NewReader(`{"threadId":"`+created.ID+`","content":"Check my progress and create a Graphs study plan"}`))
	msgReq.Header.Set("Accept", "text/event-stream")
	msgRec := httptest.NewRecorder()
	mux.ServeHTTP(msgRec, msgReq)
	body := msgRec.Body.String()
	if msgRec.Code != http.StatusOK || !strings.Contains(body, "event: tool_result") || !strings.Contains(body, "event: pending_confirmation") || !strings.Contains(body, "create_study_plan") {
		t.Fatalf("unexpected SSE turn: code=%d body=%s", msgRec.Code, body)
	}

	// 4. Approve pending confirmation -> resumes exact toolCallID and finishes cleanly.
	confRec := httptest.NewRecorder()
	mux.ServeHTTP(confRec, httptest.NewRequest(http.MethodPost, "/api/ai-coach/confirm", strings.NewReader(`{"threadId":"`+created.ID+`","approved":true,"toolCallId":"call_plan"}`)))
	if confRec.Code != http.StatusOK || !strings.Contains(confRec.Body.String(), "Created your Graphs plan!") {
		t.Fatalf("unexpected confirm response: code=%d body=%s", confRec.Code, confRec.Body.String())
	}
	if !seenToolMsg {
		t.Fatal("expected resumed LLM request to carry exact tool_call_id call_plan")
	}
}

func TestAICoachConfirmClosesSiblingsGuardsNilMCPAndRejectsResourceTamper(t *testing.T) {
	var seenToolIDs []string
	round := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		round++
		var payload struct {
			Messages []struct {
				Role       string `json:"role"`
				ToolCallID string `json:"tool_call_id"`
			} `json:"messages"`
		}
		_ = json.NewDecoder(r.Body).Decode(&payload)
		if round == 2 {
			for _, m := range payload.Messages {
				if m.Role == "tool" {
					seenToolIDs = append(seenToolIDs, m.ToolCallID)
				}
			}
		}
		w.Header().Set("Content-Type", "application/json")
		if round == 1 {
			fmt.Fprint(w, `{"choices":[{"message":{"content":"","tool_calls":[`+
				`{"id":"call_write","type":"function","function":{"name":"linearbits__create_study_plan","arguments":"{\"title\":\"DP\"}"}},`+
				`{"id":"call_sib","type":"function","function":{"name":"linearbits__get_learning_progress","arguments":"{}"}}`+
				`]}}]}`)
			return
		}
		fmt.Fprint(w, `{"choices":[{"message":{"content":"All done."}}]}`)
	}))
	defer srv.Close()

	t.Setenv("OPENAI_BASE_URL", srv.URL)
	client := resumeopenai.NewClientWithKey("sk-test")
	store := newMemoryCoachThreadStore()
	owner := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", IsAnonymous: false}
	h := newAIEnabledHandler(store, coachingTestAuth{profile: owner})
	h.ConfigureAI(nil, nil, client, 20)
	h.ConfigureAIMCP(&stubAIMCPBridge{
		tools: []LearningAIMCPTool{
			{QualifiedName: "linearbits__create_study_plan", Source: "linearbits", ServerName: "LinearBits", Name: "create_study_plan", Description: "create", ReadOnly: false},
			{QualifiedName: "linearbits__get_learning_progress", Source: "linearbits", ServerName: "LinearBits", Name: "get_learning_progress", Description: "progress", ReadOnly: true},
		},
	})
	mux := http.NewServeMux()
	h.RegisterCoachChat(mux)

	thread, _ := store.CreateAICoachThread(context.Background(), owner.ID, "Sibling test", "learn", nil, nil)
	msgRec := httptest.NewRecorder()
	mux.ServeHTTP(msgRec, httptest.NewRequest(http.MethodPost, "/api/ai-coach/messages", strings.NewReader(`{"threadId":"`+thread.ID+`","content":"Do both"}`)))
	if msgRec.Code != http.StatusOK {
		t.Fatalf("messages failed: %d %s", msgRec.Code, msgRec.Body.String())
	}

	// Simulate nil MCP bridge right before confirm -> must not panic.
	h.aiMCP = nil
	confRec := httptest.NewRecorder()
	mux.ServeHTTP(confRec, httptest.NewRequest(http.MethodPost, "/api/ai-coach/confirm", strings.NewReader(`{"threadId":"`+thread.ID+`","approved":true,"toolCallId":"call_write"}`)))
	if confRec.Code != http.StatusOK || !strings.Contains(confRec.Body.String(), "All done.") {
		t.Fatalf("confirm failed: %d %s", confRec.Code, confRec.Body.String())
	}
	joined := strings.Join(seenToolIDs, ",")
	if !strings.Contains(joined, "call_write") || !strings.Contains(joined, "call_sib") {
		t.Fatalf("expected both call_write and sibling call_sib closed, got %v", seenToolIDs)
	}

	// Resource confirmation must reject tampered arguments.
	resThread, _ := store.CreateAICoachThread(context.Background(), owner.ID, "Resource test", "general", nil, nil)
	_, _, _ = store.AppendAICoachMessages(context.Background(), owner.ID, resThread.ID, []AICoachMessageInput{{Role: "user", Content: "read"}}, &LearningAIPendingToolConfirmation{
		Kind: "resource", ToolCallID: "call_res", Source: "ext-1", ServerName: "Docs", Name: "doc://a", Arguments: json.RawMessage(`{"source":"ext-1","uri":"doc://a"}`),
	}, true, "")
	tamperRec := httptest.NewRecorder()
	mux.ServeHTTP(tamperRec, httptest.NewRequest(http.MethodPost, "/api/ai-coach/confirm", strings.NewReader(`{"threadId":"`+resThread.ID+`","approved":true,"toolCallId":"call_res","arguments":{"source":"ext-1","uri":"doc://evil"}}`)))
	if tamperRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 on tampered resource arguments, got %d %s", tamperRec.Code, tamperRec.Body.String())
	}

	// Oversized contextMeta must be rejected cleanly with 400.
	bigMeta := `{"pad":"` + strings.Repeat("a", coachChatMaxContextMeta+10) + `"}`
	metaRec := httptest.NewRecorder()
	mux.ServeHTTP(metaRec, httptest.NewRequest(http.MethodPost, "/api/ai-coach/threads", strings.NewReader(`{"contextKind":"learn","contextMeta":`+bigMeta+`}`)))
	if metaRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 on oversized contextMeta, got %d %s", metaRec.Code, metaRec.Body.String())
	}
}

func TestAICoachConfirmRequiresMatchingToolCallIDClaimsOnceAndChecksQuota(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `{"choices":[{"message":{"content":"Confirmed."}}]}`)
	}))
	defer srv.Close()

	t.Setenv("OPENAI_BASE_URL", srv.URL)
	client := resumeopenai.NewClientWithKey("sk-test")
	store := newMemoryCoachThreadStore()
	owner := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", PlanID: "free", IsAnonymous: false}
	h := newAIEnabledHandler(store, coachingTestAuth{profile: owner})
	h.ConfigureAI(nil, nil, client, 20)
	h.ConfigureAIMCP(&stubAIMCPBridge{
		tools: []LearningAIMCPTool{
			{QualifiedName: "linearbits__create_study_plan", Source: "linearbits", ServerName: "LinearBits", Name: "create_study_plan", ReadOnly: false},
		},
	})
	mux := http.NewServeMux()
	h.RegisterCoachChat(mux)

	thread, _ := store.CreateAICoachThread(context.Background(), owner.ID, "Confirm guards", "learn", nil, nil)
	_, _, _ = store.AppendAICoachMessages(context.Background(), owner.ID, thread.ID, []AICoachMessageInput{
		{Role: "user", Content: "create plan"},
		{Role: "assistant", ToolCalls: []resumeopenai.ToolCall{{ID: "call_guard", Name: "linearbits__create_study_plan", Arguments: json.RawMessage(`{}`)}}},
	}, &LearningAIPendingToolConfirmation{
		Kind: "tool", ToolCallID: "call_guard", Source: "linearbits", ServerName: "LinearBits",
		Name: "create_study_plan", QualifiedName: "linearbits__create_study_plan", Arguments: json.RawMessage(`{}`),
	}, true, "")

	// Empty toolCallId when pending carries one must return 409.
	emptyRec := httptest.NewRecorder()
	mux.ServeHTTP(emptyRec, httptest.NewRequest(http.MethodPost, "/api/ai-coach/confirm", strings.NewReader(`{"threadId":"`+thread.ID+`","approved":true}`)))
	if emptyRec.Code != http.StatusConflict {
		t.Fatalf("empty toolCallId status = %d, want 409; body=%s", emptyRec.Code, emptyRec.Body.String())
	}

	// Exhausted platform AI quota returns 402 without clearing pending_confirmation.
	zero := 0
	quotaEngine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
		EntitlementKey: entitlementkit.MeterAIRequests, Amount: &zero,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.MeterAIRequests: {Key: entitlementkit.MeterAIRequests, Kind: "meter", ResetPeriod: "day", Active: true},
	})
	h.applyEntitlementEngine(quotaEngine)
	quotaRec := httptest.NewRecorder()
	mux.ServeHTTP(quotaRec, httptest.NewRequest(http.MethodPost, "/api/ai-coach/confirm", strings.NewReader(`{"threadId":"`+thread.ID+`","approved":true,"toolCallId":"call_guard"}`)))
	if quotaRec.Code != http.StatusPaymentRequired {
		t.Fatalf("exhausted quota status = %d, want 402; body=%s", quotaRec.Code, quotaRec.Body.String())
	}
	stillPending, _, _ := store.GetAICoachThread(context.Background(), owner.ID, thread.ID)
	if stillPending.PendingConfirmation == nil {
		t.Fatal("402 quota refusal must not clear pending confirmation")
	}

	// Remove zero-limit engine and confirm twice: first claims and succeeds, second gets 409.
	h.applyEntitlementEngine(nil)
	first := httptest.NewRecorder()
	mux.ServeHTTP(first, httptest.NewRequest(http.MethodPost, "/api/ai-coach/confirm", strings.NewReader(`{"threadId":"`+thread.ID+`","approved":true,"toolCallId":"call_guard"}`)))
	if first.Code != http.StatusOK {
		t.Fatalf("first confirm status = %d; body=%s", first.Code, first.Body.String())
	}
	second := httptest.NewRecorder()
	mux.ServeHTTP(second, httptest.NewRequest(http.MethodPost, "/api/ai-coach/confirm", strings.NewReader(`{"threadId":"`+thread.ID+`","approved":true,"toolCallId":"call_guard"}`)))
	if second.Code != http.StatusConflict {
		t.Fatalf("second confirm status = %d, want 409; body=%s", second.Code, second.Body.String())
	}
}
