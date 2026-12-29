package learning

import (
	"context"
	"errors"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	// minStatsSample is the floor for the public per-problem read, counted in
	// distinct learners with a verified pass who reported an attempt. Below it
	// the API sends no numbers — an "acceptance rate" off
	// four learners is noise dressed as a community signal, and it would also
	// describe an identifiable handful of people.
	minStatsSample = 20
	// minRuntimeSample is the same floor for a runtime percentile, counted in
	// learner-reported accepted submissions that reported a runtime.
	minRuntimeSample = 20
	// runtimeLadderPoints is the ladder length migration 137 writes: index i is
	// the i-th percentile, so a percentile answer is exact to one point and no
	// finer. The API reports that resolution rather than implying more.
	runtimeLadderPoints = 101
	// maxStatsProblemIDs bounds one batch read — a course grid asks for a screen
	// of cards, not the whole catalog.
	maxStatsProblemIDs = 100
	// problemStatsRefreshInterval is how often StartProblemStatsWorker recomputes
	// learn.problem_stats. Page views only read the precomputed rows.
	problemStatsRefreshInterval = 15 * time.Minute
	// problemStatsWorkerWait keeps the first scheduled pass off the boot path.
	problemStatsWorkerWait = 3 * time.Minute
)

// Reasons a percentile is withheld. The client renders exactly what it is sent,
// so "no number" always arrives with the reason there is none.
const (
	statsReasonNoStats        = "no_stats"
	statsReasonSampleTooSmall = "sample_too_small"
	statsReasonNotAccepted    = "not_accepted"
	statsReasonNoRuntime      = "no_runtime"
)

// ProblemStatsRow is one precomputed aggregate row. Language "" is the rollup
// across every language.
type ProblemStatsRow struct {
	ProblemID          string
	Language           string
	Attempts           int
	Accepted           int
	DistinctAttempters int
	DistinctSolvers    int
	RuntimeSamples     int
	// RuntimeLadderMs is ascending; index i is the i-th percentile runtime of
	// accepted submissions. Empty when no accepted submission reported one.
	RuntimeLadderMs []int
	ComputedAt      time.Time
}

// ProblemStatsDTO is the public per-problem signal.
//
// Every number is a pointer so that suppression is structural: below
// minStatsSample the response carries the problem id, sampleTooSmall and the
// threshold, and literally nothing else. A frontend cannot accidentally render a
// meaningless rate because the field is not there to render.
type ProblemStatsDTO struct {
	ProblemID          string `json:"problemId"`
	Language           string `json:"language"`
	SampleTooSmall     bool   `json:"sampleTooSmall"`
	MinSample          int    `json:"minSample"`
	Attempts           *int   `json:"attempts,omitempty"`
	Accepted           *int   `json:"accepted,omitempty"`
	DistinctAttempters *int   `json:"distinctAttempters,omitempty"`
	DistinctSolvers    *int   `json:"distinctSolvers,omitempty"`
	// AcceptanceRate is learner-reported accepts / attempts among learners
	// with a runner-verified pass, 0..1. Individual rows are not attested.
	AcceptanceRate *float64   `json:"acceptanceRate,omitempty"`
	ComputedAt     *time.Time `json:"computedAt,omitempty"`
}

// RuntimePercentileDTO answers "how did this runtime compare".
type RuntimePercentileDTO struct {
	ProblemID string `json:"problemId"`
	Language  string `json:"language"`
	RuntimeMs *int   `json:"runtimeMs,omitempty"`
	Samples   int    `json:"samples"`
	// MinSample is the floor a sample_too_small refusal was measured against. It
	// covers two counts that must BOTH clear it — reported accepted runs with a runtime,
	// and the distinct learners behind them — which today share one threshold.
	MinSample int `json:"minSample"`
	// BeatsPct is the share of reported accepted submissions in this language
	// that were slower. Absent whenever Reason is set.
	BeatsPct *int `json:"beatsPct,omitempty"`
	// ResolutionPct is how coarse the answer is: the ladder holds one point per
	// this many percent, so 78 means "78 give or take ResolutionPct", never
	// better. Sent so the UI can hedge honestly instead of printing a false
	// precision.
	ResolutionPct int        `json:"resolutionPct"`
	Reason        string     `json:"reason,omitempty"`
	ComputedAt    *time.Time `json:"computedAt,omitempty"`
}

// ProblemStatsStore is the optional aggregate surface. It is deliberately not
// owner-scoped: these are community numbers, readable by an anonymous visitor.
type ProblemStatsStore interface {
	// ProblemStats reads precomputed rows for the given problems in one language
	// ("" = the all-languages rollup).
	ProblemStats(ctx context.Context, problemIDs []string, language string) ([]ProblemStatsRow, error)
	// RefreshProblemStats recomputes problems with new submissions or queued
	// progress/deletion changes, returning how many rows it changed.
	RefreshProblemStats(ctx context.Context) (int, error)
}

func (h *Handler) registerProblemStatsRoutes(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization))
	free := httproute.With(mux, httproute.Access(httproute.Public), httproute.Free())
	free.HandleFunc("GET /api/learning/problem-stats", h.learnGated(h.handleGetProblemStats))
	free.HandleFunc("GET /api/learning/problem-stats/percentile", h.learnGated(h.handleGetRuntimePercentile))
	saved.HandleFunc("GET /api/learning/submissions/{id}/percentile", h.learnGated(h.handleGetSubmissionPercentile))
}

func (h *Handler) problemStatsStore(w http.ResponseWriter) (ProblemStatsStore, bool) {
	return storeOrUnavailable[ProblemStatsStore](h, w, "problem stats unavailable")
}

// statsLanguage normalizes the ?language= filter. Empty means the rollup across
// every language, which is what a catalog card wants.
func statsLanguage(raw string) string {
	lang := strings.ToLower(strings.TrimSpace(raw))
	if len(lang) > maxSubmissionLanguage {
		return ""
	}
	return queryText(lang)
}

// statsProblemIDs reads the requested ids from either ?problemIds=a,b or
// repeated ?problemId=. Trimmed, de-duplicated, capped. truncated is true when
// more unique ids were requested than maxStatsProblemIDs.
func statsProblemIDs(r *http.Request) (ids []string, truncated bool) {
	raw := r.URL.Query()["problemId"]
	for _, group := range r.URL.Query()["problemIds"] {
		raw = append(raw, strings.Split(group, ",")...)
	}
	seen := make(map[string]bool, len(raw))
	out := make([]string, 0, len(raw))
	for _, candidate := range raw {
		id := canonicalItemID(queryText(candidate))
		if id == "" || len(id) > maxSubmissionProblemID || seen[id] {
			continue
		}
		seen[id] = true
		if len(out) == maxStatsProblemIDs {
			truncated = true
			continue
		}
		out = append(out, id)
	}
	return out, truncated
}

// presentStats applies the small-sample rule. The suppressed shape is the whole
// point: no counts, no rate, just the fact that there is not enough data yet.
func presentStats(problemID, language string, row *ProblemStatsRow) ProblemStatsDTO {
	out := ProblemStatsDTO{
		ProblemID:      problemID,
		Language:       language,
		SampleTooSmall: true,
		MinSample:      minStatsSample,
	}
	if row == nil || row.DistinctAttempters < minStatsSample {
		return out
	}
	rate := 0.0
	if row.Attempts > 0 {
		rate = float64(row.Accepted) / float64(row.Attempts)
	}
	computedAt := row.ComputedAt
	attempts, accepted := row.Attempts, row.Accepted
	attempters, solvers := row.DistinctAttempters, row.DistinctSolvers
	out.SampleTooSmall = false
	out.Attempts = &attempts
	out.Accepted = &accepted
	out.DistinctAttempters = &attempters
	out.DistinctSolvers = &solvers
	out.AcceptanceRate = &rate
	out.ComputedAt = &computedAt
	return out
}

// runtimeBeatsPct reads a percentile off the ascending quantile ladder: the
// largest index whose value is at most runtimeMs is this runtime's own
// percentile, and what it beat is the rest.
//
// Approximate by construction — the ladder is a fixed number of points, so the
// answer is quantized to ladderResolutionPct. Callers ship that number with it.
func runtimeBeatsPct(ladder []int, runtimeMs int) int {
	if len(ladder) < 2 {
		return 0
	}
	// runtimeMs comes off a query string, so math.MaxInt wraps negative on the
	// +1 below — SearchInts then answers 0 and the slowest possible submission
	// reported "beat 100%". Saturate instead: a runtime at or past the top of
	// the ladder beat nobody.
	if runtimeMs >= ladder[len(ladder)-1] {
		return 0
	}
	// SearchInts returns the count of entries <= runtimeMs, so -1 is that
	// entry's index; -1 means faster than every point on the ladder.
	idx := sort.SearchInts(ladder, runtimeMs+1) - 1
	if idx < 0 {
		return 100
	}
	pct := idx * 100 / (len(ladder) - 1)
	if pct > 100 {
		pct = 100
	}
	return 100 - pct
}

// ladderResolutionPct is how many percentage points one ladder step covers.
func ladderResolutionPct(ladder []int) int {
	if len(ladder) < 2 {
		return 100
	}
	step := 100 / (len(ladder) - 1)
	if step < 1 {
		return 1
	}
	return step
}

// buildRuntimePercentile is the whole percentile decision, kept pure so the
// small-sample rule is testable without a database.
func buildRuntimePercentile(
	problemID, language string,
	runtimeMs *int,
	accepted bool,
	row *ProblemStatsRow,
) RuntimePercentileDTO {
	out := RuntimePercentileDTO{
		ProblemID:     problemID,
		Language:      language,
		RuntimeMs:     runtimeMs,
		MinSample:     minRuntimeSample,
		ResolutionPct: 100,
	}
	if row != nil {
		out.Samples = row.RuntimeSamples
		computedAt := row.ComputedAt
		out.ComputedAt = &computedAt
		out.ResolutionPct = ladderResolutionPct(row.RuntimeLadderMs)
	}
	switch {
	case !accepted:
		out.Reason = statsReasonNotAccepted
	case runtimeMs == nil:
		out.Reason = statsReasonNoRuntime
	case row == nil || len(row.RuntimeLadderMs) < 2:
		out.Reason = statsReasonNoStats
	// Two floors, because they answer different objections. RuntimeSamples keeps
	// the ladder from being shaped by four runs; DistinctSolvers keeps "you beat
	// 78% of accepted Go submissions" from meaning "of one person's twenty runs",
	// which is neither a community signal nor a comparison a learner would
	// consent to being on either side of.
	case row.RuntimeSamples < minRuntimeSample ||
		row.DistinctSolvers < minStatsSample:
		out.Reason = statsReasonSampleTooSmall
	default:
		beats := runtimeBeatsPct(row.RuntimeLadderMs, *runtimeMs)
		out.BeatsPct = &beats
	}
	return out
}

// handleGetProblemStats is a PUBLIC read: an anonymous visitor comparing
// problems is exactly who the acceptance rate is for, so it takes no session.
func (h *Handler) handleGetProblemStats(w http.ResponseWriter, r *http.Request) {
	store, ok := h.problemStatsStore(w)
	if !ok {
		return
	}
	ids, truncated := statsProblemIDs(r)
	if len(ids) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "problemId required")
		return
	}
	langRaw := r.URL.Query().Get("language")
	// statsLanguage reads an over-long value as "" (the rollup), which would
	// answer a one-language question with every language's numbers.
	if len(strings.TrimSpace(langRaw)) > maxSubmissionLanguage {
		httputil.WriteErr(w, http.StatusBadRequest, "language too long")
		return
	}
	if !utf8.ValidString(langRaw) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid language")
		return
	}
	language := statsLanguage(langRaw)
	rows, err := store.ProblemStats(r.Context(), ids, language)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	// Public reads no longer trigger RefreshProblemStats — that work belongs to
	// StartProblemStatsWorker. Unauthenticated nudge was a DB amplification vector.
	byID := make(map[string]ProblemStatsRow, len(rows))
	for _, row := range rows {
		byID[row.ProblemID] = row
	}
	// One entry per requested id, in the order asked for: a problem with no
	// submissions yet answers "sample too small" rather than going missing, so
	// the caller never has to distinguish absent from unknown.
	out := make([]ProblemStatsDTO, 0, len(ids))
	for _, id := range ids {
		if row, found := byID[id]; found {
			out = append(out, presentStats(id, language, &row))
			continue
		}
		out = append(out, presentStats(id, language, nil))
	}
	httputil.WriteJSON(w, http.StatusOK, problemStatsResponse{Stats: out, Truncated: truncated})
}

// handleGetRuntimePercentile answers for a runtime the caller names — the run
// studio has a number in hand before any submission is persisted. Public,
// because it reveals nothing but the shape of the community's runtimes.
func (h *Handler) handleGetRuntimePercentile(w http.ResponseWriter, r *http.Request) {
	store, ok := h.problemStatsStore(w)
	if !ok {
		return
	}
	problemID := canonicalItemID(queryText(r.URL.Query().Get("problemId")))
	if problemID == "" || len(problemID) > maxSubmissionProblemID {
		httputil.WriteErr(w, http.StatusBadRequest, "problemId required")
		return
	}
	// A language is REQUIRED here, unlike on the batch read. The language=''
	// rollup ladder mixes every language's runtimes, so ranking a Go run against
	// it would answer "you beat 78% of submissions" with a number that is mostly
	// about Python being slower. The rollup is right for an acceptance rate and
	// wrong for a runtime comparison.
	langRaw := strings.TrimSpace(r.URL.Query().Get("language"))
	if langRaw == "" {
		httputil.WriteErr(w, http.StatusBadRequest,
			"language required: a runtime is only comparable within one language")
		return
	}
	if len(langRaw) > maxSubmissionLanguage {
		httputil.WriteErr(w, http.StatusBadRequest, "language too long")
		return
	}
	language := statsLanguage(langRaw)
	if language == "" {
		httputil.WriteErr(w, http.StatusBadRequest,
			"language required: a runtime is only comparable within one language")
		return
	}
	runtimeMs, err := strconv.Atoi(strings.TrimSpace(r.URL.Query().Get("runtimeMs")))
	if err != nil || runtimeMs < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "runtimeMs must be a non-negative integer")
		return
	}
	row, err := h.oneProblemStat(r.Context(), store, problemID, language)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK,
		buildRuntimePercentile(problemID, language, &runtimeMs, true, row))
}

// handleGetSubmissionPercentile answers for one of the caller's own stored
// submissions, so the verdict and runtime come from the row rather than the URL.
func (h *Handler) handleGetSubmissionPercentile(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	submissions, ok := h.submissionStore(w)
	if !ok {
		return
	}
	store, ok := h.problemStatsStore(w)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id required")
		return
	}
	type summaryStore interface {
		GetSubmissionSummary(ctx context.Context, ownerID, id string) (SubmissionDTO, error)
	}
	load := submissions.GetSubmission
	if summaries, ok := submissions.(summaryStore); ok {
		load = summaries.GetSubmissionSummary
	}
	submission, err := load(r.Context(), owner, id)
	if err != nil {
		if errors.Is(err, errSubmissionNotFound) {
			httputil.WriteErr(w, http.StatusNotFound, "submission not found")
			return
		}
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	row, err := h.oneProblemStat(
		r.Context(), store, submission.ProblemID, submission.Language)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, buildRuntimePercentile(
		submission.ProblemID, submission.Language, submission.RuntimeMs,
		submission.Verdict == "accepted", row))
}

func (h *Handler) oneProblemStat(
	ctx context.Context,
	store ProblemStatsStore,
	problemID, language string,
) (*ProblemStatsRow, error) {
	rows, err := store.ProblemStats(ctx, []string{problemID}, language)
	if err != nil {
		return nil, err
	}
	for i := range rows {
		if rows[i].ProblemID == problemID {
			return &rows[i], nil
		}
	}
	return nil, nil
}
