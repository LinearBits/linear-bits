// Package config is the API's typed configuration: the one place the backend
// reads environment variables (internal/archtest enforces it).
//
// cmd/server calls Load once, Validate refuses a production boot that is
// missing what it needs, and the Config is passed down to internal/app,
// internal/transport and the platform packages. Code the boot Config does not
// reach yet reads one typed section at a time (LoadOrigins, LoadCollab, ...),
// parsed by the same functions Load uses.
package config

import (
	"fmt"
	"log/slog"
	"net"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// Config holds the application configuration.
type Config struct {
	// Env classifies the deployment (production, Railway, single unit, ...).
	Env Environment

	Database      Database
	Proxy         Proxy
	Secrets       Secrets
	Sentry        Sentry
	PlatformAdmin PlatformAdmin
	RunCeiling    RunCeiling
	Origins       Origins

	// SeedTestUserPasswordSet reports SEED_TEST_USER_PASSWORD, which a named
	// production environment refuses.
	SeedTestUserPasswordSet bool

	Port             string
	MaxRooms         int
	DatabaseURL      string
	AllowedOrigins   []string
	WSRateLimit      int
	NewRoomRateLimit int
	APIRateLimit     int
	TokenRateLimit   int
	APIMaxInflight   int

	AllowCustomFreePractice bool
	// AllowLocalLLMEndpoints permits loopback and private-network LLM base URLs
	// (Ollama, LM Studio, LAN servers) when ALLOW_LOCAL_LLM_ENDPOINTS is enabled.
	AllowLocalLLMEndpoints bool
	// ExtensionCatalogPath is PAD_EXTENSION_CATALOG, optional extension pack catalog JSON.
	ExtensionCatalogPath string
	// StudyCanvasHistoryEnabled is STUDY_CANVAS_HISTORY_ENABLED.
	StudyCanvasHistoryEnabled bool

	// Stripe billing (optional — checkout disabled until all checkout fields are set).
	AppURL                            string
	StripeSecretKey                   string
	StripeWebhookSecret               string
	StripePortalConfigurationStandard string
	// StripeSaveOfferCoupon is the coupon applied when a cancelling member
	// accepts the discount offer; empty hides that offer.
	StripeSaveOfferCoupon           string
	StripePortalConfigurationAccess string
	RegionalAccessPricingEnabled    bool

	// One-time credit-pack checkout (optional — the pack is only purchasable
	// once its price ID env var is set).
	StripePriceIDCreditsPack50 string

	CodeRunnerDisabled bool
	// Runner attestation v2 uses distinct Ed25519 trust domains: this API signs
	// one-time challenges, while it only holds the judge's public result keys.
	// Verify keys are comma-separated kid:base64-public-key entries so rotations
	// can overlap without accepting a shared secret in either service.
	RunChallengeSigningKey string
	RunChallengeSigningKID string
	RunResultVerifyKeys    string
	// RunnerSessionSecret is shared with the learning hub's sandbox proxy
	// (RUNNER_SESSION_SECRET there). This API mints the proxy's short-lived run
	// token with it, after charging the learn-token meter — which is what makes
	// code execution metered rather than free for anyone who can load the page.
	RunnerSessionSecret string

	// MCPRegistryAuth is optional HTTP domain verification text served at
	// /.well-known/mcp-registry-auth (e.g. `v=MCPv1; k=ed25519; p=<base64>`).
	MCPRegistryAuth string

	// Embedded Linear Jobs subsystem configuration.
	// JobsEnabledMode is "true" (must boot), "false" (disabled / lean mode), or
	// "auto" (default: boots Jobs whenever compiled with -tags jobs_embedded
	// unless JOBS_ENABLED=false).
	JobsEnabledMode      string
	JobsPrivateWorkspace JobsPrivateWorkspace
	// JobsIngestEnabled runs the Jobs loops that poll third parties or spend
	// AI (ATS/aggregator ingest, embeddings, autopilot), on one replica at a
	// time. Off by default. The transactional Jobs loops (mail outboxes,
	// reminders, digests, email-apply retries, the IT-only sweep) always run.
	JobsIngestEnabled        bool
	JobsHostedEmbeddingsMode string
	// JobsITOnly keeps Jobs ingest and the board to IT and software roles. On
	// unless JOBS_IT_ONLY is explicitly false.
	JobsITOnly bool
	// JobsHostedResumeDraftsEnabled opts into the customer pilot after validating
	// the deployment's server-paid AI provider and limits.
	JobsHostedResumeDraftsEnabled bool
	// Priority alerts match already-indexed jobs from the opted-in source list.
	JobsPriorityAlertSources []string

	// Embedded Linear ERP subsystem configuration.
	// ERPEnabledMode is "true" (must boot), "false" (disabled / lean mode), or
	// "auto" (default: boots ERP natively whenever the database holds its
	// schema unless ERP_ENABLED=false).
	ERPEnabledMode string
	// ERPDatabaseURL is the retired ERP_DATABASE_URL, read only so a boot
	// that still sets it is refused: the ERP runs on DATABASE_URL.
	ERPDatabaseURL      string
	ERPOwnerDatabaseURL string
	ERPAPIDocsEnabled   bool
	// ERPRetiredSettings names the retired ERP migration settings this boot
	// still sets (RUN_ERP_MIGRATIONS, ERP_MIGRATIONS_DIR, ERP_MIGRATIONS_TABLE).
	// The one migration engine replaced them; they change nothing and are logged.
	ERPRetiredSettings []string
	// ERPPlatformRevenue* configure the poster that books Linear Learn's
	// Stripe charges and refunds in the ERP company keeping the platform's
	// books (tenants.code / companies.code). Since leaves out purchases made
	// before it; zero books every purchase billing recorded.
	ERPPlatformRevenueEnabled     bool
	ERPPlatformRevenueTenantCode  string
	ERPPlatformRevenueCompanyCode string
	ERPPlatformRevenueSince       time.Time
}

// Load reads configuration from the process environment, applying defaults.
func Load() Config {
	return LoadFrom(processEnv)
}

// LoadFrom reads configuration through get, applying defaults. It never
// fails: Validate decides what a production boot refuses.
func LoadFrom(get Lookup) Config {
	cfg := Config{
		Port:     "8070",
		MaxRooms: 5000,
	}
	cfg.Env = loadEnvironment(get)
	cfg.Database = loadDatabase(get, cfg.Env)
	cfg.Proxy = loadProxy(get)
	cfg.Secrets = loadSecrets(get)
	cfg.Sentry = loadSentry(get, cfg.Env)
	cfg.PlatformAdmin = loadPlatformAdmin(get)
	cfg.RunCeiling = loadRunCeiling(get)
	cfg.Origins = loadOrigins(get)
	cfg.SeedTestUserPasswordSet = strings.TrimSpace(get("SEED_TEST_USER_PASSWORD")) != ""

	if p := get("PORT"); p != "" {
		cfg.Port = p
	}

	if v := get("MAX_ROOMS"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			cfg.MaxRooms = n
		} else {
			slog.Warn("ignoring invalid MAX_ROOMS, using default", "value", v, "default", cfg.MaxRooms)
		}
	}

	cfg.DatabaseURL = cfg.Database.URL

	if origins := get("ALLOWED_ORIGINS"); origins != "" {
		for _, o := range strings.Split(origins, ",") {
			o = strings.TrimSpace(o)
			if o == "" {
				continue
			}
			normalized, ok := normalizeAllowedOrigin(o)
			if !ok {
				slog.Warn("ignoring invalid ALLOWED_ORIGINS entry", "origin", o)
				continue
			}
			// A plaintext origin would get credentialed CORS for cookie-bearing
			// API calls from whoever can serve that page on the network.
			if cfg.Env.Production && !secureOrigin(normalized) {
				slog.Warn("ignoring plain-http ALLOWED_ORIGINS entry in production", "origin", o)
				continue
			}
			cfg.AllowedOrigins = append(cfg.AllowedOrigins, normalized)
		}
	}

	// Per-address budgets per minute. Tunable so ops can lift one (a classroom
	// behind one NAT reconnecting /ws after a deploy) without a code change.
	cfg.WSRateLimit = envRateLimit(get, "WS_RATE_LIMIT", 60)
	cfg.NewRoomRateLimit = envRateLimit(get, "NEW_ROOM_RATE_LIMIT", 20)
	cfg.APIRateLimit = envRateLimit(get, "API_RATE_LIMIT", 120)
	cfg.TokenRateLimit = envRateLimit(get, "TOKEN_RATE_LIMIT", 30)
	cfg.APIMaxInflight = 256
	if v := get("API_MAX_INFLIGHT"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			cfg.APIMaxInflight = n
		} else {
			slog.Warn("ignoring invalid API_MAX_INFLIGHT, using default", "value", v, "default", cfg.APIMaxInflight)
		}
	}

	cfg.AppURL = strings.TrimRight(cfg.Origins.AppURL, "/")
	cfg.AllowCustomFreePractice = envEnabled(get, "FREE_PRACTICE_ALLOW_CUSTOM_POLICY")
	cfg.AllowLocalLLMEndpoints = envEnabled(get, "ALLOW_LOCAL_LLM_ENDPOINTS")
	cfg.ExtensionCatalogPath = strings.TrimSpace(get("PAD_EXTENSION_CATALOG"))
	cfg.StudyCanvasHistoryEnabled = envEnabled(get, "STUDY_CANVAS_HISTORY_ENABLED")
	cfg.StripeSecretKey = strings.TrimSpace(get("STRIPE_SECRET_KEY"))
	cfg.StripeWebhookSecret = strings.TrimSpace(get("STRIPE_WEBHOOK_SECRET"))
	cfg.StripePortalConfigurationStandard = strings.TrimSpace(get("STRIPE_PORTAL_CONFIGURATION_STANDARD"))
	cfg.StripePortalConfigurationAccess = strings.TrimSpace(get("STRIPE_PORTAL_CONFIGURATION_ACCESS"))
	cfg.StripeSaveOfferCoupon = strings.TrimSpace(get("STRIPE_SAVE_OFFER_COUPON"))
	cfg.RegionalAccessPricingEnabled = envEnabled(get, "REGIONAL_ACCESS_PRICING_ENABLED")
	cfg.StripePriceIDCreditsPack50 = strings.TrimSpace(get("STRIPE_PRICE_ID_CREDITS_PACK_50"))
	cfg.RunChallengeSigningKey = strings.TrimSpace(get("RUN_CHALLENGE_SIGNING_KEY"))
	cfg.RunChallengeSigningKID = strings.TrimSpace(get("RUN_CHALLENGE_SIGNING_KID"))
	cfg.RunResultVerifyKeys = strings.TrimSpace(get("RUN_RESULT_VERIFY_KEYS"))
	cfg.RunnerSessionSecret = strings.TrimSpace(get("RUNNER_SESSION_SECRET"))
	cfg.CodeRunnerDisabled = envEnabled(get, "CODE_RUNNER_DISABLED")
	cfg.MCPRegistryAuth = strings.TrimSpace(get("MCP_REGISTRY_AUTH"))
	cfg.JobsEnabledMode = parseERPEnabledMode(get("JOBS_ENABLED"))
	cfg.JobsPrivateWorkspace = loadJobsPrivateWorkspace(get)
	cfg.JobsIngestEnabled = envEnabled(get, "JOBS_INGEST_ENABLED")
	cfg.JobsHostedEmbeddingsMode = parseERPEnabledMode(get("JOBS_HOSTED_EMBEDDINGS"))
	cfg.JobsITOnly = !envDisabled(get, "JOBS_IT_ONLY")
	cfg.JobsHostedResumeDraftsEnabled = envEnabled(get, "JOBS_HOSTED_RESUME_DRAFTS_ENABLED")
	if envEnabled(get, "JOBS_PRIORITY_ALERTS_ENABLED") {
		cfg.JobsPriorityAlertSources = strings.Split(get("JOBS_PRIORITY_ALERT_SOURCES"), ",")
	}

	cfg.ERPEnabledMode = parseERPEnabledMode(get("ERP_ENABLED"))
	cfg.ERPDatabaseURL = strings.TrimSpace(get("ERP_DATABASE_URL"))
	cfg.ERPOwnerDatabaseURL = cfg.Database.OwnerURL
	cfg.ERPAPIDocsEnabled = envEnabled(get, "ERP_API_DOCS_ENABLED") || envEnabled(get, "API_DOCS_ENABLED")
	for _, name := range []string{"RUN_ERP_MIGRATIONS", "ERP_MIGRATIONS_DIR", "ERP_MIGRATIONS_TABLE"} {
		if strings.TrimSpace(get(name)) != "" {
			cfg.ERPRetiredSettings = append(cfg.ERPRetiredSettings, name)
		}
	}
	cfg.ERPPlatformRevenueEnabled = !envDisabled(get, "ERP_PLATFORM_REVENUE_ENABLED")
	cfg.ERPPlatformRevenueTenantCode = envOr(get, "ERP_PLATFORM_REVENUE_TENANT_CODE", "LINEARBITS")
	cfg.ERPPlatformRevenueCompanyCode = envOr(get, "ERP_PLATFORM_REVENUE_COMPANY_CODE", "LB-PLATFORM")
	if raw := strings.TrimSpace(get("ERP_PLATFORM_REVENUE_SINCE")); raw != "" {
		if since, err := time.Parse(time.DateOnly, raw); err == nil {
			cfg.ERPPlatformRevenueSince = since
		} else if since, err := time.Parse(time.RFC3339, raw); err == nil {
			cfg.ERPPlatformRevenueSince = since
		}
	}

	return cfg
}

func envOr(get Lookup, name, fallback string) string {
	if v := strings.TrimSpace(get(name)); v != "" {
		return v
	}
	return fallback
}

func parseERPEnabledMode(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "1", "true", "yes", "on":
		return "true"
	case "0", "false", "no", "off":
		return "false"
	default:
		return "auto"
	}
}

// RequireProductionOrigins fails closed when a production process has no
// usable ALLOWED_ORIGINS. An empty allowlist makes cookie CSRF read-only and
// can ship a non-Secure session cookie if URL parsing also looks local.
func RequireProductionOrigins(cfg Config) error {
	if !cfg.Env.Production {
		return nil
	}
	if len(cfg.AllowedOrigins) == 0 {
		return fmt.Errorf("ALLOWED_ORIGINS required in production")
	}
	return nil
}

// maxRateLimit bounds an env-set budget; past it a typo would switch the
// limiter off in all but name.
const maxRateLimit = 100_000

func envRateLimit(get Lookup, name string, fallback int) int {
	v := strings.TrimSpace(get(name))
	if v == "" {
		return fallback
	}
	n, err := strconv.Atoi(v)
	if err != nil || n <= 0 || n > maxRateLimit {
		slog.Warn("ignoring invalid "+name+", using default", "value", v, "default", fallback)
		return fallback
	}
	return n
}

// secureOrigin is an https origin, or an http one on this machine.
func secureOrigin(origin string) bool {
	parsed, err := url.Parse(origin)
	if err != nil {
		return false
	}
	if parsed.Scheme == "https" {
		return true
	}
	host := strings.ToLower(parsed.Hostname())
	if host == "localhost" || strings.HasSuffix(host, ".localhost") {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

func envEnabled(get Lookup, name string) bool {
	switch strings.ToLower(strings.TrimSpace(get(name))) {
	case "1", "true", "yes", "on":
		return true
	default:
		return false
	}
}

// envDisabled reports an explicit off value, for switches that default on.
func envDisabled(get Lookup, name string) bool {
	switch strings.ToLower(strings.TrimSpace(get(name))) {
	case "0", "false", "no", "off":
		return true
	default:
		return false
	}
}

func normalizeAllowedOrigin(raw string) (string, bool) {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || parsed.User != nil || parsed.Host == "" || parsed.Opaque != "" ||
		parsed.RawQuery != "" || parsed.Fragment != "" || (parsed.Path != "" && parsed.Path != "/") {
		return "", false
	}
	scheme := strings.ToLower(parsed.Scheme)
	if scheme != "http" && scheme != "https" {
		return "", false
	}
	// Browsers omit the scheme's default port from Origin, so an entry written
	// as https://host:443 never matched and every write from it was refused.
	host := strings.ToLower(parsed.Host)
	if port := parsed.Port(); (scheme == "https" && port == "443") || (scheme == "http" && port == "80") {
		host = strings.TrimSuffix(host, ":"+port)
	}
	return scheme + "://" + host, true
}
