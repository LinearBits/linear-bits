package admin

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

// registerResourceRoutes mounts the generic table-admin surface. Reads use each
// resource's role predicate; all generic writes stay full-admin-only.
func (h *Handler) registerResourceRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/resources", h.handleResourceCatalog)
	mux.HandleFunc("GET /api/admin/resources/{resource}", h.handleResourceList)
	mux.HandleFunc("POST /api/admin/resources/{resource}", h.handleResourceCreate)
	mux.HandleFunc("POST /api/admin/resources/{resource}/bulk", h.handleResourceBulk)
	mux.HandleFunc("POST /api/admin/resources/{resource}/exports", h.handleResourceExportAudit)
	mux.HandleFunc("GET /api/admin/resources/{resource}/{id}", h.handleResourceGet)
	mux.HandleFunc("GET /api/admin/resources/{resource}/{id}/reveal/{field}", h.handleResourceReveal)
	mux.HandleFunc("PATCH /api/admin/resources/{resource}/{id}", h.handleResourceUpdate)
	mux.HandleFunc("PUT /api/admin/resources/{resource}/{id}", h.handleResourceUpdate)
	mux.HandleFunc("DELETE /api/admin/resources/{resource}/{id}", h.handleResourceDelete)
}

func quoteIdent(s string) string {
	return `"` + strings.ReplaceAll(s, `"`, `""`) + `"`
}

// resolveResource loads the def, enforces its permission, and returns the acting
// admin profile (used for authorization guards and audit attribution). On
// failure it has already written the response.
func (h *Handler) resolveResource(w http.ResponseWriter, r *http.Request) (resourceDef, *identitykit.Profile, bool) {
	name := r.PathValue("resource")
	def, ok := adminResourceByName[name]
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "unknown resource")
		return resourceDef{}, nil, false
	}
	perm := def.Perm
	if perm == nil {
		perm = permAdmin
	}
	actor, ok := h.adminProfileWith(w, r, perm)
	if !ok {
		return resourceDef{}, nil, false
	}
	return def, actor, true
}

// resolveResourceMutation keeps the generic database write surface behind the
// full-admin boundary. Resource Perm predicates are intentionally broader for
// role-filtered reads (support can inspect feedback; editors can inspect
// content), but those roles use purpose-built write endpoints whose validation
// and action policy are narrower than raw table CRUD.
func (h *Handler) resolveResourceMutation(w http.ResponseWriter, r *http.Request) (resourceDef, *identitykit.Profile, bool) {
	actor, ok := h.adminProfileWith(w, r, permDatabaseWrite)
	if !ok {
		return resourceDef{}, nil, false
	}
	name := r.PathValue("resource")
	def, ok := adminResourceByName[name]
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "unknown resource")
		return resourceDef{}, nil, false
	}
	return def, actor, true
}

type resourceMeta struct {
	resourceDef
	CanCreate bool `json:"canCreate"`
	CanImport bool `json:"canImport"`
	CanEdit   bool `json:"canEdit"`
	CanDelete bool `json:"canDelete"`
}

// handleResourceCatalog returns every resource the caller can access, so the
// frontend can render the explorer and forms from one source of truth.
func (h *Handler) handleResourceCatalog(w http.ResponseWriter, r *http.Request) {
	p, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	out := make([]resourceMeta, 0, len(adminResourceList))
	canMutate := p.CanWriteDatabase()
	for _, d := range adminResourceList {
		perm := d.Perm
		if perm == nil {
			perm = permAdmin
		}
		if !perm(p) {
			continue
		}
		keyed := d.hasKey()
		out = append(out, resourceMeta{
			resourceDef: d,
			CanCreate:   canMutate && keyed && d.allowsGenericMutation() && !noCreateResources[d.Name],
			CanImport:   canMutate && d.allowsBulkImport(),
			CanEdit:     canMutate && keyed && d.allowsGenericMutation() && hasEditable(d),
			CanDelete:   canMutate && keyed && d.allowsGenericMutation(),
		})
	}
	httputil.WriteJSON(w, http.StatusOK, resourceCatalogResponse{Resources: out})
}

func hasEditable(d resourceDef) bool {
	for _, f := range d.Fields {
		if f.Editable {
			return true
		}
	}
	return false
}

// buildWhere assembles the WHERE clause from a free-text q search plus exact
// column filters. Only allowlisted identifiers are interpolated; all values are
// parameterized.
func (d resourceDef) buildWhere(r *http.Request, args *[]any) string {
	clauses := []string{}
	reserved := map[string]bool{"_start": true, "_end": true, "_sort": true, "_order": true, "q": true, "_": true}

	if q := strings.TrimSpace(r.URL.Query().Get("q")); q != "" && len(d.Searchable) > 0 {
		*args = append(*args, likeContains(q))
		ph := fmt.Sprintf("$%d", len(*args))
		ors := make([]string, 0, len(d.Searchable))
		for _, col := range d.Searchable {
			// Sensitive values must not be searchable — that would be an
			// unaudited extraction oracle around the reveal endpoint.
			if f, ok := d.field(col); ok && !f.Sensitive {
				ors = append(ors, fmt.Sprintf(`cast(%s as text) ilike %s escape '\'`, quoteIdent(col), ph))
			}
		}
		if len(ors) > 0 {
			clauses = append(clauses, "("+strings.Join(ors, " or ")+")")
		}
	}

	opSuffixes := map[string]string{"_gte": ">=", "_lte": "<=", "_gt": ">", "_lt": "<", "_ne": "<>", "_like": "ilike"}
	for key, vals := range r.URL.Query() {
		if reserved[key] || len(vals) == 0 {
			continue
		}
		// Exact match on a declared, non-sensitive column.
		if f, ok := d.field(key); ok {
			if f.Sensitive {
				continue
			}
			*args = append(*args, vals[0])
			clauses = append(clauses, fmt.Sprintf("cast(%s as text) = $%d", quoteIdent(key), len(*args)))
			continue
		}
		// col_isnull=true|false.
		if col, ok := strings.CutSuffix(key, "_isnull"); ok {
			if f, exists := d.field(col); exists && !f.Sensitive {
				switch vals[0] {
				case "false":
					clauses = append(clauses, quoteIdent(col)+" is not null")
				case "true":
					clauses = append(clauses, quoteIdent(col)+" is null")
				}
			}
			continue
		}
		// col_gte / col_lt / col_like / col_ne — typed comparison.
		for suf, sqlOp := range opSuffixes {
			col, ok := strings.CutSuffix(key, suf)
			if !ok {
				continue
			}
			f, exists := d.field(col)
			if !exists || f.Sensitive {
				break
			}
			if sqlOp == "ilike" {
				// Cast the column to text so ilike works on any column type.
				// "contains" is literal: % and _ in the value match themselves.
				*args = append(*args, likeContains(vals[0]))
				clauses = append(clauses, fmt.Sprintf(`cast(%s as text) ilike $%d escape '\'`, quoteIdent(col), len(*args)))
			} else if f.Type == ftBool {
				// Range operators (<, <=, >, >=) are nonsensical on booleans.
				break
			} else {
				*args = append(*args, vals[0])
				clauses = append(clauses, fmt.Sprintf("%s %s $%d%s", quoteIdent(col), sqlOp, len(*args), filterCast(f.Type)))
			}
			break
		}
	}

	if d.RowFilter != "" {
		clauses = append(clauses, d.rowScope())
	}
	if len(clauses) == 0 {
		return "true"
	}
	return strings.Join(clauses, " and ")
}

// filterCast returns the SQL cast for a typed comparison operator value.
func filterCast(t fieldType) string {
	switch t {
	case ftInt, ftBigint:
		return "::bigint"
	case ftTime:
		return "::timestamptz"
	case ftDate:
		return "::date"
	case ftUUID:
		return "::uuid"
	default:
		return ""
	}
}

// projectCols builds the SELECT projection: heavy columns are dropped unless
// includeHeavy, and sensitive columns are masked (non-null values become dots).
// The primary key is never omitted from list projections — ORDER BY uses it as
// a pagination tiebreaker, and row keys in the admin UI require it.
func (d resourceDef) projectCols(includeHeavy bool) string {
	parts := make([]string, 0, len(d.Fields))
	for _, f := range d.Fields {
		if f.Heavy && !includeHeavy && f.Name != d.PK {
			continue
		}
		if f.Sensitive {
			parts = append(parts, fmt.Sprintf(
				`case when %s is null then null else '••••••' end as %s`,
				quoteIdent(f.Name), quoteIdent(f.Name)))
			continue
		}
		parts = append(parts, quoteIdent(f.Name))
	}
	return strings.Join(parts, ", ")
}

// selectCols is the full detail projection (all columns, sensitive masked).
func (d resourceDef) selectCols() string { return d.projectCols(true) }

func (d resourceDef) sortExpr(r *http.Request) string {
	col := d.DefaultSort
	if req := r.URL.Query().Get("_sort"); req != "" {
		// Heavy columns are pruned from the list projection, and Sensitive
		// columns are masked; rejecting both blocks un-audited sorting oracles.
		if f, ok := d.field(req); ok && !f.Heavy && !f.Sensitive {
			col = req
		}
	}
	if col == "" {
		col = d.PK
	}
	if col == "" && len(d.Fields) > 0 {
		col = d.Fields[0].Name
	}
	order := strings.ToLower(d.DefaultOrder)
	if req := strings.ToLower(r.URL.Query().Get("_order")); req == "asc" || req == "desc" {
		order = req
	}
	if order != "asc" && order != "desc" {
		order = "desc"
	}
	var exprBuilder strings.Builder
	exprBuilder.WriteString(quoteIdent(col))
	exprBuilder.WriteByte(' ')
	exprBuilder.WriteString(order)
	// Append the primary key as a stable tiebreaker so offset pagination over a
	// non-unique sort column never skips or repeats rows across pages.
	if d.PK != "" && col != d.PK {
		exprBuilder.WriteString(", ")
		exprBuilder.WriteString(quoteIdent(d.PK))
		exprBuilder.WriteString(" asc")
	}
	// Keyless resources carry a natural key in OrderTiebreak instead. Without it
	// a tied sort column leaves the order underdetermined, and since each page —
	// and each request of the console's export walk — is a separate query, rows
	// are skipped on one page and repeated on another.
	for _, tb := range d.OrderTiebreak {
		if tb == col || tb == d.PK {
			continue
		}
		exprBuilder.WriteString(", ")
		exprBuilder.WriteString(quoteIdent(tb))
		exprBuilder.WriteString(" asc")
	}
	return exprBuilder.String()
}

func (h *Handler) handleResourceList(w http.ResponseWriter, r *http.Request) {
	def, _, ok := h.resolveResource(w, r)
	if !ok {
		return
	}
	start, end := parsePagination(r)
	limit := end - start

	args := []any{}
	where := def.buildWhere(r, &args)

	var total int
	countQ := fmt.Sprintf("select count(*) from %s where %s", def.Table, where)
	if err := h.db.Pool().QueryRow(r.Context(), countQ, args...).Scan(&total); err != nil {
		writeResourceReadErr(w, err, "count failed", "resource", def.Name, "table", def.Table)
		return
	}

	sortExpr := def.sortExpr(r)
	listArgs := append(append([]any{}, args...), start, limit)
	listQ := fmt.Sprintf(`select to_jsonb(sub) from (
  select %s from %s where %s order by %s offset $%d limit $%d
) sub order by %s`,
		def.projectCols(false), def.Table, where, sortExpr,
		len(args)+1, len(args)+2, sortExpr)

	rows, err := h.db.Pool().Query(r.Context(), listQ, listArgs...)
	if err != nil {
		writeResourceReadErr(w, err, "list failed",
			"resource", def.Name, "table", def.Table, "sort", sortExpr)
		return
	}
	defer rows.Close()
	out := make([]json.RawMessage, 0, limit)
	for rows.Next() {
		var raw []byte
		if err := rows.Scan(&raw); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "scan failed",
				"resource", def.Name)
			return
		}
		out = append(out, json.RawMessage(raw))
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "list failed",
			"resource", def.Name)
		return
	}
	w.Header().Set("X-Total-Count", strconv.Itoa(total))
	httputil.WriteJSON(w, http.StatusOK, resourceRowsResponse{Rows: out, Total: total})
}

// writeResourceReadErr answers a failed resource read. A malformed id or
// filter value (?id=abc on a uuid key, created_at_gte=yesterday) is the
// caller's mistake and used to surface as a 500.
func writeResourceReadErr(w http.ResponseWriter, err error, msg string, kv ...any) {
	if isInvalidInputValue(err) {
		httputil.WriteErr(w, http.StatusBadRequest, "a value has the wrong format")
		return
	}
	httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, msg, kv...)
}

// pkPredicate returns the "pk = $n[::cast]" clause and appends the bound id.
func (d resourceDef) pkPredicate(id string, args *[]any) string {
	*args = append(*args, id)
	cast := ""
	switch d.PKType {
	case ftUUID:
		cast = "::uuid"
	case ftDate:
		cast = "::date"
	case ftBigint, ftInt:
		cast = "::bigint"
	}
	return fmt.Sprintf("%s = $%d%s", quoteIdent(d.PK), len(*args), cast)
}

func (h *Handler) getOneRaw(ctx context.Context, def resourceDef, id string) (json.RawMessage, error) {
	return getOneRawWith(ctx, h.db.Pool(), def, id)
}

type resourceRowQueryer interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

func getOneRawWith(ctx context.Context, qx resourceRowQueryer, def resourceDef, id string) (json.RawMessage, error) {
	args := []any{}
	pred := def.pkPredicate(id, &args)
	q := fmt.Sprintf("select to_jsonb(sub) from (select %s from %s where %s and %s) sub",
		def.selectCols(), def.Table, pred, def.rowScope())
	var raw []byte
	if err := qx.QueryRow(ctx, q, args...).Scan(&raw); err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	return json.RawMessage(raw), nil
}

func (h *Handler) handleResourceGet(w http.ResponseWriter, r *http.Request) {
	def, _, ok := h.resolveResource(w, r)
	if !ok {
		return
	}
	if !def.hasKey() {
		httputil.WriteErr(w, http.StatusBadRequest, "resource has no single-row key")
		return
	}
	raw, err := h.getOneRaw(r.Context(), def, r.PathValue("id"))
	if err != nil {
		writeResourceReadErr(w, err, "query failed")
		return
	}
	if raw == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, raw)
}

// handleResourceReveal returns the unmasked value of a single sensitive field,
// recording the reveal in the audit log.
func (h *Handler) handleResourceReveal(w http.ResponseWriter, r *http.Request) {
	def, actor, ok := h.resolveResourceMutation(w, r)
	if !ok {
		return
	}
	// A reveal is a read of the most sensitive field. Database write alone must
	// not unmask a resource this admin is refused when listing it.
	if def.Perm != nil && !def.Perm(actor) {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return
	}
	if !def.hasKey() {
		httputil.WriteErr(w, http.StatusBadRequest, "resource has no single-row key")
		return
	}
	field, ok := def.field(r.PathValue("field"))
	if !ok || !field.Sensitive {
		httputil.WriteErr(w, http.StatusBadRequest, "field is not revealable")
		return
	}
	args := []any{}
	pred := def.pkPredicate(r.PathValue("id"), &args)
	q := fmt.Sprintf("select to_jsonb(%s) from %s where %s and %s",
		quoteIdent(field.Name), def.Table, pred, def.rowScope())
	var raw []byte
	if err := h.db.Pool().QueryRow(r.Context(), q, args...).Scan(&raw); err != nil {
		if database.IsNoRows(err) {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		writeResourceReadErr(w, err, "query failed")
		return
	}
	if err := insertAudit(r.Context(), h.db.Pool(), actor, r, auditEntry{
		Action: "reveal", Resource: def.Name, RecordID: r.PathValue("id"),
		Summary: "Revealed " + field.Name + " of " + def.Label + " " + r.PathValue("id"),
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed; value was not revealed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, resourceRevealResponse{Value: json.RawMessage(raw)})
}
