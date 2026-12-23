package feedback

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

// A whole inbox page in one triage reply ran past its output budget, and the
// cut-off JSON failed every report on the page. Reports go out in chunks that
// fit, and every report still comes back.
func TestMLTriageSplitsAPageIntoChunks(t *testing.T) {
	var mu sync.Mutex
	calls, largest := 0, 0
	llm := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Messages []struct {
				Content string `json:"content"`
			} `json:"messages"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || len(req.Messages) < 2 {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		var in struct {
			Items []map[string]string `json:"items"`
		}
		_ = json.Unmarshal([]byte(req.Messages[1].Content), &in)
		mu.Lock()
		calls++
		largest = max(largest, len(in.Items))
		mu.Unlock()
		results := make([]map[string]any, 0, len(in.Items))
		for _, item := range in.Items {
			results = append(results, map[string]any{"id": item["id"], "category": "bug", "confidence": 0.8, "priority": "p2"})
		}
		content, _ := json.Marshal(map[string]any{"results": results})
		reply, _ := json.Marshal(map[string]any{"choices": []map[string]any{{"message": map[string]string{"content": string(content)}}}})
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write(reply)
	}))
	t.Cleanup(llm.Close)
	t.Setenv("OPENAI_BASE_URL", llm.URL)

	store := &mlStore{texts: map[string]MLText{}}
	ids := make([]string, 30)
	for i := range ids {
		ids[i] = fmt.Sprintf("bbbbbbbb-0000-4000-8000-%012d", i)
		store.texts[ids[i]] = MLText{ID: ids[i], Subject: "Report", Message: fmt.Sprintf("Run button broken %d", i), Status: "new"}
	}
	h := NewHandler(store, stubAuth{p: supportOperator()}, &capturingNotifier{},
		WithMLPredictor(newFakePad()),
		WithAIProvider(feedbackTriageProfiles{}, resumeopenai.NewServerClientWithModel("platform-key", "gpt-4o-mini")),
	)

	rr, body := postTriage(t, h, ids...)
	if rr.Code != http.StatusOK || body["available"] != true {
		t.Fatalf("status %d body %s", rr.Code, rr.Body.String())
	}
	if rows := body["rows"].(map[string]any); len(rows) != len(ids) {
		t.Fatalf("rows = %d, want %d", len(rows), len(ids))
	}
	if largest > mlTriageChunk || calls != (len(ids)+mlTriageChunk-1)/mlTriageChunk {
		t.Fatalf("calls = %d largest chunk = %d, want chunks of at most %d", calls, largest, mlTriageChunk)
	}
}
