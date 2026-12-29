package opsalert

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/egress"
)

// LogSink writes the alert to the log at error level, tagged so the Sentry
// slog handler forwards it. The last resort, and always present.
type LogSink struct{}

// Send implements Sink.
func (LogSink) Send(_ context.Context, event Event) error {
	slog.Error("opsalert: "+event.Title, "key", event.Key, "severity", string(event.Severity),
		"message", event.Message, "sentry", true)
	return nil
}

// WebhookSink posts a Slack-compatible payload: {"text": "..."}. Discord and
// Mattermost accept the same shape through their Slack-compatible endpoints.
type WebhookSink struct {
	url    string
	client *http.Client
}

// NewWebhookSink builds a sink for url. A nil client gets a 10s timeout and
// refuses redirects so secret webhook paths cannot be redirected elsewhere.
func NewWebhookSink(rawURL string, client *http.Client) *WebhookSink {
	if client == nil {
		client = egress.NewClient(egress.Options{Name: "opsalert_webhook", Timeout: 10 * time.Second, NoRedirect: true})
	}
	return &WebhookSink{url: strings.TrimSpace(rawURL), client: client}
}

// Send implements Sink.
func (s *WebhookSink) Send(ctx context.Context, event Event) error {
	parsed, err := url.Parse(s.url)
	if err != nil || parsed.Host == "" {
		return errors.New("opsalert: webhook URL must use https")
	}
	host := parsed.Hostname()
	isLoopback := host == "127.0.0.1" || host == "::1" || host == "localhost"
	if parsed.Scheme != "https" && !(parsed.Scheme == "http" && isLoopback) {
		return errors.New("opsalert: webhook URL must use https")
	}
	body, err := json.Marshal(map[string]string{"text": FormatText(event)})
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.url, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := s.client.Do(req)
	if err != nil {
		// Never echo the URL: it carries the webhook's secret path, and the
		// transport error quotes the full URL.
		var ue *url.Error
		if errors.As(err, &ue) && ue.Err != nil {
			err = ue.Err
		}
		return fmt.Errorf("opsalert: webhook post failed: %v", err) //nolint:errorlint // intentionally avoid wrapping err so secret webhook URL cannot escape
	}
	defer res.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(res.Body, 4<<10))
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return fmt.Errorf("opsalert: webhook answered %d", res.StatusCode)
	}
	return nil
}

// Mailer is the slice of shared/mail.Service the mail sink needs.
type Mailer interface {
	Available() bool
	SendPlain(ctx context.Context, to, subject, plainBody string) error
}

// MailSink sends a plain-text alert to one inbox.
type MailSink struct {
	mailer Mailer
	to     string
}

// NewMailSink builds a sink that mails `to`.
func NewMailSink(mailer Mailer, to string) *MailSink {
	return &MailSink{mailer: mailer, to: strings.TrimSpace(to)}
}

// Send implements Sink.
func (s *MailSink) Send(ctx context.Context, event Event) error {
	if s.mailer == nil || !s.mailer.Available() || s.to == "" {
		return fmt.Errorf("opsalert: mail sink unavailable")
	}
	subject := "[ops " + string(event.Severity) + "] " + event.Title
	return s.mailer.SendPlain(ctx, s.to, subject, FormatText(event))
}

// FormatText renders the one-paragraph alert every sink shares.
func FormatText(event Event) string {
	marker := "⚠️"
	switch event.Severity {
	case SeverityCritical:
		marker = "🔴"
	case SeverityRecovered:
		marker = "✅"
	}
	var b strings.Builder
	b.WriteString(marker)
	b.WriteString(" ")
	b.WriteString(event.Title)
	if strings.TrimSpace(event.Message) != "" {
		b.WriteString("\n")
		b.WriteString(event.Message)
	}
	b.WriteString("\n(key: ")
	b.WriteString(event.Key)
	b.WriteString(")")
	return b.String()
}
