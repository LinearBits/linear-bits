package llm

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestValidateCustomBaseURL(t *testing.T) {
	cases := []struct {
		name       string
		raw        string
		allowLocal bool
		wantBase   string
		wantPath   string
		wantErr    bool
	}{
		{
			name:       "rejects http when local disabled",
			raw:        "http://api.example.com/v1",
			allowLocal: false,
			wantErr:    true,
		},
		{
			name:       "rejects localhost when local disabled",
			raw:        "https://localhost:11434/v1",
			allowLocal: false,
			wantErr:    true,
		},
		{
			name:       "rejects loopback IP when local disabled",
			raw:        "https://127.0.0.1:11434",
			allowLocal: false,
			wantErr:    true,
		},
		{
			name:       "rejects RFC1918 private IP when local disabled",
			raw:        "https://10.0.0.5/v1",
			allowLocal: false,
			wantErr:    true,
		},
		{
			name:       "rejects AWS metadata IP even when local allowed",
			raw:        "http://169.254.169.254/latest/meta-data",
			allowLocal: true,
			wantErr:    true,
		},
		{
			name:       "rejects credentials in URL",
			raw:        "https://user:pass@1.1.1.1/v1",
			allowLocal: false,
			wantErr:    true,
		},
		{
			name:       "rejects query string",
			raw:        "https://1.1.1.1/v1?key=abc",
			allowLocal: false,
			wantErr:    true,
		},
		{
			name:       "rejects fragment",
			raw:        "https://1.1.1.1/v1#frag",
			allowLocal: false,
			wantErr:    true,
		},
		{
			name:       "allows ollama loopback when local allowed",
			raw:        "http://127.0.0.1:11434",
			allowLocal: true,
			wantBase:   "http://127.0.0.1:11434",
			wantPath:   "/v1/chat/completions",
		},
		{
			name:       "splits v1 suffix",
			raw:        "http://127.0.0.1:1234/v1/",
			allowLocal: true,
			wantBase:   "http://127.0.0.1:1234/v1",
			wantPath:   "/chat/completions",
		},
		{
			name:       "splits full chat completions suffix",
			raw:        "http://127.0.0.1:1234/api/v1/chat/completions",
			allowLocal: true,
			wantBase:   "http://127.0.0.1:1234/api/v1",
			wantPath:   "/chat/completions",
		},
		{
			name:       "allows public HTTPS IPv4 literal",
			raw:        "https://1.1.1.1/v1",
			allowLocal: false,
			wantBase:   "https://1.1.1.1/v1",
			wantPath:   "/chat/completions",
		},
		{
			name:       "rejects NAT64 synthesized IPv6 when local disabled",
			raw:        "https://[64:ff9b::127.0.0.1]/v1",
			allowLocal: false,
			wantErr:    true,
		},
		{
			name:       "rejects IETF protocol assignment range when local disabled",
			raw:        "https://192.0.0.1/v1",
			allowLocal: false,
			wantErr:    true,
		},
		{
			name:    "rejects loopback inside a 6to4 address",
			raw:     "https://[2002:7f00:1::]/v1",
			wantErr: true,
		},
		{
			name:    "rejects a Teredo address",
			raw:     "https://[2001::1]/v1",
			wantErr: true,
		},
		{
			name:    "rejects a local-use NAT64 address",
			raw:     "https://[64:ff9b:1::7f00:1]/v1",
			wantErr: true,
		},
		{
			name:    "rejects the reserved IPv4 range",
			raw:     "https://240.0.0.1/v1",
			wantErr: true,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			base, path, err := ValidateCustomBaseURL(tc.raw, tc.allowLocal)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("expected error for %q, got base=%q path=%q", tc.raw, base, path)
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error for %q: %v", tc.raw, err)
			}
			if base != tc.wantBase || path != tc.wantPath {
				t.Fatalf("got (%q, %q), want (%q, %q)", base, path, tc.wantBase, tc.wantPath)
			}
		})
	}
}

func TestKeylessLocalProviderOmitsAuthHeader(t *testing.T) {
	var sawAuthHeader string
	var gotBody map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		sawAuthHeader = r.Header.Get("Authorization")
		raw, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(raw, &gotBody)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"OK"}}]}`))
	}))
	defer srv.Close()

	client, err := NewClientForProviderWithConfig(ProviderConfig{
		Provider:   "ollama",
		APIKey:     "",
		Model:      "llama3.2",
		BaseURL:    srv.URL,
		AllowLocal: true,
	})
	if err != nil {
		t.Fatalf("NewClientForProviderWithConfig: %v", err)
	}
	if !client.Enabled() {
		t.Fatal("expected keyless ollama client to be enabled")
	}
	if err := client.ValidateCredentials(context.Background()); err != nil {
		t.Fatalf("ValidateCredentials: %v", err)
	}
	if sawAuthHeader != "" {
		t.Fatalf("expected no Authorization header for keyless ollama, got %q", sawAuthHeader)
	}
	if maxTok, _ := gotBody["max_tokens"].(float64); maxTok < 16 {
		t.Fatalf("expected validation max_tokens >= 16, got %v", gotBody["max_tokens"])
	}
}

func TestValidateCredentialsReasoningModelBudget(t *testing.T) {
	var gotBody map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(raw, &gotBody)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"OK"}}]}`))
	}))
	defer srv.Close()

	client := &Client{
		apiKey:   "sk-test-reasoning-key-012345",
		model:    "o4-mini",
		baseURL:  srv.URL,
		chatPath: "/v1/chat/completions",
		provider: "openai",
		personal: true,
		http:     srv.Client(),
	}
	if err := client.ValidateCredentials(context.Background()); err != nil {
		t.Fatalf("ValidateCredentials: %v", err)
	}
	if maxComp, _ := gotBody["max_completion_tokens"].(float64); maxComp < 64 {
		t.Fatalf("expected reasoning model max_completion_tokens >= 64, got %v", gotBody["max_completion_tokens"])
	}
}

func TestParseResumeInstructionsListAll20Templates(t *testing.T) {
	expected := []string{
		"classic", "classic-serif", "ivy", "compact", "executive", "modern",
		"minimal", "faang", "academic", "product", "editorial", "swiss",
		"slate", "mono", "atlas", "horizon", "timeline", "bold", "elegant", "cascade",
	}
	for _, tpl := range expected {
		if !strings.Contains(resumeParseInstructions, `"`+tpl+`"`) {
			t.Errorf("resumeParseInstructions missing template %q", tpl)
		}
	}
}

func TestCustomProviderKeylessClientConstruction(t *testing.T) {
	c, err := NewClientForProviderWithConfig(ProviderConfig{
		Provider:   "custom",
		APIKey:     "",
		Model:      "qwen2.5",
		BaseURL:    "http://127.0.0.1:8080/v1",
		AllowLocal: true,
	})
	if err != nil {
		t.Fatalf("expected keyless custom local client, got err: %v", err)
	}
	if !c.Enabled() {
		t.Fatal("expected keyless custom local client to be enabled")
	}
}
