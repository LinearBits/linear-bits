package entitlement

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/pgtext"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

var (
	ErrAdminGrantInvalid     = errors.New("invalid admin grant")
	ErrAdminGrantNotFound    = errors.New("admin grant not found")
	ErrAdminGrantNotActive   = errors.New("admin grant is not active")
	ErrAdminGrantWrongSource = errors.New("only admin grants can be revoked")
	ErrAdminGrantLegacyMeter = errors.New("meter grant has no durable operation reference")
	// ErrAdminGrantKeyReused means an Idempotency-Key already created a grant
	// with different terms. Answering with the first grant would tell the
	// operator that a grant they never made had landed.
	ErrAdminGrantKeyReused = errors.New("idempotency key was already used for a different grant")
)

type AdminGrantMutation struct {
	ID                  string
	ProfileID           string
	EntitlementKey      string
	ContentRefType      string
	ContentRefID        string
	Reason              string
	RevocationReason    string
	RevokedAt           time.Time
	MeterAmount         int
	ReversedMeterAmount int
	ReplacedGrantIDs    []string
	// Replayed is set when OperationRef matched an earlier grant: the
	// mutation describes that grant and nothing was written this time.
	Replayed bool
}

type AdminGrantAudit func(context.Context, pgx.Tx, AdminGrantMutation) error

type lockedAdminGrant struct {
	ID              string
	EntitlementKey  string
	EntitlementKind string
	// UnspentOnly limits the reversal to what is left of the grant: the amount
	// granted less what the meter spent between the grant and its expiry. Set
	// for an expiry, which nobody chose; a replace or an operator's revoke takes
	// back the whole grant as far as the balance allows.
	UnspentOnly bool
}

// nonSpendDebitReasons are ledger debits that are not the member spending: a
// period claim trimming carried-over allowance, and reversals of grants or
// purchases. An expiring grant is never charged for these.
var nonSpendDebitReasons = append(append([]string{}, allowanceClaimReasons...),
	"admin_grant_revoke", "refund", "dispute")

func adminGrantOperationRef(id string) string { return "admin-grant:" + id }

type adminGrantRowsQuerier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

func queryPriorAdminGrantsForReplace(
	ctx context.Context,
	q adminGrantRowsQuerier,
	pid pgtype.UUID,
	p AdminCreateGrantParams,
	replace bool,
) ([]lockedAdminGrant, error) {
	replaced := make([]lockedAdminGrant, 0)
	if !replace {
		return replaced, nil
	}
	var (
		rows pgx.Rows
		err  error
	)
	switch {
	case p.EntitlementKey != "":
		rows, err = q.Query(ctx, `
select g.id::text, coalesce(g.entitlement_key, ''), coalesce(e.kind, '')
from billing.grants g
left join billing.entitlements e on e.key = g.entitlement_key
where g.profile_id = $1 and g.source_kind = $2 and g.entitlement_key = $3
  and g.revoked_at is null and (g.expires_at is null or g.expires_at > now())
order by g.created_at, g.id
for update of g`, pid, GrantAdmin, p.EntitlementKey)
	case p.ContentRefType != "" && p.ContentRefID != "":
		rows, err = q.Query(ctx, `
select g.id::text, '', ''
from billing.grants g
where g.profile_id = $1 and g.source_kind = $2
  and g.content_ref_type = $3 and g.content_ref_id = $4
  and g.revoked_at is null and (g.expires_at is null or g.expires_at > now())
order by g.created_at, g.id
for update of g`, pid, GrantAdmin, p.ContentRefType, p.ContentRefID)
	default:
		return replaced, nil
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var prior lockedAdminGrant
		if err := rows.Scan(&prior.ID, &prior.EntitlementKey, &prior.EntitlementKind); err != nil {
			return nil, err
		}
		replaced = append(replaced, prior)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return replaced, nil
}

func validateAdminGrantActor(id string) error {
	if strings.TrimSpace(id) == "" {
		return nil
	}
	if _, err := ParseUUID(id); err != nil {
		return fmt.Errorf("%w: actor profile id", ErrAdminGrantInvalid)
	}
	return nil
}

func lockAdminGrantProfile(ctx context.Context, tx pgx.Tx, pid pgtype.UUID) error {
	var exists int
	err := tx.QueryRow(ctx, `select 1 from public.profiles where id = $1 for update`, pid).Scan(&exists)
	if database.IsNoRows(err) {
		return fmt.Errorf("%w: profile does not exist", ErrAdminGrantInvalid)
	}
	return err
}

// findAdminGrantByOperationRef returns the grant an earlier request with the
// same operation ref wrote, or nil. The meter amount is read back from that
// grant's own ledger credit, because the grant row does not store it.
func findAdminGrantByOperationRef(ctx context.Context, tx pgx.Tx, ref string) (*AdminGrantMutation, error) {
	if ref == "" {
		return nil, nil
	}
	var m AdminGrantMutation
	var meter int32
	err := tx.QueryRow(ctx, `
select g.id::text, g.profile_id::text, coalesce(g.entitlement_key, ''),
       coalesce(g.content_ref_type, ''), coalesce(g.content_ref_id, ''), coalesce(g.source_id, ''),
       coalesce((
         select sum(l.delta) filter (where l.delta > 0)
         from billing.meter_ledger l
         where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
           and l.reason = 'admin_grant' and l.ref_id = 'admin-grant:' || g.id::text
       ), 0)::int
from billing.grants g
where g.operation_ref = $1`, ref).Scan(
		&m.ID, &m.ProfileID, &m.EntitlementKey, &m.ContentRefType, &m.ContentRefID, &m.Reason, &meter,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	m.MeterAmount = int(meter)
	m.Replayed = true
	return &m, nil
}

// matchesAdminGrantIntent reports whether a retry asks for the grant its key
// first created. The key covers account, target and meter amount; the reason
// is free text and may be reworded between attempts.
func matchesAdminGrantIntent(prior *AdminGrantMutation, p AdminCreateGrantParams) bool {
	amount := 0
	if p.MeterAmount != nil {
		amount = *p.MeterAmount
	}
	return strings.EqualFold(prior.ProfileID, p.ProfileID) &&
		prior.EntitlementKey == p.EntitlementKey &&
		prior.ContentRefType == p.ContentRefType &&
		prior.ContentRefID == p.ContentRefID &&
		prior.MeterAmount == amount
}

func (e *Engine) AdminCreateGrantWithAudit(
	ctx context.Context,
	p AdminCreateGrantParams,
	audit AdminGrantAudit,
) (AdminGrantMutation, error) {
	p.ProfileID = strings.TrimSpace(p.ProfileID)
	p.ActorProfileID = strings.TrimSpace(p.ActorProfileID)
	p.EntitlementKey = strings.TrimSpace(p.EntitlementKey)
	p.ContentRefType = strings.TrimSpace(p.ContentRefType)
	p.ContentRefID = strings.TrimSpace(p.ContentRefID)
	p.Reason = strings.TrimSpace(pgtext.Text(p.Reason))
	p.OperationRef = strings.TrimSpace(p.OperationRef)
	if p.ProfileID == "" || p.Reason == "" {
		return AdminGrantMutation{}, fmt.Errorf("%w: profile and reason are required", ErrAdminGrantInvalid)
	}
	if (p.ContentRefType == "") != (p.ContentRefID == "") {
		return AdminGrantMutation{}, fmt.Errorf("%w: content reference type and id are both required", ErrAdminGrantInvalid)
	}
	if p.EntitlementKey == "" && p.ContentRefID == "" {
		return AdminGrantMutation{}, fmt.Errorf("%w: entitlement or content reference is required", ErrAdminGrantInvalid)
	}
	if p.EntitlementKey != "" && p.ContentRefID != "" {
		return AdminGrantMutation{}, fmt.Errorf("%w: choose an entitlement or content reference", ErrAdminGrantInvalid)
	}
	if p.MeterAmount != nil && (*p.MeterAmount <= 0 || *p.MeterAmount > MaxMeterBalance) {
		return AdminGrantMutation{}, fmt.Errorf("%w: meter amount must be between 1 and %d", ErrAdminGrantInvalid, MaxMeterBalance)
	}
	if err := validateAdminGrantActor(p.ActorProfileID); err != nil {
		return AdminGrantMutation{}, err
	}
	pid, err := ParseUUID(p.ProfileID)
	if err != nil {
		return AdminGrantMutation{}, fmt.Errorf("%w: profile id", ErrAdminGrantInvalid)
	}
	if e == nil || e.db == nil {
		return AdminGrantMutation{}, fmt.Errorf("engine unavailable")
	}

	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return AdminGrantMutation{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockAdminGrantProfile(ctx, tx, pid); err != nil {
		return AdminGrantMutation{}, err
	}
	// The profile row is locked, so two requests carrying one key for this
	// account run in turn and the second finds the first one's grant here. A
	// replay writes nothing: no grant, no meter credit, no audit row.
	prior, err := findAdminGrantByOperationRef(ctx, tx, p.OperationRef)
	if err != nil {
		return AdminGrantMutation{}, err
	}
	if prior != nil {
		if !matchesAdminGrantIntent(prior, p) {
			return AdminGrantMutation{}, ErrAdminGrantKeyReused
		}
		return *prior, nil
	}

	entitlementKind := ""
	if p.EntitlementKey != "" {
		err = tx.QueryRow(ctx, `select kind from billing.entitlements where key = $1`, p.EntitlementKey).Scan(&entitlementKind)
		if database.IsNoRows(err) {
			return AdminGrantMutation{}, fmt.Errorf("%w: unknown entitlement", ErrAdminGrantInvalid)
		}
		if err != nil {
			return AdminGrantMutation{}, err
		}
		if entitlementKind == "meter" && p.MeterAmount == nil {
			return AdminGrantMutation{}, fmt.Errorf("%w: meter entitlement requires amount", ErrAdminGrantInvalid)
		}
		if entitlementKind != "meter" && p.MeterAmount != nil {
			return AdminGrantMutation{}, fmt.Errorf("%w: amount is only valid for meter entitlements", ErrAdminGrantInvalid)
		}
	}

	replace := p.Replace || (p.EntitlementKey != "" && p.MeterAmount == nil)
	replaced, err := queryPriorAdminGrantsForReplace(ctx, tx, pid, p, replace)
	if err != nil {
		return AdminGrantMutation{}, err
	}

	var id string
	if err := tx.QueryRow(ctx, `select gen_random_uuid()::text`).Scan(&id); err != nil {
		return AdminGrantMutation{}, err
	}
	mutation := AdminGrantMutation{
		ID: id, ProfileID: p.ProfileID, EntitlementKey: p.EntitlementKey,
		ContentRefType: p.ContentRefType, ContentRefID: p.ContentRefID,
		Reason: p.Reason, ReplacedGrantIDs: make([]string, 0, len(replaced)),
	}
	for _, prior := range replaced {
		reversed, err := reverseAdminMeterGrantTx(ctx, tx, pid, prior)
		if err != nil {
			return AdminGrantMutation{}, err
		}
		mutation.ReversedMeterAmount += reversed
		mutation.ReplacedGrantIDs = append(mutation.ReplacedGrantIDs, prior.ID)
		if _, err := tx.Exec(ctx, `
update billing.grants
set revoked_at = now(), revocation_reason = $2,
    revoked_by_profile_id = nullif($3, '')::uuid
where id = $1::uuid and revoked_at is null`, prior.ID, "Replaced by admin grant "+id, p.ActorProfileID); err != nil {
			return AdminGrantMutation{}, err
		}
	}

	if _, err := tx.Exec(ctx, `
insert into billing.grants
  (id, profile_id, source_kind, source_id, entitlement_key, content_ref_type, content_ref_id,
   amount, starts_at, expires_at, stripe_ref, operation_ref)
values ($1::uuid,$2,$3,nullif($4,''),nullif($5,''),nullif($6,''),nullif($7,''),null,now(),$8,null,nullif($9,''))`,
		id, pid, GrantAdmin, p.Reason, p.EntitlementKey, p.ContentRefType, p.ContentRefID, p.ExpiresAt,
		p.OperationRef); err != nil {
		// The same key on a different account is not serialized by the
		// profile lock; the unique index refuses the second insert.
		if p.OperationRef != "" && database.IsUniqueViolation(err) {
			return AdminGrantMutation{}, ErrAdminGrantKeyReused
		}
		return AdminGrantMutation{}, err
	}
	if p.MeterAmount != nil {
		mutation.MeterAmount = *p.MeterAmount
		if err := adjustOnTx(ctx, tx, pid, p.EntitlementKey, *p.MeterAmount,
			"admin_grant", adminGrantOperationRef(id), ""); err != nil {
			if errors.Is(err, ErrMeterBalanceOverflow) {
				return AdminGrantMutation{}, fmt.Errorf("%w: %w", ErrAdminGrantInvalid, err)
			}
			return AdminGrantMutation{}, err
		}
	}

	if audit != nil {
		if err := audit(ctx, tx, mutation); err != nil {
			return AdminGrantMutation{}, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return AdminGrantMutation{}, err
	}
	e.InvalidateResolveCache(p.ProfileID)
	return mutation, nil
}

func (e *Engine) AdminRevokeGrant(
	ctx context.Context,
	grantID, actorProfileID, reason string,
	audit AdminGrantAudit,
) (AdminGrantMutation, error) {
	if e == nil || e.db == nil {
		return AdminGrantMutation{}, fmt.Errorf("engine unavailable")
	}
	grantID = strings.TrimSpace(grantID)
	actorProfileID = strings.TrimSpace(actorProfileID)
	reason = strings.TrimSpace(pgtext.Text(reason))
	if reason == "" {
		return AdminGrantMutation{}, fmt.Errorf("%w: revocation reason is required", ErrAdminGrantInvalid)
	}
	if err := validateAdminGrantActor(actorProfileID); err != nil {
		return AdminGrantMutation{}, err
	}
	gid, err := ParseUUID(grantID)
	if err != nil {
		return AdminGrantMutation{}, fmt.Errorf("%w: grant id", ErrAdminGrantInvalid)
	}

	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return AdminGrantMutation{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var profileID string
	err = tx.QueryRow(ctx, `select profile_id::text from billing.grants where id = $1`, gid).Scan(&profileID)
	if database.IsNoRows(err) {
		return AdminGrantMutation{}, ErrAdminGrantNotFound
	}
	if err != nil {
		return AdminGrantMutation{}, err
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return AdminGrantMutation{}, err
	}
	if err := lockAdminGrantProfile(ctx, tx, pid); err != nil {
		return AdminGrantMutation{}, err
	}

	var sourceKind, entitlementKey, contentRefType, contentRefID, entitlementKind string
	var expiresAt, revokedAt *time.Time
	err = tx.QueryRow(ctx, `
select g.source_kind, coalesce(g.entitlement_key, ''), coalesce(g.content_ref_type, ''),
       coalesce(g.content_ref_id, ''), coalesce(e.kind, ''), g.expires_at, g.revoked_at
from billing.grants g
left join billing.entitlements e on e.key = g.entitlement_key
where g.id = $1
for update of g`, gid).Scan(
		&sourceKind, &entitlementKey, &contentRefType, &contentRefID,
		&entitlementKind, &expiresAt, &revokedAt,
	)
	if database.IsNoRows(err) {
		return AdminGrantMutation{}, ErrAdminGrantNotFound
	}
	if err != nil {
		return AdminGrantMutation{}, err
	}
	if sourceKind != GrantAdmin {
		return AdminGrantMutation{}, ErrAdminGrantWrongSource
	}
	if revokedAt != nil || (expiresAt != nil && !expiresAt.After(time.Now().UTC())) {
		return AdminGrantMutation{}, ErrAdminGrantNotActive
	}

	revokedAtNow := time.Now().UTC()
	mutation := AdminGrantMutation{
		ID: grantID, ProfileID: profileID, EntitlementKey: entitlementKey,
		ContentRefType: contentRefType, ContentRefID: contentRefID,
		RevocationReason: reason, RevokedAt: revokedAtNow,
	}
	if entitlementKind == "meter" {
		mutation.ReversedMeterAmount, err = reverseAdminMeterGrantTx(ctx, tx, pid, lockedAdminGrant{
			ID: grantID, EntitlementKey: entitlementKey, EntitlementKind: entitlementKind,
		})
		if err != nil {
			return AdminGrantMutation{}, err
		}
	}
	if _, err := tx.Exec(ctx, `
update billing.grants
set revoked_at = $4, revocation_reason = $2,
    revoked_by_profile_id = nullif($3, '')::uuid
where id = $1`, gid, reason, actorProfileID, revokedAtNow); err != nil {
		return AdminGrantMutation{}, err
	}
	if audit != nil {
		if err := audit(ctx, tx, mutation); err != nil {
			return AdminGrantMutation{}, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return AdminGrantMutation{}, err
	}
	e.InvalidateResolveCache(profileID)
	return mutation, nil
}

// reverseExpiredAdminMeterGrants takes back, once, what is left of every admin
// meter grant on meterKey whose expires_at has passed: the reversal a revoke
// makes, which the grant row's expiry alone never did. The allowance paths run
// it before they claim or spend, so an expired credit is never spent.
func (e *Engine) reverseExpiredAdminMeterGrants(ctx context.Context, pid pgtype.UUID, meterKey string) error {
	rows, err := e.db.Pool().Query(ctx, `
select g.id::text from billing.grants g
where g.profile_id = $1 and g.entitlement_key = $2 and g.source_kind = $3
  and g.revoked_at is null and g.expires_at <= now()
  and exists (
    select 1 from billing.meter_ledger l
    where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
      and l.reason = 'admin_grant' and l.ref_id = 'admin-grant:' || g.id::text and l.delta > 0)
  and not exists (
    select 1 from billing.meter_ledger l
    where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
      and l.reason = 'admin_grant_revoke' and l.ref_id = 'admin-grant:' || g.id::text)`,
		pid, meterKey, GrantAdmin)
	if err != nil {
		return err
	}
	expired, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	for _, id := range expired {
		if err := e.reverseExpiredAdminMeterGrant(ctx, pid, meterKey, id); err != nil {
			return err
		}
	}
	return nil
}

func (e *Engine) reverseExpiredAdminMeterGrant(ctx context.Context, pid pgtype.UUID, meterKey, grantID string) error {
	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	// Locked so a concurrent revoke and this reversal run in turn; the
	// reversal's own ledger ref makes the loser a no-op.
	var locked int
	err = tx.QueryRow(ctx, `
select 1 from billing.grants where id = $1::uuid and revoked_at is null for update`, grantID).Scan(&locked)
	if database.IsNoRows(err) {
		return nil
	}
	if err != nil {
		return err
	}
	if _, err := reverseAdminMeterGrantTx(ctx, tx, pid, lockedAdminGrant{
		ID: grantID, EntitlementKey: meterKey, EntitlementKind: "meter", UnspentOnly: true,
	}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func reverseAdminMeterGrantTx(
	ctx context.Context,
	tx pgx.Tx,
	pid pgtype.UUID,
	grant lockedAdminGrant,
) (int, error) {
	if grant.EntitlementKind != "meter" {
		return 0, nil
	}
	ref := adminGrantOperationRef(grant.ID)
	var granted int32
	if err := tx.QueryRow(ctx, `
select coalesce(sum(delta) filter (where delta > 0), 0)::int
from billing.meter_ledger
where profile_id = $1 and meter_key = $2 and reason = 'admin_grant' and ref_id = $3`,
		pid, grant.EntitlementKey, ref).Scan(&granted); err != nil {
		return 0, err
	}
	if granted <= 0 {
		return 0, ErrAdminGrantLegacyMeter
	}
	var alreadyReversed bool
	if err := tx.QueryRow(ctx, `
select exists (
  select 1 from billing.meter_ledger
  where profile_id = $1 and meter_key = $2
    and reason = 'admin_grant_revoke' and ref_id = $3
)`, pid, grant.EntitlementKey, ref).Scan(&alreadyReversed); err != nil {
		return 0, err
	}
	if alreadyReversed {
		return 0, nil
	}
	var balance int32
	if err := tx.QueryRow(ctx, `
select balance from billing.meter_balances
where profile_id = $1 and meter_key = $2
for update`, pid, grant.EntitlementKey).Scan(&balance); err != nil {
		return 0, err
	}
	clawback := int(granted)
	if grant.UnspentOnly {
		// Spends carry no source, so an expiring grant is taken to be spent
		// first (it is the credit that runs out). Taking back the whole grant
		// charged a member twice for what they had already spent from it: on a
		// rolling-over wallet (learn_tokens) it ate their own allowance.
		// Each grant counts the spends since its own credit, so two overlapping
		// grants can both claim one spend, and a spend landing between the expiry
		// and this reversal (the allowance and wallet paths run it before they
		// spend) counts too: the error only ever leaves the member more, never
		// less.
		var spent int64
		if err := tx.QueryRow(ctx, `
select coalesce(-sum(l.delta), 0)::bigint
from billing.meter_ledger l
join billing.meter_ledger c
  on c.profile_id = l.profile_id and c.meter_key = l.meter_key
 and c.reason = 'admin_grant' and c.ref_id = $3 and c.delta > 0
where l.profile_id = $1 and l.meter_key = $2
  and l.delta < 0 and l.id > c.id
  and l.reason <> all($4::text[])`,
			pid, grant.EntitlementKey, ref, nonSpendDebitReasons).Scan(&spent); err != nil {
			return 0, err
		}
		clawback = int(max(int64(granted)-spent, 0))
	}
	if clawback > int(balance) {
		clawback = int(balance)
	}
	if clawback < 0 {
		clawback = 0
	}
	_, ok, err := adjustOnTxWithGrant(ctx, tx, pid, grant.EntitlementKey, -clawback,
		"admin_grant_revoke", ref, "", 0)
	if err != nil {
		return 0, err
	}
	if !ok {
		return 0, fmt.Errorf("meter reversal would make balance negative")
	}
	return clawback, nil
}
