package admin

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// listAdminAccessRows returns every profile holding an admin role. The console
// is for a handful of staff, so this is deliberately unpaginated — a page
// control over six rows is worse than the row it saves.
func (h *Handler) listAdminAccessRows(ctx context.Context) ([]adminAccessRow, error) {
	rows, err := h.db.Pool().Query(ctx, `
select id::text, coalesce(email, ''), coalesce(display_name, ''),
       coalesce(admin_role, ''), coalesce(is_admin, false), coalesce(admin_modules, '{}'::jsonb),
       account_status = 'active' and is_anonymous = false,
       coalesce(to_char(created_at, 'YYYY-MM-DD'), '')
from public.profiles
where coalesce(admin_role, '') <> '' or is_admin = true
order by
  case coalesce(admin_role, '') when 'owner' then 0 when 'admin' then 1
       when 'support' then 2 when 'editor' then 3 else 4 end,
  lower(coalesce(email, display_name))`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]adminAccessRow, 0, 8)
	for rows.Next() {
		var row adminAccessRow
		var isAdmin bool
		var raw []byte
		if err := rows.Scan(
			&row.ID, &row.Email, &row.DisplayName, &row.AdminRole,
			&isAdmin, &raw, &row.AccountReady, &row.CreatedAt,
		); err != nil {
			return nil, err
		}
		// Mirror profileFromCommon: a role outside the configured staff domain, or an owner
		// row on any address but the platform admin's, grants nothing on load,
		// so listing it would offer grants that can never take effect.
		if !identitykit.AdminEmailAllowed(row.Email, identitykit.PlatformAdminEmailDomains()) ||
			(row.AdminRole == identitykit.RoleOwner && !strings.EqualFold(row.Email, identitykit.ConfiguredPlatformAdminEmail())) {
			continue
		}
		row.AdminRole = (&identitykit.Profile{AdminRole: row.AdminRole, IsAdmin: isAdmin}).ResolvedAdminRole()
		var parsed map[string]string
		if len(raw) > 0 && json.Unmarshal(raw, &parsed) == nil {
			row.AdminModules = identitykit.NormalizeModuleGrants(parsed)
		} else {
			row.AdminModules = map[string]string{}
		}
		out = append(out, row)
	}
	return out, rows.Err()
}
