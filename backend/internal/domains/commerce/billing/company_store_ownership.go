package billing

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

// HandOverOwner makes the longest-standing admin the owner in place of
// profileID, and reports whether there was one and how many other people the
// company has.
func (s *CompanyStore) HandOverOwner(ctx context.Context, companyID, profileID string) (handedOver bool, others int, err error) {
	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if _, err := lockCompany(ctx, tx, companyID); err != nil {
			return err
		}
		var err error
		if _, others, err = otherPeople(ctx, tx, s.profiles, companyID, profileID); err != nil {
			return err
		}
		handedOver, err = handOver(ctx, tx, s.profiles, companyID, profileID)
		return err
	})
	return handedOver, others, err
}

// handOver makes the longest-standing admin who can sign in the owner in place
// of profileID, and reports whether there was one.
func handOver(ctx context.Context, tx pgx.Tx, profiles ProfileStore, companyID, profileID string) (bool, error) {
	if profiles == nil {
		return false, ErrProfileStoreUnavailable
	}
	rows, err := tx.Query(ctx, `
select profile_id::text from billing.company_members
where company_id = $1::uuid and role = 'admin' and profile_id <> $2::uuid
order by joined_at, profile_id`, companyID, profileID)
	if err != nil {
		return false, err
	}
	candidates, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return false, err
	}
	active, err := profiles.ActiveProfileIDs(ctx, tx, candidates)
	if err != nil {
		return false, err
	}
	var successor string
	for _, id := range candidates {
		if active[id] {
			successor = id
			break
		}
	}
	if successor == "" {
		return false, nil
	}
	if _, err := tx.Exec(ctx, `
update billing.company_members set role = 'admin', updated_at = now()
where company_id = $1::uuid and role = 'owner'`, companyID); err != nil {
		return false, err
	}
	_, err = tx.Exec(ctx, `
update billing.company_members set role = 'owner', updated_at = now() where profile_id = $1::uuid`, successor)
	return err == nil, err
}

// OtherPeople counts the company's people besides profileID, and how many of
// them can sign in and run it.
func (s *CompanyStore) OtherPeople(ctx context.Context, companyID, profileID string) (managers, others int, err error) {
	return otherPeople(ctx, s.pool, s.profiles, companyID, profileID)
}

func otherPeople(ctx context.Context, db companyDB, profiles ProfileStore, companyID, profileID string) (managers, others int, err error) {
	if profiles == nil {
		return 0, 0, ErrProfileStoreUnavailable
	}
	rows, err := db.Query(ctx, `
select profile_id::text, role
from billing.company_members
where company_id = $1::uuid and profile_id <> $2::uuid`, companyID, profileID)
	if err != nil {
		return 0, 0, err
	}
	type memberRow struct {
		id   string
		role string
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (memberRow, error) {
		var r memberRow
		err := row.Scan(&r.id, &r.role)
		return r, err
	})
	if err != nil {
		return 0, 0, err
	}
	others = len(list)
	var managerIDs []string
	for _, r := range list {
		if r.role == "owner" || r.role == "admin" {
			managerIDs = append(managerIDs, r.id)
		}
	}
	active, err := profiles.ActiveProfileIDs(ctx, db, managerIDs)
	if err != nil {
		return 0, 0, err
	}
	for _, id := range managerIDs {
		if active[id] {
			managers++
		}
	}
	return managers, others, nil
}

// InviteOwner gives a company without an owner one: somebody already in it
// takes over now, anyone else through the invitation, which replaces any the
// company had for its owner. mailed reports whether there is one to send.
func (s *CompanyStore) InviteOwner(ctx context.Context, companyID, actorID string, owner NewInvitation) (company *CompanyAccount, mailed bool, err error) {
	if s.profiles == nil {
		return nil, false, ErrProfileStoreUnavailable
	}
	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		var err error
		if company, err = lockCompany(ctx, tx, companyID); err != nil {
			return err
		}
		if !company.Live(time.Now()) {
			return ErrCompanyOff
		}
		var owned bool
		if err := tx.QueryRow(ctx, `
select exists (select 1 from billing.company_members where company_id = $1::uuid and role = 'owner')`, companyID).Scan(&owned); err != nil {
			return err
		}
		if owned {
			return ErrCompanyHasOwner
		}
		if _, err := tx.Exec(ctx, `
update billing.company_invitations set revoked_at = now(), updated_at = now()
where company_id = $1::uuid and (role = 'owner' or email = $2) and accepted_at is null and revoked_at is null`,
			companyID, owner.Email); err != nil {
			return err
		}
		memberRows, err := tx.Query(ctx, `select profile_id::text from billing.company_members where company_id = $1::uuid`, companyID)
		if err != nil {
			return err
		}
		memberIDs, err := pgx.CollectRows(memberRows, pgx.RowTo[string])
		if err != nil {
			return err
		}
		promotedID, found, err := s.profiles.FindVerifiedProfileByEmail(ctx, tx, memberIDs, owner.Email)
		if err != nil {
			return err
		}
		if found {
			_, err = tx.Exec(ctx, `
update billing.company_members set role = 'owner', updated_at = now()
where company_id = $1::uuid and profile_id = $2::uuid`, companyID, promotedID)
			return err
		}
		mailed = true
		if _, err := tx.Exec(ctx, `
insert into billing.company_invitations (company_id, email, role, token_hash, invited_by_profile_id, expires_at)
values ($1::uuid, $2, 'owner', $3, $4::uuid, now() + $5::interval)`,
			companyID, owner.Email, owner.TokenHash, actorID, companyInvitationTTL); err != nil {
			return err
		}
		used, err := seatsUsed(ctx, tx, companyID)
		if err == nil && !company.Unlimited() && used > company.Seats {
			return ErrCompanySeatsFull
		}
		return err
	})
	return company, mailed, err
}
