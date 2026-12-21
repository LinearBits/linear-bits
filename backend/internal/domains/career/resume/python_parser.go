package resume

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/shared/resumekit"
)

// PythonParserClient is the interview résumé panel's view of the résumé file
// service, which turns an uploaded file into text. The wire contract and
// transport live in shared/resumekit, which the Jobs résumé pipeline uses too.
type PythonParserClient struct {
	svc *resumekit.PythonService
}

// NewPythonParserClientFromEnv creates a client using environment variables.
func NewPythonParserClientFromEnv() *PythonParserClient {
	return &PythonParserClient{svc: resumekit.NewPythonServiceFromEnv()}
}

func newPythonParserClient(baseURL string, client *http.Client) *PythonParserClient {
	return &PythonParserClient{svc: resumekit.NewPythonService(baseURL, client)}
}

// Ping checks if the Python ML service is reachable and healthy.
func (c *PythonParserClient) Ping(ctx context.Context) bool {
	return c != nil && c.svc.Ping(ctx)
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
