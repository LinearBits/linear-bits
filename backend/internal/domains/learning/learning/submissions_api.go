package learning

import (
	"context"
	"errors"
	"math"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	// maxSubmissionCode mirrors problem_submissions.code's octet_length check and
	// maxDraftCode: the same editor buffer, so the same ceiling.
	maxSubmissionCode = 65_536
	// The envelope is one submission, so the request cap is the code cap plus
	// room for the metadata around it.
	maxSubmissionRequestSize = 96 << 10
	maxSubmissionProblemID   = 200
	maxSubmissionLanguage    = 24
	maxSubmissionVersion     = 80
	// A submission the client stamps hours from now would sort ahead of every
	// real one forever (and one stamped years ago behind them), so an
	// out-of-range createdAt falls back to server time.
	maxSubmissionClockSkew = 5 * time.Minute
)

// submissionVerdicts mirrors the problem_submissions.verdict check constraint.
// Anything outside it is normalized to 'error' rather than rejected: losing a
// submission because a new runner verdict shipped first is worse than storing a
// coarse one.
var submissionVerdicts = map[string]bool{
	"accepted": true, "wrong_answer": true, "runtime_error": true,
	"compile_error": true, "timeout": true, "error": true,
}

var (
	errSubmissionNotFound = errors.New("submission not found")
	// The client picks the submission id, so a collision with somebody else's id
	// is possible in principle. It is a client error, never a server one, and it
	// must not reveal whose row it hit.
	errSubmissionIDTaken = errors.New("submission id already used")
)

// SubmissionDTO is one durable graded run. `Code` is omitted from list
// responses (see withoutCode) — the history read is a summary and the source is
// fetched one submission at a time.
type SubmissionDTO struct {
	ID             string    `json:"id"`
	ProblemID      string    `json:"problemId"`
	Language       string    `json:"language"`
	Verdict        string    `json:"verdict"`
	Code           string    `json:"code,omitempty"`
	CasesPassed    int       `json:"casesPassed"`
	CasesTotal     int       `json:"casesTotal"`
	RuntimeMs      *int      `json:"runtimeMs,omitempty"`
	ContentVersion string    `json:"contentVersion,omitempty"`
	CreatedAt      time.Time `json:"createdAt"`
}

// withoutCode returns the list projection. Keeping it a method rather than a
// second DTO means a new column cannot be added to one shape and forgotten in
// the other.
func (s SubmissionDTO) withoutCode() SubmissionDTO {
	s.Code = ""
	return s
}

// SubmissionStore is the optional owner-scoped persistence surface for
// submission history. It stays separate from the legacy learner Store so the
// narrow test doubles that embed Store keep compiling.
type SubmissionStore interface {
	InsertSubmission(ctx context.Context, ownerID string, in SubmissionDTO) (SubmissionDTO, error)
	ListSubmissions(
		ctx context.Context, ownerID, problemID string, before time.Time, beforeID string, limit int,
	) ([]SubmissionDTO, error)
	GetSubmission(ctx context.Context, ownerID, id string) (SubmissionDTO, error)
}

func (h *Handler) registerSubmissionRoutes(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization))
	saved.HandleFunc("POST /api/learning/submissions", h.learnGated(h.handlePostSubmission))
	saved.HandleFunc("GET /api/learning/submissions", h.learnGated(h.handleGetSubmissions))
	saved.HandleFunc("GET /api/learning/submissions/{id}", h.learnGated(h.handleGetSubmission))
}

func (h *Handler) submissionStore(w http.ResponseWriter) (SubmissionStore, bool) {
	return storeOrUnavailable[SubmissionStore](h, w, "submissions unavailable")
}

// stripNUL removes NUL bytes. Postgres text columns reject them outright, so a
// source file (or a problem id) carrying one would turn a learner's
// submission into a 500 and lose the run — the one failure mode this table
// exists to prevent.
func stripNUL(s string) string {
	if !strings.ContainsRune(s, 0) {
		return s
	}
	return strings.ReplaceAll(s, "\x00", "")
}

// queryText is stripNUL for a percent-decoded query value, which unlike a JSON
// string may be invalid UTF-8. Postgres refuses that as a text parameter, so
// it reads as absent ("") rather than reaching a query as a 500.
func queryText(s string) string {
	if !utf8.ValidString(s) {
		return ""
	}
	return stripNUL(s)
}

// normalizeSubmission validates and clamps one submission. The returned error is
// safe to show the caller verbatim.
func normalizeSubmission(in SubmissionDTO, now time.Time) (SubmissionDTO, error) {
	out := in
	out.Code = stripNUL(in.Code)
	out.ProblemID = canonicalItemID(stripNUL(in.ProblemID))
	if out.ProblemID == "" {
		return out, errors.New("problemId required")
	}
	if len(out.ProblemID) > maxSubmissionProblemID {
		return out, errors.New("problemId too long")
	}
	out.Language = stripNUL(strings.ToLower(strings.TrimSpace(in.Language)))
	if out.Language == "" {
		out.Language = "go"
	}
	if len(out.Language) > maxSubmissionLanguage {
		return out, errors.New("language too long")
	}
	out.Verdict = strings.ToLower(strings.TrimSpace(in.Verdict))
	if !submissionVerdicts[out.Verdict] {
		out.Verdict = "error"
	}
	if len(out.Code) > maxSubmissionCode {
		return out, errors.New("code too large")
	}
	if out.CasesPassed < 0 || out.CasesTotal < 0 {
		return out, errors.New("case counts must be non-negative")
	}
	if out.CasesPassed > out.CasesTotal {
		return out, errors.New("casesPassed cannot exceed casesTotal")
	}
	if out.CasesPassed > math.MaxInt32 || out.CasesTotal > math.MaxInt32 {
		return out, errors.New("case counts out of range")
	}
	if out.RuntimeMs != nil {
		if *out.RuntimeMs < 0 {
			return out, errors.New("runtimeMs must be non-negative")
		}
	}
	if out.RuntimeMs != nil && *out.RuntimeMs > math.MaxInt32 {
		return out, errors.New("runtimeMs out of range")
	}
	out.ContentVersion = stripNUL(strings.TrimSpace(in.ContentVersion))
	if len(out.ContentVersion) > maxSubmissionVersion {
		return out, errors.New("contentVersion too long")
	}
	// The client id makes a retried push idempotent; a missing or malformed one
	// is filled in by the repository.
	out.ID = strings.TrimSpace(in.ID)
	if out.CreatedAt.IsZero() ||
		out.CreatedAt.After(now.Add(maxSubmissionClockSkew)) ||
		out.CreatedAt.Before(now.Add(-maxEventOccurredPast)) {
		out.CreatedAt = now
	}
	out.CreatedAt = out.CreatedAt.UTC()
	return out, nil
}

func (h *Handler) handlePostSubmission(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	store, ok := h.submissionStore(w)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxSubmissionRequestSize)
	var body struct {
		Submission SubmissionDTO `json:"submission"`
	}
	if !decode(w, r, &body) {
		return
	}
	submission, err := normalizeSubmission(body.Submission, time.Now().UTC())
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	// problemId is client-supplied: without this the paywall could be
	// recorded straight past.
	if h.problemLocked(r.Context(), ownerProfile, submission.ProblemID) {
		writeProblemLocked(w)
		return
	}
	stored, err := store.InsertSubmission(r.Context(), owner, submission)
	if err != nil {
		if errors.Is(err, errSubmissionIDTaken) {
			httputil.WriteErr(w, http.StatusConflict, "submission id already used")
			return
		}
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, submissionResponse{
		Submission: stored.withoutCode(),
	})
}

func (h *Handler) handleGetSubmissions(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.submissionStore(w)
	if !ok {
		return
	}
	rawProblemID := r.URL.Query().Get("problemId")
	problemID := canonicalItemID(queryText(rawProblemID))
	if problemID == "" && strings.TrimSpace(rawProblemID) != "" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid problemId")
		return
	}
	if len(problemID) > maxSubmissionProblemID {
		httputil.WriteErr(w, http.StatusBadRequest, "problemId too long")
		return
	}
	// Keyset pagination on (created_at, id): the list is strictly newest-first,
	// so the caller pages by passing back the oldest row it has seen. An offset
	// would skip rows whenever a new submission lands mid-scroll.
	//
	// The id is half the cursor because created_at is client-supplied, so ties
	// are ordinary — a retried batch stamps the same instant on several rows.
	// A created_at-only cursor silently dropped every row sharing the boundary
	// timestamp. `beforeId` is optional so an older caller still paginates as
	// before, just without the tie-break.
	var before time.Time
	if raw := strings.TrimSpace(r.URL.Query().Get("before")); raw != "" {
		parsed, err := time.Parse(time.RFC3339Nano, raw)
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "before must be an RFC3339 timestamp")
			return
		}
		before = parsed.UTC()
	}
	rawBeforeID := strings.TrimSpace(r.URL.Query().Get("beforeId"))
	beforeID := queryText(rawBeforeID)
	if beforeID == "" && rawBeforeID != "" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid beforeId")
		return
	}
	if len(beforeID) > maxSubmissionProblemID {
		httputil.WriteErr(w, http.StatusBadRequest, "beforeId too long")
		return
	}
	// limitParam is the house page shape: 50 by default, 200 hard ceiling.
	limit := limitParam(r)
	rows, err := store.ListSubmissions(r.Context(), owner, problemID, before, beforeID, limit)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	out := make([]SubmissionDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.withoutCode())
	}
	body := map[string]any{"submissions": out}
	// Only advertise a cursor when the page was full; otherwise the client
	// round-trips once more just to learn it is at the end.
	if len(out) == limit && limit > 0 {
		body["nextBefore"] = out[len(out)-1].CreatedAt
		body["nextBeforeId"] = out[len(out)-1].ID
	}
	httputil.WriteJSON(w, http.StatusOK, body)
}

func (h *Handler) handleGetSubmission(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.submissionStore(w)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id required")
		return
	}
	stored, err := store.GetSubmission(r.Context(), owner, id)
	if err != nil {
		// Someone else's submission and a nonexistent one answer identically, so
		// the endpoint cannot be used to probe which ids exist.
		if errors.Is(err, errSubmissionNotFound) {
			httputil.WriteErr(w, http.StatusNotFound, "submission not found")
			return
		}
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, submissionResponse{Submission: stored})
}
