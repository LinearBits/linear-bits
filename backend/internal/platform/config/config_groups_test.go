package config

import "testing"

func TestConfigScopeProjections(t *testing.T) {
	t.Setenv("INTERNAL_SERVICE_JWT_SECRET", "0123456789abcdef0123456789abcdef")
	t.Setenv("ERP_ENABLED", "true")
	t.Setenv("JOBS_DATABASE_URL", "postgres://jobs/db")
	t.Setenv("MAX_ROOMS", "123")

	cfg := Load()
	if got := cfg.Core().InternalServiceJWTSecret; got != "0123456789abcdef0123456789abcdef" {
		t.Fatalf("Core().InternalServiceJWTSecret = %q", got)
	}
	if got := cfg.Learn().MaxRooms; got != 123 {
		t.Fatalf("Learn().MaxRooms = %d, want 123", got)
	}
	if got := cfg.ERP().EnabledMode; got != "true" {
		t.Fatalf("ERP().EnabledMode = %q, want true", got)
	}
	if got := cfg.Jobs().DatabaseURL; got != "postgres://jobs/db" {
		t.Fatalf("Jobs().DatabaseURL = %q", got)
	}
	if cfg.Observability().Sentry.Environment == "" && cfg.Sentry.Environment != "" {
		t.Fatal("Observability() did not project Sentry config")
	}
}
