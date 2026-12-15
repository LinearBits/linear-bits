package mlgateway

import "testing"

func TestResolveServiceURL(t *testing.T) {
	t.Setenv("LINEAR_ML_PAD_BASE_URL", "")
	t.Setenv("LINEAR_ML_GATEWAY_URL", "")
	if got := ResolveServiceURL("LINEAR_ML_PAD_BASE_URL", "/pad", ""); got != "" {
		t.Fatalf("got %q, want empty", got)
	}

	t.Setenv("LINEAR_ML_GATEWAY_URL", "https://ml.internal/")
	if got := ResolveServiceURL("LINEAR_ML_PAD_BASE_URL", "/pad", "http://127.0.0.1:8092"); got != "https://ml.internal/pad" {
		t.Fatalf("got %q, want https://ml.internal/pad", got)
	}
	if got := ResolveServiceURL("RESUME_PARSER_API_URL", "/resume/api", "http://127.0.0.1:8091/api"); got != "https://ml.internal/resume/api" {
		t.Fatalf("got %q, want https://ml.internal/resume/api", got)
	}

	t.Setenv("LINEAR_ML_PAD_BASE_URL", "http://127.0.0.1:8092/")
	if got := ResolveServiceURL("LINEAR_ML_PAD_BASE_URL", "/pad", ""); got != "http://127.0.0.1:8092" {
		t.Fatalf("got %q, want explicit override", got)
	}
}

func TestResolveAPIKey(t *testing.T) {
	for _, key := range []string{"LINEAR_ML_PAD_API_KEY", "LINEAR_ML_API__API_KEY", "LINEAR_ML_API_KEY"} {
		t.Setenv(key, "")
	}
	t.Setenv("LINEAR_ML_API_KEY", "legacy")
	if got := ResolveAPIKey("LINEAR_ML_PAD_API_KEY"); got != "legacy" {
		t.Fatalf("got %q, want legacy", got)
	}
	t.Setenv("LINEAR_ML_API__API_KEY", "shared")
	if got := ResolveAPIKey("LINEAR_ML_PAD_API_KEY"); got != "shared" {
		t.Fatalf("got %q, want shared", got)
	}
	t.Setenv("LINEAR_ML_PAD_API_KEY", "explicit")
	if got := ResolveAPIKey("LINEAR_ML_PAD_API_KEY"); got != "explicit" {
		t.Fatalf("got %q, want explicit", got)
	}
}
