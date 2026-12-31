package app

import (
	"fmt"
	"log/slog"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/crypto"
	"github.com/LinearBits/linear-bits/shared/mail"
)

// requireRunCeiling refuses a production boot whose learning handler has no
// run-mint store: without it every minted sandbox run goes uncounted, and the
// daily cost ceilings silently stop applying.
func requireRunCeiling(cfg config.Config, h interface{ RunCeilingArmed() bool }) error {
	if cfg.Env.Production && !h.RunCeilingArmed() {
		return fmt.Errorf("learning: run ceilings have no mint store; refusing to start in production")
	}
	return nil
}

func validateBootSecretsAndOrigins(cfg config.Config, mailSvc *mail.Service) error {
	if mailSvc.Available() && strings.TrimSpace(mailSvc.AppBaseURL()) == "" {
		slog.Warn("app: APP_URL unset — password-reset and welcome email links will not be sent")
	}
	if !crypto.SecretsEncryptionConfigured() {
		if cfg.Env.Production {
			return fmt.Errorf("SECRETS_ENCRYPTION_KEY required in production")
		}
		slog.Warn("app: SECRETS_ENCRYPTION_KEY unset or invalid — BYOK OpenAI key storage will fail until configured")
	}
	if err := validateCredentialSigningSecret(cfg); err != nil {
		return err
	}
	if err := requireRunAttestationV2(cfg); err != nil {
		return err
	}
	if strings.TrimSpace(collab.Secret()) == "" {
		if cfg.Env.Production {
			return fmt.Errorf("HOCUSPOCUS_AUTH_SECRET required in production")
		}
		slog.Warn("app: HOCUSPOCUS_AUTH_SECRET unset — collab tokens optional in local/dev only")
	}
	return config.RequireProductionOrigins(cfg)
}

// requireRunAttestationV2 fails a production boot closed when the challenge /
// result key trio is incomplete, and only warns on an unhosted local runtime.
// config.Validate refuses the same at boot; app.Open checks again because it
// is also opened without cmd/server (tests, regression tools).
func requireRunAttestationV2(cfg config.Config) error {
	missing := cfg.MissingRunAttestationV2()
	if len(missing) == 0 {
		return nil
	}
	if cfg.Env.Production {
		return config.RunAttestationV2Error(missing, cfg.Env.Location())
	}
	slog.Warn("app: runner attestation v2 keys unset — durable browser run evidence disabled",
		"missing", strings.Join(missing, ", "))
	return nil
}
