package profile

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

// The identity domain's part of the account-data plan (internal/platform/
// privacy): the rules for the tables this package owns, and for the
// infrastructure tables (sessions, audit trails, AI usage, support threads)
// that belong to no domain and are reached through the account.
//
// Two paths erase an account: AnonymizeProfile (the person clicked the button)
// and the admin console's anonymize (an operator honouring a mailed-in
// request). Both run the whole registered plan, so neither can remove less
// than the other, and the plan tests in this package fail the build when a
// migration adds a profiles reference that no plan classifies.
//
// The rules live per area in erasure_<area>.go and export_<area>.go. A table
// another domain owns goes in that domain's PrivacyPlan; internal/app/
// privacyplan registers every plan in execution order.

// PrivacyPlan is the identity domain's plan.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "identity/profile",
		ErasureRules: slices.Concat(
			erasureIdentityRules,
			erasureVoiceRules,
			erasureFilesRules,
			erasureLearningRules,
			erasureDocumentRules,
			erasureCalendarRules,
			erasureGamesRules,
			erasureBillingRules,
			erasureSupportRules,
			erasureAuthoringRules,
		),
		ExportQueries: slices.Concat(
			exportLearningStudyQueries,
			exportFilesQueries,
			exportCalendarQueries,
			exportLearningActivityQueries,
			exportBillingQueries,
			exportLearningGroupAndMailQueries,
			exportGamesQueries,
		),
		ExportExempt: mergeExportExempt(
			exportIdentityExempt,
			exportVoiceExempt,
			exportLearningExempt,
		),
	}
}

// mergeExportExempt panics on a table two area files both exempt, which a
// single map literal would reject at compile time.
func mergeExportExempt(areas ...map[string]string) map[string]string {
	out := map[string]string{}
	for _, area := range areas {
		for table, reason := range area {
			if _, dup := out[table]; dup {
				panic("profile: " + table + " is export-exempt in two area files")
			}
			out[table] = reason
		}
	}
	return out
}

// unclaimedCompInvitationsSQL clears the address from gift invitations sent to
// this person that never became a grant on their account: still pending,
// lapsed, or replaced by a later gift. Nothing but the address ties them to the
// person, so the plan above, keyed by profile id, never reaches them, and they
// must be found before the caller's profiles UPDATE clears that address. A live
// one is withdrawn as well, since its link is a claim on an erased mailbox.
//
// Only a verified address counts, the rule erasure already applies to the Jobs
// service: closing an account that merely typed somebody's address must not
// withdraw a gift waiting in that person's inbox.
const unclaimedCompInvitationsSQL = `
update public.comp_invitations c
   set email = '', note = '', token_hash = null,
       revoked_at = coalesce(c.revoked_at, now())
  from public.profiles p
 where p.id = $1
   and p.email_verified_at is not null
   and nullif(btrim(p.email), '') is not null
   and c.redeemed_at is null
   and lower(c.email) = lower(btrim(p.email))`

// EraseUnclaimedCompInvitations runs inside the erasure transaction, before the
// profiles UPDATE that nulls the address it matches on.
func EraseUnclaimedCompInvitations(ctx context.Context, db Execer, profileID any) error {
	if _, err := db.Exec(ctx, unclaimedCompInvitationsSQL, profileID); err != nil {
		return fmt.Errorf("erase unclaimed comp invitations: %w", err)
	}
	return nil
}

// abandonedGuestWhere matches, for cutoff $1, a guest profile nobody can reach
// again. A guest has no credential: only its session cookie leads back to it,
// and sessions end 30 days after they are issued (the retention window is kept
// above that), so once it is untouched past the cutoff it is unreachable. A
// linked sign-in identity, a native sign-in code issued since the cutoff, any
// sign of a member (address, password, login name, registration, billing,
// staff or test flags), and an erased or suspended account all keep the row.
const abandonedGuestWhere = `p.is_anonymous
   and p.account_status = 'active'
   and p.email is null and p.password_hash is null and p.username is null
   and p.registered_at is null and p.stripe_customer_id is null
   and not p.is_admin and not p.is_test
   and p.created_at < $1 and p.updated_at < $1
   and not exists (select 1 from public.auth_identities i where i.profile_id = p.id)
   and not exists (select 1 from public.auth_native_exchange_codes c
                    where c.profile_id = p.id and c.created_at >= $1)`

// guestPurgeDB is the slice of the pool PurgeAbandonedGuests needs.
type guestPurgeDB interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Begin(ctx context.Context) (pgx.Tx, error)
}

const (
	// A guest whose purge failed is skipped for guestPurgeRetryAfter, and for
	// good after guestPurgeMaxAttempts, so one bad row cannot hold up the rest.
	guestPurgeMaxAttempts = 3
	guestPurgeRetryAfter  = 24 * time.Hour
	guestPurgeErrorBytes  = 500
)

// PurgeAbandonedGuests removes up to limit abandoned guest profiles, oldest
// first, and reports how many went. Each runs the erasure plan and then deletes
// the profiles row in its own transaction, so whatever the guest made goes the
// way an erased account's data does, including the board bodies no foreign key
// reaches. The match is re-checked under the row lock, so a guest who signed up
// after being listed is left alone. A guest that fails is recorded in
// public.guest_purge_failures and the batch goes on; only a batch in which
// every guest failed, or a failure the ledger cannot record, returns an error.
func PurgeAbandonedGuests(ctx context.Context, db guestPurgeDB, plan *privacy.Registry, cutoff time.Time, limit int) (int64, error) {
	rows, err := db.Query(ctx, `select p.id from public.profiles p where `+abandonedGuestWhere+`
   and not exists (select 1 from public.guest_purge_failures f
                    where f.profile_id = p.id
                      and (f.attempts >= $3 or f.last_failed_at > now() - $4::int * interval '1 second'))
 order by p.created_at limit $2`, cutoff, limit, guestPurgeMaxAttempts, int(guestPurgeRetryAfter/time.Second))
	if err != nil {
		return 0, err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[pgtype.UUID])
	if err != nil {
		return 0, err
	}
	var purged int64
	var failed []string
	var firstErr error
	for _, id := range ids {
		ok, err := purgeAbandonedGuest(ctx, db, plan, id, cutoff)
		if err == nil {
			if ok {
				purged++
			}
			continue
		}
		if ctx.Err() != nil {
			return purged, ctx.Err()
		}
		if recErr := recordGuestPurgeFailure(ctx, db, id, err); recErr != nil {
			return purged, fmt.Errorf("purge guest %s: %w (and recording the failure: %v)", id.String(), err, recErr)
		}
		slog.WarnContext(ctx, "retention: guest purge failed; skipping it", "profile", id.String(), "error", err)
		failed = append(failed, id.String())
		if firstErr == nil {
			firstErr = err
		}
	}
	if len(failed) > 0 && len(failed) == len(ids) {
		return purged, fmt.Errorf("purge guests: all %d failed (%s): %w", len(ids), strings.Join(failed, ", "), firstErr)
	}
	return purged, nil
}

func recordGuestPurgeFailure(ctx context.Context, db guestPurgeDB, id pgtype.UUID, cause error) error {
	_, err := db.Exec(ctx, `
insert into public.guest_purge_failures (profile_id, last_error) values ($1, $2)
on conflict (profile_id) do update
   set attempts = guest_purge_failures.attempts + 1, last_failed_at = now(), last_error = excluded.last_error`,
		id, audit.ClipUTF8(cause.Error(), guestPurgeErrorBytes))
	return err
}

func purgeAbandonedGuest(ctx context.Context, db guestPurgeDB, plan *privacy.Registry, id pgtype.UUID, cutoff time.Time) (bool, error) {
	tx, err := db.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	var locked int
	err = tx.QueryRow(ctx, `select 1 from public.profiles p where p.id = $2 and `+abandonedGuestWhere+`
 for update of p`, cutoff, id).Scan(&locked)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if err := plan.Erase(ctx, tx, id); err != nil {
		return false, err
	}
	if _, err := tx.Exec(ctx, `delete from public.profiles where id = $1`, id); err != nil {
		return false, err
	}
	return true, tx.Commit(ctx)
}
