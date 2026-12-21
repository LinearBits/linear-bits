package resume

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	openai "github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/resumekit"
)

type stubAuth struct {
	prof          *identitykit.Profile
	status        int
	msg           string
	impersonating bool
}

func (s *stubAuth) ProfileFromRequest(_ context.Context, _ *http.Request) (*identitykit.Profile, int, string) {
	return s.prof, s.status, s.msg
}

func (s *stubAuth) IsImpersonating(_ context.Context) bool { return s.impersonating }

func signedInAuth() Authenticator {
	return &stubAuth{
		prof: &identitykit.Profile{
			ID:          "prof-signed-in-1",
			Username:    "alexrivera",
			DisplayName: "Alex Rivera",
			IsAnonymous: false,
		},
	}
}

func adminAuth() Authenticator {
	return &stubAuth{prof: &identitykit.Profile{ID: "admin-1", AdminRole: identitykit.RoleAdmin}}
}

func anonymousAuth() Authenticator {
	return &stubAuth{
		prof: &identitykit.Profile{
			ID:          "prof-anon-1",
			Username:    "guest-1",
			IsAnonymous: true,
		},
	}
}

func TestStudioReadEndpoints(t *testing.T) {
	h := NewHandler(nil, nil, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)

	t.Run("GET /api/resume/health", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/resume/health", nil)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d", rec.Code)
		}
		var health resumekit.ServiceHealth
		if err := json.NewDecoder(rec.Body).Decode(&health); err != nil {
			t.Fatalf("failed to decode health response: %v", err)
		}
		if health.Status == "" {
			t.Errorf("expected non-empty status")
		}
	})

	h = NewHandler(adminAuth(), nil, nil, nil)
	mux = http.NewServeMux()
	h.Register(mux)

	t.Run("GET /api/resume/parsers", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/resume/parsers", nil)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d", rec.Code)
		}
		var out struct {
			Parsers []resumekit.ParserDescriptor `json:"parsers"`
		}
		if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
			t.Fatalf("failed to decode parsers response: %v", err)
		}
		if len(out.Parsers) != 0 {
			t.Fatalf("expected retired Python parser list to be empty, got %d", len(out.Parsers))
		}
	})

	t.Run("GET /api/resume/formats", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/resume/formats", nil)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d", rec.Code)
		}
		var out struct {
			Formats []resumekit.FileFormatDescriptor `json:"formats"`
		}
		if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
			t.Fatalf("failed to decode formats response: %v", err)
		}
		if len(out.Formats) < 4 {
			t.Fatalf("expected at least 4 supported formats, got %d", len(out.Formats))
		}
	})
}

func TestOwnerCanReadStudioCatalog(t *testing.T) {
	h := NewHandler(&stubAuth{prof: &identitykit.Profile{ID: "owner-1", AdminRole: identitykit.RoleOwner}}, nil, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/resume/parsers", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("owner catalog: expected 200, got %d (%s)", rec.Code, rec.Body.String())
	}
}

func TestProtectedEndpointsRejectPublicAndAnonymousVisitors(t *testing.T) {
	endpoints := []struct {
		method string
		path   string
		body   string
	}{
		{method: http.MethodGet, path: "/api/resume/parsers"},
		{method: http.MethodGet, path: "/api/resume/formats"},
		{method: http.MethodPost, path: "/api/resume/parse", body: `{"text":"Jane Doe\njane@example.com"}`},
		{method: http.MethodPost, path: "/api/resume/questions", body: `{"targetRole":"Staff Engineer"}`},
		{method: http.MethodPost, path: "/api/resume/evaluate", body: `{"question":"Q","answer":"A"}`},
	}

	for _, tc := range []struct {
		name string
		auth Authenticator
		want int
	}{
		{name: "unauthenticated", auth: nil, want: http.StatusUnauthorized},
		{name: "anonymous_guest", auth: anonymousAuth(), want: http.StatusUnauthorized},
		{name: "signed_in_customer", auth: signedInAuth(), want: http.StatusForbidden},
		{name: "legacy_editor", auth: &stubAuth{prof: &identitykit.Profile{AdminRole: identitykit.RoleEditor}}, want: http.StatusForbidden},
		{name: "legacy_support", auth: &stubAuth{prof: &identitykit.Profile{AdminRole: identitykit.RoleSupport}}, want: http.StatusForbidden},
		{name: "impersonating_admin", auth: &stubAuth{prof: &identitykit.Profile{AdminRole: identitykit.RoleAdmin}, impersonating: true}, want: http.StatusForbidden},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := NewHandler(tc.auth, nil, nil, nil)
			mux := http.NewServeMux()
			h.Register(mux)

			for _, ep := range endpoints {
				req := httptest.NewRequest(ep.method, ep.path, bytes.NewBufferString(ep.body))
				req.Header.Set("Content-Type", "application/json")
				rec := httptest.NewRecorder()
				mux.ServeHTTP(rec, req)

				if rec.Code != tc.want {
					t.Errorf("%s on %s: expected %d, got %d (%s)", tc.name, ep.path, tc.want, rec.Code, rec.Body.String())
				}
			}
		})
	}
}

// aiReplying is a provider that answers every call with reply, and counts them.
func aiReplying(t *testing.T, reply string) (*openai.Client, *atomic.Int32) {
	t.Helper()
	calls := &atomic.Int32{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{{"message": map[string]string{"content": reply}}},
		})
	}))
	t.Cleanup(srv.Close)
	t.Setenv("OPENAI_BASE_URL", srv.URL)
	return openai.NewServerClientWithModel("test-key", "gpt-4o"), calls
}

const janeReply = `{"contact":{"name":"Jane Doe","headline":"Staff Distributed Systems Engineer","email":"jane.doe@example.com","phone":"(555) 123-4567","location":"San Francisco, CA","links":["github.com/janedoe"]},
"summary":"@5","skills":[{"category":"","names":["Go","Python","Rust","Docker","Kubernetes","PostgreSQL","Redis","Kafka","AWS","Terraform"]}],
"experience":[{"company":"Acme Corp","role":"Staff Software Engineer","start":"2021","end":"Present","bullets":["@10","@11"]}],
"projects":[{"name":"RaftKV","tags":[],"bullets":["@14"]}],
"education":[{"school":"University of California, Berkeley","degree":"Bachelor of Science in Computer Science","start":"2015","end":"2019"}],
"sections":[{"id":"summary","line":4}],"glossary":[{"term":"Raft","what":"A consensus algorithm that keeps replicated logs identical.","ask":["What happens when a leader fails?"]}]}`

func TestParseHandler_TextAndInsights(t *testing.T) {
	ai, calls := aiReplying(t, janeReply)
	h := NewHandler(adminAuth(), nil, ai, nil)
	mux := http.NewServeMux()
	h.Register(mux)

	sampleResume := `Jane Doe
Staff Distributed Systems Engineer
jane.doe@example.com | (555) 123-4567 | San Francisco, CA | github.com/janedoe

PROFESSIONAL SUMMARY
Senior distributed systems engineer with 7+ years of experience scaling real-time architectures in Go, Python, and Rust across multi-region cloud environments and mentoring high-performing platform engineering teams.

SKILLS
Go, Python, Rust, Docker, Kubernetes, PostgreSQL, Redis, Kafka, AWS, Terraform

EXPERIENCE
Staff Software Engineer - Acme Corp | 2021 - Present
• Architected event-driven microservices reducing p99 latency by 45% across 20M requests/day.
• Spearheaded migration of legacy monolith to Kubernetes clusters, saving $120k annually in cloud spend.

PROJECTS
RaftKV
• Built a fault-tolerant distributed key-value store in Go using Raft consensus.

EDUCATION
University of California, Berkeley - Bachelor of Science in Computer Science (2015 - 2019)
`

	reqBody, _ := json.Marshal(resumekit.ParseResumeRequest{Text: sampleResume})
	req := httptest.NewRequest(http.MethodPost, "/api/resume/parse", bytes.NewReader(reqBody))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d, body: %s", rec.Code, rec.Body.String())
	}

	var res resumekit.ParseResumeResponse
	if err := json.NewDecoder(rec.Body).Decode(&res); err != nil {
		t.Fatalf("failed to decode parse response: %v", err)
	}

	if res.Resume.Contact.Email != "jane.doe@example.com" {
		t.Errorf("expected email jane.doe@example.com, got %s", res.Resume.Contact.Email)
	}
	if len(res.Resume.Skills) < 8 {
		t.Errorf("expected at least 8 skills, got %d", len(res.Resume.Skills))
	}
	if res.AtsScore.OverallScore < 80 {
		t.Errorf("expected strong ATS score >= 80, got %d", res.AtsScore.OverallScore)
	}
	if len(res.AtsScore.Checks) != 7 {
		t.Errorf("expected 7 explainable ATS checks, got %d", len(res.AtsScore.Checks))
	}
	if res.AtsScore.Label == "" {
		t.Errorf("expected non-empty ATS score label")
	}
	bullet := res.Mapping.Experience[0].Bullets[0]
	if !strings.HasPrefix(bullet.Text, "Architected event-driven microservices") || res.Resume.Experience[0].Bullets[0].Text != bullet.Text {
		t.Errorf("bullet lost its wording: %q", bullet.Text)
	}
	if len(res.Mapping.Glossary) != 1 || res.EngineUsed != "ai" {
		t.Errorf("glossary=%v engine=%q", res.Mapping.Glossary, res.EngineUsed)
	}

	again := httptest.NewRequest(http.MethodPost, "/api/resume/parse", bytes.NewReader(reqBody))
	again.Header.Set("Content-Type", "application/json")
	mux.ServeHTTP(httptest.NewRecorder(), again)
	if calls.Load() != 1 {
		t.Errorf("the same text was sent to the provider %d times", calls.Load())
	}
}

func TestParseNeverGuessesWithoutTheProvider(t *testing.T) {
	unusable, _ := aiReplying(t, `{"contact":{"name":"Jane"},"skills":[],"experience":[]}`)
	for name, test := range map[string]struct {
		ai   *openai.Client
		want int
	}{
		"no provider connected": {openai.NewServerClientWithModel("", ""), http.StatusServiceUnavailable},
		"nothing readable":      {unusable, http.StatusUnprocessableEntity},
	} {
		mux := http.NewServeMux()
		NewHandler(adminAuth(), nil, test.ai, nil).Register(mux)
		req := httptest.NewRequest(http.MethodPost, "/api/resume/parse", strings.NewReader(`{"text":"Jane Doe\nSKILLS\nGo"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != test.want || strings.Contains(rec.Body.String(), `"resume"`) {
			t.Errorf("%s: %d %s", name, rec.Code, rec.Body.String())
		}
	}
}

func TestParseHandler_DOCXMultipartFallback(t *testing.T) {
	unavailable := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusServiceUnavailable)
	}))
	defer unavailable.Close()
	client := newPythonParserClient(unavailable.URL, unavailable.Client(), defaultPythonParserTimeout)
	ai, _ := aiReplying(t, `{"contact":{"name":"Alex Rivera","email":"alex.rivera@example.com"},"skills":[{"category":"","names":["Go","Python"]}],"experience":[]}`)
	h := NewHandler(adminAuth(), client, ai, nil)
	mux := http.NewServeMux()
	h.Register(mux)

	var zipBuf bytes.Buffer
	zw := zip.NewWriter(&zipBuf)
	f, err := zw.Create("word/document.xml")
	if err != nil {
		t.Fatal(err)
	}
	_, _ = f.Write([]byte(`<w:document><w:body><w:p><w:r><w:t>Alex Rivera</w:t></w:r></w:p><w:p><w:r><w:t>alex.rivera@example.com | (415) 890-1234</w:t></w:r></w:p><w:p><w:r><w:t>SKILLS</w:t></w:r></w:p><w:p><w:r><w:t>Go, Python, Kubernetes, PostgreSQL</w:t></w:r></w:p></w:body></w:document>`))
	_ = zw.Close()

	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	part, err := mw.CreateFormFile("file", "resume.docx")
	if err != nil {
		t.Fatal(err)
	}
	_, _ = part.Write(zipBuf.Bytes())
	_ = mw.Close()

	req := httptest.NewRequest(http.MethodPost, "/api/resume/parse", &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected status 200 on DOCX upload, got %d: %s", rec.Code, rec.Body.String())
	}

	var res resumekit.ParseResumeResponse
	if err := json.NewDecoder(rec.Body).Decode(&res); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if res.Resume.Contact.Email != "alex.rivera@example.com" {
		t.Errorf("expected extracted email alex.rivera@example.com, got %q", res.Resume.Contact.Email)
	}
}

func TestQuestionsHandler(t *testing.T) {
	h := NewHandler(adminAuth(), nil, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)

	resume := resumekit.ResumeMapping{
		Contact: resumekit.ContactInfo{
			Name:  "Jane Doe",
			Email: "jane@example.com",
		},
		Experience: []resumekit.ExperienceEntry{
			{
				Company: "Acme Corp",
				Role:    "Staff Engineer",
				Bullets: []resumekit.ExperienceBullet{
					{Text: "Architected event-driven ingestion pipeline handling 50k events/sec."},
					{Text: "Mentored 4 junior engineers on distributed consensus."},
				},
			},
			{
				Company: "Beta Inc",
				Role:    "Senior Engineer",
			},
		},
		Skills: []string{"Go", "Kafka", "Kubernetes"},
	}

	reqBody, _ := json.Marshal(resumekit.GenerateQuestionsRequest{
		Resume:        &resume,
		TargetRole:    "Principal Systems Engineer",
		TargetCompany: "Stripe",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/resume/questions", bytes.NewReader(reqBody))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d, body: %s", rec.Code, rec.Body.String())
	}

	var res resumekit.GenerateQuestionsResponse
	if err := json.NewDecoder(rec.Body).Decode(&res); err != nil {
		t.Fatalf("failed to decode questions response: %v", err)
	}

	if len(res.Questions) < 4 {
		t.Fatalf("expected at least 4 questions, got %d", len(res.Questions))
	}

	for _, q := range res.Questions {
		if q.Question == "" || q.Category == "" || q.Rationale == "" || q.SampleAnswer == "" {
			t.Errorf("question missing required fields (including sampleAnswer): %+v", q)
		}
	}
}

func TestEvaluateHandler(t *testing.T) {
	h := NewHandler(adminAuth(), nil, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)

	evalReq := resumekit.EvaluateAnswerRequest{
		Question: "Tell me about a challenging distributed systems bug you resolved.",
		Answer:   "At Acme Corp, while scaling our event pipeline, we hit an intermittent message duplication bug causing inventory discrepancies. My task was to make ingestion strictly idempotent without dropping throughput. I implemented an atomic Redis transaction lock with a sliding deduplication window. As a result, duplicate event processing dropped to zero and pipeline throughput remained at 45k events per second.",
	}

	reqBody, _ := json.Marshal(evalReq)
	req := httptest.NewRequest(http.MethodPost, "/api/resume/evaluate", bytes.NewReader(reqBody))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d, body: %s", rec.Code, rec.Body.String())
	}

	var res resumekit.AnswerEvaluation
	if err := json.NewDecoder(rec.Body).Decode(&res); err != nil {
		t.Fatalf("failed to decode evaluate response: %v", err)
	}

	if res.Score < 70 {
		t.Errorf("expected score >= 70 for structured STAR answer, got %d", res.Score)
	}
	if !res.StarPresent.Situation || !res.StarPresent.Action || !res.StarPresent.Result {
		t.Errorf("expected STAR elements to be recognized: %+v", res.StarPresent)
	}
	if res.ImprovedAnswer == "" {
		t.Errorf("expected non-empty improvedAnswer")
	}
}

func TestParseHandlerUsesAIWithoutPythonNLP(t *testing.T) {
	pyCalled := false
	pyMux := http.NewServeMux()
	pyMux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})
	pyMux.HandleFunc("/api/parse", func(w http.ResponseWriter, _ *http.Request) {
		pyCalled = true
		http.Error(w, "python NLP should not be called", http.StatusInternalServerError)
	})
	pySrv := httptest.NewServer(pyMux)
	defer pySrv.Close()

	pyClient := newPythonParserClient(pySrv.URL+"/api", pySrv.Client(), defaultPythonParserTimeout)
	ai, _ := aiReplying(t, `{"contact":{"name":"Alex Rivera","email":"alex@example.com"},"skills":[{"category":"","names":["Go","PostgreSQL"]}],"experience":[]}`)
	h := NewHandler(adminAuth(), pyClient, ai, nil)
	mux := http.NewServeMux()
	h.Register(mux)

	reqBody, _ := json.Marshal(resumekit.ParseResumeRequest{
		Text:     "Alex Rivera\nStaff Systems Engineer\nalex@example.com | San Francisco, CA\n\nSKILLS\nGo, PostgreSQL",
		ParserID: "unified-v1",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/resume/parse", bytes.NewReader(reqBody))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d: %s", rec.Code, rec.Body.String())
	}
	if pyCalled {
		t.Fatal("expected /api/resume/parse not to invoke Python NLP /api/parse")
	}

	var res resumekit.ParseResumeResponse
	if err := json.NewDecoder(rec.Body).Decode(&res); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if res.EngineUsed != "ai" {
		t.Errorf("expected engineUsed ai, got %q", res.EngineUsed)
	}
	if res.Resume.Contact.Email != "alex@example.com" {
		t.Errorf("expected email alex@example.com, got %q", res.Resume.Contact.Email)
	}
}

func TestTruncateUTF8RuneBoundaryAndPDFStreamBudget(t *testing.T) {
	// Multi-byte UTF-8 rune ("界" is 3 bytes: 0xE7 0x95 0x8C) must never be split mid-rune.
	got := resumekit.Truncate("a界b", 2)
	if got != "a..." {
		t.Fatalf("truncate split multi-byte UTF-8 rune: got %q, want %q", got, "a...")
	}

	// PDF stream loop must stop after maxPDFStreams even if hundreds of streams exist.
	var pdfBuf bytes.Buffer
	pdfBuf.WriteString("%PDF-1.4\n")
	for i := 0; i < resumekit.MaxPDFStreams+20; i++ {
		fmt.Fprintf(&pdfBuf, "%d 0 obj\n<< >>\nstream\nBT (Chunk) Tj ET\nendstream\nendobj\n", i+1)
	}
	extracted, err := resumekit.ExtractPDFText(pdfBuf.Bytes())
	if err != nil {
		t.Fatalf("extractPDFText error: %v", err)
	}
	lines := strings.Split(strings.TrimSpace(extracted), "\n")
	if len(lines) != resumekit.MaxPDFStreams {
		t.Fatalf("expected PDF stream cap %d, got %d chunks", resumekit.MaxPDFStreams, len(lines))
	}
}

func TestGenerateQuestionsHandlesJobsMappingAndEncyclopediaBriefs(t *testing.T) {
	qs := resumekit.NewTemplateQuestionService()
	jobsMapping := json.RawMessage(`{
		"contact":{"name":"Alex Rivera"},
		"summary":"Distributed systems engineer.",
		"skills":[{"name":"Go","category":"Languages"},{"name":"PostgreSQL","category":"Databases"}],
		"experience":[{
			"company":"Datacore",
			"role":"Staff Engineer",
			"bullets":[{"text":"Scaled Go and PostgreSQL ingestion to 50k rps."}]
		}]
	}`)
	questions, source, err := qs.GenerateQuestions(context.Background(), resumekit.GenerateQuestionsRequest{
		ResumeRaw:  jobsMapping,
		TargetRole: "Principal Backend Engineer",
		SkillBriefs: []resumekit.SkillBrief{
			{
				ID:              "go",
				Name:            "Go",
				Summary:         "Compiled systems language with goroutines and channels.",
				InterviewPrompt: "How does the Go scheduler multiplex goroutines onto OS threads (M:N), and what blocks an M?",
				InterviewNotes:  "Explain G-M-P model, netpoller vs blocking syscalls, and preemption.",
				PitfallTitle:    "Goroutine leaks on unbuffered channels",
				ReviewPoint:     "Always bound goroutine lifetimes with context.Context",
			},
		},
	})
	if err != nil {
		t.Fatalf("GenerateQuestions error: %v", err)
	}
	if source != "template" {
		t.Fatalf("source = %q, want template", source)
	}
	foundExp := false
	foundEncyclopedia := false
	for _, q := range questions {
		if strings.Contains(q.Question, "Datacore") {
			foundExp = true
		}
		if strings.Contains(q.Question, "M:N") && strings.Contains(q.StarGuidance, "Goroutine leaks") {
			foundEncyclopedia = true
		}
	}
	if !foundExp {
		t.Errorf("expected Jobs resume mapping with object skills to produce Datacore experience question, got %+v", questions)
	}
	if !foundEncyclopedia {
		t.Errorf("expected Encyclopedia resumekit.SkillBrief question in output, got %+v", questions)
	}
}

func TestParseHandler_DoesNotFallbackOnNonRetryablePythonRejection(t *testing.T) {
	// Build a valid DOCX that ExtractFallbackText would happily parse if fallback ran.
	var zipBuf bytes.Buffer
	zw := zip.NewWriter(&zipBuf)
	f, err := zw.Create("word/document.xml")
	if err != nil {
		t.Fatal(err)
	}
	_, _ = f.Write([]byte(`<w:document><w:body><w:p><w:r><w:t>Alex Rivera alex@example.com Go Kubernetes PostgreSQL</w:t></w:r></w:p></w:body></w:document>`))
	_ = zw.Close()

	makeUpload := func() (*http.Request, string) {
		var body bytes.Buffer
		mw := multipart.NewWriter(&body)
		part, err := mw.CreateFormFile("file", "resume.docx")
		if err != nil {
			t.Fatal(err)
		}
		if _, err := part.Write(zipBuf.Bytes()); err != nil {
			t.Fatal(err)
		}
		_ = mw.Close()
		req := httptest.NewRequest(http.MethodPost, "/api/resume/parse", &body)
		req.Header.Set("Content-Type", mw.FormDataContentType())
		return req, mw.FormDataContentType()
	}

	t.Run("non-retryable 4xx rejects with 422 without local fallback", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusUnprocessableEntity)
			_, _ = w.Write([]byte(`{"error":{"code":"spoofed_magic_bytes","message":"rejected"}}`))
		}))
		defer srv.Close()

		h := NewHandler(adminAuth(), newPythonParserClient(srv.URL, srv.Client(), 0), nil, nil)
		mux := http.NewServeMux()
		h.Register(mux)

		req, _ := makeUpload()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusUnprocessableEntity {
			t.Fatalf("status = %d, want 422; body=%s", rec.Code, rec.Body.String())
		}
	})

	t.Run("retryable 503 still falls back to local extractor", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusServiceUnavailable)
			_, _ = w.Write([]byte(`{"error":{"code":"extraction_busy","message":"busy"}}`))
		}))
		defer srv.Close()

		ai, _ := aiReplying(t, `{"contact":{"name":"Alex Rivera"},"skills":[{"category":"","names":["Go","Kubernetes"]}],"experience":[]}`)
		h := NewHandler(adminAuth(), newPythonParserClient(srv.URL, srv.Client(), 0), ai, nil)
		mux := http.NewServeMux()
		h.Register(mux)

		req, _ := makeUpload()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, want 200 on retryable fallback; body=%s", rec.Code, rec.Body.String())
		}
	})
}
