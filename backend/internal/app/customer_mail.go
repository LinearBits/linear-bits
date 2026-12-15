package app

import (
	"context"
	"fmt"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/shared/mail"
)

// Adapters that let the billing and feedback packages send customer mail
// without importing shared/mail. Each package declares the narrow interface it
// needs; these translate to the concrete service at wiring time.

type billingMailAdapter struct{ svc *mail.Service }

func (a billingMailAdapter) Available() bool { return a.svc != nil && a.svc.Available() }

func (a billingMailAdapter) SendNotification(ctx context.Context, to string, data billing.LifecycleMail) error {
	if a.svc == nil {
		return nil
	}
	return a.svc.SendNotification(ctx, to, mail.NotificationData{
		Label:      "Billing",
		Tone:       data.Tone,
		Title:      data.Title,
		Message:    data.Message,
		ActionURL:  data.ActionURL,
		ActionText: data.ActionText,
		Reason:     "You received this because it concerns the subscription on your LinearBits account.",
	})
}

type learningMailAdapter struct{ svc *mail.Service }

func (a learningMailAdapter) Available() bool { return a.svc != nil && a.svc.Available() }

func (a learningMailAdapter) SendNotification(ctx context.Context, to string, data learning.WalletMail) error {
	if a.svc == nil {
		return nil
	}
	actionURL, actionText := data.ActionURL, data.ActionText
	// learning has no app-URL config of its own; fall back to the same base the
	// welcome mail uses, so the notice still links somewhere useful even if the
	// caller left it blank.
	if actionURL == "" {
		if base := strings.TrimRight(a.svc.AppBaseURL(), "/"); base != "" {
			actionURL, actionText = base+mail.WithCampaign("/pricing", mail.EmailDripCampaign), "See Pro"
		}
	}
	return a.svc.SendNotification(ctx, to, mail.NotificationData{
		Label:          "Learn",
		Title:          data.Title,
		Message:        data.Message,
		ActionURL:      actionURL,
		ActionText:     actionText,
		UnsubscribeURL: data.UnsubscribeURL,
	})
}

type dripMailAdapter struct{ svc *mail.Service }

func (a dripMailAdapter) Available() bool { return a.svc != nil && a.svc.Available() }

func (a dripMailAdapter) AppBaseURL() string {
	if a.svc == nil {
		return ""
	}
	return a.svc.AppBaseURL()
}

func (a dripMailAdapter) SendNotification(
	ctx context.Context, to, title, message, actionURL, actionText, unsubscribeURL string,
) error {
	if a.svc == nil {
		return nil
	}
	return a.svc.SendNotification(ctx, to, mail.NotificationData{
		Label:          "Learn",
		Title:          title,
		Message:        message,
		Problems:       mail.StarterPracticeProblems(a.svc.AppBaseURL()),
		Highlights:     []string{"Clarify the requirements, explain your approach, and test edge cases.", "Connect a skill you practiced to a target job description."},
		ActionURL:      actionURL,
		ActionText:     actionText,
		UnsubscribeURL: unsubscribeURL,
		Reason:         "You received this because you have a free LinearBits account and onboarding email is on. Unsubscribe any time with one click.",
	})
}

type supportMailAdapter struct{ svc *mail.Service }

func (a supportMailAdapter) Available() bool { return a.svc != nil && a.svc.Available() }

type platformReportMailAdapter struct{ svc *mail.Service }

func (a platformReportMailAdapter) Available() bool {
	return a.svc != nil && a.svc.Available() && a.svc.SupportsExplicitFrom()
}

func (a platformReportMailAdapter) SendPlatformReport(
	ctx context.Context,
	to, subject, text, idempotencyKey string,
) (string, error) {
	if !a.Available() {
		return "", fmt.Errorf("durable report delivery is unavailable")
	}
	result, err := a.svc.SendFrom(ctx, mail.SendParams{
		To: to, Subject: subject, Text: text, IdempotencyKey: idempotencyKey, CapExempt: true,
	})
	if err != nil {
		return "", err
	}
	return result.ProviderID, nil
}

// SendSupportReply renders an operator reply as a notification email. The
// reference goes in the subject so a reporter with several open tickets can
// tell them apart, and the original message is quoted underneath because
// people rarely remember what they wrote days ago.
func (a supportMailAdapter) SendSupportReply(ctx context.Context, to string, msg feedback.SupportReplyMail) error {
	if a.svc == nil {
		return nil
	}
	return a.svc.SendNotification(ctx, to, supportReplyNotification(msg))
}

func supportReplyNotification(msg feedback.SupportReplyMail) mail.NotificationData {
	title := "We replied to your message"
	if ref := strings.TrimSpace(msg.Reference); ref != "" {
		title = fmt.Sprintf("Re: %s", firstNonBlank(msg.Subject, ref))
	}

	var b strings.Builder
	b.WriteString("An update from LinearBits Support\n\n")
	b.WriteString(strings.TrimSpace(msg.ReplyBody))
	if original := strings.TrimSpace(msg.OriginalMsg); original != "" {
		b.WriteString("\n\nYour original message\n")
		b.WriteString(quoteExcerpt(original, 600))
	}
	if ref := strings.TrimSpace(msg.Reference); ref != "" {
		fmt.Fprintf(&b, "\n\nSupport reference: %s", ref)
	}
	b.WriteString("\n\nThank you for helping us make LinearBits better.")

	return mail.NotificationData{
		Label:      "Support",
		Title:      title,
		Message:    b.String(),
		ActionURL:  msg.ThreadURL,
		ActionText: "Continue the conversation",
	}
}

// SendFeedbackStatus tells a reporter their ticket moved — planned, being
// worked on, or closed — so "resolved" is never something they have to go
// looking for.
func (a supportMailAdapter) SendFeedbackStatus(ctx context.Context, to string, msg feedback.StatusMail) error {
	if a.svc == nil {
		return nil
	}
	return a.svc.SendNotification(ctx, to, feedbackStatusNotification(msg))
}

var feedbackStatusCopy = map[string]struct{ title, body string }{
	"planned":     {"It's on our plan", "We've looked at your report and planned the work for it."},
	"in_progress": {"We're working on it", "Someone on the team is working on your report now."},
	"resolved":    {"Resolved", "We've resolved your report. Thank you for taking the time to send it."},
	"declined":    {"We've decided not to act on this", "We read your report carefully and decided not to change this for now."},
	"duplicate":   {"Already being tracked", "Someone reported the same thing, so we're tracking it in one place. You'll still hear from us when it's resolved."},
}

func feedbackStatusNotification(msg feedback.StatusMail) mail.NotificationData {
	c, ok := feedbackStatusCopy[msg.Status]
	if !ok {
		c = feedbackStatusCopy["in_progress"]
	}
	var b strings.Builder
	b.WriteString(c.body)
	if res := strings.TrimSpace(msg.Resolution); res != "" {
		b.WriteString("\n\n")
		b.WriteString(res)
	}
	if subject := strings.TrimSpace(msg.Subject); subject != "" {
		fmt.Fprintf(&b, "\n\nYour report\n%s", quoteExcerpt(subject, 200))
	}
	if ref := strings.TrimSpace(msg.Reference); ref != "" {
		fmt.Fprintf(&b, "\n\nSupport reference: %s", ref)
	}
	title := c.title
	if ref := strings.TrimSpace(msg.Reference); ref != "" {
		title = fmt.Sprintf("%s · %s", c.title, ref)
	}
	return mail.NotificationData{
		Label:      "Support",
		Title:      title,
		Message:    b.String(),
		ActionURL:  msg.ThreadURL,
		ActionText: "View your report",
	}
}

func firstNonBlank(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

func quoteExcerpt(s string, limit int) string {
	s = strings.TrimSpace(s)
	if runes := []rune(s); len(runes) > limit {
		s = string(runes[:limit]) + "…"
	}
	lines := strings.Split(s, "\n")
	for i, line := range lines {
		lines[i] = "> " + line
	}
	return strings.Join(lines, "\n")
}
