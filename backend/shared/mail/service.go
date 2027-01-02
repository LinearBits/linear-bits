package mail

import (
	"context"
	"errors"
	"log/slog"
	netmail "net/mail"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/LinearBits/linear-bits/shared/config"
)

const maxSendTimeout = 10 * time.Second

func withSendTimeout(ctx context.Context) (context.Context, context.CancelFunc) {
	deadline := time.Now().Add(maxSendTimeout)
	if d, ok := ctx.Deadline(); ok && d.Before(deadline) {
		return context.WithCancel(ctx)
	}
	return context.WithDeadline(ctx, deadline)
}

// Service is the single entry-point for outbound transactional email.
type Service struct {
	sender   deliverer
	renderer *Renderer
	cfg      Config

	// Daily send cap (MAIL_DAILY_SEND_MAX). A runaway drip or a compromised
	// template must not burn the Resend quota and the sender reputation in one
	// night. Auth templates are exempt: a cap that locks people out of their
	// own accounts is worse than the bill. See dailyCap.
	dailyMax int
	ledger   SendLedger
	now      func() time.Time
	capMu    sync.Mutex
	capDay   string
	capCount int
}

// SendLedger increments a durable per-day send count shared across replicas
// and returns the new count. The app wires public.mail_send_days (migration
// 286); without it the cap counts in-process only.
type SendLedger func(ctx context.Context, day time.Time) (int, error)

// ErrDailySendCap is returned for a non-exempt send past MAIL_DAILY_SEND_MAX.
var ErrDailySendCap = errors.New("mail: daily send cap reached")

// NewService creates an email Service with the given deliverer.
func NewService(sender deliverer, cfg Config) *Service {
	support, ok := replyToAddress(cfg.SupportEmail)
	if cfg.SupportEmail != "" && !ok {
		slog.Warn("mail: invalid MAIL_SUPPORT_EMAIL")
	}
	return &Service{
		sender:   sender,
		renderer: &Renderer{footer: mailFooter{operatorName: cfg.OperatorName, supportEmail: support}},
		cfg:      cfg,
		now:      time.Now,
	}
}

// SetDailySendMax installs the cap; 0 disables it.
func (s *Service) SetDailySendMax(n int) {
	if s != nil {
		s.dailyMax = max(n, 0)
	}
}

// SetSendLedger installs the durable counter.
func (s *Service) SetSendLedger(l SendLedger) {
	if s != nil {
		s.ledger = l
	}
}

// DailySendMax reports the configured cap (0 = none).
func (s *Service) DailySendMax() int {
	if s == nil {
		return 0
	}
	return s.dailyMax
}

// NewFromEnv builds a Service from environment variables.
// When delivery is not configured, Available() is false and sends are no-ops.
func NewFromEnv() *Service {
	cfg := ConfigFromEnv()
	svc := NewService(NewDeliverer(cfg), cfg)
	if cfg.AssetBaseURL != "" && !SetAssetBaseURL(cfg.AssetBaseURL) {
		slog.Warn("mail: email art origin is not https (MAIL_ASSET_BASE_URL, else APP_URL); loading art from " + defaultAssetBaseURL)
	}
	if cfg.AppBaseURL != "" && !SetSiteBaseURL(cfg.AppBaseURL) {
		slog.Warn("mail: app origin is not https (APP_URL); footer links fall back to " + defaultAssetBaseURL)
	}
	SetPostalAddress(cfg.PostalAddress)
	if raw := config.LoadMailEnv().DailySendMaxRaw; raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n >= 0 {
			svc.SetDailySendMax(n)
		} else {
			slog.Warn("mail: ignoring invalid MAIL_DAILY_SEND_MAX")
		}
	}
	if svc.Available() {
		provider := "smtp"
		if cfg.ResendAPIKey != "" {
			provider = "resend"
		}
		slog.Info("mail: outbound email enabled", "provider", provider, "from", cfg.From)
	} else {
		slog.Info("mail: outbound email disabled — set RESEND_API_KEY+SMTP_FROM or SMTP_HOST+SMTP_FROM")
	}
	return svc
}

// Available reports whether outbound email delivery is configured.
func (s *Service) Available() bool {
	return s != nil && s.sender != nil && s.sender.Available()
}

// Config returns a copy of the service config.
func (s *Service) Config() Config {
	if s == nil {
		return Config{}
	}
	return s.cfg
}

// AppBaseURL returns the configured public app base URL (may be empty).
func (s *Service) AppBaseURL() string {
	if s == nil {
		return ""
	}
	return strings.TrimRight(s.cfg.AppBaseURL, "/")
}

// ContactTo returns the configured contact-form inbox (may be empty).
func (s *Service) ContactTo() string {
	if s == nil {
		return ""
	}
	return s.cfg.ContactTo
}

// SendRaw sends a pre-rendered HTML email without template processing.
// When unconfigured, logs and returns nil (best-effort). Counts against the
// daily cap: nothing that bypasses the templates is an auth mail.
func (s *Service) SendRaw(ctx context.Context, to, subject, htmlBody string) error {
	return s.deliver(ctx, Message{To: to, Subject: subject, HTML: htmlBody, Text: TextFromHTML(htmlBody)}, false)
}

func (s *Service) deliver(ctx context.Context, msg Message, capExempt bool) error {
	msg.Subject = subjectLine(msg.Subject)
	subject := msg.Subject
	if !s.Available() {
		slog.Warn("mail: send skipped — not configured", "subject", subject)
		return nil
	}
	if !capExempt {
		if err := s.admit(ctx); err != nil {
			slog.Error("mail: send refused by the daily cap", "subject", subject, "cap", s.dailyMax, "sentry", true)
			return err
		}
	}
	ctx, cancel := withSendTimeout(ctx)
	defer cancel()
	if rich, ok := s.sender.(messageDeliverer); ok {
		if err := rich.SendMessage(ctx, msg); err != nil {
			slog.Warn("mail: send failed", "error", err, "subject", subject)
			return err
		}
		return nil
	}
	if err := s.sender.Send(ctx, msg.To, subject, msg.HTML); err != nil {
		slog.Warn("mail: send failed", "error", err, "subject", subject)
		return err
	}
	return nil
}

// capExemptTemplates are the mails a member needs to get back into their own
// account. They are never refused by the cap.
var capExemptTemplates = map[string]bool{
	TemplatePasswordReset:     true,
	TemplateVerificationCode:  true,
	TemplateAccountActivation: true,
}

// admit counts one send against today's cap and refuses past it. The
// durable ledger wins when present; a ledger error falls back to the
// in-process count rather than refusing mail because the database blinked.
func (s *Service) admit(ctx context.Context) error {
	if s.dailyMax <= 0 {
		return nil
	}
	now := s.now().UTC()
	count := 0
	if s.ledger != nil {
		if n, err := s.ledger(ctx, now); err == nil {
			count = n
		} else {
			slog.Warn("mail: send ledger unavailable; counting in-process", "error", err)
			count = s.bumpLocal(now)
		}
	} else {
		count = s.bumpLocal(now)
	}
	if count > s.dailyMax {
		return ErrDailySendCap
	}
	return nil
}

func (s *Service) bumpLocal(now time.Time) int {
	day := now.Format("2006-01-02")
	s.capMu.Lock()
	defer s.capMu.Unlock()
	if s.capDay != day {
		s.capDay, s.capCount = day, 0
	}
	s.capCount++
	return s.capCount
}

// SendPlain wraps plaintext in the branded email shell and sends it, with the
// plaintext itself as the text part.
func (s *Service) SendPlain(ctx context.Context, to, subject, plainBody string) error {
	if !s.Available() || s.renderer == nil {
		return nil
	}
	return s.deliver(ctx, Message{
		To: to, Subject: subject,
		HTML: wrapPlainText(subject, plainBody, PlainTextOptions{}, s.renderer.footer),
		Text: plainTextPart(subject, plainBody, s.renderer.footer),
	}, false)
}

// SendPlainReplyTo is SendPlain for an operator alert about someone who wrote
// in: hitting Reply answers them instead of our own sending address. An
// unusable replyTo is dropped, never the alert.
func (s *Service) SendPlainReplyTo(ctx context.Context, to, subject, plainBody, replyTo string) error {
	if !s.Available() || s.renderer == nil {
		return nil
	}
	address, ok := replyToAddress(replyTo)
	if !ok && strings.TrimSpace(replyTo) != "" {
		slog.Warn("mail: reply-to omitted; not a single valid address", "subject", subject)
	}
	return s.deliver(ctx, Message{
		To: to, Subject: subject,
		HTML:    wrapPlainText(subject, plainBody, PlainTextOptions{}, s.renderer.footer),
		Text:    plainTextPart(subject, plainBody, s.renderer.footer),
		ReplyTo: address,
	}, false)
}

// subjectLine folds a subject onto one line. Subjects carry member and
// third-party text (a ticket subject, a search name, an ingested job title),
// and the transports refuse a CR or LF in a header, so one stray line break
// failed the whole send instead of costing a space.
func subjectLine(subject string) string {
	return strings.Join(strings.FieldsFunc(subject, func(r rune) bool {
		return unicode.IsSpace(r) || unicode.IsControl(r)
	}), " ")
}

// replyToAddress reduces a user-supplied address to its bare form, the only
// shape that may be written into a header.
func replyToAddress(raw string) (string, bool) {
	raw = strings.TrimSpace(raw)
	if raw == "" || strings.ContainsAny(raw, "\r\n") {
		return "", false
	}
	parsed, err := netmail.ParseAddress(raw)
	if err != nil || strings.ContainsAny(parsed.Address, "\r\n\"<>,;") {
		return "", false
	}
	return parsed.Address, true
}

func plainTextPart(title, body string, details mailFooter) string {
	body = strings.TrimSpace(strings.ReplaceAll(body, "\r\n", "\n"))
	if title = strings.TrimSpace(title); title != "" && !strings.HasPrefix(body, title) {
		body = title + "\n\n" + body
	}
	footer := "LinearBits · " + siteURL("/help")
	if email := details.supportEmail; email != "" {
		footer += " · " + email
	}
	return body + "\n\n--\n" + footer + "\n"
}

// listUnsubscriber is template data that names its stream's one-click
// unsubscribe URL. Only data whose URL accepts the RFC 8058 POST may
// implement it.
type listUnsubscriber interface{ ListUnsubscribeURL() string }

// SendTemplate renders the named template and sends it.
func (s *Service) SendTemplate(ctx context.Context, to, subject, templateName string, data any) error {
	if !s.Available() {
		slog.Warn("mail: send skipped — not configured", "subject", subject)
		return nil
	}
	rendered, err := s.renderer.RenderParts(templateName, data)
	if err != nil {
		return err
	}
	msg := Message{To: to, Subject: subject, HTML: rendered.HTML, Text: rendered.Text}
	if u, ok := data.(listUnsubscriber); ok {
		// A link that is not an absolute HTTPS URL still shows in the footer;
		// it just cannot ride the header, so the header is dropped, not the mail.
		if normalized, err := normalizeListUnsubscribeURL(u.ListUnsubscribeURL()); err == nil {
			msg.ListUnsubscribeURL = normalized
		} else {
			slog.Warn("mail: list-unsubscribe header omitted", "template", templateName, "error", err)
		}
	}
	return s.deliver(ctx, msg, capExemptTemplates[templateName])
}

// SendPasswordReset sends a password-reset email.
func (s *Service) SendPasswordReset(ctx context.Context, to string, data PasswordResetData) error {
	return s.SendTemplate(ctx, to, "Reset your password", TemplatePasswordReset, data)
}

// SendAccountActivation sends the activation link for a new account.
func (s *Service) SendAccountActivation(ctx context.Context, to string, data AccountActivationData) error {
	return s.SendTemplate(ctx, to, "Activate your LinearBits account", TemplateAccountActivation, data)
}

// SendCompInvitation invites an address with no account yet to claim free access.
func (s *Service) SendCompInvitation(ctx context.Context, to string, data CompInvitationData) error {
	subject := "You have " + data.Duration + " of " + data.PlanName + ", on us"
	return s.SendTemplate(ctx, to, subject, TemplateCompInvitation, data)
}

// SendCompGranted tells an existing account that free access is already active.
func (s *Service) SendCompGranted(ctx context.Context, to string, data CompGrantedData) error {
	subject := data.PlanName + " is on us for " + data.Duration
	return s.SendTemplate(ctx, to, subject, TemplateCompGranted, data)
}

// SendVerificationCode sends a one-time verification code email.
func (s *Service) SendVerificationCode(ctx context.Context, to string, data VerificationCodeData) error {
	subject := "Your verification code"
	if data.Purpose != "" {
		subject = data.Purpose
	}
	return s.SendTemplate(ctx, to, subject, TemplateVerificationCode, data)
}

// SendNotification sends a generic notification email.
func (s *Service) SendNotification(ctx context.Context, to string, data NotificationData) error {
	subject := data.Title
	if subject == "" {
		subject = "Notification"
	}
	return s.SendTemplate(ctx, to, subject, TemplateNotification, data)
}

// SendFeatureSpotlight sends a founder-style / editorial feature spotlight email.
func (s *Service) SendFeatureSpotlight(ctx context.Context, to string, data FeatureSpotlightData) error {
	subject := data.Title
	if subject == "" {
		subject = "Feature spotlight from LinearBits"
	}
	return s.SendTemplate(ctx, to, subject, TemplateFeatureSpotlight, data)
}

// SendProblemChallenge sends an interactive coding interview challenge email.
func (s *Service) SendProblemChallenge(ctx context.Context, to string, data ProblemChallengeData) error {
	subject := data.Title
	if subject == "" {
		subject = "Your LinearBits interview challenge"
	}
	return s.SendTemplate(ctx, to, subject, TemplateProblemChallenge, data)
}

// SendWeeklyDigest sends a rich weekly progress and momentum digest.
func (s *Service) SendWeeklyDigest(ctx context.Context, to string, data WeeklyDigestData) error {
	subject := data.Title
	if subject == "" {
		subject = "Your LinearBits week"
	}
	return s.SendTemplate(ctx, to, subject, TemplateWeeklyDigest, data)
}

// SendInterviewPlaybook sends a stage-by-stage technical interview prep guide.
func (s *Service) SendInterviewPlaybook(ctx context.Context, to string, data InterviewPlaybookData) error {
	subject := data.Title
	if subject == "" {
		subject = "Your LinearBits interview playbook"
	}
	return s.SendTemplate(ctx, to, subject, TemplateInterviewPlaybook, data)
}

// SendMilestoneCelebration sends a celebratory streak or mastery milestone email.
func (s *Service) SendMilestoneCelebration(ctx context.Context, to string, data MilestoneCelebrationData) error {
	subject := data.Title
	if subject == "" {
		subject = "Milestone unlocked on LinearBits"
	}
	return s.SendTemplate(ctx, to, subject, TemplateMilestoneCelebration, data)
}

// SendReengagementSpark sends a low-friction 5-minute comeback email.
func (s *Service) SendReengagementSpark(ctx context.Context, to string, data ReengagementSparkData) error {
	subject := data.Title
	if subject == "" {
		subject = "Pick a 5-minute comeback on LinearBits"
	}
	return s.SendTemplate(ctx, to, subject, TemplateReengagementSpark, data)
}

// SendProductLaunch sends a multi-feature product launch / release announcement.
func (s *Service) SendProductLaunch(ctx context.Context, to string, data ProductLaunchData) error {
	subject := data.Title
	if subject == "" {
		subject = "What's new in LinearBits"
	}
	return s.SendTemplate(ctx, to, subject, TemplateProductLaunch, data)
}

// SendMemoryRoomTour sends an illustrated Memory Room & Human Inference tour.
func (s *Service) SendMemoryRoomTour(ctx context.Context, to string, data MemoryRoomTourData) error {
	subject := data.Title
	if subject == "" {
		subject = "Step inside a LinearBits Memory Room"
	}
	return s.SendTemplate(ctx, to, subject, TemplateMemoryRoomTour, data)
}

// SendPatternSimilarity sends a Similar Problems kinship & Code-to-Pattern email.
func (s *Service) SendPatternSimilarity(ctx context.Context, to string, data PatternSimilarityData) error {
	subject := data.Title
	if subject == "" {
		subject = "One pattern, five interview problems unlocked"
	}
	return s.SendTemplate(ctx, to, subject, TemplatePatternSimilarity, data)
}

// SendCharacterGuide sends a Big O City cast and Memory Language introduction.
func (s *Service) SendCharacterGuide(ctx context.Context, to string, data CharacterGuideData) error {
	subject := data.Title
	if subject == "" {
		subject = "Meet your guides in Big O City"
	}
	return s.SendTemplate(ctx, to, subject, TemplateCharacterGuide, data)
}

// SendVisualAnimationWalk sends an illustrated frame-by-frame Visual Replay walkthrough.
func (s *Service) SendVisualAnimationWalk(ctx context.Context, to string, data VisualAnimationWalkData) error {
	subject := data.Title
	if subject == "" {
		subject = "Watch the algorithm move frame by frame"
	}
	return s.SendTemplate(ctx, to, subject, TemplateVisualAnimationWalk, data)
}
