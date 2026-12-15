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

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	openai "github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/resumekit"
	"golang.org/x/sync/singleflight"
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
	ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string)
	IsImpersonating(ctx context.Context) bool
}

// Handler serves HTTP endpoints for resume parsing, ATS analysis, and experience question coaching.
type Handler struct {
	auth     Authenticator
	python   *PythonParserClient
	aiClient *openai.Client
	qs       *resumekit.QuestionService

	// The public health route answers from one parser probe per
	// healthProbeTTL, so a polling loop cannot fan out outbound requests.
	healthMu      sync.Mutex
	healthGroup   singleflight.Group
	healthReady   bool
	healthChecked time.Time
}

const healthProbeTTL = 30 * time.Second

// NewHandler constructs a new Handler.
func NewHandler(authH Authenticator, pyClient *PythonParserClient, aiClient *openai.Client) *Handler {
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
		qs:       resumekit.NewQuestionService(aiClient),
	}
}

// Register registers HTTP route handlers.
//
// Route policy table. The UI is feature flagged; API data endpoints require an
// admin-tier session and reject impersonation.
//
//	Route                         Auth                     Policy
//	GET  /api/resume/health       public                   Parser probe, cached healthProbeTTL
//	GET  /api/resume/parsers      admin tier               Read-only parser descriptor catalog
//	GET  /api/resume/formats      admin tier               Read-only supported file format list
//	POST /api/resume/parse        admin tier               10 MiB multipart / 400k text cap, Python ML -> Go fallback
//	POST /api/resume/questions    admin tier               1 MiB JSON cap, AI coach -> deterministic rubric fallback
//	POST /api/resume/evaluate     admin tier               512 KiB JSON cap, STAR rubric evaluation
func (h *Handler) Register(mux httproute.Router) {
	mux.HandleFunc("GET /api/resume/health", h.handleHealth)
	mux.HandleFunc("GET /api/resume/parsers", h.handleParsers)
	mux.HandleFunc("GET /api/resume/formats", h.handleFormats)
	httproute.With(mux, httproute.Timeout(httproute.UploadTimeout), httproute.MaxBody(maxResumeFileSize+maxResumeFormOverhead)).
		HandleFunc("POST /api/resume/parse", h.handleParse)
	mux.HandleFunc("POST /api/resume/questions", h.handleQuestions)
	mux.HandleFunc("POST /api/resume/evaluate", h.handleEvaluate)
}

func (h *Handler) isAuthNil() bool {
	if h == nil || h.auth == nil {
		return true
	}
	v := reflect.ValueOf(h.auth)
	return v.Kind() == reflect.Ptr && v.IsNil()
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

func (h *Handler) handleParsers(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"parsers": []resumekit.ParserDescriptor{},
	})
}

func (h *Handler) handleFormats(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}
	formats := h.python.ListFormats(r.Context())
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"formats": formats,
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
	var parserID string

	if strings.HasPrefix(contentType, "multipart/form-data") {
		// ParseMultipartForm spools what does not fit in memory to disk.
		r.Body = http.MaxBytesReader(w, r.Body, maxResumeFileSize+maxResumeFormOverhead)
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
		parserID = strings.TrimSpace(r.FormValue("parserId"))
	} else {
		var req resumekit.ParseResumeRequest
		if err := json.NewDecoder(io.LimitReader(r.Body, 2*1024*1024)).Decode(&req); err != nil {
			writeResumeError(w, http.StatusBadRequest, "invalid json payload")
			return
		}
		text = strings.TrimSpace(req.Text)
		parserID = strings.TrimSpace(req.ParserID)
		if text == "" {
			writeResumeError(w, http.StatusBadRequest, "text cannot be empty")
			return
		}
	}

	// 1. Text extraction
	if len(fileBytes) > 0 {
		lowerName := strings.ToLower(filename)
		if strings.HasSuffix(lowerName, ".txt") || strings.HasSuffix(lowerName, ".md") || strings.HasSuffix(lowerName, ".markdown") {
			text = string(fileBytes)
		} else {
			extracted, err := h.python.ExtractText(ctx, filename, fileBytes)
			if err != nil {
				var pyErr *resumekit.PythonServiceError
				if errors.As(err, &pyErr) && !pyErr.Retryable() {
					slog.Warn("resume: python extract rejected file", "filename", filename, "status", pyErr.Status, "code", pyErr.Code)
					writeResumeError(w, http.StatusUnprocessableEntity, fmt.Sprintf("could not extract text from %s", filename))
					return
				}
				slog.Warn("resume: python extract failed, attempting local Go fallback", "filename", filename, "error", err)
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

	// 2. Parsing into structured mapping: use LLM when configured, otherwise
	// deterministic local heuristics (never Python NLP parsers).
	var mapping *resumekit.ResumeMapping
	var diagnostics map[string]any
	engineUsed := "local-heuristic"
	_ = parserID

	if h.aiClient != nil && h.aiClient.Enabled() {
		if aiRaw, err := h.aiClient.ParseResume(ctx, text); err == nil {
			if aiMap := resumeMappingFromAIJSON(aiRaw); aiMap != nil {
				mapping = aiMap
				engineUsed = "ai"
				diagnostics = map[string]any{"engine": "ai"}
			}
		} else {
			slog.Warn("resume: AI parse failed, falling back to local heuristic parser", "error", err)
		}
	}
	if mapping == nil {
		mapping, diagnostics = resumekit.ParseLocalHeuristics(text)
	}

	// 3. Compute 6-Dimension + Supporting ATS Score
	ats := resumekit.CalculateAtsScore(mapping)
	duration := float64(time.Since(start).Milliseconds())

	httputil.WriteJSON(w, http.StatusOK, resumekit.ParseResumeResponse{
		Resume:      *mapping,
		RawText:     text,
		AtsScore:    ats,
		EngineUsed:  engineUsed,
		DurationMs:  duration,
		Diagnostics: diagnostics,
	})
}

func (h *Handler) handleQuestions(w http.ResponseWriter, r *http.Request) {
	if !h.requireAdmin(w, r) {
		return
	}

	ctx := r.Context()
	var req resumekit.GenerateQuestionsRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 1024*1024)).Decode(&req); err != nil {
		writeResumeError(w, http.StatusBadRequest, "invalid json payload")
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
	if err := json.NewDecoder(io.LimitReader(r.Body, 512*1024)).Decode(&req); err != nil {
		writeResumeError(w, http.StatusBadRequest, "invalid json payload")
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

func writeResumeError(w http.ResponseWriter, status int, message string) {
	httputil.WriteJSON(w, status, map[string]any{
		"error": map[string]any{
			"message": message,
			"status":  status,
		},
	})
}

func resumeMappingFromAIJSON(raw json.RawMessage) *resumekit.ResumeMapping {
	var parsed struct {
		Contact struct {
			Name     string   `json:"name"`
			Headline string   `json:"headline"`
			Email    string   `json:"email"`
			Phone    string   `json:"phone"`
			Location string   `json:"location"`
			Links    []string `json:"links"`
		} `json:"contact"`
		Summary string `json:"summary"`
		Skills  []struct {
			Name     string `json:"name"`
			Category string `json:"category"`
		} `json:"skills"`
		Experience []struct {
			Company  string `json:"company"`
			Role     string `json:"role"`
			Location string `json:"location"`
			Start    string `json:"start"`
			End      string `json:"end"`
			Bullets  []struct {
				Text string   `json:"text"`
				Tags []string `json:"tags"`
			} `json:"bullets"`
		} `json:"experience"`
		Projects []struct {
			Name    string   `json:"name"`
			Link    string   `json:"link"`
			Tags    []string `json:"tags"`
			Bullets []struct {
				Text string   `json:"text"`
				Tags []string `json:"tags"`
			} `json:"bullets"`
		} `json:"projects"`
		Education []struct {
			School   string `json:"school"`
			Degree   string `json:"degree"`
			Location string `json:"location"`
			Start    string `json:"start"`
			End      string `json:"end"`
			Details  string `json:"details"`
		} `json:"education"`
		Certifications []struct {
			Name string `json:"name"`
		} `json:"certifications"`
		Awards       []string `json:"awards"`
		Publications []string `json:"publications"`
		Languages    []string `json:"languages"`
	}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return nil
	}
	out := &resumekit.ResumeMapping{
		Contact: resumekit.ContactInfo{
			Name:     strings.TrimSpace(parsed.Contact.Name),
			Email:    strings.TrimSpace(parsed.Contact.Email),
			Phone:    strings.TrimSpace(parsed.Contact.Phone),
			Location: strings.TrimSpace(parsed.Contact.Location),
			Links:    parsed.Contact.Links,
		},
		Headline:     strings.TrimSpace(parsed.Contact.Headline),
		Summary:      strings.TrimSpace(parsed.Summary),
		Awards:       parsed.Awards,
		Publications: parsed.Publications,
		Languages:    parsed.Languages,
	}
	for _, s := range parsed.Skills {
		if name := strings.TrimSpace(s.Name); name != "" {
			out.Skills = append(out.Skills, name)
		}
	}
	for _, e := range parsed.Experience {
		entry := resumekit.ExperienceEntry{
			Company:  strings.TrimSpace(e.Company),
			Role:     strings.TrimSpace(e.Role),
			Location: strings.TrimSpace(e.Location),
			Start:    strings.TrimSpace(e.Start),
			End:      strings.TrimSpace(e.End),
		}
		for _, b := range e.Bullets {
			if txt := strings.TrimSpace(b.Text); txt != "" {
				entry.Bullets = append(entry.Bullets, resumekit.ExperienceBullet{Text: txt, Tags: b.Tags})
			}
		}
		out.Experience = append(out.Experience, entry)
	}
	for _, p := range parsed.Projects {
		proj := resumekit.ProjectEntry{
			Name:         strings.TrimSpace(p.Name),
			Link:         strings.TrimSpace(p.Link),
			Technologies: p.Tags,
		}
		for _, b := range p.Bullets {
			if txt := strings.TrimSpace(b.Text); txt != "" {
				proj.Bullets = append(proj.Bullets, resumekit.ExperienceBullet{Text: txt, Tags: b.Tags})
			}
		}
		out.Projects = append(out.Projects, proj)
	}
	for _, ed := range parsed.Education {
		out.Education = append(out.Education, resumekit.EducationEntry{
			School:   strings.TrimSpace(ed.School),
			Degree:   strings.TrimSpace(ed.Degree),
			Location: strings.TrimSpace(ed.Location),
			Start:    strings.TrimSpace(ed.Start),
			End:      strings.TrimSpace(ed.End),
			Details:  strings.TrimSpace(ed.Details),
		})
	}
	for _, c := range parsed.Certifications {
		if name := strings.TrimSpace(c.Name); name != "" {
			out.Certifications = append(out.Certifications, name)
		}
	}
	return out
}
