package resumekit

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"path/filepath"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/mlgateway"
)

// The résumé file service (ml/services/resume) has one wire contract and one
// transport. Pad's interview résumé panel and the Jobs résumé pipeline both
// extract text through PythonService so neither keeps a private copy that
// drifts (timeouts, error handling, the format catalog shape).

const (
	DefaultPythonParserBaseURL = "http://127.0.0.1:8091/api"

	// PythonCatalogTimeout bounds the format catalog call. That route sits
	// behind the 10s non-AI transport timeout, so the client deadline has to be
	// shorter to ever fire.
	PythonCatalogTimeout = 5 * time.Second
	// PythonExtractTimeout bounds one hardened text extraction.
	PythonExtractTimeout = 30 * time.Second

	pythonHealthTimeout    = 3 * time.Second
	maxPythonResponseBytes = 8 << 20
)

// ErrPythonParserNotConfigured reports a PythonService with no base URL.
var ErrPythonParserNotConfigured = errors.New("resume python parser is not configured")

// PythonServiceError is a decoded {"error":{"code","message"}} envelope. The
// code separates a deterministic verdict about the file ("this PDF is
// encrypted") from a transient availability problem ("another extraction is
// already running"). The message only ever comes from that envelope: a raw
// error body can echo the uploaded résumé (a traceback, a validation message),
// and these errors are logged.
type PythonServiceError struct {
	Status  int
	Code    string
	Message string
}

func (e *PythonServiceError) Error() string {
	return fmt.Sprintf("resume python service %d %s: %s", e.Status, e.Code, e.Message)
}

// Retryable reports an availability failure rather than a verdict about the
// file. Only these may fall back to the weaker Go extraction path.
func (e *PythonServiceError) Retryable() bool {
	switch e.Code {
	case "extraction_busy", "extraction_timeout", "upload_timeout", "timeout",
		"extraction_failed", "internal_error", "no_parsers", "parser_busy":
		return true
	}
	return e.Status >= 500
}

// PythonExtractResult is one hardened text extraction.
type PythonExtractResult struct {
	Name      string
	FormatID  string
	MediaType string
	SizeBytes int
	Text      string
	Warnings  []string
	Metrics   map[string]float64
}

// PythonFileFormat is the service's FileFormatDescriptor.
type PythonFileFormat struct {
	ID          string   `json:"id"`
	Label       string   `json:"label"`
	Extensions  []string `json:"extensions"`
	MimeTypes   []string `json:"mimeTypes"`
	MaxBytes    int64    `json:"maxBytes"`
	Description string   `json:"description"`
	Limitations []string `json:"limitations"`
}

// PythonFormatCatalog is the service's declared intake surface.
type PythonFormatCatalog struct {
	Formats        []PythonFileFormat `json:"formats"`
	MaxUploadBytes int64              `json:"maxUploadBytes"`
}

// PythonService is the transport to the résumé parser service. Its HTTP client
// carries only an upper bound; every call derives its own deadline from the
// request context so one value is never too long for the catalog and too
// short for a comparison.
type PythonService struct {
	baseURL string
	apiKey  string
	http    *http.Client
}

func newPythonServiceHTTPClient() *http.Client {
	return mlgateway.NewHTTPClient(mlgateway.HTTPClientOptions{
		Timeout:               130 * time.Second,
		ResponseHeaderTimeout: 125 * time.Second,
		DisableRedirects:      true,
	})
}

// NewPythonServiceFromEnv resolves RESUME_PARSER_API_URL (or the ML gateway's
// /resume/api) and RESUME_PARSER_API_KEY.
func NewPythonServiceFromEnv() *PythonService {
	return &PythonService{
		baseURL: mlgateway.ResolveServiceURL("RESUME_PARSER_API_URL", "/resume/api", DefaultPythonParserBaseURL),
		apiKey:  mlgateway.ResolveAPIKey("RESUME_PARSER_API_KEY"),
		http:    newPythonServiceHTTPClient(),
	}
}

// NewPythonService targets baseURL with client (a bounded default when nil).
func NewPythonService(baseURL string, client *http.Client) *PythonService {
	if client == nil {
		client = newPythonServiceHTTPClient()
	}
	return &PythonService{baseURL: strings.TrimRight(strings.TrimSpace(baseURL), "/"), http: client}
}

// Available reports whether a base URL is configured.
func (s *PythonService) Available() bool { return s != nil && s.baseURL != "" }

// BaseURL is the resolved service API root.
func (s *PythonService) BaseURL() string {
	if s == nil {
		return ""
	}
	return s.baseURL
}

// HTTPClient is the client every call goes through.
func (s *PythonService) HTTPClient() *http.Client {
	if s == nil {
		return nil
	}
	return s.http
}

// Ping reports whether the service's /healthz answers 200.
func (s *PythonService) Ping(ctx context.Context) bool {
	if !s.Available() {
		return false
	}
	ctx, cancel := context.WithTimeout(ctx, pythonHealthTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimSuffix(s.baseURL, "/api")+"/healthz", nil)
	if err != nil {
		return false
	}
	s.authorize(req)
	resp, err := s.http.Do(req) //nolint:bodyclose // closed via mlgateway.DrainAndClose below
	if err != nil {
		return false
	}
	defer mlgateway.DrainAndClose(resp.Body)
	return resp.StatusCode == http.StatusOK
}

// ListFormats returns the service's declared intake surface. Callers clamp the
// advertised sizes to their own ceiling before showing them to a user.
func (s *PythonService) ListFormats(ctx context.Context) (PythonFormatCatalog, error) {
	if !s.Available() {
		return PythonFormatCatalog{}, ErrPythonParserNotConfigured
	}
	ctx, cancel := context.WithTimeout(ctx, PythonCatalogTimeout)
	defer cancel()
	var body PythonFormatCatalog
	if err := s.Do(ctx, http.MethodGet, "/formats", "", nil, &body); err != nil {
		return PythonFormatCatalog{}, err
	}
	return body, nil
}

// Extract runs the hardened multi-format extractor: magic-byte spoof detection,
// zip-bomb and PDF-bomb limits, encrypted-document rejection, and per-format
// timeouts that the Go extractors have no equivalent for.
func (s *PythonService) Extract(ctx context.Context, filename, contentType string, data []byte) (PythonExtractResult, error) {
	if !s.Available() {
		return PythonExtractResult{}, ErrPythonParserNotConfigured
	}
	ctx, cancel := context.WithTimeout(ctx, PythonExtractTimeout)
	defer cancel()

	var buf bytes.Buffer
	writer := multipart.NewWriter(&buf)
	header := make(textproto.MIMEHeader)
	// The service reads a single field named "file" and rejects anything else.
	header.Set("Content-Disposition",
		fmt.Sprintf(`form-data; name="file"; filename=%q`, filepath.Base(filename)))
	if trimmedCT := strings.TrimSpace(contentType); trimmedCT != "" {
		if strings.ContainsAny(trimmedCT, "\r\n\x00") {
			return PythonExtractResult{}, errors.New("invalid content type")
		}
		if mediaType, _, err := mime.ParseMediaType(trimmedCT); err == nil && mediaType != "" {
			header.Set("Content-Type", mediaType)
		}
	}
	part, err := writer.CreatePart(header)
	if err != nil {
		return PythonExtractResult{}, err
	}
	if _, err := part.Write(data); err != nil {
		return PythonExtractResult{}, err
	}
	if err := writer.Close(); err != nil {
		return PythonExtractResult{}, err
	}

	var body struct {
		File struct {
			Name      string `json:"name"`
			FormatID  string `json:"formatId"`
			MediaType string `json:"mediaType"`
			SizeBytes int    `json:"sizeBytes"`
		} `json:"file"`
		Text     string             `json:"text"`
		Warnings []string           `json:"warnings"`
		Metrics  map[string]float64 `json:"metrics"`
	}
	if err := s.Do(ctx, http.MethodPost, "/extract", writer.FormDataContentType(), &buf, &body); err != nil {
		return PythonExtractResult{}, err
	}
	return PythonExtractResult{
		Name:      body.File.Name,
		FormatID:  body.File.FormatID,
		MediaType: body.File.MediaType,
		SizeBytes: body.File.SizeBytes,
		Text:      body.Text,
		Warnings:  body.Warnings,
		Metrics:   body.Metrics,
	}, nil
}

// Do performs one call and turns a non-2xx response into a *PythonServiceError
// carrying the service's own error code.
func (s *PythonService) Do(ctx context.Context, method, path, contentType string, body io.Reader, out any) error {
	if !s.Available() {
		return ErrPythonParserNotConfigured
	}
	req, err := http.NewRequestWithContext(ctx, method, s.baseURL+path, body)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/json")
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	s.authorize(req)
	resp, err := s.http.Do(req) //nolint:bodyclose // closed via mlgateway.DrainAndClose below
	if err != nil {
		return fmt.Errorf("resume Python parser: %w", err)
	}
	defer mlgateway.DrainAndClose(resp.Body)
	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxPythonResponseBytes))
	if err != nil {
		return err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return pythonServiceError(resp.StatusCode, raw)
	}
	if out == nil {
		return nil
	}
	if err := json.Unmarshal(raw, out); err != nil {
		return fmt.Errorf("decode resume Python parser: %w", err)
	}
	return nil
}

func (s *PythonService) authorize(req *http.Request) {
	if key := strings.TrimSpace(s.apiKey); key != "" {
		req.Header.Set("Authorization", "Bearer "+key)
	}
}

func pythonServiceError(status int, raw []byte) *PythonServiceError {
	var envelope struct {
		Error struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
	}
	_ = json.Unmarshal(raw, &envelope)
	code := strings.TrimSpace(envelope.Error.Code)
	message := strings.TrimSpace(envelope.Error.Message)
	if code == "" {
		code = "service_error"
	}
	if message == "" {
		message = http.StatusText(status)
	}
	return &PythonServiceError{Status: status, Code: code, Message: message}
}
