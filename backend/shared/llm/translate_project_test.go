package llm

import (
	"encoding/json"
	"testing"
)

// Translation sends only the schema's content: template, design and flags
// stay home, and missing sections go as empty lists so a model answering
// without the schema still returns every required key.
func TestProjectToSchemaKeepsOnlyTranslatableContent(t *testing.T) {
	var mapping any
	if err := json.Unmarshal([]byte(`{
		"templateId": "classic-serif",
		"presentation": {"accentColor": "#123456", "hiddenSections": ["projects"]},
		"contact": {"name": "Ada", "email": "ada@example.com", "extra": "drop"},
		"summary": "Builds things.",
		"experience": [{"company": "Acme", "role": "Engineer", "start": "2020", "end": "", "current": true,
			"bullets": [{"text": "Shipped", "tags": []}]}]
	}`), &mapping); err != nil {
		t.Fatal(err)
	}
	out := projectToSchema(mapping, resumeMappingSchema)
	raw, err := json.Marshal(out)
	if err != nil {
		t.Fatal(err)
	}
	if err := validateJSONSchema(raw, resumeMappingSchema); err != nil {
		t.Fatalf("projection does not match the schema: %v\n%s", err, raw)
	}
	m := out.(map[string]any)
	if _, ok := m["templateId"]; ok {
		t.Fatal("templateId sent")
	}
	if _, ok := m["presentation"]; ok {
		t.Fatal("presentation sent")
	}
	exp := m["experience"].([]any)[0].(map[string]any)
	if _, ok := exp["current"]; ok {
		t.Fatal("experience.current sent")
	}
	if exp["location"] != "" {
		t.Fatalf("required location not filled: %v", exp["location"])
	}
	if awards, ok := m["awards"].([]any); !ok || len(awards) != 0 {
		t.Fatalf("awards = %#v", m["awards"])
	}
}
