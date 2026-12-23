package admin

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// listAdminAccessRows returns every profile holding an admin role.
func (h *Handler) listAdminAccessRows(ctx context.Context) ([]adminAccessRow, error) {
	if h.h1.Profiles == nil {
		return nil, errH1PortsUnavailable
	}
	rows, err := h.h1.Profiles.ListAdminAccessRows(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]adminAccessRow, 0, len(rows))
	for _, r := range rows {
		row := adminAccessRow{
			ID: r.ID, Email: r.Email, DisplayName: r.DisplayName,
			AdminRole: r.AdminRole, AccountReady: r.AccountReady, CreatedAt: r.CreatedAt,
		}
		if !identitykit.AdminEmailAllowed(row.Email, identitykit.PlatformAdminEmailDomains()) ||
			(row.AdminRole == identitykit.RoleOwner && !strings.EqualFold(row.Email, identitykit.ConfiguredPlatformAdminEmail())) {
			continue
		}
		row.AdminRole = (&identitykit.Profile{AdminRole: row.AdminRole, IsAdmin: r.IsAdmin}).ResolvedAdminRole()
		var parsed map[string]string
		if len(r.ModulesRaw) > 0 && json.Unmarshal(r.ModulesRaw, &parsed) == nil {
			row.AdminModules = identitykit.NormalizeModuleGrants(parsed)
		} else {
			row.AdminModules = map[string]string{}
		}
		out = append(out, row)
	}
	return out, nil
}
