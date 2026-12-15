package mail

import "context"

// deliverer sends a rendered HTML message to one recipient.
type deliverer interface {
	Available() bool
	Send(ctx context.Context, to, subject, htmlBody string) error
}

// NewDeliverer returns Resend HTTP delivery when ResendAPIKey is set,
// otherwise SMTP when Host is set, otherwise a no-op deliverer.
func NewDeliverer(cfg Config) deliverer {
	if cfg.ResendAPIKey != "" && cfg.From != "" {
		return NewResendSender(cfg.ResendAPIKey, cfg.From).WithBaseURL(cfg.ResendAPIBaseURL)
	}
	if cfg.Host != "" && cfg.From != "" {
		return NewSMTPSender(cfg)
	}
	return noopDeliverer{}
}

// Message is one outbound email in both of its forms.
type Message struct {
	To      string
	Subject string
	HTML    string
	// Text is the plain-text alternative; senders emit multipart/alternative.
	Text string
	// ListUnsubscribeURL, when set, adds the RFC 8058 one-click headers.
	ListUnsubscribeURL string
	// ReplyTo, when set, is a bare address (see replyToAddress) that a reply
	// from the recipient's mail client goes to instead of the sender.
	ReplyTo string
}

// messageDeliverer is a transport that can carry the text part and headers.
// Both real transports implement it; a bare deliverer still works, HTML only.
type messageDeliverer interface {
	SendMessage(ctx context.Context, msg Message) error
}

type noopDeliverer struct{}

func (noopDeliverer) Available() bool { return false }

func (noopDeliverer) Send(context.Context, string, string, string) error { return nil }
