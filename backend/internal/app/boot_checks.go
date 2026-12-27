package app

import (
	"fmt"
	"log/slog"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/crypto"
	"github.com/LinearBits/linear-bits/shared/mail"
)

func validateEmbeddedCatalogs() error {
	checks := []struct {
		name     string
		validate func() error
	}{
		{name: "browse taxonomy", validate: content.ValidateEmbeddedBrowseTaxonomy},
		{name: "memory room book", validate: learning.ValidateMemoryRoomBook},
		{name: "scene book", validate: learning.ValidateSceneBook},
		{name: "tech skills", validate: techskills.ValidateEmbeddedCatalog},
		{name: "account-data privacy plan", validate: func() error { _, err := newPrivacyRegistry(); return err }},
	}
	for _, check := range checks {
		if err := check.validate(); err != nil {
			return fmt.Errorf("embedded %s: %w", check.name, err)
		}
	}
	return nil
}

// logUnavailableOptionalCatalogs finds, at boot, embeds whose feature has its
// own kill switch. A bad one disables that feature (Recall Dojo's routes answer
// 404 with an empty catalog) and is reported, but does not fail the boot the way
// validateEmbeddedCatalogs does.
func logUnavailableOptionalCatalogs(logger *slog.Logger) {
	if err := learning.ValidateRecallDojoCatalog(); err != nil {
		logger.Error("app: Recall Dojo is unavailable until its embedded catalog is fixed", "error", err)
	}
}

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
	if !credential.SigningConfigured() {
		if cfg.Env.Production {
			return fmt.Errorf("CREDENTIAL_SIGNING_KEY required in production")
		}
		slog.Warn("app: CREDENTIAL_SIGNING_KEY unset or invalid — proof-of-mastery credential issuance disabled (public verify still works)")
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
