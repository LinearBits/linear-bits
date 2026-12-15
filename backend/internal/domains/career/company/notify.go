package company

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/LinearBits/linear-bits/shared/mail"
)

// ContactMessage is a validated contact submission ready to be delivered.
type ContactMessage struct {
	ID      string
	Name    string
	Email   string
	Message string
	Topic   string
}

// Notifier delivers contact submissions. logNotifier always succeeds; email
// notifiers return an error when delivery fails.
type Notifier interface {
	Notify(ctx context.Context, msg ContactMessage) error
}

// NewNotifierFromEnv returns the active notifier. Structured logging is always
// on; email delivery is layered in when the shared mail service is available
// and CONTACT_TO_EMAIL / SMTP_FROM is set.
func NewNotifierFromEnv(mailSvc *mail.Service) Notifier {
	channels := []Notifier{logNotifier{}}
	if mailSvc != nil && mailSvc.Available() && mailSvc.ContactTo() != "" {
		channels = append(channels, &emailNotifier{mail: mailSvc, to: mailSvc.ContactTo()})
		slog.Info("company: contact email notifications enabled", "to", mailSvc.ContactTo())
	}
	if len(channels) == 1 {
		return channels[0]
	}
	return multiNotifier{channels: channels}
}

// deliveryChannel reports whether a notifier puts the message somewhere a
// person will read it. A notifier that does not implement it is assumed to.
type deliveryChannel interface{ delivers() bool }

// notifierDelivers is false only for a notifier that can do nothing but log.
func notifierDelivers(n Notifier) bool {
	d, ok := n.(deliveryChannel)
	return !ok || d.delivers()
}

type logNotifier struct{}

// delivers is false: the log line carries the message's length, not its text.
func (logNotifier) delivers() bool { return false }

func (logNotifier) Notify(_ context.Context, msg ContactMessage) error {
	// No name or address: the lead row and the alert carry those, and every
	// line here lands in the platform logs for good.
	slog.Info("company: contact received",
		"id", msg.ID,
		"topic", msg.Topic,
		"length", len(msg.Message),
	)
	return nil
}

type multiNotifier struct{ channels []Notifier }

func (m multiNotifier) delivers() bool {
	for _, c := range m.channels {
		if notifierDelivers(c) {
			return true
		}
	}
	return false
}

func (m multiNotifier) Notify(ctx context.Context, msg ContactMessage) error {
	var deliverErr error
	for _, c := range m.channels {
		if err := c.Notify(ctx, msg); err != nil {
			if _, isLog := c.(logNotifier); !isLog {
				deliverErr = err
			}
		}
	}
	return deliverErr
}

type emailNotifier struct {
	mail *mail.Service
	to   string
}

func (e *emailNotifier) Notify(ctx context.Context, msg ContactMessage) error {
	if e.mail == nil || e.to == "" {
		return nil
	}
	topic := sanitizeTopic(msg.Topic)
	subject := fmt.Sprintf("Contact form: %s", topic)
	body := fmt.Sprintf(
		"New contact submission\n\nID: %s\nName: %s\nEmail: %s\nTopic: %s\n\n%s",
		msg.ID, msg.Name, msg.Email, topic, msg.Message,
	)
	// Reply in the operator's mail client answers the visitor, not our sender.
	return e.mail.SendPlainReplyTo(ctx, e.to, subject, body, msg.Email)
}
