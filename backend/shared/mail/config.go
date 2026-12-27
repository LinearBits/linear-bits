package mail

import (
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/shared/config"
	"github.com/LinearBits/linear-bits/shared/textutil"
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
	env := config.LoadMailEnv()
	port := 587
	if raw := env.SMTPPortRaw; raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			port = n
		}
	}
	from := textutil.FirstNonEmpty(
		env.SMTPFrom,
		env.CalendlyFromEmail,
		env.SendGridFromEmail,
	)
	appBaseURL := strings.TrimRight(textutil.FirstNonEmpty(
		env.AppURL,
		env.PublicAppURL,
		env.AppBaseURL,
	), "/")
	legacyDomain := env.ApplyMailDomain
	careersDomain := textutil.FirstNonEmpty(env.CareersMailDomain, legacyDomain)
	operator := strings.Join(strings.Fields(env.OperatorName), " ")
	support := env.SupportEmail
	if appBaseURL == defaultAssetBaseURL || appBaseURL == "https://learn-dev.linearbits.com" {
		legacyDomain = textutil.FirstNonEmpty(legacyDomain, "apply.linearbits.com")
		careersDomain = textutil.FirstNonEmpty(careersDomain, DefaultCareersMailDomain)
		operator = textutil.FirstNonEmpty(operator, referenceMailFooter.operatorName)
		support = textutil.FirstNonEmpty(support, referenceMailFooter.supportEmail)
	}
	if careersDomain != "" {
		careersDomain = CareersDomain(careersDomain)
	}
	return Config{
		Host:             env.SMTPHost,
		Port:             port,
		User:             env.SMTPUser,
		Pass:             env.SMTPPass,
		From:             from,
		ResendAPIKey:     env.ResendAPIKey,
		ResendAPIBaseURL: env.ResendAPIBaseURL,
		AppBaseURL:       appBaseURL,
		ContactTo: textutil.FirstNonEmpty(
			env.ContactToEmail,
			from,
		),
		OperatorName:        operator,
		SupportEmail:        support,
		ApplyMailDomain:     legacyDomain,
		CareersMailDomain:   careersDomain,
		applyMailDisabled:   careersDomain == "",
		ResendWebhookSecret: env.ResendWebhookSecret,
		AssetBaseURL: textutil.FirstNonEmpty(
			env.AssetBaseURL,
			env.AppURL,
			env.PublicAppURL,
			env.AppBaseURL,
		),
		PostalAddress: env.PostalAddress,
	}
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
