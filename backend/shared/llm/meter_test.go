package llm

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

type recordingMeter struct{ usages []Usage }

func (m *recordingMeter) RecordUsage(_ context.Context, u Usage) { m.usages = append(m.usages, u) }

type denyingGuard struct{ err error }

func (g denyingGuard) Allow(context.Context) error { return g.err }

func TestClientMetersUsageFromChatAndEmbeddingResponses(t *testing.T) {
	var calls int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/v1/chat/completions":
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"hello"}}],"usage":{"prompt_tokens":12,"completion_tokens":3,"total_tokens":15}}`))
		case "/v1/embeddings":
			_, _ = w.Write([]byte(`{"data":[{"embedding":[0.1,0.2]}],"usage":{"prompt_tokens":7,"total_tokens":7}}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()
	t.Setenv("OPENAI_BASE_URL", srv.URL)
	t.Setenv("OPENAI_MODEL", "gpt-4o-mini")
	t.Setenv("OPENAI_EMBEDDING_MODEL", "")
	meter := &recordingMeter{}
	c := NewClientWithKey("sk-test").SetMeter(meter)

	if _, err := c.completeText(context.Background(), "sys", "hi"); err != nil {
		t.Fatal(err)
	}
	if _, err := c.Embed(context.Background(), []string{"x"}); err != nil {
		t.Fatal(err)
	}
	if len(meter.usages) != 2 {
		t.Fatalf("metered %d calls, want 2: %+v", len(meter.usages), meter.usages)
	}
	chat, emb := meter.usages[0], meter.usages[1]
	if chat.Kind != "chat" || chat.Model != "gpt-4o-mini" || chat.PromptTokens != 12 || chat.CompletionTokens != 3 || chat.Provider != "openai" {
		t.Fatalf("chat usage %+v", chat)
	}
	if emb.Kind != "embedding" || emb.Model != defaultEmbeddingModel || emb.PromptTokens != 7 || emb.CompletionTokens != 0 {
		t.Fatalf("embedding usage %+v", emb)
	}
}

func TestSpendGuardRefusesBeforeAnyUpstreamCall(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t.Errorf("upstream was called at %s despite the guard", r.URL.Path)
	}))
	defer srv.Close()
	t.Setenv("OPENAI_BASE_URL", srv.URL)
	sentinel := errors.New("ceiling")
	meter := &recordingMeter{}
	c := NewClientWithKey("sk-test").SetMeter(meter).SetSpendGuard(denyingGuard{err: sentinel})
	if _, err := c.Embed(context.Background(), []string{"x"}); !errors.Is(err, sentinel) {
		t.Fatalf("Embed err = %v, want the guard's sentinel", err)
	}
	if _, err := c.completeText(context.Background(), "s", "u"); !errors.Is(err, sentinel) {
		t.Fatalf("completeText err = %v, want the guard's sentinel", err)
	}
	if len(meter.usages) != 0 {
		t.Fatal("a refused call must not be metered")
	}
	// Removing the guard restores calls; the server now answers.
	c.SetSpendGuard(nil)
	if err := c.allow(context.Background()); err != nil {
		t.Fatal("nil guard must allow")
	}
}

func TestMeterIgnoresEmptyUsageBlocks(t *testing.T) {
	meter := &recordingMeter{}
	c := NewClientWithKey("sk-test").SetMeter(meter)
	c.meterUsage(context.Background(), "chat", "m", nil)
	c.meterUsage(context.Background(), "chat", "m", &usageBlock{})
	c.meterUsage(context.Background(), "chat", "m", &usageBlock{TotalTokens: 9})
	if len(meter.usages) != 1 || meter.usages[0].PromptTokens != 9 {
		t.Fatalf("usages %+v", meter.usages)
	}
}

func TestClientMetersUsageOfARejectedEmptyReply(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":""}}],"usage":{"prompt_tokens":40,"completion_tokens":900}}`))
	}))
	defer srv.Close()
	t.Setenv("OPENAI_BASE_URL", srv.URL)
	t.Setenv("OPENAI_MODEL", "gpt-5-mini")
	meter := &recordingMeter{}
	c := NewClientWithKey("sk-test").SetMeter(meter)

	if _, err := c.completeJSON(context.Background(), "parse", "resume", map[string]any{"type": "object"}); err == nil {
		t.Fatal("an empty reply must be rejected")
	}
	if len(meter.usages) != 1 || meter.usages[0].CompletionTokens != 900 {
		t.Fatalf("the billed tokens of a rejected reply were not metered: %+v", meter.usages)
	}
}
