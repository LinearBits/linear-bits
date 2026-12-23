package profile

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"
	"time"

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
		Owner:             "identity/profile",
		RoomDocClaimGuard: PersonalRoomClaimGuardSQL,
		RoomDocOwnedSQL:   PersonalOwnedRoomDocSQL,
		ErasureRules: slices.Concat(
			erasureIdentityRules,
			erasureFilesRules,
			erasureLearningRules,
			erasureDocumentRules,
			erasureSupportRules,
		),
		ExportQueries: slices.Concat(
			exportLearningStudyQueries,
			exportFilesQueries,
		),
		ExportExempt: exportIdentityExempt,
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

// VerifiedEmailQuerier reads the account's pre-erasure verified email inside
// the erasure transaction.
type VerifiedEmailQuerier interface {
	Execer
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// erasePreScrubByEmail reads the account's verified email before the profiles
// UPDATE clears it and runs every registered PreScrubEmailHook inside tx.
func (r *Repository) erasePreScrubByEmail(ctx context.Context, db VerifiedEmailQuerier, profileID any) error {
	if r == nil || len(r.preScrubEmailHooks) == 0 {
		return nil
	}
	var email string
	err := db.QueryRow(ctx, `
select lower(btrim(email))
  from public.profiles
 where id = $1
   and email_verified_at is not null
   and nullif(btrim(email), '') is not null`, profileID).Scan(&email)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("read verified email before erasure: %w", err)
	}
	for _, hook := range r.preScrubEmailHooks {
		if err := hook(ctx, db, email); err != nil {
			return err
		}
	}
	return nil
}

// GuestPurgeFailures persists retry state for abandoned guests whose erasure
// failed. Satisfied by admin.GuestPurgeFailureStore.
type GuestPurgeFailures interface {
	SkippedIDs(ctx context.Context, db interface {
		Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	}, maxAttempts int, retryAfter time.Duration) ([]pgtype.UUID, error)
	RecordFailure(ctx context.Context, db interface {
		Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	}, id pgtype.UUID, cause error) error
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
   and p.created_at < $1 and p.updated_at < $1`

// GuestPurgeOption configures PurgeAbandonedGuests with domain-owned filters.
type GuestPurgeOption func(*guestPurgeConfig)

type guestPurgeConfig struct {
	extraPredicates []string
}

// WithGuestAuthExclusionSQL appends a domain-owned SQL predicate (cutoff $1,
// profile alias p) preventing purge of profiles linked to auth identities or
// recent native exchange codes.
func WithGuestAuthExclusionSQL(predicate string) GuestPurgeOption {
	return func(c *guestPurgeConfig) {
		if p := strings.TrimSpace(predicate); p != "" {
			c.extraPredicates = append(c.extraPredicates, p)
		}
	}
}

func buildAbandonedGuestWhere(opts []GuestPurgeOption) string {
	var cfg guestPurgeConfig
	for _, opt := range opts {
		if opt != nil {
			opt(&cfg)
		}
	}
	if len(cfg.extraPredicates) == 0 {
		return abandonedGuestWhere
	}
	return abandonedGuestWhere + "\n   " + strings.Join(cfg.extraPredicates, "\n   ")
}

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
)

// PurgeAbandonedGuests removes up to limit abandoned guest profiles, oldest
// first, and reports how many went. Each runs the erasure plan and then deletes
// the profiles row in its own transaction, so whatever the guest made goes the
// way an erased account's data does, including the board bodies no foreign key
// reaches. The match is re-checked under the row lock, so a guest who signed up
// after being listed is left alone. A guest that fails is recorded through
// failures and the batch goes on; only a batch in which every guest failed, or
// a failure the ledger cannot record, returns an error.
func PurgeAbandonedGuests(ctx context.Context, db guestPurgeDB, plan *privacy.Registry, failures GuestPurgeFailures, cutoff time.Time, limit int, opts ...GuestPurgeOption) (int64, error) {
	where := buildAbandonedGuestWhere(opts)
	var skipIDs []pgtype.UUID
	if failures != nil {
		var err error
		skipIDs, err = failures.SkippedIDs(ctx, db, guestPurgeMaxAttempts, guestPurgeRetryAfter)
		if err != nil {
			return 0, err
		}
	}
	if skipIDs == nil {
		skipIDs = []pgtype.UUID{}
	}
	rows, err := db.Query(ctx, `select p.id from public.profiles p where `+where+`
   and not (p.id = any($3::uuid[]))
 order by p.created_at limit $2`, cutoff, limit, skipIDs)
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
		ok, err := purgeAbandonedGuest(ctx, db, plan, where, id, cutoff)
		if err == nil {
			if ok {
				purged++
			}
			continue
		}
		if ctx.Err() != nil {
			return purged, ctx.Err()
		}
		if failures != nil {
			if recErr := failures.RecordFailure(ctx, db, id, err); recErr != nil {
				return purged, fmt.Errorf("purge guest %s: %w (and recording the failure: %v)", id.String(), err, recErr)
			}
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

func purgeAbandonedGuest(ctx context.Context, db guestPurgeDB, plan *privacy.Registry, where string, id pgtype.UUID, cutoff time.Time) (bool, error) {
	tx, err := db.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	var locked int
	err = tx.QueryRow(ctx, `select 1 from public.profiles p where p.id = $2 and `+where+`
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
