package feedback

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/LinearBits/linear-bits/shared/mail"
)

// Notifier delivers a new submission to the operators. logNotifier always
// succeeds; email notifiers return an error when delivery fails.
type Notifier interface {
	Notify(ctx context.Context, item Item) error
}

// NewNotifierFromEnv layers email delivery on top of structured logging when the
// shared mail service is configured with a contact address.
func NewNotifierFromEnv(mailSvc *mail.Service) Notifier {
	if mailSvc != nil && mailSvc.Available() && mailSvc.ContactTo() != "" {
		slog.Info("feedback: email notifications enabled", "to", mailSvc.ContactTo())
		return multiNotifier{channels: []Notifier{
			logNotifier{},
			&emailNotifier{mail: mailSvc, to: mailSvc.ContactTo()},
		}}
	}
	return logNotifier{}
}

type logNotifier struct{}

func (logNotifier) Notify(ctx context.Context, item Item) error {
	slog.InfoContext(ctx, "feedback: received",
		"reference", item.Reference,
		"kind", item.Kind,
		"severity", item.Severity,
		"app", item.App,
		"route", item.Route,
		"path", item.Path,
		"signedIn", item.ProfileID != nil,
		"length", len(item.Message),
	)
	return nil
}

type multiNotifier struct{ channels []Notifier }

// Notify fans out to every channel and reports only real delivery failures —
// the log channel cannot fail, so its result never masks an email outage.
func (m multiNotifier) Notify(ctx context.Context, item Item) error {
	var deliverErr error
	for _, c := range m.channels {
		if err := c.Notify(ctx, item); err != nil {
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

func (e *emailNotifier) Notify(ctx context.Context, item Item) error {
	if e.mail == nil || e.to == "" {
		return nil
	}
	subject := fmt.Sprintf("[%s] %s · %s", strings.ToUpper(item.App), kindLabel(item.Kind), item.Subject)
	if item.Kind == "refund" {
		// Money is waiting on this one: a refund answered late becomes a
		// chargeback with a fee, so the subject says so before the app name.
		subject = "[REFUND REQUEST] " + subject
	}

	var b strings.Builder
	fmt.Fprintf(&b, "%s (%s)\n\n", kindLabel(item.Kind), item.Reference)
	fmt.Fprintf(&b, "%s\n\n", item.Message)
	b.WriteString("— Page context —\n")
	fmt.Fprintf(&b, "App:    %s\n", item.App)
	if item.Route != "" {
		fmt.Fprintf(&b, "Route:  %s\n", item.Route)
	}
	if item.Path != "" {
		fmt.Fprintf(&b, "Path:   %s\n", item.Path)
	}
	if item.PageTitle != "" {
		fmt.Fprintf(&b, "Title:  %s\n", item.PageTitle)
	}
	if item.Severity != "" {
		fmt.Fprintf(&b, "Severity: %s\n", item.Severity)
	}
	if item.AppVersion != "" {
		fmt.Fprintf(&b, "Build:  %s\n", item.AppVersion)
	}
	b.WriteString("\n— Reporter —\n")
	if item.ProfileEmail != "" {
		fmt.Fprintf(&b, "Account: %s\n", item.ProfileEmail)
	} else {
		b.WriteString("Account: anonymous visitor\n")
	}
	if item.AllowContact && item.ContactEmail != "" {
		fmt.Fprintf(&b, "Reply to: %s (follow-up consented)\n", item.ContactEmail)
	}
	if item.UserAgent != "" {
		fmt.Fprintf(&b, "Agent:   %s\n", item.UserAgent)
	}
	if len(item.Context) > 0 && string(item.Context) != "{}" {
		fmt.Fprintf(&b, "\n— Diagnostics —\n%s\n", string(item.Context))
	}

	return e.mail.SendPlain(ctx, e.to, subject, b.String())
}

func kindLabel(kind string) string {
	switch kind {
	case "bug":
		return "Bug report"
	case "idea":
		return "Idea"
	case "improvement":
		return "Improvement"
	case "praise":
		return "Praise"
	case "question":
		return "Question"
	case "refund":
		return "Refund request"
	default:
		return "Feedback"
	}
}
