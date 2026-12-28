package config

import (
	"strings"
	"testing"
)

func lookup(vars map[string]string) Lookup {
	return func(name string) string { return vars[name] }
}

// productionVars is a production environment Validate accepts.
func productionVars() map[string]string {
	return map[string]string{
		"APP_ENV":                   "production",
		"DATABASE_URL":              "postgres://app@db/linear",
		"RLS_BYPASS_DATABASE_URL":   "postgres://bypass@db/linear",
		"ALLOWED_ORIGINS":           "https://learn.example",
		"RUN_MIGRATIONS":            "true",
		"TRUST_PROXY_HEADERS":       "true",
		"SECRETS_ENCRYPTION_KEY":    "secrets-key",
		"CREDENTIAL_SIGNING_KEY":    "credential-seed",
		"HOCUSPOCUS_AUTH_SECRET":    "collab-secret",
		"RUN_CHALLENGE_SIGNING_KEY": "challenge-seed",
		"RUN_CHALLENGE_SIGNING_KID": "pad-api-2026-12",
		"RUN_RESULT_VERIFY_KEYS":    "judge:public",
	}
}

func TestValidateAcceptsCompleteProduction(t *testing.T) {
	if err := LoadFrom(lookup(productionVars())).Validate(); err != nil {
		t.Fatalf("complete production config refused: %v", err)
	}
}

func TestValidateAcceptsAnythingOutsideProduction(t *testing.T) {
	for _, vars := range []map[string]string{
		{},
		{"APP_ENV": "development"},
		{"APP_ENV": "preview", "SEED_TEST_USER_PASSWORD": "x"},
	} {
		if err := LoadFrom(lookup(vars)).Validate(); err != nil {
			t.Fatalf("%v: non-production config refused: %v", vars, err)
		}
	}
}

// Each production requirement fails the boot on its own, and the message
// names the variable so the operator knows what to set.
func TestValidateRefusesEachMissingProductionValue(t *testing.T) {
	for _, tc := range []struct {
		change func(map[string]string)
		want   string
	}{
		{func(v map[string]string) { delete(v, "DATABASE_URL") }, "DATABASE_URL is required"},
		{func(v map[string]string) { delete(v, "RLS_BYPASS_DATABASE_URL") }, "RLS_BYPASS_DATABASE_URL is required"},
		{func(v map[string]string) { v["ALLOWED_ORIGINS"] = "http://plain.example" }, "ALLOWED_ORIGINS"},
		{func(v map[string]string) { v["TRUST_PROXY_HEADERS"] = "false" }, "TRUST_PROXY_HEADERS=true"},
		{func(v map[string]string) { v["SENTRY_REQUIRED"] = "maybe" }, "SENTRY_REQUIRED must be true or false"},
		{func(v map[string]string) { v["SENTRY_REQUIRED"] = "true" }, "SENTRY_DSN is required"},
		{func(v map[string]string) { v["SEED_TEST_USER_PASSWORD"] = "pw" }, "SEED_TEST_USER_PASSWORD is forbidden"},
		{func(v map[string]string) { delete(v, "SECRETS_ENCRYPTION_KEY") }, "SECRETS_ENCRYPTION_KEY"},
		{func(v map[string]string) { v["CREDENTIAL_SIGNING_KEY"] = "  " }, "CREDENTIAL_SIGNING_KEY"},
		{func(v map[string]string) { delete(v, "HOCUSPOCUS_AUTH_SECRET") }, "HOCUSPOCUS_AUTH_SECRET"},
		{func(v map[string]string) { delete(v, "RUN_RESULT_VERIFY_KEYS") }, "RUN_RESULT_VERIFY_KEYS"},
		{func(v map[string]string) { v["ERP_DATABASE_URL"] = "postgres://erp@db/erp" }, "ERP_DATABASE_URL is retired"},
	} {
		vars := productionVars()
		tc.change(vars)
		err := LoadFrom(lookup(vars)).Validate()
		if err == nil || !strings.Contains(err.Error(), tc.want) {
			t.Errorf("want a refusal naming %q, got %v", tc.want, err)
		}
	}
}

// Railway is production even when APP_ENV says otherwise, and requires Sentry
// unless SENTRY_REQUIRED=false says the project runs without it.
func TestValidateTreatsRailwayAsProduction(t *testing.T) {
	vars := productionVars()
	vars["APP_ENV"] = "development"
	vars["RAILWAY_ENVIRONMENT_ID"] = "env-id"
	vars["RAILWAY_SERVICE_NAME"] = "linearbits-app"
	vars["RAILWAY_ENVIRONMENT_NAME"] = "development"
	delete(vars, "SECRETS_ENCRYPTION_KEY")
	err := LoadFrom(lookup(vars)).Validate()
	for _, want := range []string{"SENTRY_DSN is required", "SECRETS_ENCRYPTION_KEY", `Railway service "linearbits-app", environment "development"`} {
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Fatalf("want %q in %v", want, err)
		}
	}
	// A development Railway environment is not a named production one.
	if strings.Contains(err.Error(), "SEED_TEST_USER_PASSWORD") {
		t.Fatalf("unexpected refusal: %v", err)
	}
	vars["SENTRY_REQUIRED"] = "false"
	vars["SECRETS_ENCRYPTION_KEY"] = "secrets-key"
	if err := LoadFrom(lookup(vars)).Validate(); err != nil {
		t.Fatalf("SENTRY_REQUIRED=false still refused: %v", err)
	}
}

func TestValidateSingleUnitDoesNotNeedProxyTrust(t *testing.T) {
	vars := productionVars()
	vars["SINGLE_UNIT"] = "true"
	delete(vars, "TRUST_PROXY_HEADERS")
	if err := LoadFrom(lookup(vars)).Validate(); err != nil {
		t.Fatalf("single unit refused without TRUST_PROXY_HEADERS: %v", err)
	}
}

func TestValidateSkipsRunAttestationWhenRunnerDisabled(t *testing.T) {
	vars := productionVars()
	vars["CODE_RUNNER_DISABLED"] = "true"
	for _, name := range []string{"RUN_CHALLENGE_SIGNING_KEY", "RUN_CHALLENGE_SIGNING_KID", "RUN_RESULT_VERIFY_KEYS"} {
		delete(vars, name)
	}
	if err := LoadFrom(lookup(vars)).Validate(); err != nil {
		t.Fatalf("disabled runner still needs attestation keys: %v", err)
	}
}

// Every problem is reported in one pass.
func TestValidateReportsEveryProblem(t *testing.T) {
	err := LoadFrom(lookup(map[string]string{"APP_ENV": "production"})).Validate()
	if err == nil {
		t.Fatal("empty production config accepted")
	}
	for _, want := range []string{"DATABASE_URL", "RLS_BYPASS_DATABASE_URL", "ALLOWED_ORIGINS", "TRUST_PROXY_HEADERS", "HOCUSPOCUS_AUTH_SECRET", "RUN_CHALLENGE_SIGNING_KEY"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("refusal does not name %s: %v", want, err)
		}
	}
}

func TestLoadDatabaseSection(t *testing.T) {
	cfg := LoadFrom(lookup(map[string]string{
		"APP_ENV":                     "production",
		"DATABASE_URL":                " postgres://app@db/linear ",
		"RLS_BYPASS_DATABASE_URL":     "postgres://bypass@db/linear",
		"OWNER_DATABASE_URL":          "postgres://owner@db/linear",
		"DATABASE_MAX_CONNS":          "12",
		"DATABASE_MIN_CONNS":          "-1",
		"RLS_BYPASS_DB_MAX_CONNS":     "nope",
		"RUN_MIGRATIONS":              "TRUE",
		"RUN_CONTENT_SEED":            "yes",
		"MIGRATIONS_APPROVED_THROUGH": "264",
	}))
	db := cfg.Database
	if db.URL != "postgres://app@db/linear" || cfg.DatabaseURL != db.URL {
		t.Fatalf("URL = %q, DatabaseURL = %q", db.URL, cfg.DatabaseURL)
	}
	if db.BypassURL != "postgres://bypass@db/linear" || db.OwnerURL != "postgres://owner@db/linear" || cfg.ERPOwnerDatabaseURL != db.OwnerURL {
		t.Fatalf("bypass/owner = %+v", db)
	}
	if db.MaxConns != 12 || db.MinConns != 0 || db.BypassMaxConns != 0 {
		t.Fatalf("pool sizes = %d/%d/%d, want 12/0/0 (0 takes the default)", db.MaxConns, db.MinConns, db.BypassMaxConns)
	}
	// RUN_* switches keep their historical spelling: 1 or true, not yes.
	if !db.RunMigrations || db.RunContentSeed || db.RunJobtraceSeed || !db.NeedsLifecycle() {
		t.Fatalf("switches = %+v", db)
	}
	if !db.Production || !db.MigrationApproval.Required || db.MigrationApproval.Through != "264" {
		t.Fatalf("production/approval = %v %+v", db.Production, db.MigrationApproval)
	}
}

// The approval rule is migrate.ApprovalFrom's: only a named production
// environment needs one, and a self-hosted single unit opts in by setting it.
func TestLoadMigrationApprovalRequirement(t *testing.T) {
	for _, tc := range []struct {
		vars     map[string]string
		required bool
	}{
		{map[string]string{"RAILWAY_ENVIRONMENT_ID": "id", "RAILWAY_ENVIRONMENT_NAME": "development"}, false},
		{map[string]string{"RAILWAY_ENVIRONMENT_ID": "id", "RAILWAY_ENVIRONMENT_NAME": "production"}, true},
		{map[string]string{"APP_ENV": "production", "SINGLE_UNIT": "true"}, false},
		{map[string]string{"APP_ENV": "production", "SINGLE_UNIT": "true", "MIGRATIONS_APPROVED_THROUGH": "1"}, true},
	} {
		if got := LoadFrom(lookup(tc.vars)).Database.MigrationApproval.Required; got != tc.required {
			t.Errorf("%v: approval required = %v, want %v", tc.vars, got, tc.required)
		}
	}
}

func TestRunCeilingDefaultsMatchThePlan(t *testing.T) {
	cfg := LoadFrom(lookup(nil))
	if cfg.RunCeiling.GlobalMax != 5000 || cfg.RunCeiling.PerUserMax != 500 {
		t.Fatalf("defaults %+v", cfg.RunCeiling)
	}
	cfg = LoadFrom(lookup(map[string]string{"CODE_RUN_DAILY_GLOBAL_MAX": "12", "CODE_RUN_DAILY_PER_USER_MAX": "nope"}))
	if cfg.RunCeiling.GlobalMax != 12 || cfg.RunCeiling.PerUserMax != 500 {
		t.Fatalf("env limits %+v", cfg.RunCeiling)
	}
	cfg = LoadFrom(lookup(map[string]string{"CODE_RUN_DAILY_GLOBAL_MAX": "0", "CODE_RUN_DAILY_PER_USER_MAX": "-3"}))
	if cfg.RunCeiling.GlobalMax != 0 || cfg.RunCeiling.PerUserMax != 500 {
		t.Fatalf("0 disables a line, a negative is ignored: %+v", cfg.RunCeiling)
	}
}

func TestEdgeTrustGaps(t *testing.T) {
	if gaps := LoadFrom(lookup(nil)).EdgeTrustGaps(); gaps != nil {
		t.Fatalf("non-production gaps = %v", gaps)
	}
	gaps := LoadFrom(lookup(map[string]string{"APP_ENV": "production"})).EdgeTrustGaps()
	if strings.Join(gaps, ",") != "TRUST_PROXY_HEADERS,EDGE_PROXY_SECRET" {
		t.Fatalf("gaps = %v", gaps)
	}
	cfg := LoadFrom(lookup(map[string]string{"APP_ENV": "production", "TRUST_PROXY_HEADERS": "1", "EDGE_PROXY_SECRET": " s "}))
	if gaps := cfg.EdgeTrustGaps(); len(gaps) != 0 || cfg.Proxy.EdgeSecret != "s" {
		t.Fatalf("gaps = %v, secret = %q", gaps, cfg.Proxy.EdgeSecret)
	}
}

func TestTrustsForwardedProto(t *testing.T) {
	for vars, want := range map[string]bool{
		"":                    false,
		"TRUST_PROXY_HEADERS": true,
		"SINGLE_UNIT":         true,
	} {
		env := map[string]string{}
		if vars != "" {
			env[vars] = "true"
		}
		if got := LoadFrom(lookup(env)).TrustsForwardedProto(); got != want {
			t.Errorf("%q: TrustsForwardedProto = %v, want %v", vars, got, want)
		}
	}
}

func TestCredentialIssuanceQuiescedFailsClosed(t *testing.T) {
	for raw, want := range map[string]bool{"": false, "false": false, "true": true, "garbage": true} {
		got := loadCredentialSigning(lookup(map[string]string{"CREDENTIAL_ISSUANCE_QUIESCED": raw})).IssuanceQuiesced
		if got != want {
			t.Errorf("%q: quiesced = %v, want %v", raw, got, want)
		}
	}
}
