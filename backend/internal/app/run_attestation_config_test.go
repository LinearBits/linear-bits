package app

import (
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// completeRunAttestationConfig carries the environment the test has set, the
// way cmd/server's config.Load records it.
func completeRunAttestationConfig() config.Config {
	return config.Config{
		Env:                    config.Load().Env,
		RunChallengeSigningKey: "dGVzdC1zZWVkLTMyLWJ5dGVzLWZvci1lZDI1NTE5MDA=",
		RunChallengeSigningKID: "pad-api-2026-08",
		RunResultVerifyKeys:    "learn-judge-2026-08:dGVzdC1wdWJsaWMtMzItYnl0ZXMtZm9yLWVkMjU1MTkw",
	}
}

// A production runtime with the full trio must boot: this is the only state
// that lets judged run evidence latch mastery, so the guard may not reject it.
//
// The acceptance alone proves nothing about the production branch —
// requireRunAttestationV2 returns nil at the len(missing) == 0 early exit
// before it ever asks IsProduction, so that half would still pass with the
// branch deleted. The environment assertion and the negative control below run
// under the same env and are what actually pin it: the incomplete trio can only
// fail closed by reaching the production branch.
func TestRunAttestationV2GuardAcceptsCompleteTrioInProduction(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "production-environment")
	t.Setenv("RAILWAY_SERVICE_NAME", "linear-pad-backend")
	t.Setenv("RAILWAY_ENVIRONMENT_NAME", "production")

	if !config.IsProduction() {
		t.Fatal("test environment is not production; the guard's production branch is unreachable here")
	}
	if err := requireRunAttestationV2(completeRunAttestationConfig()); err != nil {
		t.Fatalf("complete run attestation trio refused: %v", err)
	}

	incomplete := completeRunAttestationConfig()
	incomplete.RunResultVerifyKeys = ""
	err := requireRunAttestationV2(incomplete)
	if err == nil {
		t.Fatal("production boot continued with RUN_RESULT_VERIFY_KEYS unset")
	}
	if !strings.Contains(err.Error(), "RUN_RESULT_VERIFY_KEYS") {
		t.Fatalf("production failure does not name the missing variable: %v", err)
	}
}

// The guard fires on every Railway runtime, not only the production
// environment, because RAILWAY_ENVIRONMENT_ID is set in both. The message is
// the entire diagnostic an operator gets, so it must name the missing variable,
// the deployment, and where the generation commands live.
func TestRunAttestationV2GuardNamesEachMissingVariable(t *testing.T) {
	for _, tc := range []struct {
		name    string
		blank   func(*config.Config)
		missing string
	}{
		{"challenge signing key", func(c *config.Config) { c.RunChallengeSigningKey = "" }, "RUN_CHALLENGE_SIGNING_KEY"},
		{"challenge signing kid", func(c *config.Config) { c.RunChallengeSigningKID = "  " }, "RUN_CHALLENGE_SIGNING_KID"},
		{"result verify keys", func(c *config.Config) { c.RunResultVerifyKeys = "" }, "RUN_RESULT_VERIFY_KEYS"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("APP_ENV", "development")
			t.Setenv("RAILWAY_ENVIRONMENT_ID", "development-environment")
			t.Setenv("RAILWAY_SERVICE_NAME", "linear-pad-backend")
			t.Setenv("RAILWAY_ENVIRONMENT_NAME", "development")

			cfg := completeRunAttestationConfig()
			tc.blank(&cfg)
			err := requireRunAttestationV2(cfg)
			if err == nil {
				t.Fatalf("hosted runtime booted with %s unset", tc.missing)
			}
			message := err.Error()
			if !strings.Contains(message, tc.missing) {
				t.Fatalf("message does not name %s: %s", tc.missing, message)
			}
			for _, want := range []string{
				`Railway service "linear-pad-backend", environment "development"`,
				"backend/.env.example",
			} {
				if !strings.Contains(message, want) {
					t.Fatalf("message missing %q: %s", want, message)
				}
			}
			for _, set := range []string{"RUN_CHALLENGE_SIGNING_KEY", "RUN_CHALLENGE_SIGNING_KID", "RUN_RESULT_VERIFY_KEYS"} {
				if set == tc.missing {
					continue
				}
				if strings.Contains(strings.SplitN(message, "unset on", 2)[0], set) {
					t.Fatalf("message reports %s as unset when it is configured: %s", set, message)
				}
			}
		})
	}
}

// An unhosted local runtime keeps the warn-and-continue path: guest practice
// and non-durable runs still work without keys.
func TestRunAttestationV2GuardWarnsOutsideHostedRuntimes(t *testing.T) {
	for _, name := range []string{"APP_ENV", "GO_ENV", "ENVIRONMENT", "RAILWAY_ENVIRONMENT_ID"} {
		t.Setenv(name, "")
	}
	if err := requireRunAttestationV2(config.Config{}); err != nil {
		t.Fatalf("local runtime refused to boot without run attestation keys: %v", err)
	}
}

func TestRunAttestationV2GuardAcceptsExplicitlyDisabledRunner(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("CODE_RUNNER_DISABLED", "true")
	cfg := config.Load()
	if !cfg.CodeRunnerDisabled || requireRunAttestationV2(cfg) != nil {
		t.Fatal("runner requirements were enforced in a deployment with the runner disabled")
	}
}

func TestMissingRunAttestationV2VarsListsEveryUnsetName(t *testing.T) {
	got := config.Config{}.MissingRunAttestationV2()
	want := []string{"RUN_CHALLENGE_SIGNING_KEY", "RUN_CHALLENGE_SIGNING_KID", "RUN_RESULT_VERIFY_KEYS"}
	if strings.Join(got, ",") != strings.Join(want, ",") {
		t.Fatalf("missing vars = %v, want %v", got, want)
	}
	if remaining := completeRunAttestationConfig().MissingRunAttestationV2(); len(remaining) != 0 {
		t.Fatalf("complete trio reported missing vars: %v", remaining)
	}
}
