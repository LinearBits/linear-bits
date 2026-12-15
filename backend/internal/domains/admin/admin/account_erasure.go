package admin

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// AccountErasure is what an operator's anonymize erases besides the profiles
// row. internal/app passes the identity domain's, which runs the steps of
// self-service closure, so a mailed-in request removes what the button removes.
type AccountErasure interface {
	EraseJobsAccount(ctx context.Context, profileID, email string, emailVerified bool) error
	DetachERPAccounts(ctx context.Context, profileID, email string, emailVerified bool) error
	// RevokeStorageGrants is best effort and bounded.
	RevokeStorageGrants(ctx context.Context, profileID string)
	// EraseUnclaimedCompInvitations is matched on the address, so it runs
	// before the transaction clears it.
	EraseUnclaimedCompInvitations(ctx context.Context, tx pgx.Tx, profileID any) error
	EraseProfileData(ctx context.Context, tx pgx.Tx, profileID any) error
}
