package profile

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
)

// OperatorErasure runs the erasure steps of self-service closure for the admin
// console's anonymize, which declares them as admin.AccountErasure. An operator
// honouring a mailed-in request then removes exactly what the button removes.
type OperatorErasure struct {
	repo      *Repository
	erpDetach ERPDetachHook
}

// NewOperatorErasure erases through repo and closes ERP accounts through
// erpDetach. A nil repo skips the Jobs and storage-grant steps, and a nil hook
// the ERP step, as closure does without them.
func NewOperatorErasure(repo *Repository, erpDetach ERPDetachHook) *OperatorErasure {
	return &OperatorErasure{repo: repo, erpDetach: erpDetach}
}

// EraseJobsAccount erases the member's Jobs data, matched by profile and by
// their email only when it is verified.
func (e *OperatorErasure) EraseJobsAccount(ctx context.Context, profileID, email string, emailVerified bool) error {
	return e.repo.EraseJobsAccount(ctx, profileID, JobsLinkEmail(email, emailVerified))
}

// DetachERPAccounts closes the ERP workspace accounts the member signed in to.
func (e *OperatorErasure) DetachERPAccounts(ctx context.Context, profileID, email string, emailVerified bool) error {
	return DetachERPAccounts(ctx, e.erpDetach, profileID, JobsLinkEmail(email, emailVerified), emailVerified)
}

// RevokeStorageGrants withdraws the member's Drive/Dropbox/OneDrive grants.
func (e *OperatorErasure) RevokeStorageGrants(ctx context.Context, profileID string) {
	if e.repo != nil {
		RevokeStorageGrants(ctx, e.repo, profileID)
	}
}

// EraseUnclaimedCompInvitations runs inside the anonymize transaction, before
// the profile's email is cleared. It runs all pre-scrub email hooks (comp and
// company invitations) plus all BeforeProfileScrub privacy rules.
func (e *OperatorErasure) EraseUnclaimedCompInvitations(ctx context.Context, tx pgx.Tx, profileID any) error {
	if e.repo != nil {
		if err := e.repo.erasePreScrubByEmail(ctx, tx, profileID); err != nil {
			return err
		}
		if e.repo.plan != nil {
			return e.repo.plan.EraseBeforeProfileScrub(ctx, tx, profileID)
		}
	}
	return nil
}

// EraseProfileData runs the erasure plan inside the anonymize transaction.
func (e *OperatorErasure) EraseProfileData(ctx context.Context, tx pgx.Tx, profileID any) error {
	if e.repo == nil {
		return errors.New("no account repository is configured, so nothing was erased")
	}
	return e.repo.plan.Erase(ctx, tx, profileID)
}
