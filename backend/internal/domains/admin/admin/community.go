package admin

// The Community module: what learners wrote and voted on each other's
// problems, rooms and scenes. Orbit comments are soft deleted so a removal
// leaves an auditable row behind; this module is where an operator reads the
// thread, removes a comment for a reason, and puts it back when the reason
// turns out to be wrong. Reactions are read-only aggregates: one row per
// learner per entity is the learner's own vote and is not something an
// operator edits.
//
// Reads are gated at `community:view`, the two mutations at `community:manage`.
// The orbit learner API keeps its own operator removal, open to `manage` on
// feedback or community; this is the console's list, detail, export and restore.

import (
	"encoding/csv"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	communityPageDefault  = 25
	communityPageMax      = 100
	communityReasonRunes  = 500
	communityThreadSize   = 10
	communityTopEntities  = 8
	communityExportMax    = 5000
	communityCommentTable = "public.orbit_comments"
	communityOrbitTable   = "public.orbit_reactions"
	communityContentTable = "public.content_reactions"

	auditCommunityCommentDelete  = "community.comment_delete"
	auditCommunityCommentRestore = "community.comment_restore"
)

// communityOrbitEntityTypes mirrors the CHECK constraint on orbit_comments and
// orbit_reactions (migrations 243 and 320). The orbit package owns the same list but
// imports this package for audit, so it is repeated rather than imported.
var communityOrbitEntityTypes = map[string]bool{
	"item": true, "memory_room": true, "plan_template": true, "topic": true, "course": true, "scene": true,
	"article": true,
}

// communityContentEntityTypes mirrors content_reactions (migrations 277 and
// 320); memory room votes moved to orbit_reactions.
var communityContentEntityTypes = map[string]bool{
	"scene": true, "animation": true, "game": true,
}

var communityCommentStatuses = map[string]bool{"live": true, "deleted": true, "all": true}

func (h *Handler) registerCommunityRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/community/overview", h.handleCommunityOverview)
	mux.HandleFunc("GET /api/admin/community/comments", h.handleCommunityComments)
	mux.HandleFunc("GET /api/admin/community/comments/{id}", h.handleCommunityComment)
	mux.HandleFunc("DELETE /api/admin/community/comments/{id}", h.handleCommunityCommentDelete)
	mux.HandleFunc("POST /api/admin/community/comments/{id}/restore", h.handleCommunityCommentRestore)
	mux.HandleFunc("GET /api/admin/community/reactions", h.handleCommunityReactions)
	mux.HandleFunc("GET /api/admin/community/content-reactions", h.handleCommunityContentReactions)
	mux.HandleFunc("GET /api/admin/community/export.csv", h.handleCommunityExport)
}

func communityCanView(p *identitykit.Profile) bool {
	return p.CanViewModule(identitykit.ModuleCommunity)
}
func communityCanManage(p *identitykit.Profile) bool {
	return p.CanManageModule(identitykit.ModuleCommunity)
}

// communityReady is the shared gate: the module grant, then a database.
func (h *Handler) communityReady(w http.ResponseWriter, r *http.Request, allowed func(*identitykit.Profile) bool) (*identitykit.Profile, bool) {
	p, ok := h.adminProfileWith(w, r, allowed)
	if !ok {
		return nil, false
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return nil, false
	}
	return p, true
}

// clipSearchTerm bounds a search box to n characters. clipSystemText is for
// display and ends a cut with "…", which inside ILIKE '%…%' matched nothing,
// so a long search silently came back empty.
func clipSearchTerm(s string, n int) string {
	s = strings.TrimSpace(strings.ToValidUTF8(s, ""))
	if r := []rune(s); len(r) > n {
		s = strings.TrimSpace(string(r[:n]))
	}
	return s
}

func writeCommunityUnavailable(w http.ResponseWriter) {
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"available": false, "items": []any{}, "total": 0})
}

// communityPageLimit is the highest page parseCommunityPage passes on.
const communityPageLimit = 1_000_000

// parseCommunityPage reads 1-based `page` and `pageSize` (≤ communityPageMax).
func parseCommunityPage(r *http.Request) (page, size int) {
	page, size = 1, communityPageDefault
	if n, err := strconv.Atoi(r.URL.Query().Get("page")); err == nil && n > 0 {
		// Bounded so (page-1)*size cannot overflow into a negative OFFSET,
		// which Postgres refuses (a 500 instead of an empty page).
		page = min(n, communityPageLimit)
	}
	if n, err := strconv.Atoi(r.URL.Query().Get("pageSize")); err == nil && n > 0 {
		size = n
	}
	if size > communityPageMax {
		size = communityPageMax
	}
	return page, size
}

// parseCommunityEntityType accepts an empty value (no filter) or one member of
// the given set; anything else is a 400 rather than a silent empty page.
func parseCommunityEntityType(raw string, set map[string]bool) (string, bool) {
	s := strings.ToLower(strings.TrimSpace(raw))
	if s == "" {
		return "", true
	}
	if !set[s] {
		return "", false
	}
	return s, true
}

// ---- comments --------------------------------------------------------------

func parseCommunityCommentFilter(r *http.Request) (communityCommentFilter, string) {
	q := r.URL.Query()
	f := communityCommentFilter{
		q:      clipSearchTerm(q.Get("q"), 200),
		status: strings.ToLower(strings.TrimSpace(q.Get("status"))),
	}
	if f.status == "" {
		f.status = "live"
	}
	if !communityCommentStatuses[f.status] {
		return f, "invalid status"
	}
	et, ok := parseCommunityEntityType(q.Get("entityType"), communityOrbitEntityTypes)
	if !ok {
		return f, "invalid entityType"
	}
	f.entityType = et
	if pid := strings.TrimSpace(q.Get("profileId")); pid != "" {
		if _, err := database.ParseUUID(pid); err != nil {
			return f, "invalid profileId"
		}
		f.profileID = pid
	}
	return f, ""
}

func (h *Handler) handleCommunityComments(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.communityReady(w, r, communityCanView); !ok {
		return
	}
	f, msg := parseCommunityCommentFilter(r)
	if msg != "" {
		httputil.WriteErr(w, http.StatusBadRequest, msg)
		return
	}
	page, size := parseCommunityPage(r)
	ctx := r.Context()
	table, err := h.firstExistingTable(ctx, communityCommentTable)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "community lookup failed")
		return
	}
	if table == "" {
		writeCommunityUnavailable(w)
		return
	}
	items, total, err := h.queryCommunityComments(ctx, table, f, size, (page-1)*size, true)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "community comments failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"available": true, "items": items, "total": total, "page": page, "pageSize": size,
	})
}

func (h *Handler) handleCommunityComment(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.communityReady(w, r, communityCanView); !ok {
		return
	}
	uid, err := database.ParseUUID(strings.TrimSpace(r.PathValue("id")))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	id := database.PgUUIDString(uid)
	ctx := r.Context()
	table, err := h.firstExistingTable(ctx, communityCommentTable)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "community lookup failed")
		return
	}
	if table == "" {
		httputil.WriteJSON(w, http.StatusOK, map[string]any{"available": false})
		return
	}
	item, err := scanCommunityComment(h.db.Pool().QueryRow(ctx, `select `+communityCommentColumns+
		` from `+table+` c left join public.profiles p on p.id = c.profile_id where c.id = $1::uuid`, id))
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "community comment failed")
		return
	}
	thread, err := h.queryCommunityThread(ctx, table, item.EntityType, item.EntityID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "community thread failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"available": true, "item": item, "thread": thread})
}

type communityReasonBody struct {
	Reason string `json:"reason"`
}

func readCommunityReason(w http.ResponseWriter, r *http.Request) (string, bool) {
	var body communityReasonBody
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return "", false
	}
	reason := strings.TrimSpace(strings.ToValidUTF8(body.Reason, ""))
	if reason == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "reason is required")
		return "", false
	}
	if len([]rune(reason)) > communityReasonRunes {
		httputil.WriteErr(w, http.StatusBadRequest,
			fmt.Sprintf("reason must be at most %d characters", communityReasonRunes))
		return "", false
	}
	return reason, true
}

func (h *Handler) handleCommunityCommentDelete(w http.ResponseWriter, r *http.Request) {
	h.mutateCommunityComment(w, r, false)
}

func (h *Handler) handleCommunityCommentRestore(w http.ResponseWriter, r *http.Request) {
	h.mutateCommunityComment(w, r, true)
}

// mutateCommunityComment is the one soft-delete toggle. The row is locked, the
// state checked (409 when already there), the update and audit row commit
// together so a removal never lands without its reason.
func (h *Handler) mutateCommunityComment(w http.ResponseWriter, r *http.Request, restore bool) {
	actor, ok := h.communityReady(w, r, communityCanManage)
	if !ok {
		return
	}
	uid, err := database.ParseUUID(strings.TrimSpace(r.PathValue("id")))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	id := database.PgUUIDString(uid)
	reason, ok := readCommunityReason(w, r)
	if !ok {
		return
	}
	verb, failed := "delete", "comment removal failed"
	if restore {
		verb, failed = "restore", "comment restore failed"
	}
	ctx := r.Context()
	table, err := h.firstExistingTable(ctx, communityCommentTable)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, failed)
		return
	}
	if table == "" {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "community comments unavailable")
		return
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, failed)
		return
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	before, err := scanCommunityComment(tx.QueryRow(ctx, `select `+communityCommentColumns+
		` from `+table+` c left join public.profiles p on p.id = c.profile_id where c.id = $1::uuid for update of c`, id))
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, failed)
		return
	}
	if restore && before.DeletedAt == nil {
		httputil.WriteErr(w, http.StatusConflict, "comment is not deleted")
		return
	}
	// Only account erasure clears the author; its comments stay down.
	if restore && before.ProfileID == nil {
		httputil.WriteErr(w, http.StatusConflict, "the author's account was erased")
		return
	}
	if restore && before.DeletedBySelf {
		var moderated bool
		// Only when the removal in force is the moderation one: an older
		// delete-then-restore must not let a moderator undo the author's own
		// later removal.
		if err := tx.QueryRow(ctx, `
select coalesce((
  select action = $2 and created_at >= $4
  from kernel.audit_logs
  where resource = 'orbit_comments' and record_id = $1 and action in ($2, $3)
  order by seq_id desc
  limit 1
), false)`, id, auditCommunityCommentDelete, auditCommunityCommentRestore, before.DeletedAt).Scan(&moderated); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, failed)
			return
		}
		if !moderated {
			httputil.WriteErr(w, http.StatusConflict, "author removed this comment")
			return
		}
	}
	if !restore && before.DeletedAt != nil {
		httputil.WriteErr(w, http.StatusConflict, "comment is already deleted")
		return
	}
	set := `deleted_at = now(), deleted_by_profile_id = $2::uuid`
	if restore {
		set = `deleted_at = null, deleted_by_profile_id = null`
	}
	args := []any{id}
	if !restore {
		args = append(args, actor.ID)
	}
	if _, err := tx.Exec(ctx, `update `+table+` set `+set+` where id = $1::uuid`, args...); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, failed)
		return
	}
	after, err := scanCommunityComment(tx.QueryRow(ctx, `select `+communityCommentColumns+
		` from `+table+` c left join public.profiles p on p.id = c.profile_id where c.id = $1::uuid`, id))
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, failed)
		return
	}
	if !restore {
		after.DeletedBySelf = false
	}
	beforeJSON, _ := json.Marshal(before)
	afterJSON, _ := json.Marshal(map[string]any{"comment": after, "reason": reason})
	action, summary := auditCommunityCommentDelete,
		"Removed a learner comment on "+before.EntityType+" "+before.EntityID+": "+reason
	if restore {
		action, summary = auditCommunityCommentRestore,
			"Restored a learner comment on "+before.EntityType+" "+before.EntityID+": "+reason
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: action, Resource: "orbit_comments", RecordID: id,
		Summary: clipSystemText(summary, systemMessageRunes), Before: beforeJSON, After: afterJSON,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError,
			"audit write failed; the comment was not changed", "action", verb)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, failed)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "item": after})
}

// ---- overview --------------------------------------------------------------

func (h *Handler) handleCommunityOverview(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.communityReady(w, r, communityCanView); !ok {
		return
	}
	ctx := r.Context()
	comments, err := h.firstExistingTable(ctx, communityCommentTable)
	if err == nil && comments != "" {
		var orbit string
		orbit, err = h.firstExistingTable(ctx, communityOrbitTable)
		if err == nil && orbit == "" {
			comments = ""
		}
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "community lookup failed")
		return
	}
	if comments == "" {
		httputil.WriteJSON(w, http.StatusOK, map[string]any{"available": false})
		return
	}
	content, err := h.firstExistingTable(ctx, communityContentTable)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "community lookup failed")
		return
	}

	c, re, top, err := h.queryCommunityOverview(ctx, content)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "community overview failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"available": true, "comments": c, "reactions": re, "topEntities": top,
	})
}

// ---- reactions -------------------------------------------------------------

// listCommunityReactionAggregates pages the per-entity aggregate of one
// reaction table. sort is "total" or "recent"; the table and entity-type set
// are compile-time constants.
func (h *Handler) listCommunityReactionAggregates(w http.ResponseWriter, r *http.Request, table string, set map[string]bool) {
	if _, ok := h.communityReady(w, r, communityCanView); !ok {
		return
	}
	q := r.URL.Query()
	entityType, ok := parseCommunityEntityType(q.Get("entityType"), set)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid entityType")
		return
	}
	sort := strings.ToLower(strings.TrimSpace(q.Get("sort")))
	switch sort {
	case "", "total":
		sort = "total"
	case "recent":
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "invalid sort")
		return
	}
	search := clipSearchTerm(q.Get("q"), 200)
	page, size := parseCommunityPage(r)
	ctx := r.Context()
	existing, err := h.firstExistingTable(ctx, table)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "community lookup failed")
		return
	}
	if existing == "" {
		writeCommunityUnavailable(w)
		return
	}
	items, total, err := h.queryCommunityReactions(ctx, existing, entityType, search, sort, page, size)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "community reactions failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"available": true, "items": items, "total": total, "page": page, "pageSize": size,
	})
}

func (h *Handler) handleCommunityReactions(w http.ResponseWriter, r *http.Request) {
	h.listCommunityReactionAggregates(w, r, communityOrbitTable, communityOrbitEntityTypes)
}

func (h *Handler) handleCommunityContentReactions(w http.ResponseWriter, r *http.Request) {
	h.listCommunityReactionAggregates(w, r, communityContentTable, communityContentEntityTypes)
}

// ---- export ----------------------------------------------------------------

var communityExportColumns = []string{
	"id", "entity_type", "entity_id", "profile_id", "author_email", "author_name", "reaction",
	"body", "created_at", "edited_at", "deleted_at", "deleted_by_profile_id",
}

// communityCSVSafe neutralises spreadsheet formula injection, the same rule the
// feedback export applies: every text cell here is learner-controlled.
func communityCSVSafe(cells []string) []string {
	for i, c := range cells {
		if c != "" && strings.ContainsRune("=+-@\t\r", rune(c[0])) {
			cells[i] = "'" + c
		}
	}
	return cells
}

func communityExportRow(c communityComment) []string {
	str := func(p *string) string {
		if p == nil {
			return ""
		}
		return *p
	}
	ts := func(t *time.Time) string {
		if t == nil {
			return ""
		}
		return t.UTC().Format(time.RFC3339)
	}
	return communityCSVSafe([]string{
		c.ID, c.EntityType, c.EntityID, str(c.ProfileID), c.AuthorEmail, c.AuthorName, c.Reaction,
		c.Body, c.CreatedAt.UTC().Format(time.RFC3339), ts(c.EditedAt), ts(c.DeletedAt),
		str(c.DeletedByProfileID),
	})
}

func (h *Handler) handleCommunityExport(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.communityReady(w, r, communityCanView)
	if !ok {
		return
	}
	f, msg := parseCommunityCommentFilter(r)
	if msg != "" {
		httputil.WriteErr(w, http.StatusBadRequest, msg)
		return
	}
	ctx := r.Context()
	table, err := h.firstExistingTable(ctx, communityCommentTable)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "community lookup failed")
		return
	}
	if table == "" {
		httputil.WriteJSON(w, http.StatusOK, map[string]any{"available": false})
		return
	}
	items, _, err := h.queryCommunityComments(ctx, table, f, communityExportMax, 0, false)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "community export failed")
		return
	}
	// Same contract as the console exports: the audit row is written first and
	// the file only exists once it is.
	entry := consoleExportAudit{Surface: "community_comments", Format: "csv", Rows: len(items),
		Filters: map[string]string{}}
	for k, v := range map[string]string{"status": f.status, "entityType": f.entityType, "q": f.q, "profileId": f.profileID} {
		if v = clipExportValue(v); v != "" {
			entry.Filters[k] = v
		}
	}
	after, _ := json.Marshal(entry)
	if err := insertAudit(ctx, h.db.Pool(), actor, r, auditEntry{
		Action: auditExport, Resource: entry.Surface,
		Summary: consoleExportSummary(entry, "community comments"), After: after,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError,
			"audit failed; the export was not recorded", "surface", entry.Surface)
		return
	}

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition",
		`attachment; filename="community-comments-`+time.Now().UTC().Format("2006-01-02")+`.csv"`)
	w.Header().Set("Cache-Control", "no-store")
	cw := csv.NewWriter(w)
	_ = cw.Write(communityExportColumns)
	for _, it := range items {
		_ = cw.Write(communityExportRow(it))
	}
	cw.Flush()
	if err := cw.Error(); err != nil {
		slog.Warn("admin: community csv export write failed", "error", err)
	}
}
