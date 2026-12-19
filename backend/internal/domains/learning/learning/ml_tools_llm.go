package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

const mlToolLLMBudget = 20 * time.Second

type learningAIClientResolver interface {
	ResolveClient(ctx context.Context, ownerID string) (*resumeopenai.Client, bool, error)
}

func (h *Handler) handleLLMOrDeterministicMLTool(
	w http.ResponseWriter,
	r *http.Request,
	owner *identitykit.Profile,
	module string,
	payload map[string]any,
) bool {
	switch module {
	case "codelang":
		if !h.mlGatewayMeter.consumeUpTo(owner.ID, maxMLGatewayRequestsPerProfileDay) {
			writeMLUnavailable(w, "daily model budget reached")
			return true
		}
		writeMLResult(w, module, detectCodeLanguage(payload))
		return true
	case "approach", "complexity", "autotag":
		client, ok := h.resolveToolAIClient(r.Context(), owner)
		if !ok {
			writeMLUnavailable(w, "Add an AI provider key in Settings → AI to run this analysis")
			return true
		}
		if !h.mlGatewayMeter.consumeUpTo(owner.ID, maxMLGatewayRequestsPerProfileDay) {
			writeMLUnavailable(w, "daily model budget reached")
			return true
		}
		ctx, cancel := withMLBudget(r.Context(), mlToolLLMBudget, false)
		defer cancel()
		raw, err := callLLMMLTool(ctx, client, module, payload)
		if err != nil {
			logMLFailure(r.Context(), "learning ml: LLM tool failed", err, "module", module)
			writeMLUnavailable(w, "AI model request failed")
			return true
		}
		writeMLResult(w, module, raw)
		return true
	default:
		return false
	}
}

func (h *Handler) resolveToolAIClient(ctx context.Context, owner *identitykit.Profile) (*resumeopenai.Client, bool) {
	if owner == nil || h.aiGateway == nil || h.aiGateway.provider == nil {
		return nil, false
	}
	resolver, ok := h.aiGateway.provider.(learningAIClientResolver)
	if !ok {
		return nil, false
	}
	client, byok, err := resolver.ResolveClient(ctx, owner.ID)
	if err != nil || client == nil || !client.Enabled() {
		return nil, false
	}
	if !byok && !owner.HasStaffEntitlements() {
		return nil, false
	}
	return client, true
}

func callLLMMLTool(
	ctx context.Context,
	client *resumeopenai.Client,
	module string,
	payload map[string]any,
) (json.RawMessage, error) {
	payloadJSON, _ := json.Marshal(payload)
	switch module {
	case "approach":
		system := `Identify the primary algorithmic approach used in the submitted code. Return strictly valid JSON with fields: {"approach": "<concise lowercase label such as two_pointers, sliding_window, dynamic_programming, binary_search, dfs, bfs, greedy, hashing, stack, heap, sorting, backtracking, trie, union_find, math>", "confidence": 0.0-1.0, "signals": ["short phrase", ...]}.`
		raw, err := client.CompleteJSON(ctx, system, string(payloadJSON), "ml_approach", nil, 350)
		if err != nil {
			return nil, err
		}
		var parsed struct {
			Approach   string   `json:"approach"`
			Confidence float64  `json:"confidence"`
			Signals    []string `json:"signals"`
		}
		if err := json.Unmarshal(raw, &parsed); err != nil {
			return nil, err
		}
		approach := strings.TrimSpace(parsed.Approach)
		if approach == "" {
			return nil, fmt.Errorf("empty approach")
		}
		conf := clampMLUnit(parsed.Confidence, 0.85)
		signals := parsed.Signals
		if signals == nil {
			signals = []string{}
		}
		return json.Marshal(map[string]any{
			"approach":   approach,
			"confidence": conf,
			"top":        []map[string]any{{"approach": approach, "p": conf}},
			"signals":    signals,
		})
	case "complexity":
		system := `Analyze the asymptotic time and auxiliary space complexity of the submitted code. Return strictly valid JSON with fields: {"time": "O(...)", "space": "O(...)", "confidence": 0.0-1.0}.`
		raw, err := client.CompleteJSON(ctx, system, string(payloadJSON), "ml_complexity", nil, 250)
		if err != nil {
			return nil, err
		}
		var parsed struct {
			Time       string  `json:"time"`
			Space      string  `json:"space"`
			Confidence float64 `json:"confidence"`
		}
		if err := json.Unmarshal(raw, &parsed); err != nil {
			return nil, err
		}
		t := strings.TrimSpace(parsed.Time)
		if t == "" {
			return nil, fmt.Errorf("empty time complexity")
		}
		conf := clampMLUnit(parsed.Confidence, 0.85)
		var space any
		if s := strings.TrimSpace(parsed.Space); s != "" {
			space = s
		}
		return json.Marshal(map[string]any{
			"time":       t,
			"space":      space,
			"confidence": conf,
			"top":        []map[string]any{{"label": t, "p": conf}},
		})
	case "autotag":
		system := `Suggest up to 5 concise lowercase topic tags (using underscores, e.g. two_pointers, graphs, dynamic_programming) for the note or problem text. Return strictly valid JSON: {"tags": [{"tag": "...", "p": 0.0-1.0}]}.`
		raw, err := client.CompleteJSON(ctx, system, string(payloadJSON), "ml_autotag", nil, 300)
		if err != nil {
			return nil, err
		}
		var parsed struct {
			Tags []struct {
				Tag string  `json:"tag"`
				P   float64 `json:"p"`
			} `json:"tags"`
		}
		if err := json.Unmarshal(raw, &parsed); err != nil {
			return nil, err
		}
		tags := make([]map[string]any, 0, len(parsed.Tags))
		hits := make([]string, 0, len(parsed.Tags))
		for _, item := range parsed.Tags {
			tag := strings.TrimSpace(item.Tag)
			if tag == "" {
				continue
			}
			p := clampMLUnit(item.P, 0.8)
			tags = append(tags, map[string]any{"tag": tag, "p": p})
			if p >= 0.5 {
				hits = append(hits, tag)
			}
		}
		return json.Marshal(map[string]any{
			"tags":           tags,
			"threshold_hits": hits,
		})
	default:
		return nil, fmt.Errorf("unsupported LLM tool module %q", module)
	}
}

func clampMLUnit(v, fallback float64) float64 {
	if v <= 0 {
		return fallback
	}
	if v > 1 {
		return 1
	}
	return v
}

func detectCodeLanguage(payload map[string]any) json.RawMessage {
	var parts []string
	if raw, ok := payload["code"]; ok {
		switch v := raw.(type) {
		case string:
			if strings.TrimSpace(v) != "" {
				parts = append(parts, v)
			}
		case json.RawMessage:
			var s string
			if json.Unmarshal(v, &s) == nil && strings.TrimSpace(s) != "" {
				parts = append(parts, s)
			}
		}
	}
	if raw, ok := payload["snippets"]; ok {
		var items []any
		switch v := raw.(type) {
		case []any:
			items = v
		case json.RawMessage:
			var stringsList []string
			if json.Unmarshal(v, &stringsList) == nil {
				for _, s := range stringsList {
					if strings.TrimSpace(s) != "" {
						parts = append(parts, s)
					}
				}
			}
		}
		for _, item := range items {
			if s, ok := item.(string); ok && strings.TrimSpace(s) != "" {
				parts = append(parts, s)
			}
		}
	}
	src := strings.TrimSpace(strings.Join(parts, "\n"))
	type langRule struct {
		lang   string
		tokens []string
	}
	rules := []langRule{
		{lang: "python", tokens: []string{"def ", "elif ", "import ", "lambda ", "self.", "__init__", "range("}},
		{lang: "typescript", tokens: []string{"interface ", ": string", ": number", ": boolean", "type ", "implements "}},
		{lang: "javascript", tokens: []string{"const ", "let ", "function ", "=>", "console.log", "==="}},
		{lang: "go", tokens: []string{"package ", "func ", ":= ", "fmt.", "defer ", "goroutine"}},
		{lang: "rust", tokens: []string{"fn ", "let mut ", "println!", "impl ", "match ", "Option<"}},
		{lang: "java", tokens: []string{"public class ", "System.out", "public static void", "@Override", "ArrayList<"}},
		{lang: "cpp", tokens: []string{"#include", "std::", "vector<", "cout <<", "nullptr"}},
		{lang: "sql", tokens: []string{"SELECT ", "FROM ", "WHERE ", "GROUP BY", "JOIN "}},
	}
	bestLang := "python"
	bestHits := 0
	for _, rule := range rules {
		hits := 0
		for _, tok := range rule.tokens {
			if strings.Contains(src, tok) {
				hits++
			}
		}
		if hits > bestHits {
			bestHits = hits
			bestLang = rule.lang
		}
	}
	conf := 0.55
	if bestHits >= 2 {
		conf = 0.85
	}
	if src == "" {
		conf = 0.0
	}
	raw, _ := json.Marshal(map[string]any{
		"lang":       bestLang,
		"confidence": conf,
		"top":        []map[string]any{{"lang": bestLang, "p": conf}},
	})
	return raw
}
