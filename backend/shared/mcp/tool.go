// Package mcp provides the LinearBits MCP transport, server, client, and tool contracts.
// Authentication and domain access checks belong to the composing application.
package mcp

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"strings"
	"unicode/utf8"
)

// A Tool is bound to the authenticated member for one request. Scope and Run
// are server-only. Clients cannot select a profile through tool arguments.
type Tool struct {
	Name         string                                             `json:"name"`
	Title        string                                             `json:"title,omitempty"`
	Description  string                                             `json:"description"`
	InputSchema  Schema                                             `json:"inputSchema"`
	OutputSchema *Schema                                            `json:"outputSchema,omitempty"`
	Annotations  Hints                                              `json:"annotations"`
	Scope        string                                             `json:"-"`
	Run          func(context.Context, map[string]any) (any, error) `json:"-"`
}

// Hints describes tool behavioral metadata per the MCP specification.
type Hints struct {
	ReadOnly    bool `json:"readOnlyHint"`
	Destructive bool `json:"destructiveHint"`
	Idempotent  bool `json:"idempotentHint"`
	OpenWorld   bool `json:"openWorldHint"`
}

// ReadOnly returns standard annotations for non-mutating, idempotent tools.
func ReadOnly() Hints { return Hints{ReadOnly: true, Idempotent: true} }

// UserError carries a safe, actionable message. All other errors are private.
type UserError string

func (e UserError) Error() string { return string(e) }

// ContentBlock represents a single MCP content item returned by tools/call.
type ContentBlock struct {
	Type        string            `json:"type"`
	Text        string            `json:"text,omitempty"`
	URI         string            `json:"uri,omitempty"`
	Name        string            `json:"name,omitempty"`
	Title       string            `json:"title,omitempty"`
	Description string            `json:"description,omitempty"`
	MIMEType    string            `json:"mimeType,omitempty"`
	Resource    *ResourceContents `json:"resource,omitempty"`
}

// CallResult is an optional rich result a tool's Run function can return to
// emit multiple content blocks (e.g. text + resource_link) alongside structuredContent.
type CallResult struct {
	Content           []ContentBlock  `json:"content"`
	StructuredContent json.RawMessage `json:"structuredContent,omitempty"`
	IsError           bool            `json:"isError"`
}

// ResourceLink constructs a resource_link ContentBlock for tool responses.
func ResourceLink(uri, name, title, description, mimeType string) ContentBlock {
	return ContentBlock{
		Type:        "resource_link",
		URI:         uri,
		Name:        name,
		Title:       title,
		Description: description,
		MIMEType:    mimeType,
	}
}

// Schema defines a bounded subset of JSON Schema used for both advertising
// and strictly validating tool inputs and outputs.
type Schema struct {
	Type                 string   `json:"type"`
	Properties           Fields   `json:"properties,omitempty"`
	Required             []string `json:"required,omitempty"`
	AdditionalProperties bool     `json:"additionalProperties"`
}

// Fields maps JSON property names to Field definitions.
type Fields map[string]Field

// Field defines a single JSON Schema property.
type Field struct {
	Type                 string   `json:"type"`
	Description          string   `json:"description,omitempty"`
	Min                  *int     `json:"minimum,omitempty"`
	Max                  *int     `json:"maximum,omitempty"`
	MinNum               *float64 `json:"-"`
	MaxNum               *float64 `json:"-"`
	MinLength            int      `json:"minLength,omitempty"`
	MaxLength            int      `json:"maxLength,omitempty"`
	Enum                 []string `json:"enum,omitempty"`
	Default              any      `json:"default,omitempty"`
	Items                *Field   `json:"items,omitempty"`
	MinItems             *int     `json:"minItems,omitempty"`
	MaxItems             *int     `json:"maxItems,omitempty"`
	Properties           Fields   `json:"properties,omitempty"`
	Required             []string `json:"required,omitempty"`
	AdditionalProperties *bool    `json:"additionalProperties,omitempty"`
}

// MarshalJSON ensures MinNum/MaxNum serialize as JSON Schema minimum/maximum
// when integer Min/Max are not set.
func (f Field) MarshalJSON() ([]byte, error) {
	type alias Field
	if f.Min == nil && f.Max == nil && (f.MinNum != nil || f.MaxNum != nil) {
		out := struct {
			alias
			MinNum *float64 `json:"minimum,omitempty"`
			MaxNum *float64 `json:"maximum,omitempty"`
		}{
			alias:  alias(f),
			MinNum: f.MinNum,
			MaxNum: f.MaxNum,
		}
		return json.Marshal(out)
	}
	return json.Marshal(alias(f))
}

// Input builds an object Schema with additionalProperties=false.
func Input(fields Fields, required ...string) Schema {
	if fields == nil {
		fields = Fields{}
	}
	return Schema{Type: "object", Properties: fields, Required: required}
}

// Integer builds a bounded integer Field.
func Integer(minVal, maxVal int) Field { return Field{Type: "integer", Min: &minVal, Max: &maxVal} }

// Number builds a bounded floating-point Field.
func Number(description string, minVal, maxVal float64) Field {
	return Field{Type: "number", Description: description, MinNum: &minVal, MaxNum: &maxVal}
}

// Text builds a nonempty string Field bounded by maxLength runes.
func Text(description string, maxLength int) Field {
	return Field{Type: "string", Description: description, MinLength: 1, MaxLength: maxLength}
}

// OptionalText builds a string Field where empty strings are allowed up to maxLength runes.
func OptionalText(description string, maxLength int) Field {
	return Field{Type: "string", Description: description, MinLength: 0, MaxLength: maxLength}
}

// Choice builds a string enum Field.
func Choice(options ...string) Field { return Field{Type: "string", Enum: options} }

// Bool builds a boolean Field.
func Bool(description string) Field { return Field{Type: "boolean", Description: description} }

// Array builds a bounded array Field.
func Array(description string, items Field, minItems, maxItems int) Field {
	return Field{
		Type:        "array",
		Description: description,
		Items:       &items,
		MinItems:    &minItems,
		MaxItems:    &maxItems,
	}
}

// Object builds a bounded nested object Field with additionalProperties=false.
func Object(description string, props Fields, required ...string) Field {
	if props == nil {
		props = Fields{}
	}
	disallow := false
	return Field{
		Type:                 "object",
		Description:          description,
		Properties:           props,
		Required:             required,
		AdditionalProperties: &disallow,
	}
}

// AnyObject builds an object Field that accepts arbitrary key/value properties.
// Domain handlers must validate the object's contents strictly.
func AnyObject(description string) Field {
	allow := true
	return Field{
		Type:                 "object",
		Description:          description,
		AdditionalProperties: &allow,
	}
}

const maxSchemaDepth = 6

// Validate checks arguments against the tool input schema.
func (s Schema) Validate(args map[string]any) error {
	return s.validate(args)
}

func (s Schema) validate(args map[string]any) error {
	return validateObject(args, s.Properties, s.Required, false, 0)
}

func validateObject(args map[string]any, props Fields, required []string, allowExtra bool, depth int) error {
	if depth > maxSchemaDepth {
		return fmt.Errorf("input nesting exceeds maximum depth")
	}
	for _, key := range required {
		if _, ok := args[key]; !ok {
			return fmt.Errorf("missing required argument %s", key)
		}
	}
	for key, value := range args {
		field, ok := props[key]
		if !ok {
			if allowExtra {
				continue
			}
			return fmt.Errorf("unexpected argument, check the tool input schema")
		}
		if err := validateField(key, field, value, depth+1); err != nil {
			return err
		}
	}
	return nil
}

func validateField(key string, field Field, value any, depth int) error {
	if depth > maxSchemaDepth {
		return fmt.Errorf("input nesting exceeds maximum depth")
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
	case "number":
		n, ok := value.(float64)
		if !ok || math.IsNaN(n) || math.IsInf(n, 0) {
			return fmt.Errorf("%s must be a finite number", key)
		}
		if field.MinNum != nil && n < *field.MinNum {
			return fmt.Errorf("%s must be at least %g", key, *field.MinNum)
		}
		if field.MaxNum != nil && n > *field.MaxNum {
			return fmt.Errorf("%s must be at most %g", key, *field.MaxNum)
		}
	case "boolean":
		if _, ok := value.(bool); !ok {
			return fmt.Errorf("%s must be a boolean", key)
		}
	case "string":
		v, ok := value.(string)
		if !ok || strings.ContainsRune(v, 0) {
			return fmt.Errorf("%s must be a valid string", key)
		}
		if field.MinLength > 0 && strings.TrimSpace(v) == "" {
			return fmt.Errorf("%s must be a nonempty string", key)
		}
		if len(field.Enum) > 0 && !slices.Contains(field.Enum, v) {
			return fmt.Errorf("%s must be one of %s", key, strings.Join(field.Enum, ", "))
		}
		if field.MaxLength > 0 && (utf8.RuneCountInString(strings.TrimSpace(v)) < field.MinLength || utf8.RuneCountInString(v) > field.MaxLength) {
			return fmt.Errorf("%s must be between %d and %d characters", key, field.MinLength, field.MaxLength)
		}
	case "array":
		items, ok := value.([]any)
		if !ok {
			return fmt.Errorf("%s must be an array", key)
		}
		if field.MinItems != nil && len(items) < *field.MinItems {
			return fmt.Errorf("%s must have at least %d items", key, *field.MinItems)
		}
		if field.MaxItems != nil && len(items) > *field.MaxItems {
			return fmt.Errorf("%s must have at most %d items", key, *field.MaxItems)
		}
		if field.Items != nil {
			for i, item := range items {
				if err := validateField(fmt.Sprintf("%s[%d]", key, i), *field.Items, item, depth+1); err != nil {
					return err
				}
			}
		}
	case "object":
		obj, ok := value.(map[string]any)
		if !ok || obj == nil {
			return fmt.Errorf("%s must be an object", key)
		}
		allowExtra := field.AdditionalProperties != nil && *field.AdditionalProperties
		if err := validateObject(obj, field.Properties, field.Required, allowExtra, depth+1); err != nil {
			return err
		}
	default:
		return fmt.Errorf("unsupported argument type")
	}
	return nil
}

type (
	progressContextKey struct{}
	scopesContextKey   struct{}
)

// WithScopes attaches the caller's granted MCP scopes to ctx so handlers can
// enforce optional cross-scope behaviors (e.g. unredacting contact PII only
// when profile:read is also granted).
func WithScopes(ctx context.Context, scopes []string) context.Context {
	if len(scopes) == 0 {
		return ctx
	}
	copied := slices.Clone(scopes)
	return context.WithValue(ctx, scopesContextKey{}, copied)
}

// HasScope reports whether the current MCP request holds scope.
func HasScope(ctx context.Context, scope string) bool {
	if scope == "" {
		return false
	}
	scopes, _ := ctx.Value(scopesContextKey{}).([]string)
	return slices.Contains(scopes, scope)
}

// ProgressNotifier emits progress or log notifications during a tool call.
type ProgressNotifier interface {
	ReportProgress(progress, total float64, message string)
	Log(level, logger string, data any)
}

// WithProgressNotifier attaches a ProgressNotifier to ctx.
func WithProgressNotifier(ctx context.Context, n ProgressNotifier) context.Context {
	if n == nil {
		return ctx
	}
	return context.WithValue(ctx, progressContextKey{}, n)
}

// ReportProgress emits a notifications/progress event if the request negotiated SSE streaming.
func ReportProgress(ctx context.Context, progress, total float64, message string) {
	if n, ok := ctx.Value(progressContextKey{}).(ProgressNotifier); ok && n != nil {
		n.ReportProgress(progress, total, message)
	}
}

// Log emits a notifications/message event if the request negotiated SSE streaming.
func Log(ctx context.Context, level, logger string, data any) {
	if n, ok := ctx.Value(progressContextKey{}).(ProgressNotifier); ok && n != nil {
		n.Log(level, logger, data)
	}
}
