package main

import (
	"testing"
	"time"
)

func TestParseArgs(t *testing.T) {
	opts, err := parseArgs([]string{"--dry-run", "--dir", "/tmp/migrations"})
	if err != nil {
		t.Fatalf("parseArgs valid: %v", err)
	}
	if !opts.dryRun || opts.status || opts.dir != "/tmp/migrations" {
		t.Fatalf("unexpected options: %+v", opts)
	}

	opts, err = parseArgs([]string{"--status"})
	if err != nil {
		t.Fatalf("parseArgs status: %v", err)
	}
	if !opts.status {
		t.Fatalf("expected status=true, got %+v", opts)
	}

	for _, bad := range [][]string{{"--rollback"}, {"--steps", "1"}, {"extra"}} {
		if _, err := parseArgs(bad); err == nil {
			t.Fatalf("parseArgs(%v) should fail", bad)
		}
	}
}

func TestResolveMigrationDSN(t *testing.T) {
	t.Setenv("OWNER_DATABASE_URL", "")
	t.Setenv("DATABASE_CONNECTION", "")
	t.Setenv("DATABASE_PUBLIC_URL", "")
	t.Setenv("DATABASE_URL_PRODUCTION", "")
	t.Setenv("DATABASE_URL", "")
	if _, err := resolveMigrationDSN(); err == nil {
		t.Fatal("expected error when no DSN is set")
	}

	t.Setenv("DATABASE_URL", "postgres://app")
	got, err := resolveMigrationDSN()
	if err != nil || got != "postgres://app" {
		t.Fatalf("got (%q, %v), want postgres://app", got, err)
	}

	t.Setenv("OWNER_DATABASE_URL", "postgres://owner")
	got, err = resolveMigrationDSN()
	if err != nil || got != "postgres://owner" {
		t.Fatalf("got (%q, %v), want postgres://owner", got, err)
	}
}

func TestResolveMigrationsFSEmbeddedDefault(t *testing.T) {
	t.Setenv("MIGRATIONS_DIR", "")
	fsys, label, err := resolveMigrationsFS("")
	if err != nil {
		t.Fatalf("resolveMigrationsFS: %v", err)
	}
	if fsys == nil || label == "" {
		t.Fatalf("unexpected embedded result (%v, %q)", fsys, label)
	}
}

func TestResolveTimeout(t *testing.T) {
	t.Setenv("MIGRATE_TIMEOUT", "45m")
	d, err := resolveTimeout()
	if err != nil || d != 45*time.Minute {
		t.Fatalf("got (%v, %v), want 45m", d, err)
	}
	t.Setenv("MIGRATE_TIMEOUT", "invalid")
	if _, err := resolveTimeout(); err == nil {
		t.Fatal("expected error for invalid timeout")
	}
}
