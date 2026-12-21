package resume

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/LinearBits/linear-bits/shared/aispend"
	openai "github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/resumekit"
)

// The public health route used to probe the parser on every call and to say
// whether an AI key is configured.
func TestResumeHealthCachesTheProbeAndHidesAIConfig(t *testing.T) {
	var probes atomic.Int32
	parser := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		probes.Add(1)
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(parser.Close)

	h := NewHandler(nil, newPythonParserClient(parser.URL+"/api", parser.Client(), 0), nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	for i := 0; i < 3; i++ {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/resume/health", nil))
		if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"pythonMlReady":true`) {
			t.Fatalf("health = %d %s", rec.Code, rec.Body.String())
		}
		if strings.Contains(rec.Body.String(), "aiClientReady") {
			t.Fatalf("public health discloses AI configuration: %s", rec.Body.String())
		}
	}
	if got := probes.Load(); got != 1 {
		t.Fatalf("parser probed %d times for 3 health calls, want 1", got)
	}
}

func TestResumeHealthIgnoresACallerThatHungUp(t *testing.T) {
	var probes atomic.Int32
	parser := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		probes.Add(1)
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(parser.Close)

	h := NewHandler(nil, newPythonParserClient(parser.URL+"/api", parser.Client(), 0), nil, nil)
	gone, cancel := context.WithCancel(context.Background())
	cancel()
	if !h.parserReady(gone) {
		t.Fatal("a canceled caller recorded a healthy parser as down")
	}
	if !h.parserReady(context.Background()) {
		t.Fatal("the next caller inherited a down parser from a canceled probe")
	}
	if got := probes.Load(); got != 1 {
		t.Fatalf("parser probed %d times, want 1", got)
	}
}

func TestWriteAIErrorNeverEchoesTheUpstreamError(t *testing.T) {
	for _, tc := range []struct {
		err    error
		status int
	}{
		{fmt.Errorf("guard: %w", aispend.ErrSpendCeiling), http.StatusTooManyRequests},
		{fmt.Errorf("guard: %w", aispend.ErrKillSwitch), http.StatusServiceUnavailable},
		{errors.New("openai: 401 invalid key sk-live-secret for org acme"), http.StatusInternalServerError},
	} {
		rec := httptest.NewRecorder()
		writeAIError(rec, "evaluate answer", tc.err)
		if rec.Code != tc.status {
			t.Errorf("%v: status = %d, want %d", tc.err, rec.Code, tc.status)
		}
		if body := rec.Body.String(); strings.Contains(body, "aispend") || strings.Contains(body, "sk-live") || strings.Contains(body, "openai") {
			t.Errorf("%v: body leaks the upstream error: %s", tc.err, body)
		}
	}
}

func TestQuestionServicePropagatesKillSwitchAndSpendCeiling(t *testing.T) {
	killedGuard := aispend.NewGuard(aispend.GuardOptions{
		KillSwitch: func() bool { return true },
	})
	svc := resumekit.NewQuestionService(openai.NewClientWithKey("sk-test").SetSpendGuard(killedGuard))
	if _, _, err := svc.GenerateQuestions(context.Background(), resumekit.GenerateQuestionsRequest{
		Resume: &resumekit.ResumeMapping{},
	}); !errors.Is(err, aispend.ErrKillSwitch) {
		t.Fatalf("GenerateQuestions err = %v, want ErrKillSwitch", err)
	}
	if _, err := svc.EvaluateAnswer(context.Background(), resumekit.EvaluateAnswerRequest{
		Question: "Tell me about a system you built",
		Answer:   "I built a queue",
	}); !errors.Is(err, aispend.ErrKillSwitch) {
		t.Fatalf("EvaluateAnswer err = %v, want ErrKillSwitch", err)
	}
}

type countingReader struct {
	r io.Reader
	n int64
}

func (c *countingReader) Read(p []byte) (int, error) {
	n, err := c.r.Read(p)
	c.n += int64(n)
	return n, err
}

// An oversized upload is refused once it passes the cap, not after the whole
// body has been spooled to disk.
func TestParseStopsReadingAnOversizedUpload(t *testing.T) {
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	part, err := mw.CreateFormFile("file", "huge.pdf")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write(bytes.Repeat([]byte("x"), 30<<20)); err != nil {
		t.Fatal(err)
	}
	if err := mw.Close(); err != nil {
		t.Fatal(err)
	}
	counted := &countingReader{r: &body}
	h := NewHandler(adminAuth(), &PythonParserClient{}, nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodPost, "/api/resume/parse", counted)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status = %d %s, want 413", rec.Code, rec.Body.String())
	}
	if limit := int64(maxResumeFileSize + maxResumeFormOverhead + 64<<10); counted.n > limit {
		t.Fatalf("read %d bytes of an oversized upload, want at most %d", counted.n, limit)
	}
}
