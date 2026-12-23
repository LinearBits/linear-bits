package admin

import (
	"context"
	"strconv"
)

func (h *Handler) listAdminGrants(
	ctx context.Context,
	whereSQL string,
	args []any,
	start, end int,
) ([]adminGrantRow, int, error) {
	var total int
	if err := h.db.Pool().QueryRow(ctx, `
select count(*) from billing.grants g
left join public.profiles p on p.id = g.profile_id
where `+whereSQL, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	listArgs := append(append([]any{}, args...), start, end-start)
	rows, err := h.db.Pool().Query(ctx, `
select g.id::text, g.profile_id::text,
       coalesce(nullif(p.email, ''), nullif(p.display_name, ''), g.profile_id::text),
       g.source_kind, coalesce(g.source_id, ''), coalesce(g.entitlement_key, ''),
       coalesce(e.kind, ''), coalesce(g.content_ref_type, ''), coalesce(g.content_ref_id, ''),
       coalesce(g.amount, 0),
       coalesce((select sum(l.delta) from billing.meter_ledger l
                 where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
                   and l.reason = 'admin_grant' and l.ref_id = 'admin-grant:' || g.id::text
                   and l.delta > 0), 0)::int,
       g.starts_at, g.expires_at, g.revoked_at, coalesce(g.revocation_reason, ''),
       coalesce(g.revoked_by_profile_id::text, ''), g.created_at,
       case when g.revoked_at is not null then 'revoked'
            when g.expires_at is not null and g.expires_at <= now() then 'expired'
            when g.starts_at > now() then 'scheduled' else 'active' end,
       g.source_kind = 'admin' and g.revoked_at is null and g.starts_at <= now()
         and (g.expires_at is null or g.expires_at > now())
         and (coalesce(e.kind, '') <> 'meter' or exists (
           select 1 from billing.meter_ledger l
           where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
             and l.reason = 'admin_grant' and l.ref_id = 'admin-grant:' || g.id::text
             and l.delta > 0
         )),
       coalesce(-(select sum(l.delta) from billing.meter_ledger l
                  where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
                    and l.reason = 'admin_grant_revoke' and l.ref_id = 'admin-grant:' || g.id::text
                    and l.delta < 0), 0)::int
from billing.grants g
left join public.profiles p on p.id = g.profile_id
left join billing.entitlements e on e.key = g.entitlement_key
where `+whereSQL+`
order by g.created_at desc, g.id desc
offset $`+strconv.Itoa(len(args)+1)+` limit $`+strconv.Itoa(len(args)+2), listArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := make([]adminGrantRow, 0, end-start)
	for rows.Next() {
		var row adminGrantRow
		if err := rows.Scan(
			&row.ID, &row.ProfileID, &row.ProfileLabel, &row.SourceKind, &row.Reason,
			&row.EntitlementKey, &row.EntitlementKind, &row.ContentRefType, &row.ContentRefID,
			&row.GrantAmount, &row.MeterAmount, &row.StartsAt, &row.ExpiresAt, &row.RevokedAt,
			&row.RevocationReason, &row.RevokedByProfileID, &row.CreatedAt, &row.State,
			&row.Revocable, &row.ReversedMeterAmount,
		); err != nil {
			return nil, 0, err
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	return out, total, nil
}
