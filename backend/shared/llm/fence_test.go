package llm

import "testing"

func TestStripMarkdownJSONFenceKeepsFencesInsideJSONStrings(t *testing.T) {
	reply := "{\"improvedAnswer\":\"I would run ```go test ./...``` before shipping.\"}"
	if got := stripMarkdownJSONFence(reply); got != reply {
		t.Fatalf("stripMarkdownJSONFence(%q) = %q, want the reply unchanged", reply, got)
	}
	if err := validateJSONSchema([]byte(stripMarkdownJSONFence(reply)), map[string]any{
		"type":       "object",
		"properties": map[string]any{"improvedAnswer": map[string]any{"type": "string"}},
		"required":   []string{"improvedAnswer"},
	}); err != nil {
		t.Fatalf("a valid reply failed its schema after fence stripping: %v", err)
	}
	// Fenced and prose-wrapped replies are still unwrapped.
	for reply, want := range map[string]string{
		"```json\n{\"a\":1}\n```":        `{"a":1}`,
		"Here is the JSON:\n{\"a\":1}":   `{"a":1}`,
		"Sure:\n```\n{\"a\":\"b\"}\n```": `{"a":"b"}`,
	} {
		if got := stripMarkdownJSONFence(reply); got != want {
			t.Fatalf("stripMarkdownJSONFence(%q) = %q, want %q", reply, got, want)
		}
	}
}
