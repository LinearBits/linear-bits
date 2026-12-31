package config

// CoreConfig holds configuration owned by Core Platform (HTTP serving,
// identity, billing, origins, and internal service-to-service auth).
type CoreConfig struct {
	Env                 Environment
	Database            Database
	Proxy               Proxy
	Secrets             Secrets
	PlatformAdmin       PlatformAdmin
	Origins             Origins
	Federation          Federation
	Port                string
	DatabaseURL         string
	AllowedOrigins      []string
	APIRateLimit        int
	TokenRateLimit      int
	APIMaxInflight      int
	AppURL              string
	MCPRegistryAuth     string
	StripeSecretKey     string
	StripeWebhookSecret string
	// InternalServiceJWTSecret enables /api/internal/v1/* for standalone
	// Learn, ERP, and Jobs backends authenticating with shared/serviceauth.
	InternalServiceJWTSecret string
}

// LearnConfig holds configuration owned by the Learn scope.
type LearnConfig struct {
	MaxRooms                  int
	WSRateLimit               int
	NewRoomRateLimit          int
	AllowCustomFreePractice   bool
	AllowLocalLLMEndpoints    bool
	ExtensionCatalogPath      string
	StudyCanvasHistoryEnabled bool
	CodeRunnerDisabled        bool
	RunChallengeSigningKey    string
	RunChallengeSigningKID    string
	RunResultVerifyKeys       string
	RunnerSessionSecret       string
	RunCeiling                RunCeiling
}

// ERPConfig holds configuration owned by the embedded/standalone ERP scope.
type ERPConfig struct {
	EnabledMode        string
	DatabaseURL        string
	OwnerDatabaseURL   string
	APIDocsEnabled     bool
	RetiredSettings    []string
	RevenueEnabled     bool
	RevenueTenantCode  string
	RevenueCompanyCode string
}

// JobsConfig holds configuration owned by the embedded/standalone Jobs scope.
type JobsConfig struct {
	EnabledMode               string
	DatabaseURL               string
	PrivateWorkspace          JobsPrivateWorkspace
	HostedEmbeddingsMode      string
	HostedResumeDraftsEnabled bool
}

// ObservabilityConfig holds telemetry and crash-reporting configuration.
type ObservabilityConfig struct {
	Sentry Sentry
}

// Core returns a narrow CoreConfig projection of cfg.
func (cfg Config) Core() CoreConfig {
	return CoreConfig{
		Env:                      cfg.Env,
		Database:                 cfg.Database,
		Proxy:                    cfg.Proxy,
		Secrets:                  cfg.Secrets,
		PlatformAdmin:            cfg.PlatformAdmin,
		Origins:                  cfg.Origins,
		Federation:               cfg.Federation,
		Port:                     cfg.Port,
		DatabaseURL:              cfg.DatabaseURL,
		AllowedOrigins:           cfg.AllowedOrigins,
		APIRateLimit:             cfg.APIRateLimit,
		TokenRateLimit:           cfg.TokenRateLimit,
		APIMaxInflight:           cfg.APIMaxInflight,
		AppURL:                   cfg.AppURL,
		MCPRegistryAuth:          cfg.MCPRegistryAuth,
		StripeSecretKey:          cfg.StripeSecretKey,
		StripeWebhookSecret:      cfg.StripeWebhookSecret,
		InternalServiceJWTSecret: cfg.InternalServiceJWTSecret,
	}
}

// Learn returns a narrow LearnConfig projection of cfg.
func (cfg Config) Learn() LearnConfig {
	return LearnConfig{
		MaxRooms:                  cfg.MaxRooms,
		WSRateLimit:               cfg.WSRateLimit,
		NewRoomRateLimit:          cfg.NewRoomRateLimit,
		AllowCustomFreePractice:   cfg.AllowCustomFreePractice,
		AllowLocalLLMEndpoints:    cfg.AllowLocalLLMEndpoints,
		ExtensionCatalogPath:      cfg.ExtensionCatalogPath,
		StudyCanvasHistoryEnabled: cfg.StudyCanvasHistoryEnabled,
		CodeRunnerDisabled:        cfg.CodeRunnerDisabled,
		RunChallengeSigningKey:    cfg.RunChallengeSigningKey,
		RunChallengeSigningKID:    cfg.RunChallengeSigningKID,
		RunResultVerifyKeys:       cfg.RunResultVerifyKeys,
		RunnerSessionSecret:       cfg.RunnerSessionSecret,
		RunCeiling:                cfg.RunCeiling,
	}
}

// ERP returns a narrow ERPConfig projection of cfg.
func (cfg Config) ERP() ERPConfig {
	return ERPConfig{
		EnabledMode:        cfg.ERPEnabledMode,
		DatabaseURL:        cfg.ERPDatabaseURL,
		OwnerDatabaseURL:   cfg.ERPOwnerDatabaseURL,
		APIDocsEnabled:     cfg.ERPAPIDocsEnabled,
		RetiredSettings:    cfg.ERPRetiredSettings,
		RevenueEnabled:     cfg.ERPPlatformRevenueEnabled,
		RevenueTenantCode:  cfg.ERPPlatformRevenueTenantCode,
		RevenueCompanyCode: cfg.ERPPlatformRevenueCompanyCode,
	}
}

// Jobs returns a narrow JobsConfig projection of cfg.
func (cfg Config) Jobs() JobsConfig {
	return JobsConfig{
		EnabledMode:               cfg.JobsEnabledMode,
		DatabaseURL:               cfg.JobsDatabaseURL,
		PrivateWorkspace:          cfg.JobsPrivateWorkspace,
		HostedEmbeddingsMode:      cfg.JobsHostedEmbeddingsMode,
		HostedResumeDraftsEnabled: cfg.JobsHostedResumeDraftsEnabled,
	}
}

// Observability returns a narrow ObservabilityConfig projection of cfg.
func (cfg Config) Observability() ObservabilityConfig {
	return ObservabilityConfig{Sentry: cfg.Sentry}
}
