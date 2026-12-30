package resume

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"reflect"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"golang.org/x/sync/singleflight"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	openai "github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/resumekit"
	"github.com/LinearBits/linear-bits/shared/resumeread"
)

const (
	maxResumeFileSize   = 10 * 1024 * 1024 // 10 MiB
	maxResumeTextLength = 400_000          // 400k chars
	// maxResumeFormOverhead is the room a multipart upload gets beyond the
	// file for its boundaries, headers and form fields, as the Jobs upload.
	maxResumeFormOverhead = 512 << 10
)

// Authenticator resolves the authenticated profile from an HTTP request.
// *auth.Handler satisfies this interface.
type Authenticator interface {
	identitykit.Authenticator
	IsImpersonating(ctx context.Context) bool
}

// Handler serves HTTP endpoints for resume parsing, ATS analysis, and experience question coaching.
type Handler struct {
	auth     Authenticator
	python   *PythonParserClient
	aiClient *openai.Client
	reader   resumeread.Reader
	flags    featureflags.Gate
	qs       *resumekit.QuestionService

	// The public health route answers from one parser probe per
	// healthProbeTTL, so a polling loop cannot fan out outbound requests.
	healthMu      sync.Mutex
	healthGroup   singleflight.Group
	healthReady   bool
	healthChecked time.Time
}

const healthProbeTTL = 30 * time.Second

// NewHandler constructs a new Handler. flags says whether the Tech Encyclopedia
// is open: while it is, readings leave widely known software to it.
func NewHandler(authH Authenticator, pyClient *PythonParserClient, aiClient *openai.Client, flags featureflags.Gate) *Handler {
	if pyClient == nil {
		pyClient = NewPythonParserClientFromEnv()
	}
	if aiClient == nil {
		aiClient = openai.NewClient()
	}
	return &Handler{
		auth:     authH,
		python:   pyClient,
		aiClient: aiClient,
		flags:    flags,
		qs:       resumekit.NewQuestionService(aiClient),
	}
}

// Register registers HTTP route handlers.
//
// Route policy table. The UI is feature flagged; API data endpoints require an
// admin-tier session and reject impersonation.
//
//	Route                         Auth                     Policy
//	GET  /api/resume/health       public                   File service probe, cached healthProbeTTL
//	GET  /api/resume/parsers      admin tier               Always empty: reading is the AI provider's job
//	GET  /api/resume/formats      admin tier               Read-only supported file format list
//	POST /api/resume/parse        admin tier               10 MiB multipart / 400k text cap, read by the AI provider only
//	POST /api/resume/questions    admin tier               1 MiB JSON cap, AI coach -> deterministic rubric fallback
//	POST /api/resume/evaluate     admin tier               512 KiB JSON cap, STAR rubric evaluation
func (h *Handler) Register(mux httproute.Router) {
	user := httproute.With(mux, httproute.Access(httproute.User))
	httproute.With(mux, httproute.Access(httproute.Public)).HandleFunc("GET /api/resume/health", h.handleHealth)
	user.HandleFunc("GET /api/resume/parsers", h.handleParsers)
	user.HandleFunc("GET /api/resume/formats", h.handleFormats)
	httproute.With(mux, httproute.Access(httproute.User), httproute.Timeout(httproute.UploadTimeout), httproute.MaxBody(maxResumeFileSize+maxResumeFormOverhead)).
		HandleFunc("POST /api/resume/parse", h.handleParse)
	user.HandleFunc("POST /api/resume/questions", h.handleQuestions)
	user.HandleFunc("POST /api/resume/evaluate", h.handleEvaluate)
}

func (h *Handler) isAuthNil() bool {
	if h == nil || h.auth == nil {
		return true
	}
	v := reflect.ValueOf(h.auth)
	return v.Kind() == reflect.Pointer && v.IsNil()
}

func (h *Handler) requireAdmin(w http.ResponseWriter, r *http.Request) bool {
	if h.isAuthNil() {
		writeResumeError(w, http.StatusUnauthorized, "sign in required to upload, analyze, or practice with your resume")
		return false
	}
	p, status, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if status != 0 {
		if msg == "" {
			msg = "authentication required"
		}
		writeResumeError(w, status, msg)
		return false
	}
	if p == nil || p.IsAnonymous {
		writeResumeError(w, http.StatusUnauthorized, "sign in required to upload, analyze, or practice with your resume")
		return false
	}
	if h.auth.IsImpersonating(r.Context()) || !p.IsAdminTier() {
		writeResumeError(w, http.StatusForbidden, "resume studio is available to admins only")
		return false
	}
	return true
}

// handleHealth is public, so it reports only the parser and never whether an
// AI key is configured.
func (h *Handler) handleHealth(w http.ResponseWriter, r *http.Request) {
	pyReady := h.parserReady(r.Context())

	status := "ready"
	if !pyReady {
		status = "degraded"
	}

	httputil.WriteJSON(w, http.StatusOK, resumekit.ServiceHealth{
		Status:        status,
		PythonMLReady: pyReady,
		Timestamp:     time.Now().UTC(),
	})
}

func (h *Handler) parserReady(ctx context.Context) bool {
	h.healthMu.Lock()
	if !h.healthChecked.IsZero() && time.Since(h.healthChecked) < healthProbeTTL {
		ready := h.healthReady
		h.healthMu.Unlock()
		return ready
	}
	h.healthMu.Unlock()

	v, _, _ := h.healthGroup.Do("parser-ready", func() (any, error) {
		h.healthMu.Lock()
		if !h.healthChecked.IsZero() && time.Since(h.healthChecked) < healthProbeTTL {
			ready := h.healthReady
			h.healthMu.Unlock()
			return ready, nil
		}
		h.healthMu.Unlock()

		// The result is shared for healthProbeTTL, so a caller that hangs up must
		// not record the parser as down; Ping bounds the probe itself.
		ready := h.python.Ping(context.WithoutCancel(ctx))

		h.healthMu.Lock()
		h.healthReady = ready
		h.healthChecked = time.Now()
		h.healthMu.Unlock()
		return ready, nil
	})
	ready, _ := v.(bool)
	return ready
}

type parsersResponse struct {
	Parsers []resumekit.ParserDescriptor `json:"parsers"`
}

type formatsResponse struct {
	Formats []resumekit.FileFormatDescriptor `json:"formats"`
}

type resumeErrorDetail struct {
	Message string `json:"message"`
	Status  int    `json:"status"`
}

type resumeErrorResponse struct {
	Error resumeErrorDetail `json:"error"`
}

func (h *Handler) handleParsers(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, parsersResponse{
		Parsers: []resumekit.ParserDescriptor{},
	})
}

func (h *Handler) handleFormats(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}
	formats := h.python.ListFormats(r.Context())
	httputil.WriteJSON(w, http.StatusOK, formatsResponse{
		Formats: formats,
	})
}

func (h *Handler) handleParse(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}

	ctx := r.Context()
	start := time.Now()

	contentType := r.Header.Get("Content-Type")
	var text string
	var filename string
	var fileBytes []byte

	if strings.HasPrefix(contentType, "multipart/form-data") {
		// ParseMultipartForm spools what does not fit in memory to disk.
		r.Body = http.MaxBytesReader(w, r.Body, maxResumeFileSize+maxResumeFormOverhead)
		//nolint:gosec // G120: r.Body is bounded by http.MaxBytesReader above.
		if err := r.ParseMultipartForm(maxResumeFileSize); err != nil {
			var tooLarge *http.MaxBytesError
			if errors.As(err, &tooLarge) {
				writeResumeError(w, http.StatusRequestEntityTooLarge, "file exceeds maximum allowed size")
				return
			}
			writeResumeError(w, http.StatusBadRequest, "file too large or invalid multipart form")
			return
		}
		if r.MultipartForm != nil {
			defer func() { _ = r.MultipartForm.RemoveAll() }()
		}
		file, header, err := r.FormFile("file")
		if err != nil {
			writeResumeError(w, http.StatusBadRequest, "missing 'file' in multipart form")
			return
		}
		defer file.Close()

		filename = header.Filename
		fileBytes, err = io.ReadAll(io.LimitReader(file, maxResumeFileSize+1))
		if err != nil {
			writeResumeError(w, http.StatusBadRequest, "failed reading uploaded file")
			return
		}
		if len(fileBytes) > maxResumeFileSize {
			writeResumeError(w, http.StatusRequestEntityTooLarge, "file exceeds maximum allowed size")
			return
		}
	} else {
		var req resumekit.ParseResumeRequest
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2*1024*1024)).Decode(&req); err != nil {
			writeResumeDecodeError(w, err)
			return
		}
		text = strings.TrimSpace(req.Text)
		if text == "" {
			writeResumeError(w, http.StatusBadRequest, "text cannot be empty")
			return
		}
	}

	if len(fileBytes) > 0 {
		lowerName := strings.ToLower(filename)
		if strings.HasSuffix(lowerName, ".txt") || strings.HasSuffix(lowerName, ".md") || strings.HasSuffix(lowerName, ".markdown") {
			text = string(fileBytes)
		} else {
			extracted, err := h.python.ExtractText(ctx, filename, fileBytes)
			if err != nil {
				var pyErr *resumekit.PythonServiceError
				if errors.As(err, &pyErr) && !pyErr.Retryable() {
					slog.WarnContext(r.Context(), "resume: python extract rejected file", "filename", filename, "status", pyErr.Status, "code", pyErr.Code)
					writeResumeError(w, http.StatusUnprocessableEntity, fmt.Sprintf("could not extract text from %s", filename))
					return
				}
				slog.WarnContext(r.Context(), "resume: python extract failed, attempting local Go fallback", "filename", filename, "error", err)
				fallbackText, fbErr := resumekit.ExtractFallbackText(filename, fileBytes)
				if fbErr != nil || strings.TrimSpace(fallbackText) == "" {
					writeResumeError(w, http.StatusUnprocessableEntity, fmt.Sprintf("could not extract text from %s", filename))
					return
				}
				text = fallbackText
			} else {
				text = extracted
			}
		}
	}

	if len(text) > maxResumeTextLength {
		cut := maxResumeTextLength
		for cut > 0 && !utf8.RuneStart(text[cut]) {
			cut--
		}
		text = text[:cut]
	}

	reading, err := h.reader.Read(ctx, h.aiClient, resumeread.Request{
		Owner: "career", Text: text,
		ExplainKnown: !featureflags.Enabled(ctx, h.flags, featureflags.Tech),
	})
	if err != nil {
		writeReadingError(w, err)
		return
	}
	resume := studioResume(reading.Resume)
	httputil.WriteJSON(w, http.StatusOK, resumekit.ParseResumeResponse{
		Resume:      resume,
		Mapping:     reading.Resume,
		Unplaced:    reading.Unplaced,
		RawText:     text,
		AtsScore:    resumekit.CalculateAtsScore(&resume),
		EngineUsed:  "ai",
		DurationMs:  float64(time.Since(start).Milliseconds()),
		Diagnostics: map[string]any{"engine": "ai", "cached": reading.Cached},
	})
}

func (h *Handler) handleQuestions(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}

	ctx := r.Context()
	var req resumekit.GenerateQuestionsRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024*1024)).Decode(&req); err != nil {
		writeResumeDecodeError(w, err)
		return
	}

	questions, source, err := h.qs.GenerateQuestions(ctx, req)
	if err != nil {
		writeAIError(w, "generate questions", err)
		return
	}

	httputil.WriteJSON(w, http.StatusOK, resumekit.GenerateQuestionsResponse{
		Questions: questions,
		Source:    source,
	})
}

func (h *Handler) handleEvaluate(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}

	ctx := r.Context()
	var req resumekit.EvaluateAnswerRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 512*1024)).Decode(&req); err != nil {
		writeResumeDecodeError(w, err)
		return
	}

	req.Question = strings.TrimSpace(req.Question)
	req.Answer = strings.TrimSpace(req.Answer)
	if req.Question == "" || req.Answer == "" {
		writeResumeError(w, http.StatusBadRequest, "question and answer are required")
		return
	}

	eval, err := h.qs.EvaluateAnswer(ctx, req)
	if err != nil {
		writeAIError(w, "evaluate answer", err)
		return
	}

	httputil.WriteJSON(w, http.StatusOK, eval)
}

// writeAIError answers a failed AI call with a stable message; the upstream
// error (provider names, ceiling details) goes to the log, not the client.
func writeAIError(w http.ResponseWriter, action string, err error) {
	switch {
	case errors.Is(err, aispend.ErrSpendCeiling):
		writeResumeError(w, http.StatusTooManyRequests, "AI usage limit reached; try again later")
	case errors.Is(err, aispend.ErrKillSwitch):
		writeResumeError(w, http.StatusServiceUnavailable, "AI features are temporarily unavailable")
	default:
		slog.Error("resume: AI request failed", "action", action, "error", err)
		writeResumeError(w, http.StatusInternalServerError, "failed to "+action)
	}
}

func writeResumeDecodeError(w http.ResponseWriter, err error) {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		writeResumeError(w, http.StatusRequestEntityTooLarge, "request is too large; shorten the text")
		return
	}
	writeResumeError(w, http.StatusBadRequest, "invalid json payload")
}

func writeResumeError(w http.ResponseWriter, status int, message string) {
	httputil.WriteJSON(w, status, resumeErrorResponse{
		Error: resumeErrorDetail{
			Message: message,
			Status:  status,
		},
	})
}
