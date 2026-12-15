package mail

import (
	"os"
	"strconv"
	"strings"
)

// Config holds outbound email delivery settings.
type Config struct {
	Host         string
	Port         int
	User         string
	Pass         string
	From         string
	ResendAPIKey string
	// ResendAPIBaseURL is the Resend API origin (RESEND_API_BASE_URL). Empty
	// means https://api.resend.com; a local fake makes send/receive testable.
	ResendAPIBaseURL string
	// AppBaseURL is the public app origin every mailed link starts from. It
	// follows APP_URL — the origin billing, feedback and OAuth use — so a
	// development deploy links to the development app, never production.
	AppBaseURL string
	// ContactTo is the inbox for company contact-form submissions.
	ContactTo string
	// Public identity shown in the shared email footer.
	OperatorName string
	SupportEmail string
	// ApplyMailDomain is the Resend Receiving/sending subdomain for apply aliases
	// Legacy inbound domain; new candidate identities use CareersMailDomain.
	ApplyMailDomain   string
	CareersMailDomain string
	applyMailDisabled bool
	// ResendWebhookSecret is the Svix signing secret for inbound webhooks.
	ResendWebhookSecret string
	// AssetBaseURL is the HTTPS origin serving /assets/email/ art
	// (MAIL_ASSET_BASE_URL, else the app origin). Empty means linearbits.com.
	AssetBaseURL string
	// PostalAddress is printed in every footer (MAIL_POSTAL_ADDRESS).
	PostalAddress string
}

// ConfigFromEnv reads RESEND_*/SMTP_* and related keys.
func ConfigFromEnv() Config {
	port := 587
	if raw := strings.TrimSpace(os.Getenv("SMTP_PORT")); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			port = n
		}
	}
	from := firstNonEmpty(
		os.Getenv("SMTP_FROM"),
		os.Getenv("CALENDLY_FROM_EMAIL"),
		os.Getenv("SENDGRID_FROM_EMAIL"),
	)
	appBaseURL := strings.TrimRight(firstNonEmpty(
		os.Getenv("APP_URL"),
		os.Getenv("PUBLIC_APP_URL"),
		os.Getenv("APP_BASE_URL"),
	), "/")
	legacyDomain := strings.TrimSpace(os.Getenv("APPLY_MAIL_DOMAIN"))
	careersDomain := firstNonEmpty(os.Getenv("CAREERS_MAIL_DOMAIN"), legacyDomain)
	operator := strings.Join(strings.Fields(os.Getenv("MAIL_OPERATOR_NAME")), " ")
	support := strings.TrimSpace(os.Getenv("MAIL_SUPPORT_EMAIL"))
	if appBaseURL == defaultAssetBaseURL || appBaseURL == "https://learn-dev.linearbits.com" {
		legacyDomain = firstNonEmpty(legacyDomain, "apply.linearbits.com")
		careersDomain = firstNonEmpty(careersDomain, DefaultCareersMailDomain)
		operator = firstNonEmpty(operator, referenceMailFooter.operatorName)
		support = firstNonEmpty(support, referenceMailFooter.supportEmail)
	}
	if careersDomain != "" {
		careersDomain = CareersDomain(careersDomain)
	}
	return Config{
		Host:             strings.TrimSpace(os.Getenv("SMTP_HOST")),
		Port:             port,
		User:             strings.TrimSpace(os.Getenv("SMTP_USER")),
		Pass:             strings.TrimSpace(os.Getenv("SMTP_PASS")),
		From:             from,
		ResendAPIKey:     strings.TrimSpace(os.Getenv("RESEND_API_KEY")),
		ResendAPIBaseURL: strings.TrimSpace(os.Getenv("RESEND_API_BASE_URL")),
		AppBaseURL:       appBaseURL,
		ContactTo: firstNonEmpty(
			os.Getenv("CONTACT_TO_EMAIL"),
			from,
		),
		OperatorName:        operator,
		SupportEmail:        support,
		ApplyMailDomain:     legacyDomain,
		CareersMailDomain:   careersDomain,
		applyMailDisabled:   careersDomain == "",
		ResendWebhookSecret: strings.TrimSpace(os.Getenv("RESEND_WEBHOOK_SECRET")),
		AssetBaseURL: firstNonEmpty(
			os.Getenv("MAIL_ASSET_BASE_URL"),
			os.Getenv("APP_URL"),
			os.Getenv("PUBLIC_APP_URL"),
			os.Getenv("APP_BASE_URL"),
		),
		PostalAddress: strings.TrimSpace(os.Getenv("MAIL_POSTAL_ADDRESS")),
	}
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if t := strings.TrimSpace(v); t != "" {
			return t
		}
	}
	return ""
}

const DefaultCareersMailDomain = "careers.linearbits.com"

func CareersDomain(domain string) string {
	domain = strings.ToLower(strings.TrimSpace(domain))
	if domain == "" {
		return DefaultCareersMailDomain
	}
	if strings.HasPrefix(domain, "apply.") {
		return "careers." + strings.TrimPrefix(domain, "apply.")
	}
	return domain
}
