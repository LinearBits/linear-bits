// Package mailrecipients answers notification mail's questions about who may be
// mailed from the identity domain. It is its own package, not part of app, so
// the database tests of the domains that queue mail can use it too.
package mailrecipients

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

// Port implements notificationemail.RecipientPort.
type Port struct{}

func (Port) ResolveEmail(ctx context.Context, db notificationemail.DBTX, profileID string) (string, bool, error) {
	return profile.ResolveNotificationRecipientEmail(ctx, db, profileID)
}

func (Port) FilterEligibleIDs(ctx context.Context, db notificationemail.DBTX, profileIDs []string) (map[string]bool, error) {
	return profile.FilterEligibleNotificationRecipients(ctx, db, profileIDs)
}

func (Port) CheckEligibility(ctx context.Context, db notificationemail.DBTX, profileID, expectedEmail string) (notificationemail.RecipientStatus, error) {
	st, err := profile.CheckNotificationRecipientEligibility(ctx, db, profileID, expectedEmail)
	return notificationemail.RecipientStatus{
		Email:         st.Email,
		EmailVerified: st.EmailVerified,
		Eligible:      st.Eligible,
	}, err
}

func (Port) HasVerifiedEmailIdentity(ctx context.Context, db notificationemail.DBTX, profileID, email string) (bool, error) {
	return auth.HasVerifiedEmailIdentity(ctx, db, profileID, email)
}
