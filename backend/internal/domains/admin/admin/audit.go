package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

// Audit action verbs.
const (
	auditCreate        = audit.ActionCreate
	auditUpdate        = audit.ActionUpdate
	auditDelete        = audit.ActionDelete
	auditCredit        = "credit_adjust"
	auditRole          = "role_change"
	auditBilling       = "billing_change"
	auditConfig        = "config_change"
	auditPagePublish   = audit.ActionPublish
	auditPageUnpublish = audit.ActionUnpublish
)

type auditEntry = audit.Entry

type auditExecutor = audit.Executor

func (h *Handler) registerAuditRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/audit", h.handleListAudit)
	mux.HandleFunc("GET /api/admin/audit/facets", h.handleAuditFacets)
	mux.HandleFunc("GET /api/admin/audit/{id}", h.handleGetAudit)
}

// recordAudit writes one audit row. It is strictly best-effort: an audit failure
// must never fail or roll back the operation being recorded.
func (h *Handler) recordAudit(ctx context.Context, actor *identitykit.Profile, r *http.Request, e auditEntry) {
	if h.db == nil || h.db.Pool() == nil {
		return
	}
	audit.RecordEntry(ctx, h.db.Pool(), actor, r, e)
}

func insertAudit(ctx context.Context, exec auditExecutor, actor *identitykit.Profile, r *http.Request, e auditEntry) error {
	return audit.InsertEntry(ctx, exec, actor, r, e)
}

func insertAuditWithMeta(ctx context.Context, exec auditExecutor, actor *identitykit.Profile, meta audit.RequestMeta, e auditEntry) error {
	return audit.InsertEntryWithMeta(ctx, exec, actor, meta, e)
}

func clipUTF8(v string, maxBytes int) string { return audit.ClipUTF8(v, maxBytes) }

type auditRow struct {
	ID           int64     `json:"id"`
	SourceDomain string    `json:"source_domain,omitempty"`
	TenantID     *string   `json:"tenant_id,omitempty"`
	ActorID      *string   `json:"actor_profile_id"`
	ActorEmail   *string   `json:"actor_email"`
	ActorRole    *string   `json:"actor_role"`
	Action       string    `json:"action"`
	Resource     string    `json:"resource"`
	RecordID     *string   `json:"record_id"`
	Summary      *string   `json:"summary"`
	IP           *string   `json:"ip"`
	RequestID    *string   `json:"request_id"`
	CreatedAt    time.Time `json:"created_at"`
}

// auditFilter is the parsed, validated query of the audit browser. Building
// the WHERE clause from it is pure so the SQL shape is unit-testable.
type auditFilter struct {
	Source         string
	Resources      []string
	Action         string
	ActorProfileID string
	ActorEmail     string
	RecordID       string
	Q              string
	Since          *time.Time
	Until          *time.Time
}

const (
	auditMaxResources = 20
	auditMaxQueryLen  = 200
)

var auditLikeEscaper = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

// parseAuditTime accepts RFC3339 or a bare YYYY-MM-DD (UTC). A bare date used
// as an upper bound means "through that day", so it resolves to the start of
// the next day and the bound stays exclusive.
func parseAuditTime(v string, endOfDay bool) (time.Time, error) {
	if t, err := time.Parse(time.RFC3339, v); err == nil {
		return t, nil
	}
	d, err := time.Parse("2006-01-02", v)
	if err != nil {
		return time.Time{}, err
	}
	if endOfDay {
		d = d.AddDate(0, 0, 1)
	}
	return d, nil
}

func parseAuditFilter(q url.Values) (auditFilter, error) {
	var f auditFilter
	if src := strings.ToLower(strings.TrimSpace(q.Get("source"))); src != "" && src != "all" {
		switch src {
		case "pad_admin", "erp", "auth", "billing", "jobs", "learn", "system":
			f.Source = src
		default:
			return f, errors.New("invalid source")
		}
	}
	if raw := strings.TrimSpace(q.Get("resource")); raw != "" {
		seen := map[string]bool{}
		for _, part := range strings.Split(raw, ",") {
			part = strings.TrimSpace(part)
			if part == "" || seen[part] {
				continue
			}
			seen[part] = true
			f.Resources = append(f.Resources, part)
		}
		if len(f.Resources) > auditMaxResources {
			return f, fmt.Errorf("too many resources (max %d)", auditMaxResources)
		}
	}
	f.Action = strings.TrimSpace(q.Get("action"))
	if v := strings.TrimSpace(q.Get("actor_profile_id")); v != "" {
		if _, err := database.ParseUUID(v); err != nil {
			return f, errors.New("invalid actor_profile_id")
		}
		f.ActorProfileID = v
	}
	f.ActorEmail = strings.ToLower(strings.TrimSpace(q.Get("actor_email")))
	f.RecordID = strings.TrimSpace(q.Get("record_id"))
	f.Q = strings.TrimSpace(q.Get("q"))
	if utf8.RuneCountInString(f.Q) > auditMaxQueryLen || len(f.ActorEmail) > auditMaxQueryLen {
		return f, errors.New("search text too long")
	}
	if v := strings.TrimSpace(q.Get("since")); v != "" {
		t, err := parseAuditTime(v, false)
		if err != nil {
			return f, errors.New("invalid since (want RFC3339 or YYYY-MM-DD)")
		}
		f.Since = &t
	}
	if v := strings.TrimSpace(q.Get("until")); v != "" {
		t, err := parseAuditTime(v, true)
		if err != nil {
			return f, errors.New("invalid until (want RFC3339 or YYYY-MM-DD)")
		}
		f.Until = &t
	}
	if f.Since != nil && f.Until != nil && !f.Until.After(*f.Since) {
		return f, errors.New("until must be after since")
	}
	return f, nil
}

// where renders the filter as a parameterised clause over kernel.audit_logs.
func (f auditFilter) where() (string, []any) {
	where := []string{"true"}
	args := []any{}
	add := func(clause string, v any) {
		args = append(args, v)
		where = append(where, strings.ReplaceAll(clause, "$?", "$"+strconv.Itoa(len(args))))
	}
	if f.Source != "" {
		add("source_domain = $?", f.Source)
	}
	switch len(f.Resources) {
	case 0:
	case 1:
		add("coalesce(resource, entity_type, entity_name, '') = $?", f.Resources[0])
	default:
		add("coalesce(resource, entity_type, entity_name, '') = any($?::text[])", f.Resources)
	}
	if f.Action != "" {
		add("action = $?", f.Action)
	}
	if f.ActorProfileID != "" {
		add("actor_profile_id = $?::uuid", f.ActorProfileID)
	}
	if f.ActorEmail != "" {
		add(`lower(coalesce(actor_email, user_email, '')) like $? escape '\'`, auditLikeEscaper.Replace(f.ActorEmail)+"%")
	}
	if f.RecordID != "" {
		add("coalesce(record_id, entity_id) = $?", f.RecordID)
	}
	if f.Q != "" {
		add(`(coalesce(summary, '') ilike $? escape '\' or coalesce(record_id, entity_id, '') ilike $? escape '\' or coalesce(actor_email, user_email, '') ilike $? escape '\')`,
			"%"+auditLikeEscaper.Replace(f.Q)+"%")
	}
	if f.Since != nil {
		add("created_at >= $?", *f.Since)
	}
	if f.Until != nil {
		add("created_at < $?", *f.Until)
	}
	return strings.Join(where, " and "), args
}

// auditListPerm authorizes a filtered read: every named resource must be one
// the caller may read, and no filter at all is the full feed (Database).
func auditListPerm(resources []string) func(*identitykit.Profile) bool {
	if len(resources) == 0 {
		return permAuditRead("")
	}
	return func(p *identitykit.Profile) bool {
		for _, res := range resources {
			if !permAuditRead(res)(p) {
				return false
			}
		}
		return true
	}
}

// permAuditAny admits anyone who can read at least one audit resource; the
// detail route then checks the loaded row's own resource.
func permAuditAny(p *identitykit.Profile) bool {
	if permAdmin(p) {
		return true
	}
	for _, owner := range auditResourcePerm {
		if owner(p) {
			return true
		}
	}
	return false
}

// handleListAudit powers the dashboard activity feed and the audit browser.
func (h *Handler) handleListAudit(w http.ResponseWriter, r *http.Request) {
	// Parse the resource filter BEFORE the gate: authorization is per-resource,
	// because a module's own change history belongs to that module, while the
	// unfiltered feed spans every admin action and stays on Database. A parse
	// error is reported only after the caller clears the strictest gate it could
	// have asked for, so a malformed query never bypasses authorization.
	f, parseErr := parseAuditFilter(r.URL.Query())
	actor, ok := h.adminProfileWith(w, r, auditListPerm(f.Resources))
	if !ok {
		return
	}
	if parseErr != nil {
		httputil.WriteErr(w, http.StatusBadRequest, parseErr.Error())
		return
	}
	if f.Source == "erp" && !canReadERPAudit(actor) {
		httputil.WriteErr(w, http.StatusForbidden, "ERP audit access required")
		return
	}
	start, end := parsePagination(r)
	limit := end - start
	whereSQL, args := f.whereForActor(actor)

	var total int
	out := make([]auditRow, 0, limit)
	err := database.WithBypassRLSTx(r.Context(), h.db, func(tx pgx.Tx) error {
		if err := tx.QueryRow(r.Context(),
			"select count(*) from kernel.audit_logs where "+whereSQL, args...,
		).Scan(&total); err != nil {
			return fmt.Errorf("count: %w", err)
		}

		listArgs := append(append([]any{}, args...), start, limit)
		q := fmt.Sprintf(`
select seq_id, source_domain, tenant_id::text, actor_profile_id::text,
       coalesce(actor_email, user_email), coalesce(actor_role, role_type),
       coalesce(action, ''), coalesce(resource, entity_type, entity_name, ''),
       coalesce(record_id, entity_id), summary, ip_address, request_id, created_at
from kernel.audit_logs
where %s
order by seq_id desc
offset $%d limit $%d`, whereSQL, len(args)+1, len(args)+2)

		rows, err := tx.Query(r.Context(), q, listArgs...)
		if err != nil {
			return fmt.Errorf("list: %w", err)
		}
		defer rows.Close()
		for rows.Next() {
			var a auditRow
			if err := rows.Scan(&a.ID, &a.SourceDomain, &a.TenantID, &a.ActorID, &a.ActorEmail, &a.ActorRole, &a.Action,
				&a.Resource, &a.RecordID, &a.Summary, &a.IP, &a.RequestID, &a.CreatedAt); err != nil {
				return fmt.Errorf("scan: %w", err)
			}
			out = append(out, a)
		}
		// Without this, a stream cut short by a reset connection or statement_timeout
		// is indistinguishable from a clean end, and the audit log renders short with
		// a 200 — the one table where a silently missing row is the actual problem.
		return rows.Err()
	})
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "list failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"rows": out, "total": total})
}

type auditDetail struct {
	auditRow
	UserAgent *string         `json:"user_agent"`
	Before    json.RawMessage `json:"before"`
	After     json.RawMessage `json:"after"`
}

// handleGetAudit returns one full entry, snapshots included. A row the caller
// may not read answers exactly like a missing one, so ids do not leak which
// resources exist in the log.
func (h *Handler) handleGetAudit(w http.ResponseWriter, r *http.Request) {
	p, ok := h.adminProfileWith(w, r, permAuditAny)
	if !ok {
		return
	}
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	var a auditDetail
	var before, after []byte
	err = database.WithBypassRLSTx(r.Context(), h.db, func(tx pgx.Tx) error {
		return tx.QueryRow(r.Context(), `
select seq_id, source_domain, tenant_id::text, actor_profile_id::text,
       coalesce(actor_email, user_email), coalesce(actor_role, role_type),
       coalesce(action, ''), coalesce(resource, entity_type, entity_name, ''),
       coalesce(record_id, entity_id), summary, ip_address, request_id, created_at,
       user_agent, before_json, coalesce(after_json, case when changes <> '{}'::jsonb then changes end)
from kernel.audit_logs
where seq_id = $1`, id).Scan(&a.ID, &a.SourceDomain, &a.TenantID, &a.ActorID, &a.ActorEmail, &a.ActorRole, &a.Action,
			&a.Resource, &a.RecordID, &a.Summary, &a.IP, &a.RequestID, &a.CreatedAt,
			&a.UserAgent, &before, &after)
	})
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !canReadAuditRow(p, a.Resource, a.SourceDomain)) {
		httputil.WriteErr(w, http.StatusNotFound, "audit entry not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "load failed")
		return
	}
	if len(before) > 0 {
		a.Before = before
	}
	if len(after) > 0 {
		a.After = after
	}
	httputil.WriteJSON(w, http.StatusOK, a)
}

func canReadERPAudit(p *identitykit.Profile) bool {
	if p == nil {
		return false
	}
	return p.IsPlatformOwner() || p.CanViewERPPlatform()
}

// whereForActor adds caller visibility constraints on top of the parsed query
// filter so non-owners never see `admin_access` rows and callers without ERP
// platform visibility never see ERP domain audit rows.
func (f auditFilter) whereForActor(actor *identitykit.Profile) (string, []any) {
	whereSQL, args := f.where()
	clauses := []string{whereSQL}
	if actor == nil || !actor.IsPlatformOwner() {
		clauses = append(clauses, "coalesce(resource, entity_type, entity_name, '') <> 'admin_access'")
	}
	if !canReadERPAudit(actor) {
		clauses = append(clauses, "coalesce(source_domain, '') <> 'erp'")
	}
	return strings.Join(clauses, " and "), args
}

// canReadAuditDetail is permAuditRead plus the one resource whose snapshots the
// Database grant must not reach: `admin_access` rows carry the allowed admin
// domains, which only the platform owner may read (the explorer hides the same
// rows with a RowFilter on kernel.audit_logs). A non-owner gets the same 404 as a
// missing id, so sequential ids do not reveal the row exists.
func canReadAuditDetail(p *identitykit.Profile, resource string) bool {
	if resource == "admin_access" {
		return p.IsPlatformOwner()
	}
	return permAuditRead(resource)(p)
}

func canReadAuditRow(p *identitykit.Profile, resource, sourceDomain string) bool {
	if strings.EqualFold(strings.TrimSpace(sourceDomain), "erp") && !canReadERPAudit(p) {
		return false
	}
	return canReadAuditDetail(p, resource)
}

type auditFacet struct {
	Value string `json:"value"`
	Count int64  `json:"count"`
}

// handleAuditFacets lists the distinct actions, resources, and source domains of
// the last year with their counts, feeding the audit browser's filter selects.
func (h *Handler) handleAuditFacets(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, permAdmin)
	if !ok {
		return
	}
	visibility, _ := (auditFilter{}).whereForActor(actor)
	actions, resources, sources := []auditFacet{}, []auditFacet{}, []auditFacet{}
	err := database.WithBypassRLSTx(r.Context(), h.db, func(tx pgx.Tx) error {
		q := fmt.Sprintf(`
select 'action' as kind, coalesce(action, '') as value, count(*) as n
from kernel.audit_logs
where created_at >= now() - interval '365 days' and coalesce(action, '') <> '' and (%s)
group by 2
union all
select 'resource', coalesce(resource, entity_type, entity_name, ''), count(*)
from kernel.audit_logs
where created_at >= now() - interval '365 days' and coalesce(resource, entity_type, entity_name, '') <> '' and (%s)
group by 2
union all
select 'source', source_domain, count(*)
from kernel.audit_logs
where created_at >= now() - interval '365 days' and (%s)
group by 2
order by 1, 3 desc, 2`, visibility, visibility, visibility)
		rows, err := tx.Query(r.Context(), q)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var kind string
			var f auditFacet
			if err := rows.Scan(&kind, &f.Value, &f.Count); err != nil {
				return err
			}
			switch kind {
			case "action":
				actions = append(actions, f)
			case "source":
				sources = append(sources, f)
			default:
				resources = append(resources, f)
			}
		}
		return rows.Err()
	})
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "facets failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"actions": actions, "resources": resources, "sources": sources})
}
