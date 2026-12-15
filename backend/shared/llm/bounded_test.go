package llm

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCompleteBoundedUsesIndependentOutputBudget(t *testing.T) {
	var budgets []int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			MaxTokens int `json:"max_tokens"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Errorf("decode request: %v", err)
		}
		budgets = append(budgets, request.MaxTokens)
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"A concise answer."}}]}`))
	}))
	defer srv.Close()
	t.Setenv("OPENAI_BASE_URL", srv.URL)
	client := NewClientWithKey("sk-test")
	if _, err := client.CompleteBounded(context.Background(), "system", "question", 400); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Complete(context.Background(), "system", "question"); err != nil {
		t.Fatal(err)
	}
	if len(budgets) != 2 || budgets[0] != 400 || budgets[1] != openAIMaxTokens {
		t.Fatalf("completion budgets = %v", budgets)
	}
}
