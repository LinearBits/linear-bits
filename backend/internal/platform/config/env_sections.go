package config

import (
	"strconv"
	"strings"
	"time"
)

// IntIn returns name parsed as an integer in [minVal, maxVal], else fallback.
func IntIn(get Lookup, name string, fallback, minVal, maxVal int) int {
	raw := strings.TrimSpace(get(name))
	if raw == "" {
		return fallback
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < minVal || n > maxVal {
		return fallback
	}
	return n
}

// Int returns name parsed as an integer in [minVal, maxVal], else fallback.
func Int(name string, fallback, minVal, maxVal int) int {
	return IntIn(processEnv, name, fallback, minVal, maxVal)
}

// PositiveInt64 returns name parsed as a positive int64, else fallback.
func PositiveInt64(name string, fallback int64) int64 {
	if v, err := strconv.ParseInt(strings.TrimSpace(processEnv(name)), 10, 64); err == nil && v > 0 {
		return v
	}
	return fallback
}

// NonNegativeInt64 returns name parsed as a non-negative int64.
func NonNegativeInt64(name string) (int64, bool) {
	raw := strings.TrimSpace(processEnv(name))
	if raw == "" {
		return 0, false
	}
	n, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || n < 0 {
		return 0, false
	}
	return n, true
}

// Bool returns name parsed as a trimmed, case-insensitive boolean (1/true/yes/on
// vs 0/false/no/off), else fallback.
func Bool(name string, fallback bool) bool {
	switch strings.ToLower(strings.TrimSpace(processEnv(name))) {
	case "1", "true", "yes", "on":
		return true
	case "0", "false", "no", "off":
		return false
	default:
		return fallback
	}
}

// String returns name trimmed.
func String(name string) string {
	return strings.TrimSpace(processEnv(name))
}

// LookupTrimmed returns (trimmed value, present) for name.
func LookupTrimmed(name string) (string, bool) {
	v, ok := processLookup(name)
	return strings.TrimSpace(v), ok
}

// FirstString returns the first trimmed non-empty value among names.
func FirstString(names ...string) string {
	return firstSet(processEnv, names...)
}

// SplitCSV returns the trimmed elements of name split on commas.
func SplitCSV(name string) []string {
	raw := strings.TrimSpace(processEnv(name))
	if raw == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if v := strings.TrimSpace(p); v != "" {
			out = append(out, v)
		}
	}
	return out
}

// DurationHours returns name parsed as [0, 24*30] hours, else fallback.
func DurationHours(name string, fallback time.Duration) time.Duration {
	raw := strings.TrimSpace(processEnv(name))
	if raw == "" {
		return fallback
	}
	hours, err := strconv.Atoi(raw)
	if err != nil || hours < 0 || hours > 24*30 {
		return fallback
	}
	return time.Duration(hours) * time.Hour
}

// StorageOAuth holds credentials and flags for optional cloud-drive OAuth integrations.
type StorageOAuth struct {
	CookieCrossSite           bool
	APIURL                    string
	AppURL                    string
	GoogleDriveClientID       string
	GoogleDriveClientSecret   string
	OneDrivePreviewAppFolder  bool
	OneDriveTenant            string
	OneDriveClientID          string
	OneDriveClientSecret      string
	DropboxAppFolderOnly      bool
	DropboxClientID           string
	DropboxClientSecret       string
}

func LoadStorageOAuth() StorageOAuth {
	o := loadOrigins(processEnv)
	return StorageOAuth{
		CookieCrossSite:          o.CookieCrossSite,
		APIURL:                   o.APIPublicURL,
		AppURL:                   o.AppURL,
		GoogleDriveClientID:      String("GOOGLE_DRIVE_CLIENT_ID"),
		GoogleDriveClientSecret:  String("GOOGLE_DRIVE_CLIENT_SECRET"),
		OneDrivePreviewAppFolder: strings.EqualFold(String("ONEDRIVE_ENABLE_PREVIEW_APP_FOLDER"), "true"),
		OneDriveTenant:           String("ONEDRIVE_TENANT"),
		OneDriveClientID:         String("ONEDRIVE_CLIENT_ID"),
		OneDriveClientSecret:     String("ONEDRIVE_CLIENT_SECRET"),
		DropboxAppFolderOnly:     strings.EqualFold(String("DROPBOX_APP_FOLDER_ONLY"), "true"),
		DropboxClientID:          String("DROPBOX_CLIENT_ID"),
		DropboxClientSecret:      String("DROPBOX_CLIENT_SECRET"),
	}
}

// StorageS3Flags holds S3 SSRF override flags (always ignored in production).
type StorageS3Flags struct {
	Production   bool
	AllowInsecure bool
	AllowPrivate  bool
}

func LoadStorageS3Flags() StorageS3Flags {
	env := loadEnvironment(processEnv)
	if env.Production {
		return StorageS3Flags{Production: true}
	}
	return StorageS3Flags{
		Production:    false,
		AllowInsecure: Bool("STORAGE_ALLOW_INSECURE_S3", false),
		AllowPrivate:  Bool("STORAGE_ALLOW_PRIVATE_S3", false),
	}
}

// GoogleCalendarOAuth holds credentials for Google Calendar OAuth sync.
type GoogleCalendarOAuth struct {
	CookieCrossSite bool
	APIURL          string
	AppURL          string
	ClientID        string
	ClientSecret    string
}

func LoadGoogleCalendarOAuth() GoogleCalendarOAuth {
	o := loadOrigins(processEnv)
	return GoogleCalendarOAuth{
		CookieCrossSite: o.CookieCrossSite,
		APIURL:          o.APIPublicURL,
		AppURL:          o.AppURL,
		ClientID:        String("GOOGLE_CALENDAR_CLIENT_ID"),
		ClientSecret:    String("GOOGLE_CALENDAR_CLIENT_SECRET"),
	}
}

// Twilio holds Twilio credentials for OTP verify and SMS notifications.
type Twilio struct {
	AccountSID     string
	AuthToken      string
	VerifyService  string
	CalendlyFrom   string
	FromNumber     string
}

func LoadTwilio() Twilio {
	return Twilio{
		AccountSID:    String("TWILIO_ACCOUNT_SID"),
		AuthToken:     String("TWILIO_AUTH_TOKEN"),
		VerifyService: String("TWILIO_VERIFY_SERVICE_SID"),
		CalendlyFrom:  String("CALENDLY_FROM_SMS"),
		FromNumber:    String("TWILIO_FROM_NUMBER"),
	}
}

// OpsAlertConfig holds operational alerting settings.
type OpsAlertConfig struct {
	WebhookURL         string
	DebounceMinutesRaw string
	AllowNonProduction bool
	FiveXXPerMinuteRaw string
	ReplicasRaw        string
	ProbeURLs          []string
}

func LoadOpsAlert() OpsAlertConfig {
	return OpsAlertConfig{
		WebhookURL:         String("OPS_ALERT_WEBHOOK_URL"),
		DebounceMinutesRaw: String("OPS_ALERT_DEBOUNCE_MINUTES"),
		AllowNonProduction: strings.EqualFold(String("OPS_ALERTS_ALLOW_NONPRODUCTION"), "true"),
		FiveXXPerMinuteRaw: String("OPS_ALERT_5XX_PER_MINUTE"),
		ReplicasRaw:        String("OPS_ALERT_REPLICAS"),
		ProbeURLs:          strings.Split(processEnv("OPS_ALERT_PROBE_URLS"), ","),
	}
}

// CheckoutTrust holds Stripe Checkout tax and ToS consent switches.
type CheckoutTrust struct {
	AutomaticTax bool
	TermsConsent string
}

func LoadCheckoutTrust() CheckoutTrust {
	return CheckoutTrust{
		AutomaticTax: strings.EqualFold(String("STRIPE_AUTOMATIC_TAX"), "true"),
		TermsConsent: strings.ToLower(String("STRIPE_TERMS_CONSENT")),
	}
}

// VoiceCloneConfig holds optional voice cloning service settings.
type VoiceCloneConfig struct {
	DataDir string
	APIURL  string
	APIKey  string
}

func LoadVoiceClone() VoiceCloneConfig {
	return VoiceCloneConfig{
		DataDir: String("VOICE_CLONE_DATA_DIR"),
		APIURL:  String("VOICE_ML_API_URL"),
		APIKey:  String("VOICE_ML_API_KEY"),
	}
}

// LegacyJobsPrivacyConfig holds legacy Jobs archive database configuration.
type LegacyJobsPrivacyConfig struct {
	DatabaseURL  string
	APIBaseURL   string
	ServiceToken string
}

func LoadLegacyJobsPrivacy() LegacyJobsPrivacyConfig {
	return LegacyJobsPrivacyConfig{
		DatabaseURL:  String("LEGACY_JOBS_PRIVACY_DATABASE_URL"),
		APIBaseURL:   String("JOBS_API_BASE_URL"),
		ServiceToken: String("JOBS_SERVICE_TOKEN"),
	}
}

// PlatformReportEnv returns the normalized environment label and whether it is production.
func PlatformReportEnv() (string, bool) {
	if railway := strings.ToLower(String("RAILWAY_ENVIRONMENT_NAME")); railway != "" {
		if railway == "production" || railway == "prod" {
			return "production", true
		}
		return railway, false
	}
	label := "local"
	for _, name := range []string{"APP_ENV", "GO_ENV", "ENVIRONMENT"} {
		value := strings.ToLower(String(name))
		if value == "production" || value == "prod" {
			return "production", true
		}
		if value == "" {
			continue
		}
		label = value
	}
	return label, false
}

// ReferralVisitSaltSecretFrom returns the first configured platform secret used to
// derive the referral visit hash key using get ("" if none are configured).
func ReferralVisitSaltSecretFrom(get Lookup) string {
	return firstSet(get, "OAUTH_STATE_SECRET", "RUNNER_SESSION_SECRET", "HOCUSPOCUS_AUTH_SECRET")
}

// ReferralVisitSaltSecret returns the first configured platform secret used to
// derive the referral visit hash key ("" if none are configured).
func ReferralVisitSaltSecret() string {
	return ReferralVisitSaltSecretFrom(processEnv)
}

// OpenAIEnv holds fallback OpenAI settings for operator tooling.
type OpenAIEnv struct {
	APIKey string
	Model  string
}

func LoadOpenAIEnv() OpenAIEnv {
	return OpenAIEnv{
		APIKey: String("OPENAI_API_KEY"),
		Model:  String("OPENAI_MODEL"),
	}
}
