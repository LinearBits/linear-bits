package padml

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestConfigFromEnvFallsBackToSharedAPIKeyNames(t *testing.T) {
	tests := []struct {
		name string
		env  map[string]string
		want string
	}{
		{
			name: "pad specific wins",
			env: map[string]string{
				"LINEAR_ML_PAD_API_KEY":  "pad-key",
				"LINEAR_ML_API__API_KEY": "shared-key",
				"LINEAR_ML_API_KEY":      "legacy-key",
			},
			want: "pad-key",
		},
		{
			name: "documented shared key is honoured",
			env:  map[string]string{"LINEAR_ML_API__API_KEY": "shared-key"},
			want: "shared-key",
		},
		{
			name: "legacy key is honoured",
			env:  map[string]string{"LINEAR_ML_API_KEY": "legacy-key"},
			want: "legacy-key",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			for _, name := range []string{
				"LINEAR_ML_PAD_API_KEY", "LINEAR_ML_API__API_KEY", "LINEAR_ML_API_KEY",
			} {
				t.Setenv(name, "")
			}
			for name, value := range tt.env {
				t.Setenv(name, value)
			}
			if got := ConfigFromEnv().APIKey; got != tt.want {
				t.Fatalf("APIKey = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestValidateRequiresAPIKeyWhenURLSet(t *testing.T) {
	if err := Validate(Config{}); err != nil {
		t.Fatalf("unset URL must be valid: %v", err)
	}
	if err := Validate(Config{BaseURL: "http://localhost:8092"}); err == nil {
		t.Fatal("URL without key must fail")
	}
	if err := Validate(Config{BaseURL: "http://localhost:8092", APIKey: "k"}); err != nil {
		t.Fatalf("URL with key must pass: %v", err)
	}
	if New(Config{BaseURL: "http://localhost:8092"}).Available() {
		t.Fatal("client without key must be unavailable")
	}
}

func TestDefaultTimeoutOutlivesServerPredictBudget(t *testing.T) {
	// linearml-core serves /predict with a 60s wall-clock budget and only 8 pool
	// slots. A client that hangs up earlier abandons work the server keeps doing,
	// which burns a slot for the remainder with nobody left to read the answer.
	if defaultTimeout < serverPredictBudget {
		t.Fatalf("defaultTimeout = %s, want >= the server's %s predict budget",
			defaultTimeout, serverPredictBudget)
	}
}

func TestPredictConcurrencyDefaultsBelowServerPoolSize(t *testing.T) {
	t.Setenv("LINEAR_ML_PAD_MAX_CONCURRENT", "")
	cfg := ConfigFromEnv()
	if cfg.PredictConcurrency != defaultPredictConcurrency {
		t.Fatalf("PredictConcurrency = %d, want %d", cfg.PredictConcurrency, defaultPredictConcurrency)
	}
	if cfg.PredictConcurrency >= serverPredictConcurrency {
		t.Fatalf("default concurrency %d must remain below the %d-slot server pool",
			cfg.PredictConcurrency, serverPredictConcurrency)
	}

	t.Setenv("LINEAR_ML_PAD_MAX_CONCURRENT", "3")
	if got := ConfigFromEnv().PredictConcurrency; got != 3 {
		t.Fatalf("configured PredictConcurrency = %d, want 3", got)
	}
	if got := cap(New(Config{BaseURL: "http://padml", PredictConcurrency: 99}).predictSlots); got != serverPredictConcurrency {
		t.Fatalf("clamped predict slots = %d, want %d", got, serverPredictConcurrency)
	}
}

func TestOptimizeFSRSSurfacesDegradedFlag(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"degraded":        true,
			"degraded_reason": "using default scheduler weights",
		})
	}))
	defer srv.Close()

	c := New(Config{BaseURL: srv.URL, APIKey: "test-key", Timeout: time.Second})
	res, err := c.OptimizeFsrs(context.Background(), "user-1", nil)
	if err != nil {
		t.Fatal(err)
	}
	if !res.Degraded || res.DegradedReason == "" {
		t.Fatalf("degraded flag dropped: %+v", res)
	}

}
