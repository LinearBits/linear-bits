package profile

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

// Closure and export persistence. Kept beside the handler rather than folded
// into the Store interface — see AccountCloser.

// Execer is the slice of pgx.Tx the shared erasure step needs. The seam exists
// so the step can be unit-tested without a Postgres — the two callers are a
// repository method and an HTTP handler in another package, and neither is
// reachable from a test that does not have a seeded database.
type Execer interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

// feedbackScreenshotDeleteSQL and feedbackContactScrubSQL scrub the personal
// data a support report carries. Each takes the profile id as $1. They are named
// constants rather than an inline list because erasure_plan.go carries them as
// the classification for public.product_feedback, and a second copy of this SQL
// is exactly the drift this file exists to prevent.
const (
	// The report itself is kept: the bug it describes is still real and the
	// thread may be mid-conversation. Everything identifying on it is not.
	//
	// The attached screenshot goes first. It is a picture of their screen — the
	// most sensitive thing this account ever gave us — and there is no
	// operational reason to hold one for somebody who has left.
	feedbackScreenshotDeleteSQL = `delete from crm_ops.product_feedback_screenshots
       where feedback_id in (select id from crm_ops.tickets where reporter_profile_id = $1)`

	// contact_email is the address they typed: unreachable now and PII either
	// way. Clearing reporter_profile_id detaches the report from the erased
	// account, and clearing allow_contact stops an operator reply being posted
	// to an erased account. client_ip and user_agent were captured with the
	// report and are personal data exactly as they are on a crash report; both
	// columns are NOT NULL, so they are blanked, not nulled.
	feedbackContactScrubSQL = `update crm_ops.tickets
        set contact_email = '', allow_contact = false, client_ip = '', user_agent = '',
            reporter_profile_id = null, updated_at = now()
      where reporter_profile_id = $1
        and (reporter_profile_id is not null or contact_email <> '' or allow_contact or client_ip <> '' or user_agent <> '')`
)

// ErasureReady reports whether AnonymizeProfile can run: it needs the RLS
// bypass pool, so callers check before deleting anything that cannot be
// restored (stored files, provider grants).
func (r *Repository) ErasureReady(ctx context.Context) error {
	_, err := r.db.BypassPool(ctx)
	return err
}

// AnonymizeProfile scrubs PII in place.
//
// The profiles UPDATE is identical to the admin erasure SQL on purpose, and
// everything after it is EraseProfileData — the same plan the operator path
// runs. Two erasure paths that scrub different tables is how a "deleted" account
// ends up still holding a résumé six months later, which is what the two
// hand-maintained lists this replaced actually did.
func (r *Repository) AnonymizeProfile(ctx context.Context, profileID string) (bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	// Erasure reaches the member's rows in every tenant: the RLS bypass pool.
	bypass, err := r.db.BypassPool(ctx)
	if err != nil {
		return false, err
	}
	tx, err := bypass.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	var isAnon bool
	var accountStatus string
	if err := tx.QueryRow(ctx, `select is_anonymous, account_status from public.profiles where id = $1 for update`, uid).Scan(&isAnon, &accountStatus); err != nil {
		if database.IsNoRows(err) {
			return false, nil
		}
		return false, err
	}
	if isAnon && accountStatus == "suspended" {
		return false, nil
	}
	if err := EraseUnclaimedCompInvitations(ctx, tx, uid); err != nil {
		return false, err
	}
	if err := r.plan.EraseBeforeProfileScrub(ctx, tx, uid); err != nil {
		return false, err
	}
	if _, err := tx.Exec(ctx, `
update public.profiles
set email = null, username = null, display_name = 'Deleted user', password_hash = null,
    openai_api_key_enc = null, session_token = null, settings = '{}'::jsonb,
    is_admin = false, admin_role = null, admin_modules = '{}'::jsonb, is_anonymous = true,
    email_verified_at = null, stripe_customer_id = null, stripe_subscription_id = null,
    plan_id = 'free', subscription_status = 'none', current_period_end = null,
    billing_price_book = 'standard', billing_interval = null,
    subscription_cancel_at_period_end = false, subscription_cancel_at = null,
    access_revoked_through = null, company_access_until = null,
    terms_version = null, terms_accepted_at = null,
    avatar_seed = md5(random()::text), personal_tenant_id = kernel.system_tenant_id(),
    account_status = 'suspended', suspended_at = now(),
    suspension_reason = 'Self-service GDPR erasure', suspended_by_profile_id = null,
    session_epoch = session_epoch + 1, updated_at = now()
where id = $1`, uid); err != nil {
		return false, err
	}
	if err := r.plan.Erase(ctx, tx, uid); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

func (r *Repository) RecordClosureAudit(ctx context.Context, profileID, summary string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	// actor and record are the same person: they closed their own account. The
	// row is written after the erasure committed, so it must hold no more than
	// the erasure plan leaves on this person's audit rows: actor_profile_id keeps
	// the trail joinable, and actor_email — which the plan clears as a direct
	// identifier — stays null. Writing the address here restored, permanently,
	// the one identifier the request had just removed. The IP and user agent
	// stay null for the same reason: the plan blanks them as personal data.
	_, err = r.db.Pool().Exec(ctx, closureAuditInsertSQL, uid, profileID, summary)
	return err
}

const closureAuditInsertSQL = `
insert into kernel.audit_logs
  (tenant_id, source_domain, actor_profile_id, actor_id, actor_email, user_email, actor_role, role_type,
   action, resource, record_id, entity_id, summary, ip_address, user_agent)
values (kernel.system_tenant_id(), 'pad_admin', $1::uuid, $1::text, null, null, 'self', 'self',
   'anonymize', 'profiles', $2, $2, $3, null, null)`

// ExportProfileData assembles the portability payload.
//
// Every query is scoped to one account. A data export must include all of its
// rows, including older history, so a successful response is never truncated.
func (r *Repository) ExportProfileData(ctx context.Context, profileID string) (map[string]any, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	// Portability export must read the member's own rows across every tenant
	// (e.g. billing refunds, support tickets, appointments) without silently
	// omitting non-system-tenant rows under RLS.
	pool, err := r.db.BypassPool(ctx)
	if err != nil {
		return nil, err
	}
	out := map[string]any{}

	var (
		email, displayName, planID, subStatus string
		xp, level                             int
		createdAt                             any
		settings                              []byte
		emailVerified                         bool
	)
	if err := pool.QueryRow(ctx, `
select coalesce(email, ''), coalesce(display_name, ''), coalesce(plan_id, 'free'),
       coalesce(subscription_status, 'none'), coalesce(xp, 0), coalesce(level, 0),
       created_at, coalesce(settings, '{}'::jsonb), email_verified_at is not null
from public.profiles where id = $1`, uid).Scan(
		&email, &displayName, &planID, &subStatus, &xp, &level, &createdAt, &settings,
		&emailVerified); err != nil {
		return nil, err
	}
	out["account"] = map[string]any{
		"email": email, "display_name": displayName, "created_at": createdAt,
		"xp": xp, "level": level,
	}
	out["billing"] = map[string]any{"plan_id": planID, "subscription_status": subStatus}
	out["settings"] = rawJSON(settings)

	if tickets, err := r.exportSupportTicketsWithPool(ctx, pool, profileID); err != nil {
		return nil, err
	} else {
		out["support_requests"] = tickets
	}

	// Not `err == nil`: a failure here used to be swallowed, so a portability
	// request that hit a broken query returned 200 with the account block and
	// nothing else. A silently truncated export is indistinguishable from an
	// account that did nothing, which is the one thing an export must never say.
	learn, err := r.exportLearnDataWithPool(ctx, pool, profileID)
	if err != nil {
		return nil, err
	}
	for k, v := range learn {
		out[k] = v
	}

	// Fail the export when a configured Jobs archive cannot be read.
	if err := r.mergeLegacyJobsExport(ctx, out, profileID, JobsLinkEmail(email, emailVerified)); err != nil {
		return nil, err
	}

	return out, nil
}

func (r *Repository) exportLearnData(ctx context.Context, profileID string) (map[string]any, error) {
	pool, err := r.db.BypassPool(ctx)
	if err != nil {
		return nil, err
	}
	return r.exportLearnDataWithPool(ctx, pool, profileID)
}

func (r *Repository) exportLearnDataWithPool(ctx context.Context, pool exportQuerier, profileID string) (map[string]any, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	if r.plan == nil {
		return nil, errors.New("no account-data plan is configured, so the export would be incomplete")
	}
	queries := r.plan.ExportQueries()
	present, err := privacy.PresentTables(ctx, pool, privacy.OptionalExportTables(queries))
	if err != nil {
		return nil, err
	}
	out := map[string]any{}
	for _, query := range privacy.RunnableExportQueries(queries, present) {
		rows, err := exportRowsFrom(ctx, pool, uid, query.SQL)
		if err != nil {
			return nil, fmt.Errorf("export %s: %w", query.Table, err)
		}
		if len(rows) > 0 {
			out[query.Key] = rows
		}
	}
	return out, nil
}

type exportQuerier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

// exportRowsFrom runs one export query and returns its rows as maps keyed by
// column name. Reading the column names off the result rather than restating
// them in Go is what keeps a query and its scan targets from drifting apart, and
// it is why adding a table to exportQueries is a one-line change.
func exportRowsFrom(ctx context.Context, q exportQuerier, uid any, sql string) ([]map[string]any, error) {
	rows, err := q.Query(ctx, sql, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	fields := rows.FieldDescriptions()
	out := make([]map[string]any, 0, 16)
	for rows.Next() {
		values, err := rows.Values()
		if err != nil {
			return nil, err
		}
		row := make(map[string]any, len(fields))
		for i, field := range fields {
			if i < len(values) {
				row[field.Name] = exportValue(values[i])
			}
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

// exportValue turns the pgx decodings that have no JSON form of their own into
// the text Postgres would print: a uuid decodes to [16]byte (an array of
// numbers in JSON) and a time-of-day to a struct of microseconds.
func exportValue(value any) any {
	switch v := value.(type) {
	case [16]byte:
		return pgtype.UUID{Bytes: v, Valid: true}.String()
	case pgtype.Time:
		if !v.Valid {
			return nil
		}
		seconds := v.Microseconds / 1_000_000
		text := fmt.Sprintf("%02d:%02d:%02d", seconds/3600, seconds/60%60, seconds%60)
		if micros := v.Microseconds % 1_000_000; micros != 0 {
			text += strings.TrimRight(fmt.Sprintf(".%06d", micros), "0")
		}
		return text
	}
	return value
}

const exportSupportTicketsSQL = `
select f.id::text, f.reference, f.kind, f.status, f.subject, f.description,
       coalesce(f.resolution, ''), f.created_at,
       coalesce(
         (select json_agg(json_build_object(
             'author', case when x.author_role = 'operator' then 'support' else 'you' end,
             'body', x.body, 'at', x.created_at) order by x.created_at)
          from crm_ops.ticket_comments x
          where x.ticket_id = f.id
            and not coalesce(x.internal, false)
            and not coalesce(x.voided, false)
            and not coalesce(x.archived, false)), '[]'::json)
from crm_ops.tickets f
where f.ticket_origin = 'product_feedback'
  and f.reporter_profile_id = $1
order by f.created_at desc`

// exportSupportTickets returns the person's own reports with their public threads —
// internal staff notes, voided replies, and archived replies are excluded.
func (r *Repository) exportSupportTickets(ctx context.Context, profileID string) ([]map[string]any, error) {
	pool, err := r.db.BypassPool(ctx)
	if err != nil {
		return nil, err
	}
	return r.exportSupportTicketsWithPool(ctx, pool, profileID)
}

func (r *Repository) exportSupportTicketsWithPool(ctx context.Context, pool exportQuerier, profileID string) ([]map[string]any, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := pool.Query(ctx, exportSupportTicketsSQL, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]map[string]any, 0, 16)
	for rows.Next() {
		var (
			id, reference, kind, status, subject, message, resolution string
			createdAt                                                 any
			replies                                                   []byte
		)
		if err := rows.Scan(&id, &reference, &kind, &status, &subject, &message,
			&resolution, &createdAt, &replies); err != nil {
			return nil, err
		}
		row := map[string]any{
			"reference": reference, "kind": kind, "status": status,
			"subject": subject, "message": message, "created_at": createdAt,
			"replies": rawJSON(replies),
		}
		if resolution != "" {
			row["resolution"] = resolution
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

// rawJSON hands stored jsonb straight through instead of round-tripping it
// into Go maps and back, which would reorder keys and lose numeric precision.
func rawJSON(b []byte) any {
	if len(b) == 0 {
		return nil
	}
	return jsonRaw(b)
}

type jsonRaw []byte

func (j jsonRaw) MarshalJSON() ([]byte, error) { return j, nil }
