package mail

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	netmail "net/mail"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/pgtext"
)

// Attachment is a file attached to an outbound message. Only the Resend
// transport supports attachments; the SMTP fallback ignores them.
type Attachment struct {
	Filename    string
	ContentType string
	Content     []byte
}

// SendParams describes one outbound message with an explicit From address.
type SendParams struct {
	From    string
	To      string
	Subject string
	HTML    string
	Text    string
	ReplyTo string
	// ListUnsubscribeURL enables RFC 8058 one-click unsubscribe. Transports
	// synthesize the two fixed headers; callers cannot inject arbitrary headers.
	ListUnsubscribeURL string
	// IdempotencyKey lets retrying durable workers ask the provider to collapse
	// a crash-after-send retry into the original delivery.
	IdempotencyKey string
	Attachments    []Attachment
	// InReplyTo and References are RFC 5322 message-ids (with or without the
	// angle brackets) that thread a reply in the recipient's mail client.
	// Malformed ids are dropped; transports without header support ignore them.
	InReplyTo  string
	References []string
	// Hero, Label and Signature dress a Text-only message when it is wrapped
	// in the branded shell (see PlainTextOptions). Ignored when HTML is given.
	Hero      string
	Label     string
	Signature string
	// CapExempt skips MAIL_DAILY_SEND_MAX for operator mail with a fixed,
	// configured recipient list (the platform report, the feedback digest).
	CapExempt bool
}

// SendResult is returned after a successful provider send.
type SendResult struct {
	ProviderID string
}

// explicitFromDeliverer preserves a caller-selected sender, Reply-To, text
// body, idempotency key, and attachments. Resend implements this contract;
// basic SMTP delivery intentionally does not claim support for it.
type explicitFromDeliverer interface {
	SendFrom(context.Context, string, string, string, string, string, string, string, string, []Attachment) (string, error)
}

// threadedFromDeliverer is an explicit-From transport that can also carry
// the In-Reply-To/References threading headers.
type threadedFromDeliverer interface {
	SendFromThreaded(ctx context.Context, from, to, subject, htmlBody, textBody, replyTo, idempotencyKey, listUnsubscribeURL string, attachments []Attachment, threading map[string]string) (string, error)
}

type listUnsubscribeDeliverer interface {
	SendWithListUnsubscribe(context.Context, string, string, string, string) error
}

// SupportsExplicitFrom reports whether SendFrom can preserve a caller-selected
// From/Reply-To instead of silently replacing it with the configured default.
func (s *Service) SupportsExplicitFrom() bool {
	if s == nil || s.sender == nil {
		return false
	}
	_, ok := s.sender.(explicitFromDeliverer)
	return ok
}

// SendFrom sends HTML (and optional text) from an explicit From address.
// Explicit From/Reply-To and attachments require an alias-capable transport.
// Plain sends without those fields may fall back to the configured SMTP From.
func (s *Service) SendFrom(ctx context.Context, params SendParams) (*SendResult, error) {
	if s == nil || !s.Available() {
		return nil, fmt.Errorf("mail: not configured")
	}
	if IsLegacyApplyAddress(params.From) || IsLegacyApplyAddress(params.ReplyTo) {
		return nil, fmt.Errorf("mail: candidate correspondence must use the careers domain")
	}
	from := strings.TrimSpace(params.From)
	if from == "" {
		from = s.cfg.From
	}
	to := strings.TrimSpace(params.To)
	subject := subjectLine(params.Subject)
	if to == "" || subject == "" {
		return nil, fmt.Errorf("mail: to and subject required")
	}
	if strings.ContainsAny(to, "\r\n") || strings.ContainsAny(subject, "\r\n") || strings.ContainsAny(from, "\r\n") || strings.ContainsAny(params.ReplyTo, "\r\n") {
		return nil, fmt.Errorf("mail: invalid CR/LF in headers")
	}
	listUnsubscribeURL, err := normalizeListUnsubscribeURL(params.ListUnsubscribeURL)
	if err != nil {
		return nil, err
	}

	htmlBody, textBody := params.HTML, params.Text
	if htmlBody == "" && textBody != "" {
		htmlBody = wrapPlainText(subject, textBody, PlainTextOptions{Hero: params.Hero, Label: params.Label, Signature: params.Signature}, s.renderer.footer)
		textBody = plainTextPart(subject, textBody, s.renderer.footer)
	}
	if textBody == "" && htmlBody != "" {
		textBody = TextFromHTML(htmlBody)
	}

	// The bulk workers (review digests, progress summaries) send through here,
	// and none of what does is auth mail.
	if !params.CapExempt {
		if err := s.admit(ctx); err != nil {
			slog.Error("mail: send refused by the daily cap", "subject", subject, "cap", s.dailyMax, "sentry", true)
			return nil, err
		}
	}

	ctx, cancel := withSendTimeout(ctx)
	defer cancel()

	if threading := threadingHeaders(params.InReplyTo, params.References); len(threading) > 0 {
		if threaded, ok := s.sender.(threadedFromDeliverer); ok {
			id, err := threaded.SendFromThreaded(ctx, from, to, subject, htmlBody, textBody, params.ReplyTo, params.IdempotencyKey, listUnsubscribeURL, params.Attachments, threading)
			if err != nil {
				return nil, err
			}
			return &SendResult{ProviderID: id}, nil
		}
	}
	if explicit, ok := s.sender.(explicitFromDeliverer); ok {
		id, err := explicit.SendFrom(ctx, from, to, subject, htmlBody, textBody, params.ReplyTo, params.IdempotencyKey, listUnsubscribeURL, params.Attachments)
		if err != nil {
			return nil, err
		}
		return &SendResult{ProviderID: id}, nil
	}
	if strings.TrimSpace(params.From) != "" || strings.TrimSpace(params.ReplyTo) != "" || len(params.Attachments) > 0 {
		return nil, fmt.Errorf("mail: explicit sender requires an alias-capable transport")
	}
	if rich, ok := s.sender.(messageDeliverer); ok {
		if err := rich.SendMessage(ctx, Message{To: to, Subject: subject, HTML: htmlBody, Text: textBody, ListUnsubscribeURL: listUnsubscribeURL}); err != nil {
			return nil, err
		}
		return &SendResult{}, nil
	}
	if listUnsubscribeURL != "" {
		headerSender, ok := s.sender.(listUnsubscribeDeliverer)
		if !ok {
			return nil, fmt.Errorf("mail: transport does not support list unsubscribe headers")
		}
		if err := headerSender.SendWithListUnsubscribe(
			ctx, to, subject, htmlBody, listUnsubscribeURL,
		); err != nil {
			return nil, err
		}
		return &SendResult{}, nil
	}
	if err := s.sender.Send(ctx, to, subject, htmlBody); err != nil {
		return nil, err
	}
	return &SendResult{}, nil
}

const listUnsubscribePostValue = "List-Unsubscribe=One-Click"

func normalizeListUnsubscribeURL(value string) (string, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return "", nil
	}
	if len(value) > 2048 || strings.ContainsAny(value, "\r\n") {
		return "", fmt.Errorf("mail: list unsubscribe URL must be a single line of at most 2048 bytes")
	}
	parsed, err := url.ParseRequestURI(value)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" ||
		parsed.User != nil || parsed.Fragment != "" {
		return "", fmt.Errorf("mail: list unsubscribe URL must be an absolute HTTPS URL")
	}
	return value, nil
}

func listUnsubscribeHeaders(value string) (map[string]string, error) {
	value, err := normalizeListUnsubscribeURL(value)
	if err != nil || value == "" {
		return nil, err
	}
	return map[string]string{
		"List-Unsubscribe":      "<" + value + ">",
		"List-Unsubscribe-Post": listUnsubscribePostValue,
	}, nil
}

const maxReferenceIDs = 10

// normalizeMessageID returns "<id>" for a usable message-id, or "". Ids come
// from employers' mail, so only printable ASCII without RFC 5322 specials
// passes: anything else would be dropped rather than risk a rejected send.
func normalizeMessageID(raw string) string {
	id := strings.TrimSuffix(strings.TrimPrefix(strings.TrimSpace(raw), "<"), ">")
	if id == "" || len(id) > 250 || !strings.Contains(id, "@") {
		return ""
	}
	for _, r := range id {
		if r < 0x21 || r > 0x7e || strings.ContainsRune(`<>()[]\,;:"`, r) {
			return ""
		}
	}
	return "<" + id + ">"
}

// threadingHeaders builds In-Reply-To/References from caller-supplied ids,
// keeping the newest maxReferenceIDs and always ending with the parent.
func threadingHeaders(inReplyTo string, references []string) map[string]string {
	parent := normalizeMessageID(inReplyTo)
	seen := map[string]bool{}
	refs := make([]string, 0, len(references)+1)
	for _, r := range append(append([]string{}, references...), inReplyTo) {
		if id := normalizeMessageID(r); id != "" && !seen[id] {
			seen[id] = true
			refs = append(refs, id)
		}
	}
	if parent == "" && len(refs) == 0 {
		return nil
	}
	if len(refs) > maxReferenceIDs {
		refs = append(refs[:1], refs[len(refs)-maxReferenceIDs+1:]...)
	}
	out := map[string]string{"References": strings.Join(refs, " ")}
	if parent != "" {
		out["In-Reply-To"] = parent
	}
	return out
}

// ApplyMailDomain returns the preferred careers domain; the method name is kept for API compatibility.
func (s *Service) ApplyMailDomain() string {
	if s == nil {
		return DefaultCareersMailDomain
	}
	if s.cfg.applyMailDisabled {
		return ""
	}
	return CareersDomain(firstNonEmpty(s.cfg.CareersMailDomain, s.cfg.ApplyMailDomain))
}

// WebhookSecret returns the Resend/Svix webhook signing secret.
func (s *Service) WebhookSecret() string {
	if s == nil {
		return ""
	}
	return s.cfg.ResendWebhookSecret
}

// UsesLocalResend reports whether Resend traffic goes to a loopback stand-in
// (RESEND_API_BASE_URL on localhost), where real mail DNS plays no part.
func (s *Service) UsesLocalResend() bool {
	if s == nil {
		return false
	}
	u, err := url.Parse(resendAPIBase(s.cfg.ResendAPIBaseURL))
	if err != nil {
		return false
	}
	return isLoopbackHost(u.Hostname())
}

// ResendAPIKey exposes the API key for Receiving API fetches (same account).
func (s *Service) ResendAPIKey() string {
	if s == nil {
		return ""
	}
	return s.cfg.ResendAPIKey
}

// ReceivedEmail is the content fetched from Resend Receiving after a webhook.
type ReceivedEmail struct {
	ID        string
	From      string
	To        []string
	Subject   string
	HTML      string
	Text      string
	MessageID string
	RawJSON   json.RawMessage
}

// VerifyResendWebhook validates the Svix signature headers Resend uses.
// Returns nil when the secret is empty (dev/disabled) so local tests can skip
// signature checks. This is a mechanism, not a policy: production callers MUST
// reject requests when the secret is unset before calling this (see
// mailinbound.handleWebhook), otherwise unsigned payloads are accepted.
func VerifyResendWebhook(secret string, headers http.Header, body []byte) error {
	secret = strings.TrimSpace(secret)
	if secret == "" {
		return nil
	}
	msgID := headers.Get("svix-id")
	timestamp := headers.Get("svix-timestamp")
	signatures := headers.Get("svix-signature")
	if msgID == "" || timestamp == "" || signatures == "" {
		return fmt.Errorf("mail: missing svix signature headers")
	}
	ts, err := strconv.ParseInt(timestamp, 10, 64)
	if err != nil {
		return fmt.Errorf("mail: invalid svix timestamp")
	}
	if d := time.Since(time.Unix(ts, 0)); d > 5*time.Minute || d < -5*time.Minute {
		return fmt.Errorf("mail: svix timestamp skew")
	}
	key := strings.TrimPrefix(secret, "whsec_")
	rawKey, err := base64.StdEncoding.DecodeString(key)
	if err != nil {
		// Some dashboards show the secret already as raw string; try as-is.
		rawKey = []byte(secret)
	}
	toSign := msgID + "." + timestamp + "." + string(body)
	mac := hmac.New(sha256.New, rawKey)
	mac.Write([]byte(toSign))
	expected := base64.StdEncoding.EncodeToString(mac.Sum(nil))
	for _, part := range strings.Split(signatures, " ") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		sig := strings.TrimPrefix(part, "v1,")
		if hmac.Equal([]byte(sig), []byte(expected)) {
			return nil
		}
	}
	return fmt.Errorf("mail: svix signature mismatch")
}

// FetchReceivedEmail loads full inbound content from Resend Receiving API.
func (s *Service) FetchReceivedEmail(ctx context.Context, emailID string) (*ReceivedEmail, error) {
	if s == nil || s.cfg.ResendAPIKey == "" {
		return nil, fmt.Errorf("mail: resend not configured")
	}
	emailID = strings.TrimSpace(emailID)
	if emailID == "" {
		return nil, fmt.Errorf("mail: email id required")
	}
	if emailID == "." || emailID == ".." || strings.ContainsAny(emailID, "/\\?#\r\n") {
		return nil, fmt.Errorf("mail: invalid email id")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, resendAPIBase(s.cfg.ResendAPIBaseURL)+"/emails/receiving/"+url.PathEscape(emailID), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+s.cfg.ResendAPIKey)
	resp, err := sharedResendHTTPClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxReceivedEmailBytes+1))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("mail: receiving fetch status %d: %s", resp.StatusCode, strings.TrimSpace(truncateBytes(string(raw), 512)))
	}
	if len(raw) > maxReceivedEmailBytes {
		// Too large to parse whole; a retry would fail the same way forever.
		return nil, ErrReceivedEmailTooLarge
	}
	var parsed struct {
		ID        string   `json:"id"`
		From      string   `json:"from"`
		To        []string `json:"to"`
		Subject   string   `json:"subject"`
		HTML      string   `json:"html"`
		Text      string   `json:"text"`
		MessageID string   `json:"message_id"`
	}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return nil, err
	}
	// Anyone can mail the inbox, and Postgres refuses a NUL in text and a
	// \u0000 or half-surrogate escape in jsonb: one such message failed its
	// insert on every webhook retry and never reached the thread.
	to := make([]string, len(parsed.To))
	for i, address := range parsed.To {
		to[i] = pgtext.Text(address)
	}
	rawJSON, err := pgtext.JSONB(compactReceivedJSON(raw))
	if err != nil {
		rawJSON = json.RawMessage(`{}`)
	}
	return &ReceivedEmail{
		ID:        pgtext.Text(firstNonEmpty(parsed.ID, emailID)),
		From:      pgtext.Text(parsed.From),
		To:        to,
		Subject:   pgtext.Text(parsed.Subject),
		HTML:      truncateBytes(pgtext.Text(parsed.HTML), maxStoredHTMLBytes),
		Text:      truncateBytes(pgtext.Text(parsed.Text), maxStoredTextBytes),
		MessageID: pgtext.Text(parsed.MessageID),
		RawJSON:   rawJSON,
	}, nil
}

// ErrReceivedEmailTooLarge means the Receiving API body was over the limit;
// a retry would fail the same way, so callers store what the webhook carried.
var ErrReceivedEmailTooLarge = errors.New("mail: received email too large to fetch")

const (
	// maxReceivedEmailBytes bounds one Receiving API response (bodies only;
	// attachments are fetched separately).
	maxReceivedEmailBytes = 16 << 20
	maxStoredHTMLBytes    = 1 << 20
	maxStoredTextBytes    = 256 << 10
	maxStoredRawBytes     = 256 << 10
)

// compactReceivedJSON keeps the provider payload for its headers and ids,
// without the bodies already stored on their own, once it grows large.
func compactReceivedJSON(raw []byte) json.RawMessage {
	if len(raw) <= maxStoredRawBytes {
		return json.RawMessage(raw)
	}
	var fields map[string]json.RawMessage
	if json.Unmarshal(raw, &fields) != nil {
		return json.RawMessage(`{}`)
	}
	for _, key := range []string{"html", "text", "raw", "attachments"} {
		delete(fields, key)
	}
	out, err := json.Marshal(fields)
	if err != nil || len(out) > maxStoredRawBytes {
		return json.RawMessage(`{}`)
	}
	return out
}

// truncateBytes cuts s to at most n bytes on a rune boundary.
func truncateBytes(s string, n int) string {
	if len(s) <= n {
		return s
	}
	cut := n
	for cut > 0 && !utf8.RuneStart(s[cut]) {
		cut--
	}
	return s[:cut]
}

// encodeAttachments renders attachments into Resend's payload shape
// ({filename, content(base64), content_type}). Empty attachments are dropped.
func encodeAttachments(attachments []Attachment) []map[string]any {
	if len(attachments) == 0 {
		return nil
	}
	out := make([]map[string]any, 0, len(attachments))
	for _, a := range attachments {
		if len(a.Content) == 0 {
			continue
		}
		name := strings.Map(func(r rune) rune {
			if r == '\r' || r == '\n' || r == '/' || r == '\\' {
				return '_'
			}
			return r
		}, strings.TrimSpace(a.Filename))
		if name == "" {
			name = "attachment"
		}
		item := map[string]any{
			"filename": name,
			"content":  base64.StdEncoding.EncodeToString(a.Content),
		}
		if ct := strings.TrimSpace(a.ContentType); ct != "" {
			item["content_type"] = ct
		}
		out = append(out, item)
	}
	return out
}

// SendFrom on ResendSender posts with an explicit from/reply_to and returns the id.
func (s *ResendSender) SendFrom(ctx context.Context, from, to, subject, htmlBody, textBody, replyTo, idempotencyKey, listUnsubscribeURL string, attachments []Attachment) (string, error) {
	return s.SendFromThreaded(ctx, from, to, subject, htmlBody, textBody, replyTo, idempotencyKey, listUnsubscribeURL, attachments, nil)
}

// SendFromThreaded is SendFrom plus reply-threading headers.
func (s *ResendSender) SendFromThreaded(ctx context.Context, from, to, subject, htmlBody, textBody, replyTo, idempotencyKey, listUnsubscribeURL string, attachments []Attachment, threading map[string]string) (string, error) {
	if !s.Available() {
		return "", fmt.Errorf("mail: resend not configured")
	}
	payload := map[string]any{
		"from":    from,
		"to":      []string{to},
		"subject": subject,
		"html":    htmlBody,
	}
	if textBody != "" {
		payload["text"] = textBody
	}
	if replyTo != "" {
		payload["reply_to"] = replyTo
	}
	if enc := encodeAttachments(attachments); len(enc) > 0 {
		payload["attachments"] = enc
	}
	headers := map[string]string{}
	for k, v := range threading {
		headers[k] = v
	}
	if listUnsubscribeURL != "" {
		unsubscribe, err := listUnsubscribeHeaders(listUnsubscribeURL)
		if err != nil {
			return "", err
		}
		for k, v := range unsubscribe {
			headers[k] = v
		}
	}
	if len(headers) > 0 {
		payload["headers"] = headers
	}
	buf, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	sendCtx, cancel := context.WithTimeout(ctx, resendSendTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(sendCtx, http.MethodPost, s.endpoint("/emails"), bytes.NewReader(buf))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+s.apiKey)
	req.Header.Set("Content-Type", "application/json")
	if key := strings.TrimSpace(idempotencyKey); key != "" {
		req.Header.Set("Idempotency-Key", key)
	}
	resp, err := s.client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("mail: resend status %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}
	var out struct {
		ID string `json:"id"`
	}
	_ = json.Unmarshal(body, &out)
	return out.ID, nil
}

// InboundMailDomains keeps earlier addresses receiving replies after the sender transition.
func (s *Service) InboundMailDomains() []string {
	preferred := s.ApplyMailDomain()
	if preferred == "" {
		return nil
	}
	domains := []string{preferred}
	legacy := ""
	if preferred == DefaultCareersMailDomain {
		legacy = "apply.linearbits.com"
	}
	if s != nil && s.cfg.CareersMailDomain == "" && strings.EqualFold(s.cfg.ApplyMailDomain, preferred) {
		if suffix, ok := strings.CutPrefix(preferred, "careers."); ok {
			legacy = "apply." + suffix
		}
	}
	if s != nil && strings.TrimSpace(s.cfg.ApplyMailDomain) != "" && !strings.EqualFold(strings.TrimSpace(s.cfg.ApplyMailDomain), preferred) {
		legacy = strings.ToLower(strings.TrimSpace(s.cfg.ApplyMailDomain))
	}
	if legacy != "" && legacy != preferred {
		domains = append(domains, legacy)
	}
	return domains
}

func IsLegacyApplyAddress(value string) bool {
	address, err := netmail.ParseAddress(strings.TrimSpace(value))
	if err != nil {
		return false
	}
	_, domain, ok := strings.Cut(strings.ToLower(address.Address), "@")
	return ok && strings.HasPrefix(domain, "apply.")
}
