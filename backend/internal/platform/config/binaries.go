package config

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/migrate"
)

// MigrateJob configures cmd/migrate, the binary that applies migrations as a
// release step.
type MigrateJob struct {
	// Dir is MIGRATIONS_DIR, a filesystem tree that replaces the embedded one
	// (the -dir flag wins over it).
	Dir string
	// DSN is the connection migrations run on: OWNER_DATABASE_URL, else the
	// URL DATABASE_CONNECTION picks (public: DATABASE_PUBLIC_URL, prod:
	// DATABASE_URL_PRODUCTION) when it is set, else DATABASE_URL.
	DSN string
	// RuntimeDSN is DATABASE_URL (used post-migration to refresh least-privilege grants).
	RuntimeDSN string
	// BypassDSN is RLS_BYPASS_DATABASE_URL (used post-migration to refresh bypass-role grants).
	BypassDSN string
	// Timeout is MIGRATE_TIMEOUT (default 30m).
	Timeout time.Duration
	// TimeoutInvalid holds MIGRATE_TIMEOUT when it is not a positive duration.
	TimeoutInvalid string
	// Approval is MIGRATIONS_APPROVED_THROUGH and whether it is required.
	Approval migrate.Approval
	// Modules is the parsed MIGRATION_MODULES list (default: all).
	Modules []string
	// ModulesInvalid holds MIGRATION_MODULES when invalid.
	ModulesInvalid error
}

// DefaultMigrateTimeout bounds a migration run when MIGRATE_TIMEOUT is unset.
const DefaultMigrateTimeout = 30 * time.Minute

// LoadMigrateJob reads the MigrateJob settings from the process environment.
func LoadMigrateJob() MigrateJob { return loadMigrateJob(processEnv) }

func loadMigrateJob(get Lookup) MigrateJob {
	job := MigrateJob{
		Dir:      strings.TrimSpace(get("MIGRATIONS_DIR")),
		Timeout:  DefaultMigrateTimeout,
		Approval: migrate.ApprovalFrom(get),
	}
	mods, err := migrate.ParseModules(get(migrate.ModulesEnv))
	if err != nil {
		job.ModulesInvalid = err
	} else {
		job.Modules = mods
	}
	job.RuntimeDSN = strings.TrimSpace(get("DATABASE_URL"))
	job.BypassDSN = strings.TrimSpace(get("RLS_BYPASS_DATABASE_URL"))
	job.DSN = strings.TrimSpace(get("OWNER_DATABASE_URL"))
	if job.DSN == "" {
		switch strings.ToLower(strings.TrimSpace(get("DATABASE_CONNECTION"))) {
		case "public":
			job.DSN = strings.TrimSpace(get("DATABASE_PUBLIC_URL"))
		case "prod":
			job.DSN = strings.TrimSpace(get("DATABASE_URL_PRODUCTION"))
		}
	}
	if job.DSN == "" {
		job.DSN = strings.TrimSpace(get("DATABASE_URL"))
	}
	if raw := strings.TrimSpace(get("MIGRATE_TIMEOUT")); raw != "" {
		d, err := time.ParseDuration(raw)
		if err != nil || d <= 0 {
			job.TimeoutInvalid = raw
		} else {
			job.Timeout = d
		}
	}
	return job
}

// Validate refuses a migration run without a database or with a bad timeout.
func (m MigrateJob) Validate() error {
	if m.DSN == "" {
		return errors.New("DATABASE_URL (or OWNER_DATABASE_URL) is required")
	}
	if m.TimeoutInvalid != "" {
		return fmt.Errorf("MIGRATE_TIMEOUT must be a positive duration (e.g. 45m), got %q", m.TimeoutInvalid)
	}
	if m.ModulesInvalid != nil {
		return fmt.Errorf("%s: %w", migrate.ModulesEnv, m.ModulesInvalid)
	}
	return nil
}

// RekeySecretsJob configures cmd/rekey-secrets, which re-encrypts stored
// secrets from SECRETS_ENCRYPTION_KEY_PREVIOUS to SECRETS_ENCRYPTION_KEY.
type RekeySecretsJob struct {
	// DatabaseURL is DATABASE_URL.
	DatabaseURL string
	// PreviousKeySet reports SECRETS_ENCRYPTION_KEY_PREVIOUS; shared/crypto
	// reads and checks the key ring itself.
	PreviousKeySet bool
}

// LoadRekeySecretsJob reads the RekeySecretsJob settings from the process
// environment.
func LoadRekeySecretsJob() RekeySecretsJob {
	return RekeySecretsJob{
		DatabaseURL:    strings.TrimSpace(processEnv("DATABASE_URL")),
		PreviousKeySet: strings.TrimSpace(processEnv("SECRETS_ENCRYPTION_KEY_PREVIOUS")) != "",
	}
}
