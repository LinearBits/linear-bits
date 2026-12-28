package padml

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestRetiredCapabilitiesNeverReachGateway(t *testing.T) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer srv.Close()

	client := New(Config{BaseURL: srv.URL, APIKey: "test-key"})
	ctx := context.Background()
	if _, err := client.PredictRaw(ctx, "text_embed", map[string]any{"texts": []string{"one"}}); !errors.Is(err, ErrCapabilityRetired) {
		t.Fatalf("text_embed error = %v", err)
	}
	if _, err := client.PredictRaw(ctx, "echoes", map[string]any{"code": "var x = 1"}); !errors.Is(err, ErrCapabilityRetired) {
		t.Fatalf("echoes error = %v", err)
	}
	if _, err := client.PredictRaw(ctx, "knowledge_trace", nil); !errors.Is(err, ErrCapabilityRetired) {
		t.Fatalf("PredictRaw error = %v", err)
	}
	if _, err := client.PredictRaw(ctx, "neardup", map[string]string{"text": "index lookup"}); !errors.Is(err, ErrCapabilityRetired) {
		t.Fatalf("indexed neardup error = %v", err)
	}
	if calls.Load() != 0 {
		t.Fatalf("gateway saw %d retired requests", calls.Load())
	}
}

func TestNotConfigured(t *testing.T) {
	c := New(Config{})
	if c.Available() {
		t.Fatal("expected unavailable")
	}
	_, err := c.PredictRaw(context.Background(), "skills", map[string]string{"text": "x"})
	if !errors.Is(err, ErrNotConfigured) {
		t.Fatalf("err = %v", err)
	}
}

func TestUpstreamErrorsDoNotIncludeResponseBodies(t *testing.T) {
	const privateBody = "learner prompt and internal traceback"
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, privateBody, http.StatusBadRequest)
	}))
	defer srv.Close()

	c := New(Config{BaseURL: srv.URL, APIKey: "test-key"})
	_, predictErr := c.PredictRaw(context.Background(), "skills", map[string]string{"text": "private learner text"})
	_, modelsErr := c.Models(context.Background())
	for _, err := range []error{predictErr, modelsErr} {
		if err == nil {
			t.Fatal("expected upstream error")
		}
		if strings.Contains(err.Error(), privateBody) {
			t.Fatalf("upstream response body leaked into error: %v", err)
		}
		if !strings.Contains(err.Error(), "HTTP 400") {
			t.Fatalf("error omitted safe status metadata: %v", err)
		}
	}
}

func TestSoftPredictShedsWhenLocalPoolIsFull(t *testing.T) {
	started := make(chan struct{})
	release := make(chan struct{})
	var releaseOnce sync.Once
	releaseFirst := func() { releaseOnce.Do(func() { close(release) }) }
	var requests atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if requests.Add(1) == 1 {
			close(started)
			<-release
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"skills": []map[string]any{}})
	}))
	defer srv.Close()
	defer releaseFirst()

	c := New(Config{BaseURL: srv.URL, APIKey: "test-key", PredictConcurrency: 1})
	firstDone := make(chan error, 1)
	go func() {
		_, err := c.PredictRaw(context.Background(), "skills", map[string]string{"text": "first"})
		firstDone <- err
	}()
	<-started

	_, err := c.PredictRaw(WithLoadShedding(context.Background()), "skills", map[string]string{"text": "second"})
	if !errors.Is(err, ErrOverloaded) {
		t.Fatalf("second prediction error = %v, want ErrOverloaded", err)
	}
	if got := requests.Load(); got != 1 {
		t.Fatalf("server received %d requests, want only the admitted request", got)
	}

	releaseFirst()
	if err := <-firstDone; err != nil {
		t.Fatalf("first prediction: %v", err)
	}
}

func TestPredictSlotQuarantineCapsLoadShedHold(t *testing.T) {
	if got := predictSlotQuarantineRemaining(60*time.Second, 100*time.Millisecond); got != loadShedSlotHold-100*time.Millisecond {
		t.Fatalf("capped remaining = %s, want remaining of the 2s load-shed call", got)
	}
	if got := predictSlotQuarantineRemaining(80*time.Millisecond, 20*time.Millisecond); got != 60*time.Millisecond {
		t.Fatalf("short hold remaining = %s", got)
	}
	if got := predictSlotQuarantineRemaining(80*time.Millisecond, 80*time.Millisecond); got != 0 {
		t.Fatalf("elapsed hold remaining = %s, want 0", got)
	}
}

func TestCanceledSoftPredictQuarantinesItsSlot(t *testing.T) {
	firstStarted := make(chan struct{})
	workerRelease := make(chan struct{})
	var releaseOnce sync.Once
	releaseWorker := func() { releaseOnce.Do(func() { close(workerRelease) }) }
	var requests atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if requests.Add(1) == 1 {
			close(firstStarted)
			<-workerRelease
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"skills": []map[string]any{}})
	}))
	defer srv.Close()
	defer releaseWorker()

	c := New(Config{BaseURL: srv.URL, APIKey: "test-key", PredictConcurrency: 1})
	c.orphanSlotHold = 80 * time.Millisecond
	ctx, cancel := context.WithTimeout(WithLoadShedding(context.Background()), 20*time.Millisecond)
	defer cancel()
	_, err := c.PredictRaw(ctx, "skills", map[string]string{"text": "first"})
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("first prediction error = %v, want deadline exceeded", err)
	}
	<-firstStarted

	_, err = c.PredictRaw(WithLoadShedding(context.Background()), "skills", map[string]string{"text": "replacement"})
	if !errors.Is(err, ErrOverloaded) {
		t.Fatalf("replacement error = %v, want quarantined ErrOverloaded", err)
	}
	if got := requests.Load(); got != 1 {
		t.Fatalf("server received %d requests while orphan lease held, want 1", got)
	}
	releaseWorker()

	time.Sleep(100 * time.Millisecond)
	if _, err := c.PredictRaw(WithLoadShedding(context.Background()), "skills", map[string]string{"text": "after-quarantine"}); err != nil {
		t.Fatalf("prediction after quarantine: %v", err)
	}
	if got := requests.Load(); got != 2 {
		t.Fatalf("server received %d requests after quarantine, want 2", got)
	}
}

// A response past the cap was cut and failed as "unexpected end of JSON input",
// once per attempt, with nothing naming the cause.
func TestPredictReportsAnOversizedResponse(t *testing.T) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		_, _ = w.Write([]byte(`{"skills":[],"pad":"` + strings.Repeat("x", maxPredictResponse) + `"}`))
	}))
	defer srv.Close()

	c := New(Config{BaseURL: srv.URL, APIKey: "test-key"})
	_, err := c.PredictRaw(context.Background(), "skills", map[string]string{"text": "Go"})
	if !errors.Is(err, ErrResponseTooLarge) {
		t.Fatalf("err = %v, want ErrResponseTooLarge", err)
	}
	if calls.Load() != 1 {
		t.Fatalf("an oversized answer was fetched %d times", calls.Load())
	}
}

func TestPredictRawValidatesModuleNameAndModelsDoesNotFollowRedirects(t *testing.T) {
	var redirectTargetHit atomic.Int32
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		redirectTargetHit.Add(1)
		_, _ = w.Write([]byte(`{"leaked":true}`))
	}))
	defer target.Close()

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, target.URL+"/steal", http.StatusFound)
	}))
	defer srv.Close()

	c := New(Config{BaseURL: srv.URL, APIKey: "secret-bearer"})
	if _, err := c.PredictRaw(context.Background(), "../admin", map[string]string{}); err == nil {
		t.Fatal("expected invalid module name to fail")
	}
	if _, err := c.Models(context.Background()); err == nil {
		t.Fatal("expected redirect response to fail without following")
	}
	if redirectTargetHit.Load() != 0 {
		t.Fatalf("redirect target was contacted %d times", redirectTargetHit.Load())
	}
}
