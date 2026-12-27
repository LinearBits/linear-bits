package mail

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/tls"
	"encoding/hex"
	"fmt"
	"log/slog"
	"mime"
	"mime/quotedprintable"
	"net"
	"net/mail"
	"net/smtp"
	"strconv"
	"strings"
	"time"
	"unicode"
)

const maxSMTPDeadline = 15 * time.Second

// SMTPSender delivers mail over SMTP (STARTTLS on 587, implicit TLS on 465).
type SMTPSender struct {
	cfg Config
}

// NewSMTPSender creates an SMTP-backed deliverer.
func NewSMTPSender(cfg Config) *SMTPSender {
	return &SMTPSender{cfg: cfg}
}

// Available reports whether SMTP host and from-address are set.
func (s *SMTPSender) Available() bool {
	return s != nil && s.cfg.Host != "" && s.cfg.From != ""
}

// Send delivers one HTML email via SMTP, with a text part derived from it.
func (s *SMTPSender) Send(ctx context.Context, to, subject, htmlBody string) error {
	return s.send(ctx, Message{To: to, Subject: subject, HTML: htmlBody, Text: TextFromHTML(htmlBody)})
}

// SendWithListUnsubscribe delivers HTML with the two RFC 8058 headers.
func (s *SMTPSender) SendWithListUnsubscribe(
	ctx context.Context,
	to, subject, htmlBody, listUnsubscribeURL string,
) error {
	return s.send(ctx, Message{To: to, Subject: subject, HTML: htmlBody, Text: TextFromHTML(htmlBody), ListUnsubscribeURL: listUnsubscribeURL})
}

// SendMessage delivers a message with its text part and headers.
func (s *SMTPSender) SendMessage(ctx context.Context, msg Message) error {
	return s.send(ctx, msg)
}

func isLoopbackSMTP(host string) bool {
	h := strings.TrimSpace(strings.ToLower(host))
	return h == "localhost" || h == "127.0.0.1" || h == "::1"
}

func (s *SMTPSender) send(ctx context.Context, m Message) error {
	to, subject, htmlBody, textBody, listUnsubscribeURL := m.To, m.Subject, m.HTML, m.Text, m.ListUnsubscribeURL
	if strings.ContainsAny(to, "\r\n") || strings.ContainsAny(subject, "\r\n") || strings.ContainsAny(s.cfg.From, "\r\n") ||
		strings.ContainsAny(m.ReplyTo, "\r\n") {
		return fmt.Errorf("mail: invalid CR/LF in sender, recipient, reply-to, or subject")
	}
	if !s.Available() {
		slog.Warn("mail: smtp skipped — not configured", "subject", subject)
		return nil
	}
	fromAddr, err := mail.ParseAddress(s.cfg.From)
	if err != nil {
		return fmt.Errorf("mail: invalid sender: %w", err)
	}
	toAddr, err := mail.ParseAddress(to)
	if err != nil {
		return fmt.Errorf("mail: invalid recipient: %w", err)
	}
	msg, err := buildSMTPMessage(s.cfg.From, to, subject, htmlBody, textBody, listUnsubscribeURL, m.ReplyTo)
	if err != nil {
		return err
	}

	addr := net.JoinHostPort(s.cfg.Host, strconv.Itoa(s.cfg.Port))
	deadline := time.Now().Add(maxSMTPDeadline)
	if ctxDeadline, ok := ctx.Deadline(); ok && ctxDeadline.Before(deadline) {
		deadline = ctxDeadline
	}
	dialCtx, cancel := context.WithDeadline(ctx, deadline)
	defer cancel()

	dialer := &net.Dialer{Deadline: deadline}
	var conn net.Conn
	if s.cfg.Port == 465 {
		tlsDialer := &tls.Dialer{
			NetDialer: dialer,
			Config: &tls.Config{
				ServerName: s.cfg.Host,
				MinVersion: tls.VersionTLS12,
			},
		}
		conn, err = tlsDialer.DialContext(dialCtx, "tcp", addr)
	} else {
		conn, err = dialer.DialContext(dialCtx, "tcp", addr)
	}
	if err != nil {
		return fmt.Errorf("mail: smtp dial: %w", err)
	}
	if err := conn.SetDeadline(deadline); err != nil {
		conn.Close()
		return fmt.Errorf("mail: set deadline: %w", err)
	}
	stopCancel := context.AfterFunc(dialCtx, func() {
		_ = conn.SetDeadline(time.Now())
	})
	defer stopCancel()
	client, err := smtp.NewClient(conn, s.cfg.Host)
	if err != nil {
		conn.Close()
		return fmt.Errorf("mail: smtp client: %w", err)
	}
	defer client.Close()

	if s.cfg.Port != 465 {
		if ok, _ := client.Extension("STARTTLS"); ok {
			if err := client.StartTLS(&tls.Config{
				ServerName: s.cfg.Host,
				MinVersion: tls.VersionTLS12,
			}); err != nil {
				return fmt.Errorf("mail: starttls: %w", err)
			}
		} else if !isLoopbackSMTP(s.cfg.Host) {
			return fmt.Errorf("mail: smtp server does not support STARTTLS")
		}
	}
	if s.cfg.User != "" {
		if err := client.Auth(smtp.PlainAuth("", s.cfg.User, s.cfg.Pass, s.cfg.Host)); err != nil {
			return fmt.Errorf("mail: smtp auth: %w", err)
		}
	}
	if err := client.Mail(fromAddr.Address); err != nil {
		return fmt.Errorf("mail: MAIL FROM: %w", err)
	}
	if err := client.Rcpt(toAddr.Address); err != nil {
		return fmt.Errorf("mail: RCPT TO: %w", err)
	}
	w, err := client.Data()
	if err != nil {
		return fmt.Errorf("mail: DATA: %w", err)
	}
	if _, err := w.Write([]byte(msg)); err != nil {
		return fmt.Errorf("mail: write: %w", err)
	}
	if err := w.Close(); err != nil {
		return fmt.Errorf("mail: close data: %w", err)
	}

	slog.Info("mail: sent", "provider", "smtp", "subject", subject)
	return nil
}

// headerAddress encodes a display name that is not plain ASCII; raw UTF-8 in
// an address header is refused or garbled by servers without SMTPUTF8.
func headerAddress(value string) string {
	if strings.IndexFunc(value, func(r rune) bool { return r > unicode.MaxASCII }) < 0 {
		return value
	}
	address, err := mail.ParseAddress(value)
	if err != nil {
		return value
	}
	return address.String()
}

// buildSMTPMessage writes an RFC 5322 message. The subject is RFC 2047
// encoded (subjects carry em dashes and accented names), both bodies are
// quoted-printable (the HTML has style lines far past SMTP's 998-octet limit,
// which relays fold or reject), and Date and Message-ID are set because their
// absence is a spam signal and net/smtp adds neither.
func buildSMTPMessage(from, to, subject, htmlBody, textBody, listUnsubscribeURL, replyTo string) (string, error) {
	listUnsubscribeURL, err := normalizeListUnsubscribeURL(listUnsubscribeURL)
	if err != nil {
		return "", err
	}
	headers := []string{
		"From: " + headerAddress(from),
		"To: " + headerAddress(to),
		"Subject: " + mime.QEncoding.Encode("utf-8", subject),
		"Date: " + time.Now().UTC().Format(time.RFC1123Z),
		"Message-ID: " + newMessageID(from),
	}
	if strings.TrimSpace(replyTo) != "" {
		address, ok := replyToAddress(replyTo)
		if !ok {
			return "", fmt.Errorf("mail: invalid reply-to address")
		}
		headers = append(headers, "Reply-To: "+address)
	}
	if listUnsubscribeURL != "" {
		headers = append(headers,
			"List-Unsubscribe: <"+listUnsubscribeURL+">",
			"List-Unsubscribe-Post: "+listUnsubscribePostValue,
		)
	}
	headers = append(headers, "MIME-Version: 1.0")

	var body strings.Builder
	if strings.TrimSpace(textBody) == "" {
		headers = append(headers,
			"Content-Type: text/html; charset=UTF-8",
			"Content-Transfer-Encoding: quoted-printable",
		)
		body.WriteString(quotedPrintable(htmlBody))
	} else {
		boundary := "lb-alt-" + randomToken(12)
		headers = append(headers, `Content-Type: multipart/alternative; boundary="`+boundary+`"`)
		for _, part := range []struct{ ctype, content string }{
			{"text/plain", textBody},
			{"text/html", htmlBody},
		} {
			body.WriteString("--" + boundary + "\r\n")
			body.WriteString("Content-Type: " + part.ctype + "; charset=UTF-8\r\n")
			body.WriteString("Content-Transfer-Encoding: quoted-printable\r\n\r\n")
			body.WriteString(quotedPrintable(part.content))
			body.WriteString("\r\n")
		}
		body.WriteString("--" + boundary + "--\r\n")
	}
	return strings.Join(headers, "\r\n") + "\r\n\r\n" + body.String(), nil
}

func quotedPrintable(s string) string {
	var buf bytes.Buffer
	w := quotedprintable.NewWriter(&buf)
	_, _ = w.Write([]byte(strings.ReplaceAll(s, "\r\n", "\n")))
	_ = w.Close()
	return buf.String()
}

func newMessageID(from string) string {
	domain := "linearbits.com"
	if addr, err := mail.ParseAddress(from); err == nil {
		if i := strings.LastIndexByte(addr.Address, '@'); i >= 0 && i+1 < len(addr.Address) {
			domain = addr.Address[i+1:]
		}
	}
	return "<" + strconv.FormatInt(time.Now().UnixNano(), 36) + "." + randomToken(10) + "@" + domain + ">"
}

func randomToken(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
