package llm

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestOptionalFieldsMayBeMissingButProvidersSeeThemRequired(t *testing.T) {
	schema := map[string]any{
		"type": "object",
		"properties": map[string]any{
			"name":     map[string]any{"type": "string"},
			"headline": map[string]any{"type": "string"},
		},
		"required":             []string{"name", "headline"},
		OptionalKeyword:        []string{"headline"},
		"additionalProperties": false,
	}
	if err := validateJSONSchema([]byte(`{"name":"Jane"}`), schema); err != nil {
		t.Fatalf("reply without an optional field rejected: %v", err)
	}
	if err := validateJSONSchema([]byte(`{"headline":"Engineer"}`), schema); err == nil {
		t.Fatal("reply without a required field was accepted")
	}
	sent, err := json.Marshal(providerSchema(schema))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(sent), "x-optional") {
		t.Fatal("private keyword leaked into the provider schema")
	}
	if !strings.Contains(string(sent), `"required":["name","headline"]`) {
		t.Fatalf("provider schema does not require every field: %s", sent)
	}
}
