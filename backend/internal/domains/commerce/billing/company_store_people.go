package billing

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// Members lists the people in a company: managers first, then by join date.
func (s *CompanyStore) Members(ctx context.Context, companyID string) ([]CompanyMember, error) {
	rows, err := s.pool.Query(ctx, `
select m.profile_id::text, m.company_id::text, p.display_name, coalesce(p.email, ''), m.role, m.has_seat, m.joined_at
from billing.company_members m join public.profiles p on p.id = m.profile_id
where m.company_id = $1::uuid
order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, m.joined_at, m.profile_id`, companyID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (CompanyMember, error) {
		var m CompanyMember
		err := row.Scan(&m.ProfileID, &m.CompanyID, &m.Name, &m.Email, &m.Role, &m.HasSeat, &m.JoinedAt)
		return m, err
	})
}

// SeatedProfileIDs lists who has Pro through the company.
func (s *CompanyStore) SeatedProfileIDs(ctx context.Context, companyID string) ([]string, error) {
	rows, err := s.pool.Query(ctx, `
select profile_id::text from billing.company_members where company_id = $1::uuid and has_seat`, companyID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// ManagerEmails lists the addresses billing mail about the company goes to.
func (s *CompanyStore) ManagerEmails(ctx context.Context, companyID string) ([]string, error) {
	rows, err := s.pool.Query(ctx, `
select p.email from billing.company_members m join public.profiles p on p.id = m.profile_id
where m.company_id = $1::uuid and m.role in ('owner', 'admin') and coalesce(p.email, '') <> ''`, companyID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// Invitations lists the open invitations, newest first. Expired ones stay
// listed so they can be sent again.
func (s *CompanyStore) Invitations(ctx context.Context, companyID string) ([]CompanyInvitation, error) {
	rows, err := s.pool.Query(ctx, `
select id::text, email, role, expires_at, created_at from billing.company_invitations
where company_id = $1::uuid and accepted_at is null and revoked_at is null
order by created_at desc, email`, companyID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (CompanyInvitation, error) {
		var i CompanyInvitation
		err := row.Scan(&i.ID, &i.Email, &i.Role, &i.ExpiresAt, &i.CreatedAt)
		return i, err
	})
}

// NewInvitation is one address to invite and the hash of the token mailed to it.
type NewInvitation struct {
	Email     string
	TokenHash string
}

// Invite stores an invitation for each address and returns the addresses that
// were invited. People already in the company are skipped; an address with an
// open invitation gets the new token.
func (s *CompanyStore) Invite(ctx context.Context, companyID, inviterID, role string, invites []NewInvitation) ([]string, error) {
	var invited []string
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		invited = nil
		company, err := lockCompany(ctx, tx, companyID)
		if err != nil {
			return err
		}
		if !company.Live(time.Now()) {
			return ErrCompanyNotActive
		}
		for _, invite := range invites {
			tag, err := tx.Exec(ctx, `
insert into billing.company_invitations (company_id, email, role, token_hash, invited_by_profile_id, expires_at)
select $1::uuid, $2, $3, $4, nullif($5, '')::uuid, now() + $6::interval
where not exists (
  select 1 from billing.company_members m join public.profiles p on p.id = m.profile_id
  where m.company_id = $1::uuid and lower(p.email) = $2)
on conflict (company_id, email) where accepted_at is null and revoked_at is null
do update set role = excluded.role, token_hash = excluded.token_hash, expires_at = excluded.expires_at,
  invited_by_profile_id = excluded.invited_by_profile_id, updated_at = now()`,
				companyID, invite.Email, role, invite.TokenHash, inviterID, companyInvitationTTL)
			if err != nil {
				return err
			}
			if tag.RowsAffected() == 1 {
				invited = append(invited, invite.Email)
			}
		}
		used, err := seatsUsed(ctx, tx, companyID)
		if err != nil {
			return err
		}
		if !company.Unlimited() && used > company.Seats {
			return ErrCompanySeatsFull
		}
		var open int
		if err := tx.QueryRow(ctx, `
select count(*) from billing.company_invitations
where company_id = $1::uuid and accepted_at is null and revoked_at is null and expires_at > now()`, companyID).Scan(&open); err != nil {
			return err
		}
		if open > companyOpenInviteLimit {
			return ErrCompanyInviteLimit
		}
		return nil
	})
	return invited, err
}

// RenewInvitation gives an open invitation a new token and expiry, and returns
// the address it goes to.
func (s *CompanyStore) RenewInvitation(ctx context.Context, companyID, invitationID, tokenHash string) (string, error) {
	var email string
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		company, err := lockCompany(ctx, tx, companyID)
		if err != nil {
			return err
		}
		if !company.Live(time.Now()) {
			return ErrCompanyNotActive
		}
		err = tx.QueryRow(ctx, `
update billing.company_invitations
set token_hash = $3, expires_at = now() + $4::interval, updated_at = now()
where id = $1::uuid and company_id = $2::uuid and accepted_at is null and revoked_at is null
returning email`, invitationID, companyID, tokenHash, companyInvitationTTL).Scan(&email)
		if database.IsNoRows(err) {
			return ErrCompanyInviteNotFound
		}
		if err != nil {
			return err
		}
		used, err := seatsUsed(ctx, tx, companyID)
		if err == nil && !company.Unlimited() && used > company.Seats {
			return ErrCompanySeatsFull
		}
		return err
	})
	return email, err
}

// RevokeInvitation withdraws an open invitation and frees its seat.
func (s *CompanyStore) RevokeInvitation(ctx context.Context, companyID, invitationID string) error {
	tag, err := s.pool.Exec(ctx, `
update billing.company_invitations set revoked_at = now(), updated_at = now()
where id = $1::uuid and company_id = $2::uuid and accepted_at is null and revoked_at is null`,
		invitationID, companyID)
	if err == nil && tag.RowsAffected() == 0 {
		return ErrCompanyInviteNotFound
	}
	return err
}

// InvitationCompany returns the company an open invitation is for.
func (s *CompanyStore) InvitationCompany(ctx context.Context, tokenHash string) (*CompanyAccount, error) {
	c, err := oneCompany(ctx, s.pool, `
join billing.company_invitations i on i.company_id = a.id
where i.token_hash = $1 and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()`, tokenHash)
	if err == nil && c == nil {
		return nil, ErrCompanyInviteNotFound
	}
	return c, err
}

// AcceptInvitation seats profileID through an invitation token. The token was
// mailed to the invited address, so holding it is enough: the member may sign
// in with a different address.
func (s *CompanyStore) AcceptInvitation(ctx context.Context, tokenHash, profileID string) (*CompanyAccount, error) {
	var companyID, invitationID string
	err := s.pool.QueryRow(ctx, `
select company_id::text, id::text from billing.company_invitations
where token_hash = $1 and accepted_at is null and revoked_at is null and expires_at > now()`, tokenHash).
		Scan(&companyID, &invitationID)
	if database.IsNoRows(err) {
		return nil, ErrCompanyInviteNotFound
	}
	if err != nil {
		return nil, err
	}
	return s.seatInvited(ctx, companyID, invitationID, profileID, "")
}

// seatInvited waits up to lockWait for the company, or as long as ctx when empty.
func (s *CompanyStore) seatInvited(ctx context.Context, companyID, invitationID, profileID, lockWait string) (*CompanyAccount, error) {
	var company *CompanyAccount
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if err := waitForLock(ctx, tx, lockWait); err != nil {
			return err
		}
		var err error
		if company, err = lockCompany(ctx, tx, companyID); err != nil {
			return err
		}
		var role string
		err = tx.QueryRow(ctx, `
update billing.company_invitations
set accepted_at = now(), accepted_by_profile_id = $2::uuid, updated_at = now()
where id = $1::uuid and accepted_at is null and revoked_at is null and expires_at > now()
returning role`, invitationID, profileID).Scan(&role)
		if database.IsNoRows(err) {
			return ErrCompanyInviteNotFound
		}
		if err != nil {
			return err
		}
		return addMember(ctx, tx, company, profileID, role)
	})
	return company, err
}

// addMember seats profileID. The caller holds the company lock and has already
// taken any invitation being accepted off the count.
func addMember(ctx context.Context, tx pgx.Tx, company *CompanyAccount, profileID, role string) error {
	// Seats handed out while nothing is paid would all turn on at once when the
	// company buys a smaller plan later.
	if !company.Live(time.Now()) {
		return ErrCompanyOff
	}
	used, err := seatsUsed(ctx, tx, company.ID)
	if err != nil {
		return err
	}
	if company.seatsFree(used) < 1 {
		return ErrCompanySeatsFull
	}
	if role == companyOwner {
		var owned bool
		if err := tx.QueryRow(ctx, `
select exists (select 1 from billing.company_members where company_id = $1::uuid and role = 'owner')`,
			company.ID).Scan(&owned); err != nil {
			return err
		}
		if owned {
			role = companyAdmin
		}
	}
	if _, err := tx.Exec(ctx, `
insert into billing.company_members (profile_id, company_id, role) values ($1::uuid, $2::uuid, $3)`,
		profileID, company.ID, role); err != nil {
		if database.IsUniqueViolation(err) {
			return ErrAlreadyInCompany
		}
		return err
	}
	_, err = tx.Exec(ctx, `
delete from billing.company_exclusions where company_id = $1::uuid and profile_id = $2::uuid`, company.ID, profileID)
	return err
}

// ClaimSeat seats a signed-in member whose verified address was invited, or
// whose company lets its email domain join. It returns that company, or nil when
// there was no seat to take. It runs on every profile load, so the usual answer
// is one indexed read, and a company busy with a Stripe call is left for the
// next load.
func (s *CompanyStore) ClaimSeat(ctx context.Context, profileID, verifiedEmail string) (*CompanyAccount, error) {
	email := strings.ToLower(strings.TrimSpace(verifiedEmail))
	domain := companyEmailDomain(email, true)
	var invitationID, invitedTo, domainCompany string
	err := s.pool.QueryRow(ctx, `
select coalesce(i.id::text, ''), coalesce(i.company_id::text, ''), coalesce(d.id::text, '')
from (select 1) one
left join lateral (
  select i.id, i.company_id from billing.company_invitations i
  join billing.company_accounts a on a.id = i.company_id and a.access_until > now()
  where i.email = $2 and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
  order by i.created_at limit 1) i on true
left join billing.company_accounts d on d.auto_join_domain = nullif($3, '') and d.access_until > now()
  and (d.seats >= d.price_cap_seats or d.seats > `+seatsUsedSQL("d.id")+`)
  and not exists (
    select 1 from billing.company_exclusions x where x.company_id = d.id and x.profile_id = $1::uuid)
where not exists (select 1 from billing.company_members m where m.profile_id = $1::uuid)`,
		profileID, email, domain).Scan(&invitationID, &invitedTo, &domainCompany)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var company *CompanyAccount
	switch {
	case invitationID != "":
		company, err = s.seatInvited(ctx, invitedTo, invitationID, profileID, seatClaimLockWait)
	case domainCompany != "":
		err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
			if err := waitForLock(ctx, tx, seatClaimLockWait); err != nil {
				return err
			}
			var err error
			if company, err = lockCompany(ctx, tx, domainCompany); err != nil {
				return err
			}
			return addMember(ctx, tx, company, profileID, companyMember)
		})
	default:
		return nil, nil
	}
	// Losing the last seat, the invitation or the membership race is an answer,
	// not a failure of the page load this runs in.
	if errors.Is(err, ErrCompanySeatsFull) || errors.Is(err, ErrCompanyInviteNotFound) || errors.Is(err, ErrAlreadyInCompany) ||
		errors.Is(err, ErrCompanyOff) || lockTimedOut(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return company, nil
}

const seatClaimLockWait = "1s"

// waitForLock bounds how long tx waits for a row lock.
func waitForLock(ctx context.Context, tx pgx.Tx, wait string) error {
	if wait == "" {
		return nil
	}
	_, err := tx.Exec(ctx, `select set_config('lock_timeout', $1, true)`, wait)
	return err
}

func lockTimedOut(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "55P03"
}

// MemberChange is what a manager edits about one person; nil leaves it alone.
type MemberChange struct {
	Role    *string
	HasSeat *bool
}

// UpdateMember applies change as the owner (keeping the existing signature for callers/tests).
// Making someone the owner turns the current owner into an admin.
func (s *CompanyStore) UpdateMember(ctx context.Context, companyID, profileID string, change MemberChange) error {
	return s.UpdateMemberAs(ctx, companyID, profileID, companyOwner, change)
}

// UpdateMemberAs applies change enforcing actorRole against the target row:
// only the owner may change the owner's seat assignment.
func (s *CompanyStore) UpdateMemberAs(ctx context.Context, companyID, profileID, actorRole string, change MemberChange) error {
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		company, err := lockCompany(ctx, tx, companyID)
		if err != nil {
			return err
		}
		var role string
		var hasSeat bool
		err = tx.QueryRow(ctx, `
select role, has_seat from billing.company_members where company_id = $1::uuid and profile_id = $2::uuid`,
			companyID, profileID).Scan(&role, &hasSeat)
		if database.IsNoRows(err) {
			return ErrCompanyMemberNotFound
		}
		if err != nil {
			return err
		}
		if role == companyOwner && actorRole != companyOwner && change.HasSeat != nil && *change.HasSeat != hasSeat {
			return ErrCompanyOwnerOnly
		}
		if change.Role != nil && *change.Role != role {
			if role == companyOwner {
				return ErrCompanyOwnerLeaves
			}
			if *change.Role == companyOwner {
				if actorRole != companyOwner {
					return ErrCompanyOwnerOnly
				}
				if _, err := tx.Exec(ctx, `
update billing.company_members set role = 'admin', updated_at = now()
where company_id = $1::uuid and role = 'owner'`, companyID); err != nil {
					return err
				}
			}
			role = *change.Role
		}
		if change.HasSeat != nil && *change.HasSeat != hasSeat {
			if *change.HasSeat {
				if !company.Live(time.Now()) {
					return ErrCompanyNotActive
				}
				used, err := seatsUsed(ctx, tx, companyID)
				if err != nil {
					return err
				}
				if company.seatsFree(used) < 1 {
					return ErrCompanySeatsFull
				}
			}
			hasSeat = *change.HasSeat
		}
		_, err = tx.Exec(ctx, `
update billing.company_members set role = $3, has_seat = $4, updated_at = now()
where company_id = $1::uuid and profile_id = $2::uuid`, companyID, profileID, role, hasSeat)
		return err
	})
}

// RemoveMember takes a person out of the company (keeping the existing signature for callers/tests).
func (s *CompanyStore) RemoveMember(ctx context.Context, companyID, profileID string) error {
	return s.RemoveMemberAs(ctx, companyID, profileID, companyOwner, true)
}

// RemoveMemberAs takes a person out of the company and keeps its email domain
// from adding them back. Only the owner themselves may leave once the plan has
// ended, handing ownership to an admin; an admin may never remove the owner.
func (s *CompanyStore) RemoveMemberAs(ctx context.Context, companyID, profileID, actorRole string, self bool) error {
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		company, err := lockCompany(ctx, tx, companyID)
		if err != nil {
			return err
		}
		var role string
		err = tx.QueryRow(ctx, `
select role from billing.company_members where company_id = $1::uuid and profile_id = $2::uuid`,
			companyID, profileID).Scan(&role)
		if database.IsNoRows(err) {
			return ErrCompanyMemberNotFound
		}
		if err != nil {
			return err
		}
		if role == companyOwner {
			if !self || actorRole != companyOwner {
				return ErrCompanyOwnerOnly
			}
			if !company.Ended(time.Now()) {
				return ErrCompanyOwnerLeaves
			}
			if _, err := handOver(ctx, tx, companyID, profileID); err != nil {
				return err
			}
		}
		if _, err := tx.Exec(ctx, `
delete from billing.company_members where company_id = $1::uuid and profile_id = $2::uuid`,
			companyID, profileID); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `
insert into billing.company_exclusions (company_id, profile_id) values ($1::uuid, $2::uuid)
on conflict (company_id, profile_id) do nothing`, companyID, profileID)
		return err
	})
}

// HandOverOwner makes the longest-standing admin the owner in place of
// profileID, and reports whether there was one and how many other people the
// company has.
func (s *CompanyStore) HandOverOwner(ctx context.Context, companyID, profileID string) (handedOver bool, others int, err error) {
	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if _, err := lockCompany(ctx, tx, companyID); err != nil {
			return err
		}
		var err error
		if _, others, err = otherPeople(ctx, tx, companyID, profileID); err != nil {
			return err
		}
		handedOver, err = handOver(ctx, tx, companyID, profileID)
		return err
	})
	return handedOver, others, err
}

// handOver makes the longest-standing admin who can sign in the owner in place
// of profileID, and reports whether there was one.
func handOver(ctx context.Context, tx pgx.Tx, companyID, profileID string) (bool, error) {
	var successor string
	err := tx.QueryRow(ctx, `
select m.profile_id::text from billing.company_members m join public.profiles p on p.id = m.profile_id
where m.company_id = $1::uuid and m.role = 'admin' and m.profile_id <> $2::uuid and p.suspended_at is null and p.account_status <> 'suspended'
order by m.joined_at, m.profile_id limit 1`, companyID, profileID).Scan(&successor)
	if database.IsNoRows(err) {
		return false, nil
	}
	if err != nil {
		return false, err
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
	return otherPeople(ctx, s.pool, companyID, profileID)
}

func otherPeople(ctx context.Context, db companyDB, companyID, profileID string) (managers, others int, err error) {
	err = db.QueryRow(ctx, `
select count(*) filter (where m.role in ('owner', 'admin') and p.suspended_at is null and p.account_status <> 'suspended'), count(*)
from billing.company_members m join public.profiles p on p.id = m.profile_id
where m.company_id = $1::uuid and m.profile_id <> $2::uuid`, companyID, profileID).Scan(&managers, &others)
	return managers, others, err
}

// InviteOwner gives a company without an owner one: somebody already in it
// takes over now, anyone else through the invitation, which replaces any the
// company had for its owner. mailed reports whether there is one to send.
func (s *CompanyStore) InviteOwner(ctx context.Context, companyID, actorID string, owner NewInvitation) (company *CompanyAccount, mailed bool, err error) {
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
		tag, err := tx.Exec(ctx, `
update billing.company_members m set role = 'owner', updated_at = now()
from public.profiles p
where p.id = m.profile_id and m.company_id = $1::uuid and lower(p.email) = $2 and p.email_verified_at is not null`,
			companyID, owner.Email)
		if err != nil || tag.RowsAffected() == 1 {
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
