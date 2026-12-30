//go:build integration

package calendly

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// newOwnedRepository is a repository on the owner ports internal/app gives the
// server's.
func newOwnedRepository(pool *pgxpool.Pool, extra ...RepositoryOption) *Repository {
	return NewRepository(database.NewDB(pool), append([]RepositoryOption{
		WithProfilePort(profile.NewBillingProfileStore()),
		WithPhoneVerifier(auth.HasVerifiedPhone),
		WithBookingSessionEnder(func(ctx context.Context, q database.DBTX, bookingID, linkedSessionID string) ([]EndedSessionRef, error) {
			refs, err := interview.EndSessionsForBookingTx(ctx, q, bookingID, linkedSessionID)
			ended := make([]EndedSessionRef, len(refs))
			for i, ref := range refs {
				ended[i] = EndedSessionRef{ID: ref.ID, RoomCode: ref.RoomCode}
			}
			return ended, err
		}),
	}, extra...)...)
}
