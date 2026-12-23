package profile

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

// LockProfileForUpdate locks the profile row inside the caller's transaction
// and reports whether the row exists.
func (BillingProfileStore) LockProfileForUpdate(ctx context.Context, q database.DBTX, uid pgtype.UUID) (bool, error) {
	var exists int
	err := q.QueryRow(ctx, `select 1 from public.profiles where id = $1 for update`, uid).Scan(&exists)
	if database.IsNoRows(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

// SearchProfileIDs returns profile IDs whose display_name or email matches the
// already LIKE-escaped pattern escapedQuery.
func (BillingProfileStore) SearchProfileIDs(ctx context.Context, q database.DBTX, escapedQuery string) ([]string, error) {
	rows, err := q.Query(ctx, `
select id::text
from public.profiles
where display_name ilike '%' || $1 || '%'
   or email ilike '%' || $1 || '%'`, escapedQuery)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// PersonalTenantScope resolves the tenant_id and company_id for a profile,
// falling back to kernel.system_tenant_id() / kernel.system_company_id() when
// the profile is absent or uses the system tenant.
func (BillingProfileStore) PersonalTenantScope(ctx context.Context, q database.DBTX, uid pgtype.UUID) (pgtype.UUID, string, error) {
	var tenantID pgtype.UUID
	var companyID string
	err := q.QueryRow(ctx, `
select
  coalesce((select p.personal_tenant_id from public.profiles p where p.id = $1::uuid), kernel.system_tenant_id()),
  coalesce((select p.personal_tenant_id::text from public.profiles p where p.id = $1::uuid and p.personal_tenant_id <> kernel.system_tenant_id()), kernel.system_company_id())`,
		uid,
	).Scan(&tenantID, &companyID)
	return tenantID, companyID, err
}

// PersonalTenantID resolves a profile's personal_tenant_id (or
// kernel.system_tenant_id() when profileID is empty or missing).
func (BillingProfileStore) PersonalTenantID(ctx context.Context, q database.DBTX, profileID string) (pgtype.UUID, error) {
	var uid pgtype.UUID
	if trimmed := strings.TrimSpace(profileID); trimmed != "" {
		parsed, err := database.ParseUUID(trimmed)
		if err == nil {
			uid = parsed
		}
	}
	var tenantID pgtype.UUID
	err := q.QueryRow(ctx, `
select coalesce((select p.personal_tenant_id from public.profiles p where p.id = $1::uuid), kernel.system_tenant_id())`,
		uid,
	).Scan(&tenantID)
	return tenantID, err
}

// PersonalRoomCodeClaimedByOther reports whether any profile (other than
// excludeProfileID when non-empty) holds roomCode as its personal_room_code.
func (BillingProfileStore) PersonalRoomCodeClaimedByOther(ctx context.Context, q database.DBTX, roomCode, excludeProfileID string) (bool, error) {
	var exclude pgtype.UUID
	if trimmed := strings.TrimSpace(excludeProfileID); trimmed != "" {
		parsed, err := database.ParseUUID(trimmed)
		if err == nil {
			exclude = parsed
		}
	}
	var claimed bool
	err := q.QueryRow(ctx, `
select exists (
  select 1 from public.profiles p
  where p.personal_room_code = $1
    and ($2::uuid is null or p.id <> $2::uuid)
)`, roomCode, exclude).Scan(&claimed)
	return claimed, err
}

// FilterPersonalRoomCodes returns the subset of candidates claimed as a
// personal_room_code on any profile row.
func (BillingProfileStore) FilterPersonalRoomCodes(ctx context.Context, q database.DBTX, candidates []string) (map[string]bool, error) {
	out := make(map[string]bool)
	if len(candidates) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select distinct personal_room_code
from public.profiles
where personal_room_code = any($1::text[])`, candidates)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var code string
		if err := rows.Scan(&code); err != nil {
			return nil, err
		}
		out[code] = true
	}
	return out, rows.Err()
}

// PersonalRoomClaimGuardSQL returns the SQL predicate confirming no other
// profile claims roomExpr as its personal_room_code (parameterised by $1).
func PersonalRoomClaimGuardSQL(roomExpr string) string {
	return `not exists (
		        select 1 from public.profiles p
		        where p.personal_room_code = ` + roomExpr + ` and p.id <> $1
		      )`
}

// PersonalOwnedRoomDocSQL returns the SQL subquery yielding the personal room
// code owned by profile $1 when no claimGuard rejects it.
func PersonalOwnedRoomDocSQL(extraGuards ...string) string {
	var b strings.Builder
	b.WriteString(`select p.personal_room_code from public.profiles p
		    where p.id = $1 and p.personal_room_code is not null`)
	for _, g := range extraGuards {
		b.WriteString("\n\t\t      and ")
		b.WriteString(g)
	}
	b.WriteString(`
		      and not exists (
		        select 1 from public.profiles other
		        where other.personal_room_code = p.personal_room_code and other.id <> $1
		      )`)
	return b.String()
}
