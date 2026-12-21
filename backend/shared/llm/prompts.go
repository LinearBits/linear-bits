package llm

import "errors"

var resumeMappingSchema = map[string]any{
	"type": "object",
	"properties": map[string]any{
		"contact": map[string]any{
			"type": "object",
			"properties": map[string]any{
				"name":     map[string]any{"type": "string"},
				"headline": map[string]any{"type": "string"},
				"tagline":  map[string]any{"type": "string"},
				"email":    map[string]any{"type": "string"},
				"phone":    map[string]any{"type": "string"},
				"location": map[string]any{"type": "string"},
				"links":    map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
			},
			"required":             []string{"name", "headline", "tagline", "email", "phone", "location", "links"},
			optionalKeyword:        []string{"headline", "tagline"},
			"additionalProperties": false,
		},
		"summary": map[string]any{"type": "string"},
		"skills": map[string]any{
			"type": "array",
			"items": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"name":     map[string]any{"type": "string"},
					"category": map[string]any{"type": "string"},
					"tags":     map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
					"weight":   map[string]any{"type": "number"},
				},
				"required":             []string{"name", "category", "tags", "weight"},
				"additionalProperties": false,
			},
		},
		"experience": map[string]any{
			"type": "array",
			"items": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"company":  map[string]any{"type": "string"},
					"role":     map[string]any{"type": "string"},
					"location": map[string]any{"type": "string"},
					"start":    map[string]any{"type": "string"},
					"end":      map[string]any{"type": "string"},
					"bullets": map[string]any{
						"type": "array",
						"items": map[string]any{
							"type": "object",
							"properties": map[string]any{
								"text": map[string]any{"type": "string"},
								"tags": map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
							},
							"required":             []string{"text", "tags"},
							"additionalProperties": false,
						},
					},
				},
				"required":             []string{"company", "role", "location", "start", "end", "bullets"},
				optionalKeyword:        []string{"location"},
				"additionalProperties": false,
			},
		},
		"projects": map[string]any{
			"type": "array",
			"items": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"name": map[string]any{"type": "string"},
					"role": map[string]any{"type": "string"},
					"link": map[string]any{"type": "string"},
					"tags": map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
					"bullets": map[string]any{
						"type": "array",
						"items": map[string]any{
							"type": "object",
							"properties": map[string]any{
								"text": map[string]any{"type": "string"},
								"tags": map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
							},
							"required":             []string{"text", "tags"},
							"additionalProperties": false,
						},
					},
				},
				"required":             []string{"name", "role", "link", "tags", "bullets"},
				optionalKeyword:        []string{"role", "link"},
				"additionalProperties": false,
			},
		},
		"education": map[string]any{
			"type": "array",
			"items": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"school":   map[string]any{"type": "string"},
					"degree":   map[string]any{"type": "string"},
					"location": map[string]any{"type": "string"},
					"start":    map[string]any{"type": "string"},
					"end":      map[string]any{"type": "string"},
					"details":  map[string]any{"type": "string"},
				},
				"required":             []string{"school", "degree", "location", "start", "end", "details"},
				optionalKeyword:        []string{"location"},
				"additionalProperties": false,
			},
		},
		"certifications": map[string]any{
			"type": "array",
			"items": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"name":   map[string]any{"type": "string"},
					"issuer": map[string]any{"type": "string"},
					"date":   map[string]any{"type": "string"},
					"url":    map[string]any{"type": "string"},
				},
				"required":             []string{"name", "issuer", "date", "url"},
				"additionalProperties": false,
			},
		},
		"awards": map[string]any{
			"type":  "array",
			"items": map[string]any{"type": "string"},
		},
		"publications": map[string]any{
			"type":  "array",
			"items": map[string]any{"type": "string"},
		},
		"languages": map[string]any{
			"type":  "array",
			"items": map[string]any{"type": "string"},
		},
	},
	"required":             []string{"contact", "summary", "skills", "experience", "projects", "education", "certifications", "awards", "publications", "languages"},
	"additionalProperties": false,
}

// ErrNotConfigured is what every AI call returns for a client with no key.
var ErrNotConfigured = errors.New("AI client not configured (connect an LLM provider in Settings → AI)")

func errNotConfigured() error { return ErrNotConfigured }

// NotConfigured is the error a prompt built outside this package returns for
// a client with no key, so every caller shows the same message.
func NotConfigured() error { return ErrNotConfigured }

// ResumeMappingSchema is the JSON schema of a structured résumé mapping, for
// prompts outside this package that ask the model to return one.
func ResumeMappingSchema() map[string]any { return resumeMappingSchema }
