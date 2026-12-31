package config

import (
	"errors"
	"fmt"
	"strings"
)

// Validate refuses a production configuration the API must not boot with. It
// reports every problem at once, by variable name and never by value, so an
// operator fixes a service in one pass. Outside production it accepts
// anything: local and preview runs keep their generated or optional values.
//
// The checks that need more than the environment stay where that lives: key
// formats (shared/crypto, credential), the run-ceiling store (internal/app),
// and the bypass role and its database (database.Open).
func (c Config) Validate() error {
	if !c.Env.Production {
		return nil
	}
	var problems []error
	refuse := func(format string, args ...any) {
		problems = append(problems, fmt.Errorf(format, args...))
	}

	if c.Database.URL == "" {
		refuse("DATABASE_URL is required in production")
	}
	if c.Database.BypassURL == "" {
		refuse("RLS_BYPASS_DATABASE_URL is required in production: cross-tenant work connects as a LOGIN NOSUPERUSER BYPASSRLS role (docs/DATABASE.md)")
	}
	if len(c.AllowedOrigins) == 0 {
		refuse("at least one valid ALLOWED_ORIGINS entry is required in production")
	}
	if !c.Proxy.TrustHeaders && !c.Env.SingleUnit {
		refuse("TRUST_PROXY_HEADERS=true is required behind the production edge")
	}
	if c.Sentry.RequiredInvalid != "" {
		refuse("SENTRY_REQUIRED must be true or false")
	} else if c.Sentry.Required && c.Sentry.DSN == "" {
		refuse("SENTRY_DSN is required by the deployment configuration")
	}
	if c.Env.NamedProduction && c.SeedTestUserPasswordSet {
		refuse("SEED_TEST_USER_PASSWORD is forbidden in production")
	}
	if missing := c.missingSecrets(); len(missing) > 0 {
		refuse("persistent secrets required in production: %s unset on %s; a generated value would change on every restart",
			strings.Join(missing, ", "), c.Env.Location())
	}
	if strings.TrimSpace(c.ERPDatabaseURL) != "" && strings.ToLower(strings.TrimSpace(c.ERPEnabledMode)) != "false" {
		refuse("ERP_DATABASE_URL is retired; remove it or set ERP_ENABLED=false")
	}
	if s := strings.TrimSpace(c.InternalServiceJWTSecret); s != "" && len(s) < 16 {
		refuse("INTERNAL_SERVICE_JWT_SECRET must be at least 16 bytes when set")
	}
	if err := validateHTTPURL("LEARN_INTERNAL_URL", c.Federation.LearnInternalURL); err != nil {
		problems = append(problems, err)
	}
	if err := validateHTTPURL("ERP_INTERNAL_URL", c.Federation.ERPInternalURL); err != nil {
		problems = append(problems, err)
	}
	if err := validateHTTPURL("JOBS_INTERNAL_URL", c.Federation.JobsInternalURL); err != nil {
		problems = append(problems, err)
	}
	for _, target := range c.Federation.EffectiveWebhookTargets() {
		if err := validateHTTPURL("OUTBOX_WEBHOOK_TARGETS["+target.Name+"]", target.BaseURL); err != nil {
			problems = append(problems, err)
		}
	}
	if missing := c.MissingRunAttestationV2(); len(missing) > 0 {
		problems = append(problems, RunAttestationV2Error(missing, c.Env.Location()))
	}
	return errors.Join(problems...)
}

func (c Config) missingSecrets() []string {
	var missing []string
	for _, s := range []struct{ name, value string }{
		{"SECRETS_ENCRYPTION_KEY", c.Secrets.SecretsEncryptionKey},
		{"CREDENTIAL_SIGNING_KEY", c.Secrets.CredentialSigningKey},
		{"HOCUSPOCUS_AUTH_SECRET", c.Secrets.HocuspocusAuthSecret},
	} {
		if s.value == "" {
			missing = append(missing, s.name)
		}
	}
	return missing
}

// MissingRunAttestationV2 lists the run-attestation v2 variables that are
// unset, in the order an operator should set them; none while
// CODE_RUNNER_DISABLED is on.
func (c Config) MissingRunAttestationV2() []string {
	if c.CodeRunnerDisabled {
		return nil
	}
	var missing []string
	for _, pair := range []struct{ name, value string }{
		{"RUN_CHALLENGE_SIGNING_KEY", c.RunChallengeSigningKey},
		{"RUN_CHALLENGE_SIGNING_KID", c.RunChallengeSigningKID},
		{"RUN_RESULT_VERIFY_KEYS", c.RunResultVerifyKeys},
	} {
		if strings.TrimSpace(pair.value) == "" {
			missing = append(missing, pair.name)
		}
	}
	return missing
}

// RunAttestationV2Error is the production refusal for missing run-attestation
// v2 keys, with the commands to fix it.
func RunAttestationV2Error(missing []string, location string) error {
	return fmt.Errorf(
		"runner attestation v2 keys required in production: %s unset on %s — the API refuses to boot because judged run evidence latches mastery and credentials. "+
			"Set all three variables on that service and environment, then redeploy. "+
			"Generate two independent Ed25519 pairs (never reuse one pair for both roles): "+
			"RUN_CHALLENGE_SIGNING_KEY = this API's base64 32-byte seed, RUN_CHALLENGE_SIGNING_KID = its label (e.g. pad-api-2026-08), "+
			"RUN_RESULT_VERIFY_KEYS = kid:base64-public-key of the Learn judge's separate pair (comma-separated during rotation). "+
			"Commands and the matching learning-hub values are in the \"Run attestation v2\" section of backend/.env.example",
		strings.Join(missing, ", "), location)
}
