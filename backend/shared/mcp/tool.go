// Package mcp provides the stateless LinearBits MCP transport and tool contract.
// Authentication and domain access checks belong to the composing application.
package mcp

import (
	"context"
	"fmt"
	"math"
	"slices"
	"strings"
	"unicode/utf8"
)

// A Tool is bound to the authenticated member for one request. Scope and Run
// are server-only. Clients cannot select a profile through tool arguments.
type Tool struct {
	Name        string                                             `json:"name"`
	Title       string                                             `json:"title"`
	Description string                                             `json:"description"`
	InputSchema Schema                                             `json:"inputSchema"`
	Annotations Hints                                              `json:"annotations"`
	Scope       string                                             `json:"-"`
	Run         func(context.Context, map[string]any) (any, error) `json:"-"`
}

type Hints struct {
	ReadOnly    bool `json:"readOnlyHint"`
	Destructive bool `json:"destructiveHint"`
	Idempotent  bool `json:"idempotentHint"`
	OpenWorld   bool `json:"openWorldHint"`
}

func ReadOnly() Hints { return Hints{ReadOnly: true, Idempotent: true} }

// UserError carries a safe, actionable message. All other errors are private.
type UserError string

func (e UserError) Error() string { return string(e) }

// The same small subset of JSON Schema is used for advertising and enforcing
// inputs. There are deliberately no free-form nested objects.
type Schema struct {
	Type                 string   `json:"type"`
	Properties           Fields   `json:"properties"`
	Required             []string `json:"required,omitempty"`
	AdditionalProperties bool     `json:"additionalProperties"`
}
type Fields map[string]Field
type Field struct {
	Type        string   `json:"type"`
	Description string   `json:"description,omitempty"`
	Min         *int     `json:"minimum,omitempty"`
	Max         *int     `json:"maximum,omitempty"`
	MinLength   int      `json:"minLength,omitempty"`
	MaxLength   int      `json:"maxLength,omitempty"`
	Enum        []string `json:"enum,omitempty"`
}

func Input(fields Fields, required ...string) Schema {
	if fields == nil {
		fields = Fields{}
	}
	return Schema{Type: "object", Properties: fields, Required: required}
}
func Integer(min, max int) Field { return Field{Type: "integer", Min: &min, Max: &max} }
func Text(description string, maxLength int) Field {
	return Field{Type: "string", Description: description, MinLength: 1, MaxLength: maxLength}
}
func Choice(options ...string) Field { return Field{Type: "string", Enum: options} }
func Bool(description string) Field  { return Field{Type: "boolean", Description: description} }

func (s Schema) validate(args map[string]any) error {
	for _, key := range s.Required {
		if _, ok := args[key]; !ok {
			return fmt.Errorf("missing required argument %s", key)
		}
	}
	for key, value := range args {
		field, ok := s.Properties[key]
		if !ok {
			return fmt.Errorf("unexpected argument, check the tool input schema")
		}
		switch field.Type {
		case "integer":
			if field.Min == nil || field.Max == nil {
				return fmt.Errorf("integer bounds missing for %s", key)
			}
			n, ok := value.(float64)
			if !ok || math.Trunc(n) != n || n < float64(*field.Min) || n > float64(*field.Max) {
				return fmt.Errorf("%s must be an integer between %d and %d", key, *field.Min, *field.Max)
			}
		case "boolean":
			if _, ok := value.(bool); !ok {
				return fmt.Errorf("%s must be a boolean", key)
			}
		case "string":
			v, ok := value.(string)
			if !ok || strings.ContainsRune(v, 0) || strings.TrimSpace(v) == "" {
				return fmt.Errorf("%s must be a nonempty string", key)
			}
			if len(field.Enum) > 0 && !slices.Contains(field.Enum, v) {
				return fmt.Errorf("%s must be one of %s", key, strings.Join(field.Enum, ", "))
			}
			if field.MaxLength > 0 && (utf8.RuneCountInString(strings.TrimSpace(v)) < field.MinLength || utf8.RuneCountInString(v) > field.MaxLength) {
				return fmt.Errorf("%s must be between %d and %d characters", key, field.MinLength, field.MaxLength)
			}
		default:
			return fmt.Errorf("unsupported argument type")
		}
	}
	return nil
}
