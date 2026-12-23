package app

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// profileRepositoryOptions wires cross-domain single-owner ports into
// identity/profile's Repository so profile never touches tables owned by
// admin/admin or commerce/billing directly.
func profileRepositoryOptions(db *database.DB, legacyJobsPrivacy *profile.LegacyJobsPrivacy) []profile.RepositoryOption {
	return []profile.RepositoryOption{
		profile.WithLegacyJobsPrivacy(legacyJobsPrivacy),
		profile.WithPlatformAISettingsStore(admin.NewPlatformAISettingsStore(db)),
		profile.WithPreScrubEmailHook(func(ctx context.Context, exec profile.Execer, verifiedEmail string) error {
			return admin.EraseUnclaimedCompInvitationsByEmail(ctx, exec, verifiedEmail)
		}),
		profile.WithPreScrubEmailHook(func(ctx context.Context, exec profile.Execer, verifiedEmail string) error {
			return billing.EraseUnclaimedCompanyInvitationsByEmail(ctx, exec, verifiedEmail)
		}),
	}
}
