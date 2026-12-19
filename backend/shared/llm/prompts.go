package llm

import (
	"context"
	"encoding/json"
	"fmt"
)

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

// resumeParseSchema is the mapping schema plus the headings the résumé itself
// uses ("Selected Product Development"), which the caller moves into
// presentation.sectionTitles so templates and exports print them as written.
var resumeParseSchema = func() map[string]any {
	properties := map[string]any{}
	for key, value := range resumeMappingSchema["properties"].(map[string]any) {
		properties[key] = value
	}
	// Every page section can carry its own heading ("Honors & Awards"); a key
	// missing here would fail the whole parse for a model answering without
	// the schema. sectionOrder carries no enum for the same reason: the caller
	// keeps only known ids.
	titleKeys := []string{"summary", "skills", "experience", "projects", "education", "certifications", "awards", "publications", "languages"}
	titleProps := map[string]any{}
	for _, key := range titleKeys {
		titleProps[key] = map[string]any{"type": "string"}
	}
	properties["sectionTitles"] = map[string]any{
		"type":                 "object",
		"properties":           titleProps,
		"required":             titleKeys,
		optionalKeyword:        titleKeys,
		"additionalProperties": false,
	}
	properties["sectionOrder"] = map[string]any{
		"type":  "array",
		"items": map[string]any{"type": "string"},
	}
	properties["templateId"] = map[string]any{
		"type": "string",
	}
	required := append([]string{}, resumeMappingSchema["required"].([]string)...)
	return map[string]any{
		"type":                 "object",
		"properties":           properties,
		"required":             append(required, "sectionTitles", "sectionOrder", "templateId"),
		optionalKeyword:        []string{"sectionTitles", "sectionOrder", "templateId"},
		"additionalProperties": false,
	}
}()

const resumeParseInstructions = `Parse this resume into structured JSON, field by field, so every part is stored typed (never as one blob of text).
Rules:
- Copy text exactly as written: do not reword, summarise, correct or invent anything. Missing data is an empty string or empty array.
- contact.name is the person's full name.
- contact.headline is the professional title/role line directly under or beside the name (for example "Senior Software Engineer" or "Staff Product Manager"). If the resume has no explicit title line under the name, leave contact.headline empty rather than inventing one, OR if a clear role headline sits in the top header block, capture it verbatim — never drop it.
- contact.tagline is a short specialization/focus line under the headline (for example "Java Full Stack | Product Delivery | React | AWS"), or empty string if absent.
- contact.location is the city/state/country or "Remote" from the header/contact block — NEVER omit contact.location when a location appears in the header or contact line. contact.email and contact.phone come from the contact block; contact.links are URLs or domains (LinkedIn, GitHub, portfolio).
- summary is the summary/profile paragraph (never put contact.headline into summary).
- Join soft line wraps within a paragraph or bullet with spaces. Keep the original words, spelling and punctuation.
- experience: one entry per role in the order shown. A PDF may put the title, dates, employer and location on separate lines or in separate columns. Group them into the same role. A date range is never an employer, and a continuation line is not a new job. role is the job title, company the employer, location the city/state/country of that job (if stated), start and end as written ("April 2018", "June 2026", "Present"). bullets are the role's bullet points, each verbatim, in order.
- projects: entries from project/product sections (also "Selected Product Development", "Side Projects", etc.). name is the project name; role is the text beside it after a separator (for example "Independent Product Development"); link is a URL or domain on its line; tags are the technologies listed with it, written exactly as the resume writes them ("React, Go, PostgreSQL" gives ["React", "Go", "PostgreSQL"]); bullets verbatim.
- skills: one entry per individual skill. When skills are written as "Category: a, b, c", every item gets that category exactly as written (for example "Backend and Data") and its own entry; never put a category label inside a skill name. Keep compound items such as "Python/Flask" or "ECS/Fargate" as one skill. weight 1. tags are lowercase keywords.
- education: one entry per degree. degree as written ("M.S., Computer Science"), school, location, end = the year or end date, start if given, details for honours/coursework.
- certifications: array of objects {"name": "...", "issuer": "...", "date": "...", "url": "..."}.
- awards, publications, languages: arrays of strings, one entry per item.
- sectionTitles: each section's heading exactly as the resume prints it (for example summary "Professional Summary", projects "Selected Product Development", experience "Professional Experience", skills "Technical Skills"); empty string when the section has no heading or does not exist.
- sectionOrder: the sections in the order the resume prints them, using these ids: summary, skills, experience, projects, education, certifications, awards, publications, languages (only sections that exist).
- templateId: pick the single best clean template id for this resume's style from: "classic", "classic-serif", "ivy", "compact", "executive", "modern", "minimal", "faang", "academic", "product", "editorial", "swiss", "slate", "mono", "atlas", "horizon", "timeline", "bold", "elegant", "cascade". Default to "classic" for traditional resumes or "modern" for contemporary tech/design resumes.
- bullet tags and skill tags (not project tags): lowercase technology/skill keywords inferred from the text (java, react, aws, kafka...).
`

const resumeParseSchemaShape = `Output a single JSON object matching this exact schema (no extra keys, use "" or [] for missing values):
{
  "contact": {"name": "", "headline": "", "tagline": "", "email": "", "phone": "", "location": "", "links": [""]},
  "summary": "",
  "skills": [{"name": "", "category": "", "tags": [""], "weight": 1}],
  "experience": [{"company": "", "role": "", "location": "", "start": "", "end": "", "bullets": [{"text": "", "tags": [""]}]}],
  "projects": [{"name": "", "role": "", "link": "", "tags": [""], "bullets": [{"text": "", "tags": [""]}]}],
  "education": [{"school": "", "degree": "", "location": "", "start": "", "end": "", "details": ""}],
  "certifications": [{"name": "", "issuer": "", "date": "", "url": ""}],
  "awards": [""],
  "publications": [""],
  "languages": [""],
  "sectionTitles": {"summary": "", "skills": "", "experience": "", "projects": "", "education": "", "certifications": "", "awards": "", "publications": "", "languages": ""},
  "sectionOrder": ["summary", "skills", "experience", "projects", "education"],
  "templateId": "classic"
}
`

func errNotConfigured() error {
	return fmt.Errorf("AI client not configured (connect an LLM provider in Settings → AI)")
}

// NotConfigured is the error a prompt built outside this package returns for
// a client with no key, so every caller shows the same message.
func NotConfigured() error { return errNotConfigured() }

// ResumeMappingSchema is the JSON schema of a structured résumé mapping, for
// prompts outside this package that ask the model to return one.
func ResumeMappingSchema() map[string]any { return resumeMappingSchema }

const parseResumeMaxTokens = 8192

// ParseResume turns raw resume text into a structured JSON mapping.
func (c *Client) ParseResume(ctx context.Context, rawText string) (json.RawMessage, error) {
	res, err := c.ParseResumeWithUsage(ctx, rawText)
	if err != nil {
		return nil, err
	}
	return res.Raw, nil
}

// ParseResumeWithUsage turns raw resume text into a structured JSON mapping
// and returns the upstream provider's token usage for accurate telemetry.
func (c *Client) ParseResumeWithUsage(ctx context.Context, rawText string) (JSONResult, error) {
	if !c.Enabled() {
		return JSONResult{}, errNotConfigured()
	}
	shape := ""
	if !c.structuredJSON {
		shape = "\n" + resumeParseSchemaShape
	}
	prompt := resumeParseInstructions + shape + "\nResume text:\n\n" + truncate(rawText, 120_000)
	return c.completeJSONWithCache(
		ctx,
		ResumeCoachSystemPrompt,
		prompt,
		"resume_mapping",
		resumeParseSchema,
		parseResumeMaxTokens,
		PromptCacheOptions{},
	)
}
