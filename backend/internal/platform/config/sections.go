package config

import (
	"log/slog"
	"strconv"
	"strings"

	sharedconfig "github.com/LinearBits/linear-bits/shared/config"
	"github.com/LinearBits/linear-bits/shared/migrate"
)

// Database configures database.Open.
type Database struct {
	// URL is DATABASE_URL, the runtime role's connection. Empty runs the API
	// without persistence (local only; production refuses it).
	URL string
	// BypassURL is RLS_BYPASS_DATABASE_URL: a LOGIN NOSUPERUSER BYPASSRLS role
	// on the same database for cross-tenant work. Production requires it.
	BypassURL string
	// OwnerURL is OWNER_DATABASE_URL, the schema owner that applies
	// migrations and seeds when it differs from URL.
	OwnerURL string
	// MaxConns, MinConns and BypassMaxConns are DATABASE_MAX_CONNS,
	// DATABASE_MIN_CONNS and RLS_BYPASS_DB_MAX_CONNS. Zero (unset, not a
	// number, or not positive) takes database.Open's default.
	MaxConns       int32
	MinConns       int32
	BypassMaxConns int32
	// RunMigrations, RunContentSeed and RunJobtraceSeed are RUN_MIGRATIONS,
	// RUN_CONTENT_SEED and RUN_JOBTRACE_SEED (1 or true).
	RunMigrations   bool
	RunContentSeed  bool
	RunJobtraceSeed bool
	// Production makes BypassURL required and refuses a superuser bypass role.
	Production bool
	// MigrationApproval is MIGRATIONS_APPROVED_THROUGH and whether this
	// environment needs it (see migrate.ApprovalFrom).
	MigrationApproval migrate.Approval
	// MigrationModules selects which schema modules boot migrations apply.
	MigrationModules []string
}

// NeedsLifecycle reports a boot that migrates or seeds, which is when the
// owner pool is opened.
func (d Database) NeedsLifecycle() bool {
	return d.RunMigrations || d.RunContentSeed || d.RunJobtraceSeed
}

func loadDatabase(get Lookup, env Environment) Database {
	mods, _ := migrate.ParseModules(get(migrate.ModulesEnv))
	return Database{
		URL:               strings.TrimSpace(get("DATABASE_URL")),
		BypassURL:         strings.TrimSpace(get("RLS_BYPASS_DATABASE_URL")),
		OwnerURL:          strings.TrimSpace(get("OWNER_DATABASE_URL")),
		MaxConns:          positiveInt32(get, "DATABASE_MAX_CONNS"),
		MinConns:          positiveInt32(get, "DATABASE_MIN_CONNS"),
		BypassMaxConns:    positiveInt32(get, "RLS_BYPASS_DB_MAX_CONNS"),
		RunMigrations:     sharedconfig.EnabledIn(get, "RUN_MIGRATIONS"),
		RunContentSeed:    sharedconfig.EnabledIn(get, "RUN_CONTENT_SEED"),
		RunJobtraceSeed:   sharedconfig.EnabledIn(get, "RUN_JOBTRACE_SEED"),
		Production:        env.Production,
		MigrationApproval: migrate.ApprovalFrom(get),
		MigrationModules:  mods,
	}
}

// positiveInt32 is name as a positive int32, else 0.
func positiveInt32(get Lookup, name string) int32 {
	n, err := strconv.ParseInt(strings.TrimSpace(get(name)), 10, 32)
	if err != nil || n <= 0 {
		return 0
	}
	return int32(n)
}

// Proxy decides whose address the API believes a request came from.
type Proxy struct {
	// TrustHeaders is TRUST_PROXY_HEADERS (1 or true): believe the edge's
	// forwarded client address and protocol.
	TrustHeaders bool
	// EdgeSecret is EDGE_PROXY_SECRET, which the edge sends with the address
	// it resolved; without a match production keys limits on the socket peer.
	EdgeSecret string
}

func loadProxy(get Lookup) Proxy {
	return Proxy{
		TrustHeaders: sharedconfig.EnabledIn(get, "TRUST_PROXY_HEADERS"),
		EdgeSecret:   strings.TrimSpace(get("EDGE_PROXY_SECRET")),
	}
}

// TrustsForwardedProto reports whether X-Forwarded-Proto is believed: behind
// a trusted proxy, or in the single-unit container whose own supervisor sets it.
func (c Config) TrustsForwardedProto() bool {
	return c.Proxy.TrustHeaders || c.Env.SingleUnit
}

// EdgeTrustGaps names the client-IP settings a production deploy is missing.
// shared/clientip reads the caller's address from the edge's CF-Connecting-IP
// or X-Forwarded-For only when TRUST_PROXY_HEADERS is on and EDGE_PROXY_SECRET
// matches what the edge sends; otherwise it falls back to the socket peer,
// which behind the platform ingress is the same address for everyone.
func (c Config) EdgeTrustGaps() []string {
	if !c.Env.Production {
		return nil
	}
	var gaps []string
	if !c.Proxy.TrustHeaders {
		gaps = append(gaps, "TRUST_PROXY_HEADERS")
	}
	if c.Proxy.EdgeSecret == "" {
		gaps = append(gaps, "EDGE_PROXY_SECRET")
	}
	return gaps
}

// Secrets are the persistent keys a production boot refuses to start without.
// A value generated at boot would change on every restart: encrypted rows stop
// decrypting, issued credentials stop verifying, collab tokens stop matching.
type Secrets struct {
	// SecretsEncryptionKey is SECRETS_ENCRYPTION_KEY (shared/crypto checks its format).
	SecretsEncryptionKey string
	// CredentialSigningKey is CREDENTIAL_SIGNING_KEY (see LoadCredentialSigning).
	CredentialSigningKey string
	// HocuspocusAuthSecret is HOCUSPOCUS_AUTH_SECRET (see LoadCollab).
	HocuspocusAuthSecret string
}

func loadSecrets(get Lookup) Secrets {
	return Secrets{
		SecretsEncryptionKey: strings.TrimSpace(get("SECRETS_ENCRYPTION_KEY")),
		CredentialSigningKey: strings.TrimSpace(get("CREDENTIAL_SIGNING_KEY")),
		HocuspocusAuthSecret: loadCollab(get).AuthSecret,
	}
}

// Sentry configures vendor error reporting and whether it is required.
type Sentry struct {
	// DSN is SENTRY_DSN; empty leaves only the first-party collector.
	DSN string
	// Required is SENTRY_REQUIRED, which defaults to true on Railway.
	Required bool
	// RequiredInvalid holds SENTRY_REQUIRED when it is not a boolean.
	RequiredInvalid string
	// Release is SENTRY_RELEASE, else RAILWAY_GIT_COMMIT_SHA.
	Release string
	// Environment is SENTRY_ENVIRONMENT, else RAILWAY_ENVIRONMENT_NAME, else
	// APP_ENV. Railway's development service is production by IsProduction,
	// so the environment's own name keeps its events apart.
	Environment string
}

// LoadSentry reads the Sentry section from the process environment;
// observability.Init runs before cmd/server's Load so boot errors reach it.
func LoadSentry() Sentry { return loadSentry(processEnv, loadEnvironment(processEnv)) }

func loadSentry(get Lookup, env Environment) Sentry {
	s := Sentry{
		DSN:         strings.TrimSpace(get("SENTRY_DSN")),
		Required:    env.Railway,
		Release:     firstSet(get, "SENTRY_RELEASE", "RAILWAY_GIT_COMMIT_SHA"),
		Environment: firstSet(get, "SENTRY_ENVIRONMENT", "RAILWAY_ENVIRONMENT_NAME", "APP_ENV"),
	}
	if raw := strings.TrimSpace(get("SENTRY_REQUIRED")); raw != "" {
		value, err := strconv.ParseBool(strings.ToLower(raw))
		if err != nil {
			s.RequiredInvalid = raw
		} else {
			s.Required = value
		}
	}
	return s
}

// firstSet is the first of names with a non-blank value, trimmed.
func firstSet(get Lookup, names ...string) string {
	for _, name := range names {
		if v := strings.TrimSpace(get(name)); v != "" {
			return v
		}
	}
	return ""
}

// Release identifies the running build.
type Release struct {
	// BuildSHA is RAILWAY_GIT_COMMIT_SHA (Railway's per-deployment commit),
	// else the CI or Docker stamp BUILD_SHA, SOURCE_VERSION or GIT_COMMIT_SHA;
	// "" when none is set.
	BuildSHA string
	// CommitSHA is RAILWAY_GIT_COMMIT_SHA alone.
	CommitSHA string
}

// LoadRelease reads the Release section from the process environment.
func LoadRelease() Release { return loadRelease(processEnv) }

func loadRelease(get Lookup) Release {
	return Release{
		BuildSHA:  firstSet(get, "RAILWAY_GIT_COMMIT_SHA", "BUILD_SHA", "SOURCE_VERSION", "GIT_COMMIT_SHA"),
		CommitSHA: strings.TrimSpace(get("RAILWAY_GIT_COMMIT_SHA")),
	}
}

// PlatformAdmin names the instance owner a fresh database bootstraps, and the
// password the QA accounts are seeded with outside production.
type PlatformAdmin struct {
	// Email is PLATFORM_ADMIN_EMAIL, lowercased.
	Email string
	// Domain is PLATFORM_ADMIN_DOMAIN, the staff email domain.
	Domain string
	// Password is PLATFORM_ADMIN_PASSWORD, exactly as set.
	Password string
	// DisplayName is PLATFORM_ADMIN_DISPLAY_NAME.
	DisplayName string
	// SeedTestUserPassword is SEED_TEST_USER_PASSWORD, exactly as set; a named
	// production environment refuses it (Config.Validate).
	SeedTestUserPassword string
}

func loadPlatformAdmin(get Lookup) PlatformAdmin {
	return PlatformAdmin{
		Email:                strings.ToLower(strings.TrimSpace(get("PLATFORM_ADMIN_EMAIL"))),
		Domain:               strings.TrimSpace(get("PLATFORM_ADMIN_DOMAIN")),
		Password:             get("PLATFORM_ADMIN_PASSWORD"),
		DisplayName:          strings.TrimSpace(get("PLATFORM_ADMIN_DISPLAY_NAME")),
		SeedTestUserPassword: get("SEED_TEST_USER_PASSWORD"),
	}
}

// LoadPlatformAdmin reads the PlatformAdmin section from the process
// environment.
func LoadPlatformAdmin() PlatformAdmin { return loadPlatformAdmin(processEnv) }

// Run ceilings: a hard daily line on minted sandbox runs per member and for
// the whole service. 0 disables a line.
const (
	// DefaultRunCeilingPerUser is the plan's own number: Pro holds 500 sandbox
	// runs a day (migration 305), so a lower line would cut a subscriber off.
	DefaultRunCeilingPerUser = 500
	DefaultRunCeilingGlobal  = 5000
)

// RunCeiling is CODE_RUN_DAILY_PER_USER_MAX and CODE_RUN_DAILY_GLOBAL_MAX.
type RunCeiling struct {
	PerUserMax int
	GlobalMax  int
}

func loadRunCeiling(get Lookup) RunCeiling {
	return RunCeiling{
		PerUserMax: nonNegativeInt(get, "CODE_RUN_DAILY_PER_USER_MAX", DefaultRunCeilingPerUser),
		GlobalMax:  nonNegativeInt(get, "CODE_RUN_DAILY_GLOBAL_MAX", DefaultRunCeilingGlobal),
	}
}

func nonNegativeInt(get Lookup, name string, fallback int) int {
	raw := strings.TrimSpace(get(name))
	if raw == "" {
		return fallback
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 0 {
		slog.Warn("config: ignoring invalid "+name, "value", raw, "default", fallback)
		return fallback
	}
	return n
}

// Origins are the public URLs this API serves and the browser origins it
// trusts. Load also parses ALLOWED_ORIGINS into Config.AllowedOrigins for CORS.
type Origins struct {
	// AppURL is APP_URL, the public Learn origin (trimmed, as set).
	AppURL string
	// PublicAppURL is PUBLIC_APP_URL, the legacy fallback for feedback digest links.
	PublicAppURL string
	// APIPublicURL is API_PUBLIC_URL, the public API origin OAuth callbacks
	// and unsubscribe links are built on.
	APIPublicURL string
	// AllowedOrigins is ALLOWED_ORIGINS as set; callers that validate
	// entries their own way (OAuth return origins) parse it themselves.
	AllowedOrigins string
	// CookieCrossSite is COOKIE_CROSS_SITE (1 or true).
	CookieCrossSite bool
}

func loadOrigins(get Lookup) Origins {
	return Origins{
		AppURL:          strings.TrimSpace(get("APP_URL")),
		PublicAppURL:    strings.TrimSpace(get("PUBLIC_APP_URL")),
		APIPublicURL:    strings.TrimSpace(get("API_PUBLIC_URL")),
		AllowedOrigins:  strings.TrimSpace(get("ALLOWED_ORIGINS")),
		CookieCrossSite: sharedconfig.EnabledIn(get, "COOKIE_CROSS_SITE"),
	}
}

// LoadOrigins reads the Origins section from the process environment.
func LoadOrigins() Origins { return loadOrigins(processEnv) }

// OAuth holds the sign-in providers' credentials and the key that seals
// OAuth state. A provider is off until its ID, secret and a redirect URL (its
// own, or one built on API_PUBLIC_URL) are all set.
type OAuth struct {
	// StateSecret is OAUTH_STATE_SECRET. Production never falls back to a
	// provider's client secret.
	StateSecret string
	// GoogleClientID, GoogleClientSecret and GoogleRedirectURL are
	// GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_AUTH_REDIRECT_URL.
	GoogleClientID     string
	GoogleClientSecret string
	GoogleRedirectURL  string
	// GitHubClientID, GitHubClientSecret and GitHubRedirectURL are
	// GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and GITHUB_AUTH_REDIRECT_URL.
	GitHubClientID     string
	GitHubClientSecret string
	GitHubRedirectURL  string
}

func loadOAuth(get Lookup) OAuth {
	return OAuth{
		StateSecret:        strings.TrimSpace(get("OAUTH_STATE_SECRET")),
		GoogleClientID:     strings.TrimSpace(get("GOOGLE_CLIENT_ID")),
		GoogleClientSecret: strings.TrimSpace(get("GOOGLE_CLIENT_SECRET")),
		GoogleRedirectURL:  strings.TrimSpace(get("GOOGLE_AUTH_REDIRECT_URL")),
		GitHubClientID:     strings.TrimSpace(get("GITHUB_CLIENT_ID")),
		GitHubClientSecret: strings.TrimSpace(get("GITHUB_CLIENT_SECRET")),
		GitHubRedirectURL:  strings.TrimSpace(get("GITHUB_AUTH_REDIRECT_URL")),
	}
}

// LoadOAuth reads the OAuth section from the process environment.
func LoadOAuth() OAuth { return loadOAuth(processEnv) }

// Collab configures the API's side of the collaboration relay.
type Collab struct {
	// AuthSecret is HOCUSPOCUS_AUTH_SECRET, shared with the relay; empty makes
	// collab tokens optional, which only local development allows.
	AuthSecret string
	// RevokeURL is HOCUSPOCUS_REVOKE_URL, the relay's revoke endpoint.
	RevokeURL string
	// AllowInsecure is HOCUSPOCUS_ALLOW_INSECURE (1 or true); production
	// ignores it.
	AllowInsecure bool
}

func loadCollab(get Lookup) Collab {
	return Collab{
		AuthSecret:    strings.TrimSpace(get("HOCUSPOCUS_AUTH_SECRET")),
		RevokeURL:     strings.TrimSpace(get("HOCUSPOCUS_REVOKE_URL")),
		AllowInsecure: sharedconfig.EnabledIn(get, "HOCUSPOCUS_ALLOW_INSECURE"),
	}
}

// LoadCollab reads the Collab section from the process environment.
func LoadCollab() Collab { return loadCollab(processEnv) }

// CredentialSigning holds the proof-of-mastery credential keys.
type CredentialSigning struct {
	// Key is CREDENTIAL_SIGNING_KEY, the active Ed25519 seed.
	Key string
	// PreviousKey is CREDENTIAL_SIGNING_KEY_PREVIOUS, which is forbidden:
	// retired seeds become public keys in RetiredPublicKeys.
	PreviousKey string
	// RetiredPublicKeys is CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS, a
	// comma-separated list of base64 public keys that still verify.
	RetiredPublicKeys string
	// IssuanceQuiesced is CREDENTIAL_ISSUANCE_QUIESCED; a value that is not a
	// boolean quiesces issuance (fails closed).
	IssuanceQuiesced bool
}

func loadCredentialSigning(get Lookup) CredentialSigning {
	c := CredentialSigning{
		Key:               strings.TrimSpace(get("CREDENTIAL_SIGNING_KEY")),
		PreviousKey:       strings.TrimSpace(get("CREDENTIAL_SIGNING_KEY_PREVIOUS")),
		RetiredPublicKeys: strings.TrimSpace(get("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS")),
	}
	if raw := strings.TrimSpace(get("CREDENTIAL_ISSUANCE_QUIESCED")); raw != "" {
		quiesced, err := strconv.ParseBool(raw)
		c.IssuanceQuiesced = err != nil || quiesced
	}
	return c
}

// LoadCredentialSigning reads the CredentialSigning section from the process
// environment.
func LoadCredentialSigning() CredentialSigning { return loadCredentialSigning(processEnv) }

// OTPStartHourlyMax returns OTP_START_HOURLY_MAX when set to a positive integer, else 0.
func OTPStartHourlyMax() int {
	return int(positiveInt32(processEnv, "OTP_START_HOURLY_MAX"))
}
