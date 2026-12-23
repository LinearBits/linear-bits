package app

import (
	"context"
	netmail "net/mail"
	"strings"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/mail"
)

// erpMailMessageSender sends the ERP's full messages from the configured
// address under the ERP company's name.
func erpMailMessageSender(svc *mail.Service) func(context.Context, erp.MailMessage) (string, error) {
	return func(ctx context.Context, m erp.MailMessage) (string, error) {
		params := mail.SendParams{
			From: senderAs(svc.Config().From, m.FromName), To: m.To, Subject: m.Subject,
			HTML: m.HTML, Text: m.Text, ReplyTo: m.ReplyTo, IdempotencyKey: m.IdempotencyKey,
		}
		for _, a := range m.Attachments {
			params.Attachments = append(params.Attachments, mail.Attachment(a))
		}
		result, err := svc.SendFrom(ctx, params)
		if err != nil {
			return "", err
		}
		return result.ProviderID, nil
	}
}

// senderAs is the configured From address under another display name.
func senderAs(configured, name string) string {
	name = strings.TrimSpace(name)
	parsed, err := netmail.ParseAddress(configured)
	if name == "" || err != nil {
		return configured
	}
	return (&netmail.Address{Name: name, Address: parsed.Address}).String()
}
