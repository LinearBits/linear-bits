package voiceclone

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestMLClientPostsCloneContract(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/clone" {
			t.Fatalf("request=%s %s", r.Method, r.URL.Path)
		}
		var request CloneRequest
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Fatal(err)
		}
		if request.ProfileID != "profile-1" || request.SamplePath != "/tmp/sample.wav" {
			t.Fatalf("request=%+v", request)
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"ok": true, "artifact_path": "/tmp/artifacts", "duration_ms": 8_000,
		})
	}))
	defer server.Close()

	result, err := newMLClient(server.URL, "secret-key", server.Client()).Clone(context.Background(), CloneRequest{
		ProfileID: "profile-1", SamplePath: "/tmp/sample.wav", ArtifactDir: "/tmp/artifacts",
	})
	if err != nil {
		t.Fatal(err)
	}
	if result.ArtifactPath != "/tmp/artifacts" || result.DurationMS != 8_000 {
		t.Fatalf("result=%+v", result)
	}
}

func TestMLClientPostsAPIKeyHeader(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-API-Key") != "voice-secret" {
			t.Fatalf("api key=%q", r.Header.Get("X-API-Key"))
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"ok": true, "artifact_path": "/tmp/a", "duration_ms": 1_000,
		})
	}))
	defer server.Close()
	if _, err := newMLClient(server.URL, "voice-secret", server.Client()).Clone(
		context.Background(),
		CloneRequest{ProfileID: "p", SamplePath: "/tmp/s", ArtifactDir: "/tmp/a"},
	); err != nil {
		t.Fatal(err)
	}
}

func TestMLClientMapsUnavailableServiceToModelNotReady(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, `{"error":{"code":"model_not_ready","message":"model not ready"}}`, http.StatusServiceUnavailable)
	}))
	defer server.Close()
	_, err := newMLClient(server.URL, "", server.Client()).Dub(context.Background(), DubRequest{})
	if !errors.Is(err, ErrModelNotReady) {
		t.Fatalf("err=%v", err)
	}
}

// A traceback or a server-side failure must not become the user-visible error;
// a JSON 4xx message from the model (bad input) still does.
func TestMLClientKeepsServiceInternalsOutOfErrors(t *testing.T) {
	for _, tc := range []struct {
		name   string
		status int
		body   string
		want   string
	}{
		{"non-json traceback", http.StatusInternalServerError, "Traceback (most recent call last):\n  File \"/srv/voice/app.py\"", "voice generation failed"},
		{"json 500 detail", http.StatusInternalServerError, `{"detail":"KeyError at /srv/voice/model.py:88"}`, "voice generation failed"},
		{"non-json 4xx", http.StatusBadRequest, "<html>/srv/proxy</html>", "voice generation failed"},
		{"json 4xx message", http.StatusUnprocessableEntity, `{"error":"sample is too short"}`, "sample is too short"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				w.WriteHeader(tc.status)
				_, _ = w.Write([]byte(tc.body))
			}))
			defer server.Close()
			_, err := newMLClient(server.URL, "", server.Client()).Dub(context.Background(), DubRequest{})
			if err == nil || err.Error() != tc.want {
				t.Fatalf("err=%v want %q", err, tc.want)
			}
		})
	}
}

// A 2xx the client cannot read or decode is still the service's failure, and
// the read error names internal addresses: neither reaches the job.
func TestMLClientKeepsUnreadableSuccessOutOfErrors(t *testing.T) {
	for name, handler := range map[string]http.HandlerFunc{
		"html 200": func(w http.ResponseWriter, _ *http.Request) {
			_, _ = w.Write([]byte("<html>/srv/proxy</html>"))
		},
		"cut off": func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Length", "4096")
			_, _ = w.Write([]byte(`{"ok":true,`))
			conn, _, err := http.NewResponseController(w).Hijack()
			if err == nil {
				_ = conn.Close()
			}
		},
	} {
		t.Run(name, func(t *testing.T) {
			server := httptest.NewServer(handler)
			defer server.Close()
			_, err := newMLClient(server.URL, "", server.Client()).Dub(context.Background(), DubRequest{})
			if err == nil || err.Error() != "voice generation failed" {
				t.Fatalf("err=%v want the generic failure", err)
			}
		})
	}
}
