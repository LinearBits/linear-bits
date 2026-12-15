package content

import (
	"context"
	"fmt"
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// packManagedTables are the content tables an extension pack's catalog writes.
var packManagedTables = map[string]string{
	"courses":           "course",
	"topics":            "topic",
	"items":             "item",
	"problems":          "problem",
	"browse_tracks":     "track",
	"browse_categories": "category",
}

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

// packManaged refuses Content Studio writes to rows a course pack owns. The
// pack's catalog is their source of truth: the next catalog apply would
// overwrite such an edit, or refuse to start on a checkpoint whose questions
// changed under the same contentVersion.
func (h *Handler) packManaged(table string, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// The inner handler's pathID answers an id no row can carry (NUL,
		// invalid UTF-8) with a 404; querying it here first was a 500.
		id := sanitizeID(r.PathValue("id"))
		if h.repo == nil || id == "" || !storableID(id) {
			next(w, r)
			return
		}
		if _, ok := h.viewerProfile(w, r); !ok {
			return
		}
		pack, err := h.repo.ExtensionPackOwner(r.Context(), table, id)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
			return
		}
		if pack != "" {
			httputil.WriteErr(w, http.StatusConflict, fmt.Sprintf(
				"this %s comes from the %q course pack; change it in that pack's repository", packManagedTables[table], pack))
			return
		}
		next(w, r)
	}
}
