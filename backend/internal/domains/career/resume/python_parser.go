package resume

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/resumekit"
)

const defaultPythonParserTimeout = 30 * time.Second

// PythonParserClient is the interview résumé panel's view of the résumé parser
// service. The wire contract and transport live in shared/resumekit, which the
// Jobs résumé pipeline uses too.
type PythonParserClient struct {
	svc     *resumekit.PythonService
	timeout time.Duration
}

// NewPythonParserClientFromEnv creates a client using environment variables.
func NewPythonParserClientFromEnv() *PythonParserClient {
	return &PythonParserClient{svc: resumekit.NewPythonServiceFromEnv(), timeout: defaultPythonParserTimeout}
}

func newPythonParserClient(baseURL string, client *http.Client, timeout time.Duration) *PythonParserClient {
	return &PythonParserClient{svc: resumekit.NewPythonService(baseURL, client), timeout: timeout}
}

func (c *PythonParserClient) requestTimeout() time.Duration {
	if c == nil || c.timeout <= 0 {
		return defaultPythonParserTimeout
	}
	return c.timeout
}

// Ping checks if the Python ML service is reachable and healthy.
func (c *PythonParserClient) Ping(ctx context.Context) bool {
	return c != nil && c.svc.Ping(ctx)
}

// ListParsers queries the service's parser catalog or falls back to the built-in one.
func (c *PythonParserClient) ListParsers(ctx context.Context) []resumekit.ParserDescriptor {
	if c != nil {
		if parsers, err := c.svc.ListParsers(ctx); err == nil {
			active := parsers[:0]
			for _, descriptor := range parsers {
				if !retiredLocalParser(descriptor.ID) {
					active = append(active, descriptor)
				}
			}
			if len(active) > 0 {
				return active
			}
		}
	}
	return DefaultParsers()
}

// ListFormats queries the service's format catalog or falls back to the built-in one.
func (c *PythonParserClient) ListFormats(ctx context.Context) []resumekit.FileFormatDescriptor {
	if c != nil {
		if catalog, err := c.svc.ListFormats(ctx); err == nil && len(catalog.Formats) > 0 {
			formats := make([]resumekit.FileFormatDescriptor, 0, len(catalog.Formats))
			for _, f := range catalog.Formats {
				formats = append(formats, resumekit.FileFormatDescriptor{
					ID:          f.ID,
					Label:       f.Label,
					Extensions:  f.Extensions,
					MimeTypes:   f.MimeTypes,
					MaxBytes:    int(f.MaxBytes),
					Description: f.Description,
					Limitations: strings.Join(f.Limitations, " "),
				})
			}
			return formats
		}
	}
	return DefaultFormats()
}

// DefaultParsers returns the canonical parser catalog matching ml/services/resume.
func DefaultParsers() []resumekit.ParserDescriptor {
	return []resumekit.ParserDescriptor{
		{
			ID:          "unified-v1",
			Name:        "Unified Resume Parser",
			Version:     "1.0.0",
			Kind:        "heuristic",
			Description: "Combines layout rules with curated skill and education extraction.",
			Capabilities: []string{
				"contact", "summary", "skills", "experience", "education", "projects", "certifications", "languages",
			},
		},
		{
			ID:          "layout-v1",
			Name:        "Section & Timeline Parser",
			Version:     "1.0.0",
			Kind:        "heuristic",
			Description: "Prioritizes document hierarchy, date ranges, and bullet indentation for chronological engineering resumes.",
			Capabilities: []string{
				"contact", "summary", "skills", "experience", "education", "projects", "certifications", "languages",
			},
		},
	}
}

// DefaultFormats returns the supported file formats matching ml/services/resume.
func DefaultFormats() []resumekit.FileFormatDescriptor {
	return []resumekit.FileFormatDescriptor{
		{
			ID:          "pdf",
			Label:       "PDF Document",
			Extensions:  []string{".pdf"},
			MimeTypes:   []string{"application/pdf"},
			MaxBytes:    10 * 1024 * 1024,
			Description: "Selectable-text PDF resumes with multi-column and table recovery.",
		},
		{
			ID:          "docx",
			Label:       "Word Document (.docx)",
			Extensions:  []string{".docx"},
			MimeTypes:   []string{"application/vnd.openxmlformats-officedocument.wordprocessingml.document"},
			MaxBytes:    10 * 1024 * 1024,
			Description: "Modern OpenXML Word documents including headers, footers, and tables.",
		},
		{
			ID:          "txt",
			Label:       "Plain Text / Markdown",
			Extensions:  []string{".txt", ".md", ".markdown"},
			MimeTypes:   []string{"text/plain", "text/markdown"},
			MaxBytes:    2 * 1024 * 1024,
			Description: "UTF-8 plain text or Markdown resumes.",
		},
		{
			ID:          "rtf",
			Label:       "Rich Text Format (.rtf)",
			Extensions:  []string{".rtf"},
			MimeTypes:   []string{"application/rtf", "text/rtf"},
			MaxBytes:    5 * 1024 * 1024,
			Description: "Rich Text Format exports from word processors.",
		},
		{
			ID:          "odt",
			Label:       "OpenDocument Text (.odt)",
			Extensions:  []string{".odt"},
			MimeTypes:   []string{"application/vnd.oasis.opendocument.text"},
			MaxBytes:    10 * 1024 * 1024,
			Description: "LibreOffice / OpenDocument resumes.",
		},
	}
}

// ExtractText runs the service's hardened extractor and returns the plain text.
func (c *PythonParserClient) ExtractText(ctx context.Context, filename string, data []byte) (string, error) {
	if c == nil {
		return "", resumekit.ErrPythonParserNotConfigured
	}
	res, err := c.svc.Extract(ctx, filename, "application/octet-stream", data)
	if err != nil {
		return "", fmt.Errorf("python extract: %w", err)
	}
	return res.Text, nil
}

func retiredLocalParser(id string) bool {
	switch id {
	case "spacy-v1", "spark-nlp-v1", "education-ner-v1", "skills-ner-v1", "sections-v1":
		return true
	}
	return false
}

// ParseText sends text to the service's /parse and returns the parsed résumé
// mapping and diagnostics.
func (c *PythonParserClient) ParseText(ctx context.Context, text string, parserID string) (*resumekit.ResumeMapping, map[string]any, error) {
	if retiredLocalParser(parserID) {
		return nil, nil, fmt.Errorf("resume parser %q was retired", parserID)
	}
	if c == nil {
		return nil, nil, resumekit.ErrPythonParserNotConfigured
	}
	if parserID == "" {
		parserID = resumekit.DefaultPythonParserID
	}
	ctx, cancel := context.WithTimeout(ctx, c.requestTimeout())
	defer cancel()

	text, _ = resumekit.TruncateForPythonParse(text)
	var pyResp struct {
		Results []struct {
			Resume      resumekit.PythonParsedResume `json:"resume"`
			Diagnostics map[string]any               `json:"diagnostics"`
		} `json:"results"`
	}
	if err := c.svc.PostJSON(ctx, "/parse", map[string]any{"text": text, "parserIds": []string{parserID}}, &pyResp); err != nil {
		return nil, nil, fmt.Errorf("python parse: %w", err)
	}
	if len(pyResp.Results) == 0 {
		return nil, nil, errors.New("empty parse result from python service")
	}

	first := pyResp.Results[0]
	parsed := first.Resume
	parsed.Normalize()
	mapping := &resumekit.ResumeMapping{
		Contact: resumekit.ContactInfo{
			Name:     parsed.Name,
			Email:    parsed.Email,
			Phone:    parsed.Phone,
			Location: parsed.Location,
			Links:    parsed.Links,
		},
		Headline:       parsed.Headline,
		Summary:        parsed.Summary,
		Skills:         parsed.Skills,
		Certifications: parsed.Certifications,
		Awards:         parsed.Awards,
		Publications:   parsed.Publications,
		Languages:      parsed.Languages,
	}
	for _, exp := range parsed.Experience {
		entry := resumekit.ExperienceEntry{
			Company:    exp.Company,
			Role:       exp.Role,
			Location:   exp.Location,
			Start:      exp.StartDate,
			End:        exp.EndDate,
			Current:    exp.Current,
			Highlights: exp.Highlights,
			Bullets:    make([]resumekit.ExperienceBullet, 0, len(exp.Highlights)),
		}
		for _, h := range exp.Highlights {
			entry.Bullets = append(entry.Bullets, resumekit.ExperienceBullet{Text: h})
		}
		mapping.Experience = append(mapping.Experience, entry)
	}
	for _, edu := range parsed.Education {
		mapping.Education = append(mapping.Education, resumekit.EducationEntry{
			School:   edu.Institution,
			Degree:   edu.Degree,
			Field:    edu.Field,
			Location: edu.Location,
			Start:    edu.StartDate,
			End:      edu.EndDate,
		})
	}
	for _, proj := range parsed.Projects {
		mapping.Projects = append(mapping.Projects, resumekit.ProjectEntry{
			Name:         proj.Name,
			Description:  proj.Description,
			Technologies: proj.Technologies,
			Link:         proj.Link,
		})
	}

	// Normalize snake_case diagnostic keys to camelCase as well.
	diag := first.Diagnostics
	if diag != nil {
		if v, ok := diag["recognized_sections"]; ok && diag["recognizedSections"] == nil {
			diag["recognizedSections"] = v
		}
		if v, ok := diag["missing_fields"]; ok && diag["missingFields"] == nil {
			diag["missingFields"] = v
		}
		if v, ok := diag["duration_ms"]; ok && diag["durationMs"] == nil {
			diag["durationMs"] = v
		}
	}
	return mapping, diag, nil
}
