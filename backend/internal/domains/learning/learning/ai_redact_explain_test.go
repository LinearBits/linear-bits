package learning

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestAIGroundingDropsQuestionExplanations(t *testing.T) {
	raw := json.RawMessage(`{"questions":[{"id":"q1","prompt":"p","explain":"B is right because it shrinks the window","choices":[{"label":"B"}]}]}`)
	out := string(redactAnswerKeys(raw))
	if strings.Contains(out, "explain") || strings.Contains(out, "shrinks") {
		t.Fatalf("grounding still carries the explanation: %s", out)
	}
	if !strings.Contains(out, `"prompt"`) {
		t.Fatalf("grounding lost the question: %s", out)
	}
}
