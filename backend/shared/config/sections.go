package config

import "strings"

// AISpend holds raw AI metering and spend-guard settings read from the process
// environment.
type AISpend struct {
	PriceOverridesJSON string
	MonthlyCeilingRaw  string
	KillSwitch         bool
}

// LoadAISpend reads AI spend-guard settings from the process environment.
func LoadAISpend() AISpend {
	return AISpend{
		PriceOverridesJSON: String("AI_PRICE_OVERRIDES_JSON"),
		MonthlyCeilingRaw:  String("OPENAI_MONTHLY_CEILING_CENTS"),
		KillSwitch:         strings.EqualFold(String("OPENAI_KILL_SWITCH"), "true"),
	}
}

// ClientIP holds deployment settings used to resolve caller IP addresses.
type ClientIP struct {
	TrustProxyHeaders bool
	IsProduction      bool
	EdgeProxySecret   string
}

// LoadClientIP reads client IP resolution settings from the process environment.
func LoadClientIP() ClientIP {
	return ClientIP{
		TrustProxyHeaders: Enabled("TRUST_PROXY_HEADERS"),
		IsProduction:      IsProduction(),
		EdgeProxySecret:   String("EDGE_PROXY_SECRET"),
	}
}

// SecretsKeys holds active and previous base64-encoded encryption keys.
type SecretsKeys struct {
	Active   string
	Previous string
}

// LoadSecretsKeys reads per-user secret encryption keys from the process environment.
func LoadSecretsKeys() SecretsKeys {
	return SecretsKeys{
		Active:   String("SECRETS_ENCRYPTION_KEY"),
		Previous: String("SECRETS_ENCRYPTION_KEY_PREVIOUS"),
	}
}

// OpenAI holds server-side OpenAI client settings read from the process environment.
type OpenAI struct {
	APIKey         string
	BaseURL        string
	Model          string
	EmbeddingModel string
}

// LoadOpenAI reads server-side OpenAI settings from the process environment.
func LoadOpenAI() OpenAI {
	return OpenAI{
		APIKey:         Get("OPENAI_API_KEY"),
		BaseURL:        String("OPENAI_BASE_URL"),
		Model:          String("OPENAI_MODEL"),
		EmbeddingModel: String("OPENAI_EMBEDDING_MODEL"),
	}
}

// Anthropic holds server-side Anthropic client settings read from the process environment.
type Anthropic struct {
	APIKey  string
	BaseURL string
	Model   string
}

// LoadAnthropic reads server-side Anthropic settings from the process environment.
func LoadAnthropic() Anthropic {
	return Anthropic{
		APIKey:  Get("ANTHROPIC_API_KEY"),
		BaseURL: String("ANTHROPIC_BASE_URL"),
		Model:   String("ANTHROPIC_MODEL"),
	}
}

// Gemini holds server-side Gemini client settings read from the process environment.
type Gemini struct {
	APIKey  string
	BaseURL string
	Model   string
}

// LoadGemini reads server-side Gemini settings from the process environment.
func LoadGemini() Gemini {
	return Gemini{
		APIKey:  Get("GEMINI_API_KEY"),
		BaseURL: String("GEMINI_BASE_URL"),
		Model:   String("GEMINI_MODEL"),
	}
}

// MailEnv holds raw outbound email settings read from the process environment.
type MailEnv struct {
	SMTPHost            string
	SMTPPortRaw         string
	SMTPUser            string
	SMTPPass            string
	SMTPFrom            string
	CalendlyFromEmail   string
	SendGridFromEmail   string
	ResendAPIKey        string
	ResendAPIBaseURL    string
	AppURL              string
	PublicAppURL        string
	AppBaseURL          string
	ContactToEmail      string
	OperatorName        string
	SupportEmail        string
	ApplyMailDomain     string
	CareersMailDomain   string
	ResendWebhookSecret string
	AssetBaseURL        string
	PostalAddress       string
	DailySendMaxRaw     string
}

// LoadMailEnv reads outbound email settings from the process environment.
func LoadMailEnv() MailEnv {
	return MailEnv{
		SMTPHost:            String("SMTP_HOST"),
		SMTPPortRaw:         String("SMTP_PORT"),
		SMTPUser:            String("SMTP_USER"),
		SMTPPass:            String("SMTP_PASS"),
		SMTPFrom:            String("SMTP_FROM"),
		CalendlyFromEmail:   String("CALENDLY_FROM_EMAIL"),
		SendGridFromEmail:   String("SENDGRID_FROM_EMAIL"),
		ResendAPIKey:        String("RESEND_API_KEY"),
		ResendAPIBaseURL:    String("RESEND_API_BASE_URL"),
		AppURL:              String("APP_URL"),
		PublicAppURL:        String("PUBLIC_APP_URL"),
		AppBaseURL:          String("APP_BASE_URL"),
		ContactToEmail:      String("CONTACT_TO_EMAIL"),
		OperatorName:        Get("MAIL_OPERATOR_NAME"),
		SupportEmail:        String("MAIL_SUPPORT_EMAIL"),
		ApplyMailDomain:     String("APPLY_MAIL_DOMAIN"),
		CareersMailDomain:   String("CAREERS_MAIL_DOMAIN"),
		ResendWebhookSecret: String("RESEND_WEBHOOK_SECRET"),
		AssetBaseURL:        String("MAIL_ASSET_BASE_URL"),
		PostalAddress:       String("MAIL_POSTAL_ADDRESS"),
		DailySendMaxRaw:     String("MAIL_DAILY_SEND_MAX"),
	}
}

// PlatformOwner holds the configured platform owner email and optional domain
// used during migration 003.
type PlatformOwner struct {
	Email  string
	Domain string
}

// LoadPlatformOwner reads platform owner settings from the process environment.
func LoadPlatformOwner() PlatformOwner {
	return PlatformOwner{
		Email:  String("PLATFORM_ADMIN_EMAIL"),
		Domain: String("PLATFORM_ADMIN_DOMAIN"),
	}
}

// MLGateway holds shared Python ML gateway URL and API key settings.
type MLGateway struct {
	GatewayURL   string
	SharedAPIKey string
	LegacyAPIKey string
}

// LoadMLGateway reads shared ML gateway settings from the process environment.
func LoadMLGateway() MLGateway {
	return MLGateway{
		GatewayURL:   String("LINEAR_ML_GATEWAY_URL"),
		SharedAPIKey: Get("LINEAR_ML_API__API_KEY"),
		LegacyAPIKey: Get("LINEAR_ML_API_KEY"),
	}
}

// PadML holds raw Pad ML client tuning settings.
type PadML struct {
	TimeoutSecondsRaw string
	MaxConcurrentRaw  string
}

// LoadPadML reads Pad ML client tuning settings from the process environment.
func LoadPadML() PadML {
	return PadML{
		TimeoutSecondsRaw: Get("LINEAR_ML_PAD_TIMEOUT_SECONDS"),
		MaxConcurrentRaw:  Get("LINEAR_ML_PAD_MAX_CONCURRENT"),
	}
}
