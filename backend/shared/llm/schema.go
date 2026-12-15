package llm

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"slices"
	"strings"
)

// optionalKeyword lists object keys a reply may leave out. OpenAI's strict mode
// needs every property in "required", so fields added later stay required for
// it, while providers without strict mode can omit them; providerSchema strips
// the keyword before a schema is sent.
const optionalKeyword = "x-optional"

// OptionalKeyword is optionalKeyword for schemas declared outside this package.
const OptionalKeyword = optionalKeyword

// providerSchema is schema without this package's private "x-" keywords.
func providerSchema(schema map[string]any) map[string]any {
	out := make(map[string]any, len(schema))
	for key, value := range schema {
		if strings.HasPrefix(key, "x-") {
			continue
		}
		out[key] = providerSchemaValue(value)
	}
	return out
}

func providerSchemaValue(value any) any {
	switch typed := value.(type) {
	case map[string]any:
		return providerSchema(typed)
	case []any:
		out := make([]any, len(typed))
		for i, item := range typed {
			out[i] = providerSchemaValue(item)
		}
		return out
	default:
		return value
	}
}

func validateJSONSchema(raw []byte, schema map[string]any) error {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	var value any
	if err := decoder.Decode(&value); err != nil {
		return fmt.Errorf("invalid JSON")
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		return fmt.Errorf("invalid trailing JSON data")
	}
	return validateJSONSchemaValue(value, schema, "root")
}

func validateJSONSchemaValue(value any, schema map[string]any, path string) error {
	typeName, _ := schema["type"].(string)
	switch typeName {
	case "object":
		object, ok := value.(map[string]any)
		if !ok {
			return fmt.Errorf("%s must be an object", path)
		}
		properties, _ := schema["properties"].(map[string]any)
		optional := schemaStringSlice(schema[optionalKeyword])
		for _, required := range schemaStringSlice(schema["required"]) {
			if _, exists := object[required]; !exists && !slices.Contains(optional, required) {
				return fmt.Errorf("%s.%s is required", path, required)
			}
		}
		for key, child := range object {
			childSchema, exists := properties[key]
			if !exists {
				if additional, strict := schema["additionalProperties"].(bool); strict && !additional {
					return fmt.Errorf("%s.%s is not allowed", path, key)
				}
				continue
			}
			typedSchema, ok := childSchema.(map[string]any)
			if !ok {
				continue
			}
			if err := validateJSONSchemaValue(child, typedSchema, path+"."+key); err != nil {
				return err
			}
		}
	case "array":
		items, ok := value.([]any)
		if !ok {
			return fmt.Errorf("%s must be an array", path)
		}
		itemSchema, _ := schema["items"].(map[string]any)
		for index, item := range items {
			if err := validateJSONSchemaValue(item, itemSchema, fmt.Sprintf("%s[%d]", path, index)); err != nil {
				return err
			}
		}
	case "string":
		if _, ok := value.(string); !ok {
			return fmt.Errorf("%s must be a string", path)
		}
	case "boolean":
		if _, ok := value.(bool); !ok {
			return fmt.Errorf("%s must be a boolean", path)
		}
	case "number":
		if _, ok := value.(json.Number); !ok {
			return fmt.Errorf("%s must be a number", path)
		}
	case "integer":
		number, ok := value.(json.Number)
		if !ok || strings.ContainsAny(number.String(), ".eE") {
			return fmt.Errorf("%s must be an integer", path)
		}
	}
	if allowed := schemaStringSlice(schema["enum"]); len(allowed) > 0 {
		candidate, ok := value.(string)
		if !ok || !slices.Contains(allowed, candidate) {
			return fmt.Errorf("%s has an unsupported value", path)
		}
	}
	return nil
}

func schemaStringSlice(value any) []string {
	switch values := value.(type) {
	case []string:
		return values
	case []any:
		out := make([]string, 0, len(values))
		for _, value := range values {
			if text, ok := value.(string); ok {
				out = append(out, text)
			}
		}
		return out
	default:
		return nil
	}
}
