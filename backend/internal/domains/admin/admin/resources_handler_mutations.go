package admin

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// bindValue decodes a JSON value for an editable field into a pgx arg plus an
// optional SQL cast suffix.
func bindValue(f resourceField, raw json.RawMessage) (any, string, error) {
	trimmed := strings.TrimSpace(string(raw))
	isNull := trimmed == "" || trimmed == "null"
	switch f.Type {
	case ftText:
		if isNull {
			return nil, "", nil
		}
		var s string
		if err := json.Unmarshal(raw, &s); err != nil {
			return nil, "", fmt.Errorf("%s must be text", f.Name)
		}
		if f.Name == "svg" {
			s = sanitizeSVG(s) // stored-XSS defense for rendered glyphs
		}
		return s, "", nil
	case ftInt, ftBigint:
		if isNull {
			return nil, "", nil
		}
		// Accept both a JSON number (42) and a JSON string ("42") — the frontend
		// sends bigints as strings so large values keep full precision.
		bitSize := 64
		if f.Type == ftInt {
			bitSize = 32
		}
		i, err := strconv.ParseInt(strings.Trim(trimmed, `"`), 10, bitSize)
		if err != nil {
			return nil, "", fmt.Errorf("%s must be an integer", f.Name)
		}
		return i, "", nil
	case ftBool:
		if isNull {
			return nil, "", nil
		}
		var b bool
		if err := json.Unmarshal(raw, &b); err != nil {
			return nil, "", fmt.Errorf("%s must be a boolean", f.Name)
		}
		return b, "", nil
	case ftTime:
		return bindCastString(f, raw, isNull, "::timestamptz")
	case ftDate:
		return bindCastString(f, raw, isNull, "::date")
	case ftUUID:
		return bindCastString(f, raw, isNull, "::uuid")
	case ftJSON:
		if isNull {
			return nil, "::jsonb", nil
		}
		// Validate it is well-formed JSON, then pass through verbatim.
		if !json.Valid(raw) {
			return nil, "", fmt.Errorf("%s must be valid JSON", f.Name)
		}
		return string(raw), "::jsonb", nil
	case ftArray:
		if isNull {
			return nil, "", nil
		}
		var arr []string
		if err := json.Unmarshal(raw, &arr); err != nil {
			return nil, "", fmt.Errorf("%s must be an array of strings", f.Name)
		}
		return arr, "", nil
	default:
		return nil, "", fmt.Errorf("unsupported field type for %s", f.Name)
	}
}

// bindCastString binds a string-encoded typed column (timestamp, date, uuid)
// that Postgres parses through cast. A blank string clears the column; a
// non-string value is rejected rather than silently stored as NULL.
func bindCastString(f resourceField, raw json.RawMessage, isNull bool, cast string) (any, string, error) {
	if isNull {
		return nil, cast, nil
	}
	var s string
	if err := json.Unmarshal(raw, &s); err != nil {
		return nil, "", fmt.Errorf("%s must be a string", f.Name)
	}
	if strings.TrimSpace(s) == "" {
		return nil, cast, nil
	}
	return strings.TrimSpace(s), cast, nil
}

// validateEnum ensures enum fields only receive allowed values.
func validateEnum(f resourceField, raw json.RawMessage) error {
	if len(f.Enum) == 0 {
		return nil
	}
	var s string
	if err := json.Unmarshal(raw, &s); err != nil {
		//nolint:nilerr // non-string/null values are validated elsewhere
		return nil // non-string / null handled elsewhere
	}
	for _, allowed := range f.Enum {
		if s == allowed {
			return nil
		}
	}
	return fmt.Errorf("%s must be one of: %s", f.Name, strings.Join(f.Enum, ", "))
}

func prepareResourceInsert(def resourceDef, body map[string]json.RawMessage, strict bool) (string, []any, error) {
	if strict {
		for name := range body {
			field, ok := def.field(name)
			if !ok || !field.Editable {
				return "", nil, fmt.Errorf("%s is not a writable field", name)
			}
		}
	}
	cols := []string{}
	placeholders := []string{}
	args := []any{}
	for _, f := range def.Fields {
		if !f.Editable {
			continue
		}
		raw, present := body[f.Name]
		if !present {
			if f.Required {
				return "", nil, fmt.Errorf("%s is required", f.Name)
			}
			continue
		}
		if err := validateEnum(f, raw); err != nil {
			return "", nil, err
		}
		val, cast, err := bindValue(f, raw)
		if err != nil {
			return "", nil, err
		}
		if f.Required && val == nil {
			return "", nil, fmt.Errorf("%s is required", f.Name)
		}
		args = append(args, val)
		cols = append(cols, quoteIdent(f.Name))
		placeholders = append(placeholders, fmt.Sprintf("$%d%s", len(args), cast))
	}
	if len(cols) == 0 {
		return "", nil, fmt.Errorf("no writable fields provided")
	}
	query := fmt.Sprintf("insert into %s (%s) values (%s) returning %s::text",
		def.Table, strings.Join(cols, ", "), strings.Join(placeholders, ", "), quoteIdent(def.PK))
	return query, args, nil
}

func (h *Handler) handleResourceCreate(w http.ResponseWriter, r *http.Request) {
	def, actor, ok := h.resolveResourceMutation(w, r)
	if !ok {
		return
	}
	if !def.allowsGenericMutation() || !def.hasKey() {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "resource is not writable through generic administration")
		return
	}
	// Enforce the create allowlist on the server, not just in the catalog flag:
	// user-owned / ingested tables carry NOT NULL owner/token columns the form
	// never populates, and profiles could otherwise be seeded with is_admin=true.
	if noCreateResources[def.Name] {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "this resource cannot be created here")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	var body map[string]json.RawMessage
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid json", "this record is over the 2 MB save limit")
		return
	}

	q, args, err := prepareResourceInsert(def, body, false)
	if err != nil {
		httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid request")
		return
	}
	newID, raw, err := h.createResourceRow(r.Context(), actor, r, def, q, args)
	if err != nil {
		writeResourceMutationErr(w, err, "create failed")
		return
	}
	h.invalidateAccessCaches(resourceMutationProfileID(raw))
	h.invalidateResourceCatalogCache(def)
	if raw == nil {
		httputil.WriteJSON(w, http.StatusCreated, resourceCreatedIDResponse{ID: newID})
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, raw)
}

func (h *Handler) invalidateResourceCatalogCache(def resourceDef) {
	if h != nil && h.catalogCache != nil && (def.Group == "Content" || def.Group == "Memory") {
		h.catalogCache.InvalidateCatalogCache()
	}
}

func (h *Handler) handleResourceUpdate(w http.ResponseWriter, r *http.Request) {
	def, actor, ok := h.resolveResourceMutation(w, r)
	if !ok {
		return
	}
	if !def.allowsGenericMutation() || !def.hasKey() {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "resource is not writable through generic administration")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	var body map[string]json.RawMessage
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid json", "this record is over the 2 MB save limit")
		return
	}

	sets := []string{}
	args := []any{}
	for _, f := range def.Fields {
		if !f.Editable {
			continue
		}
		raw, present := body[f.Name]
		if !present {
			continue
		}
		if err := validateEnum(f, raw); err != nil {
			httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid request")
			return
		}
		val, cast, err := bindValue(f, raw)
		if err != nil {
			httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid request")
			return
		}
		if f.Required && val == nil {
			httputil.WriteErr(w, http.StatusBadRequest, f.Name+" cannot be empty")
			return
		}
		args = append(args, val)
		sets = append(sets, fmt.Sprintf("%s = $%d%s", quoteIdent(f.Name), len(args), cast))
	}
	if len(sets) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "no writable fields provided")
		return
	}
	if _, ok := def.field("updated_at"); ok {
		sets = append(sets, "updated_at = now()")
	}
	// ended_at is a derived lifecycle column, not an operator-editable one.
	// Note: interview_sessions uses mutationDomainOnly (interview_ops.go handles
	// reopening with guest_token rotation and roster reset).

	pred := def.pkPredicate(r.PathValue("id"), &args)
	// The row scope bounds writes exactly as it bounds reads: a row the resource
	// cannot list is not a row its generic PATCH may reach.
	// The key is an editable field on several resources, so the row is re-read
	// by the key it has after the update: reading it back by the path's old key
	// answered 200 null and audited a rename with no after-image.
	q := fmt.Sprintf("update %s set %s where %s and %s returning %s::text",
		def.Table, strings.Join(sets, ", "), pred, def.rowScope(), quoteIdent(def.PK))
	before, raw, err := h.updateResourceRow(r.Context(), actor, r, def, r.PathValue("id"), q, args)
	if errors.Is(err, errResourceNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		writeResourceMutationErr(w, err, "update failed")
		return
	}
	h.invalidateAccessCaches(resourceMutationProfileID(raw))
	if pid := resourceMutationProfileID(before); pid != "" {
		h.invalidateAccessCaches(pid)
	}
	h.invalidateResourceCatalogCache(def)
	httputil.WriteJSON(w, http.StatusOK, raw)
}

func (h *Handler) handleResourceDelete(w http.ResponseWriter, r *http.Request) {
	def, actor, ok := h.resolveResourceMutation(w, r)
	if !ok {
		return
	}
	if !def.allowsGenericMutation() || !def.hasKey() {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "resource is not writable through generic administration")
		return
	}
	before, err := h.deleteResourceRow(r.Context(), actor, r, def, r.PathValue("id"))
	if errors.Is(err, errResourceNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		writeResourceMutationErr(w, err, "delete failed")
		return
	}
	h.invalidateAccessCaches(resourceMutationProfileID(before))
	h.invalidateResourceCatalogCache(def)
	w.WriteHeader(http.StatusNoContent)
}

// handleResourceBulk applies one atomic operation to many rows.
func (h *Handler) handleResourceBulk(w http.ResponseWriter, r *http.Request) {
	def, actor, ok := h.resolveResourceMutation(w, r)
	if !ok {
		return
	}
	if !def.allowsGenericMutation() || !def.hasKey() {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "resource is not writable through generic administration")
		return
	}
	var body struct {
		Op   string                       `json:"op"`
		IDs  []string                     `json:"ids"`
		Rows []map[string]json.RawMessage `json:"rows"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Op == "create" {
		h.handleResourceBulkCreate(w, r, def, actor, body.Rows)
		return
	}
	if body.Op != "delete" {
		httputil.WriteErr(w, http.StatusBadRequest, "unsupported bulk op")
		return
	}
	if len(body.IDs) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "no ids provided")
		return
	}
	if len(body.IDs) > 500 {
		httputil.WriteErr(w, http.StatusBadRequest, "too many ids (max 500)")
		return
	}
	deleted, err := h.bulkDeleteResourceRows(r.Context(), actor, r, def, body.IDs)
	if err != nil {
		writeResourceMutationErr(w, err, "delete failed")
		return
	}
	if def.Name == "profiles" {
		for _, id := range body.IDs {
			h.invalidateAccessCaches(id)
		}
	}
	h.invalidateResourceCatalogCache(def)
	httputil.WriteJSON(w, http.StatusOK, resourceDeletedResponse{Deleted: deleted})
}

func (h *Handler) handleResourceBulkCreate(w http.ResponseWriter, r *http.Request, def resourceDef, actor *identitykit.Profile, rows []map[string]json.RawMessage) {
	if !def.allowsBulkImport() {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "bulk import is not available for this resource")
		return
	}
	if len(rows) == 0 || len(rows) > 100 {
		httputil.WriteErr(w, http.StatusBadRequest, "provide 1 to 100 rows")
		return
	}
	prepared := make([]resourcePreparedInsert, 0, len(rows))
	for index, row := range rows {
		query, args, err := prepareResourceInsert(def, row, true)
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, fmt.Sprintf("row %d: %s", index+1, err))
			return
		}
		prepared = append(prepared, resourcePreparedInsert{query: query, args: args})
	}
	affected, err := h.bulkCreateResourceRows(r.Context(), actor, r, def, prepared)
	if err != nil {
		writeResourceMutationErr(w, err, "import failed")
		return
	}
	for _, id := range affected {
		h.invalidateAccessCaches(id)
	}
	h.invalidateResourceCatalogCache(def)
	httputil.WriteJSON(w, http.StatusCreated, resourceBulkCreatedResponse{Created: len(rows)})
}

func writeResourceMutationErr(w http.ResponseWriter, err error, fallbackMsg string) {
	var mutErr *resourceMutationError
	if errors.As(err, &mutErr) {
		if mutErr.badRequest {
			httputil.WriteErr(w, http.StatusBadRequest, mutErr.msg)
			return
		}
		if mutErr.readErr {
			writeResourceReadErr(w, mutErr.err, mutErr.msg)
			return
		}
		httputil.LogAndWriteErr(w, mutErr.err, http.StatusInternalServerError, mutErr.msg)
		return
	}
	httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, fallbackMsg)
}

// sqlUserError converts common Postgres failures into a short client-facing
// message without leaking internals.
func sqlUserError(err error) string {
	msg := err.Error()
	switch {
	case strings.Contains(msg, "duplicate key"):
		return "a row with that key already exists"
	case strings.Contains(msg, "violates foreign key") && strings.Contains(msg, "update or delete on table"):
		// Postgres words the two directions differently. This one is a delete (or
		// a key rename) of a row another table still points at; reporting it as a
		// missing reference told the operator the opposite of what happened.
		return "another record still references this row"
	case strings.Contains(msg, "violates foreign key"):
		return "referenced row does not exist"
	case strings.Contains(msg, "violates not-null"):
		return "a required field is missing"
	case strings.Contains(msg, "violates check constraint"):
		return "a value is not allowed by a table constraint"
	case strings.Contains(msg, "invalid input syntax"):
		return "a value has the wrong format"
	default:
		return "write failed"
	}
}
