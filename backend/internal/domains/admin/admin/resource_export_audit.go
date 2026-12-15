package admin

import (
	"encoding/json"
	"fmt"
	"net/http"
	"sort"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// The Database explorer builds CSV/JSON exports in the browser by walking the
// list endpoint, so no single request on the server sees "an export". The
// console posts here first, and produces the file only once this row is
// written — a bulk read leaves the same trace as a reveal or a delete.

// exportAuditMaxRows mirrors the console's export ceiling (EXPORT_MAX_ROWS).
const exportAuditMaxRows = 50_000

const (
	auditExport            = "export"
	exportAuditMaxFilters  = 32
	exportAuditMaxValueLen = 200
)

type resourceExportAudit struct {
	Format  string            `json:"format"`
	Rows    int               `json:"rows"`
	Q       string            `json:"q,omitempty"`
	Sort    string            `json:"sort,omitempty"`
	Order   string            `json:"order,omitempty"`
	Filters map[string]string `json:"filters,omitempty"`
}

// exportFilterColumn reports whether key is a filter buildWhere would apply:
// an exact match or an operator suffix on a declared, non-sensitive column.
func (d resourceDef) exportFilterColumn(key string) bool {
	if f, ok := d.field(key); ok {
		return !f.Sensitive
	}
	for _, suf := range []string{"_isnull", "_gte", "_lte", "_gt", "_lt", "_ne", "_like"} {
		if col, ok := strings.CutSuffix(key, suf); ok {
			f, exists := d.field(col)
			return exists && !f.Sensitive
		}
	}
	return false
}

func clipExportValue(s string) string {
	return clipUTF8(strings.TrimSpace(s), exportAuditMaxValueLen)
}

// normalizeExportAudit validates the request and keeps only what describes the
// read: filters the list endpoint would have ignored are dropped, so the row
// records the query that actually selected the exported rows.
func (d resourceDef) normalizeExportAudit(in resourceExportAudit) (resourceExportAudit, error) {
	out := resourceExportAudit{
		Format: strings.ToLower(strings.TrimSpace(in.Format)),
		Rows:   in.Rows,
		Q:      clipExportValue(in.Q),
	}
	if out.Format != "csv" && out.Format != "json" {
		return out, fmt.Errorf("format must be csv or json")
	}
	if out.Rows < 1 || out.Rows > exportAuditMaxRows {
		return out, fmt.Errorf("rows must be between 1 and %d", exportAuditMaxRows)
	}
	if s := strings.TrimSpace(in.Sort); s != "" {
		if _, ok := d.field(s); ok {
			out.Sort = s
		}
	}
	switch o := strings.ToLower(strings.TrimSpace(in.Order)); o {
	case "asc", "desc":
		out.Order = o
	}
	if len(in.Filters) > exportAuditMaxFilters {
		return out, fmt.Errorf("at most %d filters", exportAuditMaxFilters)
	}
	for k, v := range in.Filters {
		if strings.TrimSpace(v) == "" || !d.exportFilterColumn(k) {
			continue
		}
		if out.Filters == nil {
			out.Filters = map[string]string{}
		}
		out.Filters[k] = clipExportValue(v)
	}
	return out, nil
}

func (d resourceDef) exportAuditSummary(e resourceExportAudit) string {
	s := fmt.Sprintf("Exported %d %s as %s", e.Rows, d.Label, strings.ToUpper(e.Format))
	parts := []string{}
	if e.Q != "" {
		parts = append(parts, fmt.Sprintf("search %q", e.Q))
	}
	keys := make([]string, 0, len(e.Filters))
	for k := range e.Filters {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		parts = append(parts, k+"="+e.Filters[k])
	}
	if len(parts) > 0 {
		s += " (" + strings.Join(parts, ", ") + ")"
	}
	return s
}

// handleResourceExportAudit records a console export before the file is built.
// It is gated exactly like the list read the export walks: an operator who may
// read the rows may export them, and the export is what gets written down.
func (h *Handler) handleResourceExportAudit(w http.ResponseWriter, r *http.Request) {
	def, actor, ok := h.resolveResource(w, r)
	if !ok {
		return
	}
	var body resourceExportAudit
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	entry, err := def.normalizeExportAudit(body)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if h.db == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	after, err := json.Marshal(entry)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err := insertAudit(r.Context(), h.db.Pool(), actor, r, auditEntry{
		Action: auditExport, Resource: def.Name,
		Summary: def.exportAuditSummary(entry),
		After:   after,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError,
			"audit failed; the export was not recorded", "resource", def.Name)
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, map[string]any{"ok": true})
}
