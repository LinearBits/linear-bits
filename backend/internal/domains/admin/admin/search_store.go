package admin

import (
	"context"
	"log/slog"
	"strings"
)

// searchResource runs one resource's palette query. A failing resource yields
// no hits rather than breaking the whole search.
func (h *Handler) searchResource(ctx context.Context, d resourceDef, query, pattern string) []searchHit {
	rows, err := h.db.Pool().Query(ctx, query, pattern)
	if err != nil {
		// Same reason as the rows.Err log below: a resource whose query always
		// fails (a renamed column) otherwise vanishes from the palette silently.
		slog.WarnContext(ctx, "admin: search resource failed", "resource", d.Name, "error", err)
		return nil
	}
	defer rows.Close()
	var out []searchHit
	for rows.Next() {
		var id string
		var label *string
		if err := rows.Scan(&id, &label); err != nil {
			continue
		}
		lbl := id
		if label != nil && strings.TrimSpace(*label) != "" {
			lbl = *label
		}
		out = append(out, searchHit{
			Resource: d.Name, ResourceLabel: d.Label, Icon: d.Icon, ID: id, Label: lbl,
		})
	}
	// Partial results stay (one resource must not break the whole search),
	// but a truncated stream looks exactly like "no more matches" — log it
	// so a persistently half-empty palette is diagnosable.
	if err := rows.Err(); err != nil {
		slog.WarnContext(ctx, "admin: search resource truncated", "resource", d.Name, "error", err)
	}
	return out
}
