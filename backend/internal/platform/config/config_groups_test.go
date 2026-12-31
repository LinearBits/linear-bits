package config

import "testing"

func TestConfigScopeProjections(t *testing.T) {
	t.Setenv("INTERNAL_SERVICE_JWT_SECRET", "0123456789abcdef0123456789abcdef")
	t.Setenv("ERP_ENABLED", "true")
	t.Setenv("JOBS_DATABASE_URL", "postgres://jobs/db")
	t.Setenv("MAX_ROOMS", "123")
	t.Setenv("LEARN_INTERNAL_URL", "https://learn.internal/")
	t.Setenv("ERP_INTERNAL_URL", "https://erp.internal")
	t.Setenv("JOBS_INTERNAL_URL", "https://jobs.internal")

	cfg := Load()
	if got := cfg.Core().InternalServiceJWTSecret; got != "0123456789abcdef0123456789abcdef" {
		t.Fatalf("Core().InternalServiceJWTSecret = %q", got)
	}
	if targets := cfg.Core().Federation.EffectiveWebhookTargets(); len(targets) != 3 {
		t.Fatalf("EffectiveWebhookTargets len = %d, want 3", len(targets))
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

func TestFederationExplicitWebhookTargetsOverrideAndDisable(t *testing.T) {
	t.Setenv("LEARN_INTERNAL_URL", "https://learn.internal")
	t.Setenv("OUTBOX_WEBHOOK_TARGETS", "erp=https://custom-erp.internal,custom=https://webhook.internal")

	cfg := Load()
	targets := cfg.Federation.EffectiveWebhookTargets()
	if len(targets) != 2 || targets[0].Audience != "linear-erp" || targets[1].Audience != "linear-custom" {
		t.Fatalf("unexpected explicit targets: %+v", targets)
	}

	t.Setenv("OUTBOX_WEBHOOK_TARGETS", "none")
	if got := Load().Federation.EffectiveWebhookTargets(); len(got) != 0 {
		t.Fatalf("expected empty targets when OUTBOX_WEBHOOK_TARGETS=none, got %+v", got)
	}
}
