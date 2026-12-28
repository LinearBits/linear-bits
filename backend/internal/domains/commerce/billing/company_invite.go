package billing

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"log/slog"
	"net/url"
	"slices"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func newInvitationToken() (token, hash string, err error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", "", err
	}
	token = base64.RawURLEncoding.EncodeToString(buf)
	return token, hashInvitationToken(token), nil
}

func hashInvitationToken(token string) string {
	sum := sha256.Sum256([]byte(strings.TrimSpace(token)))
	return hex.EncodeToString(sum[:])
}

// Invite stores and mails an invitation to each address.
func (c *CompanyPlans) Invite(ctx context.Context, company *CompanyAccount, inviter *identitykit.Profile, role string, emails []string) ([]string, error) {
	emails, err := cleanInviteEmails(emails)
	if err != nil {
		return nil, err
	}
	tokens := make(map[string]string, len(emails))
	invites := make([]NewInvitation, 0, len(emails))
	for _, email := range emails {
		token, hash, err := newInvitationToken()
		if err != nil {
			return nil, err
		}
		tokens[email] = token
		invites = append(invites, NewInvitation{Email: email, TokenHash: hash})
	}
	invited, err := c.store.Invite(ctx, company.ID, inviter.ID, role, invites)
	if err != nil {
		return nil, err
	}
	c.inBackground(ctx, "billing.company_invitations", func(ctx context.Context) {
		for _, email := range invited {
			c.mailInvitation(ctx, company.Name, inviter.DisplayName, email, tokens[email])
		}
	})
	return invited, nil
}

// ResendInvitation mails an open invitation again with a new link.
func (c *CompanyPlans) ResendInvitation(ctx context.Context, company *CompanyAccount, inviter *identitykit.Profile, invitationID string) error {
	token, hash, err := newInvitationToken()
	if err != nil {
		return err
	}
	email, err := c.store.RenewInvitation(ctx, company.ID, invitationID, hash)
	if err != nil {
		return err
	}
	c.inBackground(ctx, "billing.company_invitations", func(ctx context.Context) {
		c.mailInvitation(ctx, company.Name, inviter.DisplayName, email, token)
	})
	return nil
}

func (c *CompanyPlans) mailInvitation(ctx context.Context, company, inviter, email, token string) {
	lead := "You have a LinearBits Pro seat from " + company + "."
	if name, err := cleanCompanyName(inviter); err == nil {
		lead = name + " gave you a LinearBits Pro seat from " + company + "."
	}
	c.billing.sendLifecycleMail(ctx, "company_invitation", email, LifecycleMail{
		Label: "Invitation",
		Title: company + " gave you LinearBits Pro",
		Message: lead + "\n\nSign in with this email address and Pro turns on by itself. " +
			"To use a different account, open the link below. Your company pays, so you need no card.",
		ActionURL:  c.appURL(companyJoinPath + "?token=" + url.QueryEscape(token)),
		ActionText: "Get Pro",
		Reason:     "You received this because someone at " + company + " invited this address. If you did not expect it, ignore it.",
	})
}

func (c *CompanyPlans) mailManagers(ctx context.Context, event, companyID string, mail LifecycleMail) {
	emails, err := c.store.ManagerEmails(ctx, companyID)
	if err != nil {
		slog.WarnContext(ctx, "billing: company managers not mailed", "company", companyID, "event", event, "error", err)
		return
	}
	mail.ActionURL = c.appURL(companyManagePath)
	for _, email := range slices.Compact(emails) {
		c.billing.sendLifecycleMail(ctx, event, email, mail)
	}
}
