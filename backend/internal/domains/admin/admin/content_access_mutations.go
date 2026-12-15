package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

// ---------------------------------------------------------------------------
// PUT
// ---------------------------------------------------------------------------

type contentAccessCourseChange struct {
	CourseID string `json:"courseId"`
	IsPro    *bool  `json:"isPro"`
}

type contentAccessProblemChange struct {
	ProblemID string `json:"problemId"`
	IsPro     *bool  `json:"isPro"`
}

type contentAccessUpdate struct {
	Courses  []contentAccessCourseChange  `json:"courses"`
	Problems []contentAccessProblemChange `json:"problems"`
	Reason   string                       `json:"reason"`
}

// contentAccessChange is one validated, normalized change.
type contentAccessChange struct {
	refType string // "course" | "problem"
	id      string
	isPro   bool
}

// contentAccessInputError is a request the caller can fix. status is 400
// (malformed or unknown ids) or 409 (a row this lens does not own).
type contentAccessInputError struct {
	status int
	msg    string
}

func (e *contentAccessInputError) Error() string { return e.msg }

func badContentAccess(format string, args ...any) error {
	return &contentAccessInputError{status: http.StatusBadRequest, msg: fmt.Sprintf(format, args...)}
}

// decodeContentAccessUpdate parses and validates a PUT body. Unknown fields are
// refused, which is what retires the old whole-set modes (freeProblemIds,
// proProblemIds, freeCourseIds, proCourseIds, actions): they replaced every
// paywall of a kind and deleted rows they never named.
func decodeContentAccessUpdate(body io.Reader) ([]contentAccessChange, string, error) {
	decoder := json.NewDecoder(body)
	decoder.DisallowUnknownFields()
	var req contentAccessUpdate
	if err := decoder.Decode(&req); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			return nil, "", badContentAccess("request body is too large")
		}
		if field, ok := strings.CutPrefix(err.Error(), "json: unknown field "); ok {
			return nil, "", badContentAccess("unknown field %s", field)
		}
		return nil, "", badContentAccess("invalid json")
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return nil, "", badContentAccess("invalid json: one object expected")
	}

	reason := strings.TrimSpace(req.Reason)
	if reason == "" {
		return nil, "", badContentAccess("a reason is required: it is recorded in the audit log")
	}
	if utf8.RuneCountInString(reason) > maxContentAccessReason {
		return nil, "", badContentAccess("reason is longer than %d characters", maxContentAccessReason)
	}
	if len(req.Courses)+len(req.Problems) == 0 {
		return nil, "", badContentAccess("nothing to change: send courses or problems")
	}
	if len(req.Courses)+len(req.Problems) > maxContentAccessChanges {
		return nil, "", badContentAccess("too many changes in one request (max %d)", maxContentAccessChanges)
	}

	changes := make([]contentAccessChange, 0, len(req.Courses)+len(req.Problems))
	seen := map[paywallKey]bool{}
	add := func(refType, rawID string, isPro *bool, position int) error {
		id := strings.TrimSpace(rawID)
		if id == "" {
			return badContentAccess("%ss[%d]: %sId is required", refType, position, refType)
		}
		if isPro == nil {
			return badContentAccess("%s %s: isPro is required", refType, id)
		}
		key := paywallKey{refType, id}
		if seen[key] {
			return badContentAccess("%s %s is listed twice", refType, id)
		}
		seen[key] = true
		changes = append(changes, contentAccessChange{refType: refType, id: id, isPro: *isPro})
		return nil
	}
	for i, c := range req.Courses {
		if err := add("course", c.CourseID, c.IsPro, i); err != nil {
			return nil, "", err
		}
	}
	for i, p := range req.Problems {
		if err := add("problem", p.ProblemID, p.IsPro, i); err != nil {
			return nil, "", err
		}
	}
	return changes, reason, nil
}

func accessLabel(isPro bool) string {
	if isPro {
		return "pro"
	}
	return "free"
}

// contentAccessAudit is the Before/After document: the requested ids and the
// plan-paywall state each had and has.
type contentAccessAudit struct {
	Courses  map[string]string `json:"courses,omitempty"`
	Problems map[string]string `json:"problems,omitempty"`
}

func (a *contentAccessAudit) set(refType, id, state string) {
	if refType == "course" {
		if a.Courses == nil {
			a.Courses = map[string]string{}
		}
		a.Courses[id] = state
		return
	}
	if a.Problems == nil {
		a.Problems = map[string]string{}
	}
	a.Problems[id] = state
}

type contentAccessUpdateResult struct {
	OK      bool                 `json:"ok"`
	Changed int                  `json:"changed"`
	Totals  *contentAccessTotals `json:"totals,omitempty"`
}

func (h *Handler) handlePutContentAccess(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, canManageContentAccess)
	if !ok {
		return
	}
	changes, reason, err := decodeContentAccessUpdate(http.MaxBytesReader(w, r.Body, 256<<10))
	if err != nil {
		writeContentAccessError(w, err)
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}

	ctx := r.Context()
	changed := 0
	err = h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		n, entry, err := applyContentAccessChanges(ctx, tx, changes, reason)
		changed = n
		return entry, err
	})
	if err != nil {
		writeContentAccessError(w, err)
		return
	}

	if h.engine != nil && h.engine.Registry != nil {
		h.engine.Registry.Invalidate()
	}
	if h.catalogCache != nil {
		h.catalogCache.InvalidateCatalogCache()
	}

	result := contentAccessUpdateResult{OK: true, Changed: changed}
	// The write is committed: a failed recount must not report it as failed.
	if snap, err := h.loadContentAccess(ctx); err == nil {
		result.Totals = &snap.Totals
	}
	httputil.WriteJSON(w, http.StatusOK, result)
}

func writeContentAccessError(w http.ResponseWriter, err error) {
	var inputErr *contentAccessInputError
	if errors.As(err, &inputErr) {
		httputil.WriteErr(w, inputErr.status, inputErr.msg)
		return
	}
	httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "content access update failed")
}

// applyContentAccessChanges validates the ids against the live catalog, then
// writes only plan paywalls, inside the caller's transaction.
func applyContentAccessChanges(
	ctx context.Context, tx pgx.Tx, changes []contentAccessChange, reason string,
) (int, auditEntry, error) {
	var courseIDs, problemIDs []string
	for _, c := range changes {
		if c.refType == "course" {
			courseIDs = append(courseIDs, c.id)
		} else {
			problemIDs = append(problemIDs, c.id)
		}
	}

	unknownCourses, err := unknownIDs(ctx, tx,
		`select id from public.courses where id = any($1) and archived_at is null`, courseIDs)
	if err != nil {
		return 0, auditEntry{}, err
	}
	unknownProblems, err := unknownIDs(ctx, tx,
		`select id from public.problems where id = any($1) and archived_at is null`, problemIDs)
	if err != nil {
		return 0, auditEntry{}, err
	}
	if len(unknownCourses)+len(unknownProblems) > 0 {
		var parts []string
		if len(unknownCourses) > 0 {
			parts = append(parts, "unknown course ids: "+strings.Join(unknownCourses, ", "))
		}
		if len(unknownProblems) > 0 {
			parts = append(parts, "unknown problem ids: "+strings.Join(unknownProblems, ", "))
		}
		return 0, auditEntry{}, badContentAccess("%s", strings.Join(parts, "; "))
	}

	// Lock the rows that exist so a concurrent edit in Paywalls cannot turn
	// a plan row into an offer row between this read and the write below.
	existing := map[paywallKey]contentPaywallRow{}
	rows, err := tx.Query(ctx, `
select ref_type, ref_id, coalesce(required_entitlement, ''), coalesce(required_offer_id, ''), preview
from billing.paywalls
where (ref_type = 'course' and ref_id = any($1))
   or (ref_type = 'problem' and ref_id = any($2))
for update`, nonNilStrings(courseIDs), nonNilStrings(problemIDs))
	if err != nil {
		return 0, auditEntry{}, err
	}
	for rows.Next() {
		var key paywallKey
		var row contentPaywallRow
		if err := rows.Scan(&key.refType, &key.refID, &row.entitlement, &row.offer, &row.preview); err != nil {
			rows.Close()
			return 0, auditEntry{}, err
		}
		row.entitlement = strings.TrimSpace(row.entitlement)
		row.offer = strings.TrimSpace(row.offer)
		existing[key] = row
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, auditEntry{}, err
	}

	var conflicts []string
	for _, c := range changes {
		if row, ok := existing[paywallKey{c.refType, c.id}]; ok && !row.isPlan() {
			conflicts = append(conflicts, c.refType+" "+c.id+" ("+describeRequirement(row.requirement())+")")
		}
	}
	if len(conflicts) > 0 {
		return 0, auditEntry{}, &contentAccessInputError{
			status: http.StatusConflict,
			msg: "not a plan paywall, edit it in Billing Catalog → Paywalls: " +
				strings.Join(conflicts, "; "),
		}
	}

	var before, after contentAccessAudit
	changed, madePro, madeFree := 0, 0, 0
	for _, c := range changes {
		_, wasPro := existing[paywallKey{c.refType, c.id}]
		before.set(c.refType, c.id, accessLabel(wasPro))
		after.set(c.refType, c.id, accessLabel(c.isPro))
		if wasPro == c.isPro {
			continue
		}
		if c.isPro {
			tag, err := tx.Exec(ctx, `
insert into billing.paywalls (ref_type, ref_id, required_entitlement, preview)
values ($1, $2, $3, true)
on conflict (ref_type, ref_id) do nothing`, c.refType, c.id, contentAccessEntitlement)
			if err != nil {
				return 0, auditEntry{}, err
			}
			if tag.RowsAffected() == 0 {
				// Inserted by someone else since the locked read. A plan row
				// already says what was asked; anything else is a conflict.
				var row contentPaywallRow
				if err := tx.QueryRow(ctx, `
select coalesce(required_entitlement, ''), coalesce(required_offer_id, ''), preview
from billing.paywalls where ref_type = $1 and ref_id = $2 for update`, c.refType, c.id).Scan(
					&row.entitlement, &row.offer, &row.preview); err != nil {
					return 0, auditEntry{}, err
				}
				row.entitlement, row.offer = strings.TrimSpace(row.entitlement), strings.TrimSpace(row.offer)
				if !row.isPlan() {
					return 0, auditEntry{}, &contentAccessInputError{
						status: http.StatusConflict,
						msg: "not a plan paywall, edit it in Billing Catalog → Paywalls: " +
							c.refType + " " + c.id + " (" + describeRequirement(row.requirement()) + ")",
					}
				}
				before.set(c.refType, c.id, "pro")
				continue
			}
			madePro++
		} else {
			tag, err := tx.Exec(ctx, `
delete from billing.paywalls
where ref_type = $1 and ref_id = $2
  and required_entitlement = $3
  and coalesce(btrim(required_offer_id), '') = ''`, c.refType, c.id, contentAccessEntitlement)
			if err != nil {
				return 0, auditEntry{}, err
			}
			if tag.RowsAffected() == 0 {
				before.set(c.refType, c.id, "free")
				continue
			}
			madeFree++
		}
		changed++
	}

	beforeJSON, err := json.Marshal(before)
	if err != nil {
		return 0, auditEntry{}, err
	}
	afterJSON, err := json.Marshal(after)
	if err != nil {
		return 0, auditEntry{}, err
	}
	summary := fmt.Sprintf("Content access: %s, %s (%d to Pro, %d to Free) — %s",
		countNoun(len(courseIDs), "course"), countNoun(len(problemIDs), "problem"),
		madePro, madeFree, reason)
	return changed, auditEntry{
		Action:   contentAccessAuditAction,
		Resource: "billing_paywall",
		RecordID: "content_access",
		Summary:  summary,
		Before:   beforeJSON,
		After:    afterJSON,
	}, nil
}

func countNoun(n int, noun string) string {
	if n == 1 {
		return "1 " + noun
	}
	return strconv.Itoa(n) + " " + noun + "s"
}

func describeRequirement(req *contentAccessRequirement) string {
	if req == nil {
		return "plan"
	}
	switch req.Kind {
	case "offer":
		return "sold separately as offer " + req.ID
	case "entitlement":
		return "requires entitlement " + req.ID
	default:
		return "no requirement left"
	}
}

func nonNilStrings(ids []string) []string {
	if ids == nil {
		return []string{}
	}
	return ids
}

// unknownIDs returns the ids the query (selecting one id column for
// `id = any($1)`) does not find, sorted.
func unknownIDs(ctx context.Context, tx pgx.Tx, query string, ids []string) ([]string, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	rows, err := tx.Query(ctx, query, ids)
	if err != nil {
		return nil, err
	}
	found := map[string]bool{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return nil, err
		}
		found[id] = true
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	var missing []string
	for _, id := range ids {
		if !found[id] {
			missing = append(missing, id)
		}
	}
	sort.Strings(missing)
	return missing, nil
}
