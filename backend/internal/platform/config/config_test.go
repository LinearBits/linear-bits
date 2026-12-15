package config

import (
	"os"
	"testing"
)

func TestLoad(t *testing.T) {
	os.Setenv("PORT", "9090")
	os.Setenv("MAX_ROOMS", "100")
	os.Setenv("DATABASE_URL", "postgres://foo")
	os.Setenv("ALLOWED_ORIGINS", "http://localhost:3000, http://example.com ")
	os.Setenv("API_MAX_INFLIGHT", "64")
	defer os.Clearenv()

	cfg := Load()

	if cfg.Port != "9090" {
		t.Errorf("expected 9090, got %s", cfg.Port)
	}
	if cfg.MaxRooms != 100 {
		t.Errorf("expected 100, got %d", cfg.MaxRooms)
	}
	if cfg.DatabaseURL != "postgres://foo" {
		t.Errorf("expected postgres://foo, got %s", cfg.DatabaseURL)
	}
	if len(cfg.AllowedOrigins) != 2 || cfg.AllowedOrigins[1] != "http://example.com" {
		t.Errorf("unexpected allowed origins: %v", cfg.AllowedOrigins)
	}
	if cfg.WSRateLimit != 60 {
		t.Errorf("expected 60, got %d", cfg.WSRateLimit)
	}
	if cfg.APIMaxInflight != 64 {
		t.Errorf("expected 64, got %d", cfg.APIMaxInflight)
	}
}

func TestLoadRejectsNonOriginCORSAllowlistEntries(t *testing.T) {
	t.Setenv("ALLOWED_ORIGINS", "null,*,https://user:pass@example.com,https://example.com/path,https://app.example/")

	cfg := Load()

	if len(cfg.AllowedOrigins) != 1 || cfg.AllowedOrigins[0] != "https://app.example" {
		t.Fatalf("allowed origins = %v, want only the exact web origin", cfg.AllowedOrigins)
	}
}

func TestRequireProductionOriginsFailsClosed(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("ALLOWED_ORIGINS", "")
	if err := RequireProductionOrigins(Load()); err == nil {
		t.Fatal("empty allowlist must fail in production")
	}
	t.Setenv("ALLOWED_ORIGINS", "https://learn.example")
	if err := RequireProductionOrigins(Load()); err != nil {
		t.Fatalf("allowlist present: %v", err)
	}
}

func TestRequireProductionOriginsSkippedOutsideProduction(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	if err := RequireProductionOrigins(Config{}); err != nil {
		t.Fatalf("dev must not require origins: %v", err)
	}
}

func TestLoadRunAttestationV2KeyConfiguration(t *testing.T) {
	t.Setenv("RUN_CHALLENGE_SIGNING_KEY", " api-seed ")
	t.Setenv("RUN_CHALLENGE_SIGNING_KID", " pad-current ")
	t.Setenv("RUN_RESULT_VERIFY_KEYS", " judge-current:public-key ")

	cfg := Load()
	if cfg.RunChallengeSigningKey != "api-seed" ||
		cfg.RunChallengeSigningKID != "pad-current" ||
		cfg.RunResultVerifyKeys != "judge-current:public-key" {
		t.Fatalf("runner v2 config not normalized: %+v", cfg)
	}
}

// Production gave credentialed CORS to a plain-http origin added by mistake.
func TestLoadDropsPlainHTTPOriginsInProduction(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("ALLOWED_ORIGINS", "http://linearbits.com,https://learn.linearbits.com,http://localhost:5173,http://127.0.0.1:4321,http://[::1]:3000")
	cfg := Load()
	want := []string{"https://learn.linearbits.com", "http://localhost:5173", "http://127.0.0.1:4321", "http://[::1]:3000"}
	if len(cfg.AllowedOrigins) != len(want) {
		t.Fatalf("allowed origins = %v, want %v", cfg.AllowedOrigins, want)
	}
	for i := range want {
		if cfg.AllowedOrigins[i] != want[i] {
			t.Fatalf("allowed origins = %v, want %v", cfg.AllowedOrigins, want)
		}
	}
	t.Setenv("ALLOWED_ORIGINS", "http://linearbits.com")
	if err := RequireProductionOrigins(Load()); err == nil {
		t.Fatal("an allowlist of only plain-http origins must fail in production")
	}
}

func TestLoadReadsRateLimitsFromEnv(t *testing.T) {
	t.Setenv("WS_RATE_LIMIT", "240")
	t.Setenv("NEW_ROOM_RATE_LIMIT", "0")
	t.Setenv("API_RATE_LIMIT", "nonsense")
	t.Setenv("TOKEN_RATE_LIMIT", "45")
	cfg := Load()
	if cfg.WSRateLimit != 240 || cfg.NewRoomRateLimit != 20 || cfg.APIRateLimit != 120 || cfg.TokenRateLimit != 45 {
		t.Fatalf("limits ws=%d new=%d api=%d token=%d", cfg.WSRateLimit, cfg.NewRoomRateLimit, cfg.APIRateLimit, cfg.TokenRateLimit)
	}
}

func TestJobsSwitchDefaults(t *testing.T) {
	t.Setenv("JOBS_INGEST_ENABLED", "")
	t.Setenv("JOBS_IT_ONLY", "")
	cfg := Load()
	if cfg.JobsIngestEnabled {
		t.Fatal("Jobs ingest must stay off unless JOBS_INGEST_ENABLED is set")
	}
	if !cfg.JobsITOnly {
		t.Fatal("Jobs must default to IT roles only")
	}

	t.Setenv("JOBS_INGEST_ENABLED", "true")
	t.Setenv("JOBS_IT_ONLY", "false")
	cfg = Load()
	if !cfg.JobsIngestEnabled || cfg.JobsITOnly {
		t.Fatalf("ingest=%v itOnly=%v, want true/false", cfg.JobsIngestEnabled, cfg.JobsITOnly)
	}
}

// Browsers send Origin without the scheme's default port, so an allowlist
// entry that spelled it out never matched and every unsafe request was 403.
func TestNormalizeAllowedOriginDropsDefaultPort(t *testing.T) {
	for raw, want := range map[string]string{
		"https://LinearBits.com:443": "https://linearbits.com",
		"http://example.com:80/":     "http://example.com",
		"https://example.com:8443":   "https://example.com:8443",
		"http://localhost:4321":      "http://localhost:4321",
		"https://[::1]:443":          "https://[::1]",
	} {
		got, ok := normalizeAllowedOrigin(raw)
		if !ok || got != want {
			t.Errorf("normalizeAllowedOrigin(%q) = %q, %v; want %q", raw, got, ok, want)
		}
	}
}

func TestERPSwitchDefaults(t *testing.T) {
	t.Setenv("ERP_ENABLED", "")
	cfg := Load()
	if cfg.ERPEnabledMode != "auto" {
		t.Fatalf("ERPEnabledMode = %q, want auto", cfg.ERPEnabledMode)
	}

	t.Setenv("ERP_ENABLED", "false")
	t.Setenv("ERP_DATABASE_URL", " postgres://elsewhere/erp ")
	cfg = Load()
	if cfg.ERPEnabledMode != "false" || cfg.ERPDatabaseURL != "postgres://elsewhere/erp" {
		t.Fatalf("explicit off = %+v", cfg)
	}
}
