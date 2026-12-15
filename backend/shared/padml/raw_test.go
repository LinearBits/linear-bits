package padml

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
)

func TestPredictRawRelaysTheBodyVerbatim(t *testing.T) {
	const answer = `{"skills":[{"tag":"dp","p_mastery":0.42}],"degraded":false}`
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/predict/study_time" {
			t.Errorf("request = %s %s", r.Method, r.URL.Path)
		}
		if r.Header.Get("Authorization") != "Bearer test-key" {
			t.Errorf("Authorization = %q", r.Header.Get("Authorization"))
		}
		var body map[string]any
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Errorf("decode: %v", err)
		}
		if attempts, _ := body["attempts"].([]any); len(attempts) != 1 {
			t.Errorf("attempts = %#v", body["attempts"])
		}
		_, _ = w.Write([]byte(answer))
	}))
	defer srv.Close()

	c := New(Config{BaseURL: srv.URL, APIKey: "test-key"})
	raw, err := c.PredictRaw(context.Background(), "study_time", map[string]any{
		"attempts": []map[string]any{{"problem_id": "two-sum", "correct": true}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if string(raw) != answer {
		t.Fatalf("raw = %s", raw)
	}
}

func TestPredictRawAcceptsARawMessagePayload(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		if body["code"] != "x = 1" {
			t.Errorf("body = %#v", body)
		}
		_, _ = w.Write([]byte(`{"lang":"python"}`))
	}))
	defer srv.Close()

	c := New(Config{BaseURL: srv.URL, APIKey: "test-key"})
	raw, err := c.PredictRaw(context.Background(), "codelang", json.RawMessage(`{"code":"x = 1"}`))
	if err != nil || string(raw) != `{"lang":"python"}` {
		t.Fatalf("raw = %s err = %v", raw, err)
	}
}

func TestPredictRawRejectsPathShapingModuleNames(t *testing.T) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		calls.Add(1)
	}))
	defer srv.Close()

	c := New(Config{BaseURL: srv.URL, APIKey: "test-key"})
	for _, module := range []string{"", "../models", "churn/x", "Churn", "9lives", "churn?x=1", strings.Repeat("a", 65)} {
		if _, err := c.PredictRaw(context.Background(), module, map[string]any{}); err == nil {
			t.Fatalf("module %q accepted", module)
		}
	}
	if calls.Load() != 0 {
		t.Fatalf("server saw %d requests for invalid module names", calls.Load())
	}
}

func TestPredictRawReportsStatusWithoutTheBody(t *testing.T) {
	const privateBody = "'attempts' must be a list: learner text"
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, privateBody, http.StatusUnprocessableEntity)
	}))
	defer srv.Close()

	c := New(Config{BaseURL: srv.URL, APIKey: "test-key"})
	_, err := c.PredictRaw(context.Background(), "study_time", map[string]any{})
	var statusErr *StatusError
	if !errors.As(err, &statusErr) || statusErr.Status != http.StatusUnprocessableEntity {
		t.Fatalf("err = %v, want a 422 StatusError", err)
	}
	if strings.Contains(err.Error(), privateBody) {
		t.Fatalf("upstream body leaked into error: %v", err)
	}
}

func TestPredictRawRejectsAnInvalidBody(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"skills":`))
	}))
	defer srv.Close()

	c := New(Config{BaseURL: srv.URL, APIKey: "test-key"})
	if _, err := c.PredictRaw(context.Background(), "study_time", map[string]any{}); err == nil {
		t.Fatal("truncated JSON was relayed")
	}
}

func TestPredictRawAndModelsWhenNotConfigured(t *testing.T) {
	c := New(Config{})
	if _, err := c.PredictRaw(context.Background(), "churn", map[string]any{}); !errors.Is(err, ErrNotConfigured) {
		t.Fatalf("PredictRaw err = %v", err)
	}
	if _, err := c.Models(context.Background()); !errors.Is(err, ErrNotConfigured) {
		t.Fatalf("Models err = %v", err)
	}
}

func TestModelsReturnsTheInventory(t *testing.T) {
	const inventory = `{"modules":["churn","anomaly"],"loaded":{"churn":true}}`
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet || r.URL.Path != "/models" {
			t.Errorf("request = %s %s", r.Method, r.URL.Path)
		}
		if r.Header.Get("Authorization") != "Bearer test-key" {
			t.Errorf("Authorization = %q", r.Header.Get("Authorization"))
		}
		_, _ = w.Write([]byte(inventory))
	}))
	defer srv.Close()

	c := New(Config{BaseURL: srv.URL, APIKey: "test-key"})
	raw, err := c.Models(context.Background())
	if err != nil || string(raw) != inventory {
		t.Fatalf("raw = %s err = %v", raw, err)
	}
}

func TestModelsErrorsCarryStatusOnly(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, "traceback", http.StatusServiceUnavailable)
	}))
	defer srv.Close()

	c := New(Config{BaseURL: srv.URL, APIKey: "test-key"})
	_, err := c.Models(context.Background())
	var statusErr *StatusError
	if !errors.As(err, &statusErr) || statusErr.Status != http.StatusServiceUnavailable {
		t.Fatalf("err = %v", err)
	}
	if strings.Contains(err.Error(), "traceback") || !strings.Contains(err.Error(), "HTTP 503") {
		t.Fatalf("err = %v", err)
	}
}
