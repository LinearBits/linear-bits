package llm

import (
	"context"
	"encoding/json"
	"fmt"
)

// TranslateResume returns the mapping with its prose in another language.
// Names, employers, schools, product names, URLs, emails, phone numbers and
// dates stay exactly as written.
func (c *Client) TranslateResume(ctx context.Context, mapping json.RawMessage, language string) (json.RawMessage, error) {
	if !c.Enabled() {
		return nil, errNotConfigured()
	}
	content, err := ResumeContent(mapping)
	if err != nil {
		return nil, err
	}
	prompt := fmt.Sprintf(`Translate this resume into %s. Translate every sentence, bullet, heading-like label, job title and skill description into natural, professional %s. Keep exactly as written: people's names, company and school names, product and technology names, URLs, email addresses, phone numbers, dates and numbers. Do not add, remove or reorder anything, and keep every key and empty list. Return the translated resume as JSON with exactly the same keys and structure as the input.

Mapping:
%s`, language, language, string(content))
	return c.completeJSONBudget(ctx, prompt, "resume_translate", resumeMappingSchema, translateMaxTokens)
}

// ResumeContent is the part of a stored résumé a prompt needs: what the page
// says, shaped exactly as ResumeMappingSchema wants a reply. The template,
// design, glossary and flags such as experience[].current cost tokens and are
// not the model's to echo (an echo fails the schema check); callers merge them
// back. Sections the résumé leaves out become empty lists, so a model that
// answers without the schema still returns every required key.
func ResumeContent(mapping json.RawMessage) (json.RawMessage, error) {
	var value any
	if err := json.Unmarshal(mapping, &value); err != nil {
		return nil, fmt.Errorf("resume mapping is not JSON: %w", err)
	}
	return json.Marshal(projectToSchema(value, resumeMappingSchema))
}

// translateMaxTokens fits a long résumé restated in a language that takes more
// tokens per word (Hindi, Arabic, Chinese) than the default budget allows.
const translateMaxTokens = 8192

// projectToSchema reshapes a decoded JSON value to schema: object keys the
// schema does not list are dropped, required keys it lacks are filled with
// the type's empty value, and arrays are projected item by item.
func projectToSchema(value any, schema map[string]any) any {
	switch schemaType(schema) {
	case "object":
		in, _ := value.(map[string]any)
		props, _ := schema["properties"].(map[string]any)
		if props == nil {
			if in == nil {
				return map[string]any{}
			}
			return in
		}
		out := map[string]any{}
		for key, raw := range props {
			sub, _ := raw.(map[string]any)
			if v, ok := in[key]; ok && v != nil {
				out[key] = projectToSchema(v, sub)
			}
		}
		required, _ := schema["required"].([]string)
		for _, key := range required {
			if _, ok := out[key]; !ok {
				sub, _ := props[key].(map[string]any)
				out[key] = projectToSchema(nil, sub)
			}
		}
		return out
	case "array":
		items, _ := schema["items"].(map[string]any)
		in, _ := value.([]any)
		out := make([]any, 0, len(in))
		for _, v := range in {
			out = append(out, projectToSchema(v, items))
		}
		return out
	case "string":
		if s, ok := value.(string); ok {
			return s
		}
		return ""
	case "number", "integer":
		if n, ok := value.(float64); ok {
			return n
		}
		return 0
	case "boolean":
		if b, ok := value.(bool); ok {
			return b
		}
		return false
	}
	return value
}

func schemaType(schema map[string]any) string {
	switch t := schema["type"].(type) {
	case string:
		return t
	case []string:
		for _, v := range t {
			if v != "null" {
				return v
			}
		}
	case []any:
		for _, v := range t {
			if s, ok := v.(string); ok && s != "null" {
				return s
			}
		}
	}
	return ""
}
