package content

import (
	"context"
	"fmt"
)

// ExtensionPackOwner returns the pack that owns a content row, or "" for a
// built-in or missing row.
func (r *Repository) ExtensionPackOwner(ctx context.Context, table, id string) (string, error) {
	if _, ok := packManagedTables[table]; !ok {
		return "", fmt.Errorf("unknown pack-managed table %q", table)
	}
	var owner *string
	err := r.db.Pool().QueryRow(ctx,
		`select (select extension_pack_id from public.`+table+` where id = $1)`, id,
	).Scan(&owner)
	if err != nil || owner == nil {
		return "", err
	}
	return *owner, nil
}
