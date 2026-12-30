package entitlement

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

var (
	ErrAdminGrantInvalid     = entitlementkit.ErrAdminGrantInvalid
	ErrAdminGrantNotFound    = entitlementkit.ErrAdminGrantNotFound
	ErrAdminGrantNotActive   = entitlementkit.ErrAdminGrantNotActive
	ErrAdminGrantWrongSource = entitlementkit.ErrAdminGrantWrongSource
	ErrAdminGrantLegacyMeter = entitlementkit.ErrAdminGrantLegacyMeter
	ErrAdminGrantKeyReused   = entitlementkit.ErrAdminGrantKeyReused
)

type AdminGrantMutation = entitlementkit.AdminGrantMutation

type AdminGrantAudit = entitlementkit.AdminGrantAudit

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
	dbtx database.DBTX,
	catalog CatalogSource,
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
select g.id::text, coalesce(g.entitlement_key, '')
from billing.grants g
where g.profile_id = $1 and g.source_kind = $2 and g.entitlement_key = $3
  and g.revoked_at is null and (g.expires_at is null or g.expires_at > now())
order by g.created_at, g.id
for update of g`, pid, GrantAdmin, p.EntitlementKey)
	case p.ContentRefType != "" && p.ContentRefID != "":
		rows, err = q.Query(ctx, `
select g.id::text, ''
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
	keys := make([]string, 0)
	seen := make(map[string]bool)
	for rows.Next() {
		var prior lockedAdminGrant
		if err := rows.Scan(&prior.ID, &prior.EntitlementKey); err != nil {
			return nil, err
		}
		if prior.EntitlementKey != "" && !seen[prior.EntitlementKey] {
			seen[prior.EntitlementKey] = true
			keys = append(keys, prior.EntitlementKey)
		}
		replaced = append(replaced, prior)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(keys) > 0 {
		if catalog == nil {
			return nil, ErrCatalogSourceUnavailable
		}
		kinds, err := catalog.EntitlementKinds(ctx, dbtx, keys)
		if err != nil {
			return nil, err
		}
		for i := range replaced {
			replaced[i].EntitlementKind = kinds[replaced[i].EntitlementKey]
		}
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

func (e *Engine) lockAdminGrantProfile(ctx context.Context, tx pgx.Tx, pid pgtype.UUID) error {
	if e == nil || e.profileLocker == nil {
		return ErrProfileLockerUnavailable
	}
	exists, err := e.profileLocker.LockProfileForUpdate(ctx, tx, pid)
	if err != nil {
		return err
	}
	if !exists {
		return fmt.Errorf("%w: profile does not exist", ErrAdminGrantInvalid)
	}
	return nil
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
	if e == nil || !e.hasLedger {
		return AdminGrantMutation{}, fmt.Errorf("engine unavailable")
	}

	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return AdminGrantMutation{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := e.lockAdminGrantProfile(ctx, tx, pid); err != nil {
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
		if e.catalogSource == nil {
			return AdminGrantMutation{}, ErrCatalogSourceUnavailable
		}
		var found bool
		entitlementKind, found, err = e.catalogSource.EntitlementKind(ctx, tx, p.EntitlementKey)
		if err != nil {
			return AdminGrantMutation{}, err
		}
		if !found {
			return AdminGrantMutation{}, fmt.Errorf("%w: unknown entitlement", ErrAdminGrantInvalid)
		}
		if entitlementKind == "meter" && p.MeterAmount == nil {
			return AdminGrantMutation{}, fmt.Errorf("%w: meter entitlement requires amount", ErrAdminGrantInvalid)
		}
		if entitlementKind != "meter" && p.MeterAmount != nil {
			return AdminGrantMutation{}, fmt.Errorf("%w: amount is only valid for meter entitlements", ErrAdminGrantInvalid)
		}
	}

	replace := p.Replace || (p.EntitlementKey != "" && p.MeterAmount == nil)
	replaced, err := queryPriorAdminGrantsForReplace(ctx, tx, tx, e.catalogSource, pid, p, replace)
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
	}
	if len(mutation.ReplacedGrantIDs) > 0 {
		if _, err := tx.Exec(ctx, `
update billing.grants
set revoked_at = now(), revocation_reason = $2,
    revoked_by_profile_id = nullif($3, '')::uuid
where id = any($1::uuid[]) and revoked_at is null`, mutation.ReplacedGrantIDs, "Replaced by admin grant "+id, p.ActorProfileID); err != nil {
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
	if e == nil || !e.hasLedger {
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
	if err := e.lockAdminGrantProfile(ctx, tx, pid); err != nil {
		return AdminGrantMutation{}, err
	}

	var sourceKind, entitlementKey, contentRefType, contentRefID, entitlementKind string
	var expiresAt, revokedAt *time.Time
	err = tx.QueryRow(ctx, `
select g.source_kind, coalesce(g.entitlement_key, ''), coalesce(g.content_ref_type, ''),
       coalesce(g.content_ref_id, ''), g.expires_at, g.revoked_at
from billing.grants g
where g.id = $1
for update of g`, gid).Scan(
		&sourceKind, &entitlementKey, &contentRefType, &contentRefID,
		&expiresAt, &revokedAt,
	)
	if database.IsNoRows(err) {
		return AdminGrantMutation{}, ErrAdminGrantNotFound
	}
	if err != nil {
		return AdminGrantMutation{}, err
	}
	if entitlementKey != "" {
		if e.catalogSource == nil {
			return AdminGrantMutation{}, ErrCatalogSourceUnavailable
		}
		entitlementKind, _, err = e.catalogSource.EntitlementKind(ctx, tx, entitlementKey)
		if err != nil {
			return AdminGrantMutation{}, err
		}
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
