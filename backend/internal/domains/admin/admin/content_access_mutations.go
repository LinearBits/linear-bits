package admin

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httputil"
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

	ctx := r.Context()
	changed, err := h.applyContentAccessUpdateTx(ctx, actor, r, changes, reason)
	if err != nil {
		writeContentAccessError(w, err)
		return
	}

	if h.engine != nil {
		h.engine.InvalidateCatalog()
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
