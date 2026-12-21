package mail

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const resendSendTimeout = 15 * time.Second

// ResendSender delivers mail via the Resend HTTP API.
type ResendSender struct {
	apiKey string
	from   string
	base   string
	client *http.Client
}

const defaultResendAPIBase = "https://api.resend.com"

// resendAPIBase returns the configured origin without a trailing slash, or
// the public API when the value is empty or unusable. Plain http is allowed
// only for a loopback host (a local stand-in), so the API key never crosses
// the network unencrypted.
func resendAPIBase(raw string) string {
	raw = strings.TrimRight(strings.TrimSpace(raw), "/")
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return defaultResendAPIBase
	}
	switch u.Scheme {
	case "https":
		return raw
	case "http":
		if isLoopbackHost(u.Hostname()) {
			return raw
		}
	}
	return defaultResendAPIBase
}

func isLoopbackHost(host string) bool {
	switch strings.ToLower(host) {
	case "127.0.0.1", "localhost", "::1":
		return true
	}
	return false
}

// sharedResendHTTPClient pools outbound Resend HTTP connections instead of
// allocating a fresh client per sender or inbound fetch.
var sharedResendHTTPClient = func() *http.Client {
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.MaxIdleConnsPerHost = 16
	return &http.Client{
		Timeout:   resendSendTimeout,
		Transport: tr,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}()

// NewResendSender creates a sender backed by Resend. apiKey is the re_* API key;
// from must be a verified sender (e.g. onboarding@resend.dev for sandbox).
func NewResendSender(apiKey, from string) *ResendSender {
	return &ResendSender{
		apiKey: strings.TrimSpace(apiKey),
		from:   strings.TrimSpace(from),
		base:   defaultResendAPIBase,
		client: sharedResendHTTPClient,
	}
}

// WithBaseURL points the sender at another Resend-compatible origin.
func (s *ResendSender) WithBaseURL(base string) *ResendSender {
	s.base = resendAPIBase(base)
	return s
}

func (s *ResendSender) endpoint(path string) string {
	if s.base == "" {
		return defaultResendAPIBase + path
	}
	return s.base + path
}

// Available reports whether Resend credentials are present.
func (s *ResendSender) Available() bool {
	return s != nil && s.apiKey != "" && s.from != ""
}

// Send delivers one HTML email via Resend.
func (s *ResendSender) Send(ctx context.Context, to, subject, htmlBody string) error {
	if strings.ContainsAny(to, "\r\n") || strings.ContainsAny(subject, "\r\n") {
		return fmt.Errorf("mail: invalid CR/LF in recipient or subject")
	}
	if !s.Available() {
		slog.Warn("mail: resend skipped — not configured", "subject", subject)
		return nil
	}

	payload := map[string]any{
		"from":    s.from,
		"to":      []string{to},
		"subject": subject,
		"html":    htmlBody,
	}
	buf, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("mail: marshal resend payload: %w", err)
	}

	sendCtx, cancel := context.WithTimeout(ctx, resendSendTimeout)
	defer cancel()

	req, err := http.NewRequestWithContext(sendCtx, http.MethodPost, s.endpoint("/emails"), bytes.NewReader(buf))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+s.apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := s.client.Do(req)
	if err != nil {
		return fmt.Errorf("mail: resend request: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
	if resp.StatusCode >= 300 {
		return fmt.Errorf("mail: resend status %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	slog.Info("mail: sent", "provider", "resend", "subject", subject)
	return nil
}

// SendMessage delivers HTML with its text part and, when present, the
// one-click unsubscribe headers.
func (s *ResendSender) SendMessage(ctx context.Context, msg Message) error {
	if strings.ContainsAny(msg.To, "\r\n") || strings.ContainsAny(msg.Subject, "\r\n") {
		return fmt.Errorf("mail: invalid CR/LF in recipient or subject")
	}
	if !s.Available() {
		slog.Warn("mail: resend skipped — not configured", "subject", msg.Subject)
		return nil
	}
	if _, err := s.SendFrom(ctx, s.from, msg.To, msg.Subject, msg.HTML, msg.Text, msg.ReplyTo, "", msg.ListUnsubscribeURL, nil); err != nil {
		return err
	}
	slog.Info("mail: sent", "provider", "resend", "subject", msg.Subject)
	return nil
}
