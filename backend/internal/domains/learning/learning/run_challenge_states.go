package learning

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Trusted-run challenge state beside learning_run_challenges (migration
// 20261215060935): the source a challenge is bound to, its release after a
// judge fault, and whether a verified pass was assisted.

var (
	errRunChallengeReleased = errors.New("run challenge released")

	contentVersionNumeric = regexp.MustCompile(`^(\d+)(?:\.(\d+))?(?:\.(\d+))?$`)
	judgeFaultCode        = regexp.MustCompile(`^runner-[a-z0-9-]{1,48}$`)
)

// runChallengeReleaseDailyCap bounds refunds per learner per 24 hours. The
// judge's refusal reaches the API only as the client's report, so the cap is
// what keeps a false report from making failing submissions free.
const runChallengeReleaseDailyCap = 5

const reasonSandboxRunRefund = "sandbox_run_refund"

// normalizeContentVersion mirrors the judge's normalizeContentVersion
// (web/scripts/production-server/judgeArtifacts.mjs): a numeric version is
// MAJOR.MINOR.PATCH with missing parts zero, so "1", "1.0" and "1.0.0" are one
// version; anything else compares as written; empty is "1".
func normalizeContentVersion(raw string) string {
	version := strings.TrimSpace(raw)
	if version == "" {
		version = "1"
	}
	m := contentVersionNumeric.FindStringSubmatch(version)
	if m == nil {
		return version
	}
	parts := [3]int{}
	for i, part := range m[1:] {
		if part == "" {
			continue
		}
		n, err := strconv.Atoi(part)
		if err != nil {
			return version
		}
		parts[i] = n
	}
	return strconv.Itoa(parts[0]) + "." + strconv.Itoa(parts[1]) + "." + strconv.Itoa(parts[2])
}

type runProblemState int

const (
	runProblemMissing runProblemState = iota
	runProblemStale
	runProblemCurrent
)

// runProblemVersion checks a run's problem against the catalog: published,
// a problem, and at the item's current content version (normalized like the
// judge). current is the catalog's version.
func (h *Handler) runProblemVersion(ctx context.Context, problemID, version string) (runProblemState, string, error) {
	if h.aiGrounding == nil {
		return runProblemMissing, "", errRunCatalogUnavailable
	}
	item, err := h.aiGrounding.PublicContentItemByID(ctx, problemID)
	if err != nil {
		return runProblemMissing, "", err
	}
	if item == nil || !item.Published || item.PublishedAt == nil || item.Archived || item.Kind != "problem" {
		return runProblemMissing, "", nil
	}
	current := strings.TrimSpace(item.ContentVersion)
	if current != "" && normalizeContentVersion(current) != normalizeContentVersion(version) {
		return runProblemStale, current, nil
	}
	return runProblemCurrent, current, nil
}

// writeRunContentVersionStale answers a challenge for a version the catalog no
// longer serves before anything is charged: the judge would refuse it.
func writeRunContentVersionStale(w http.ResponseWriter, current string) {
	httputil.WriteJSON(w, http.StatusConflict, runContentVersionStaleResponse{
		Error:          "this problem changed; reload it and submit again",
		Code:           "content-version-stale",
		CurrentVersion: current,
	})
}

type runContentVersionStaleResponse struct {
	Error          string `json:"error"`
	Code           string `json:"code"`
	CurrentVersion string `json:"currentVersion,omitempty"`
}

// runChallengeStateStore is the optional RunChallengeStore extension; a store
// without it binds no source and releases nothing.
type runChallengeStateStore interface {
	// BindRunChallengeSource records the source a challenge is issued for, or
	// checks a retry names the same one (nil included). ErrRunChallengeMismatch
	// when it does not; errRunChallengeReleased when the challenge was released.
	BindRunChallengeSource(ctx context.Context, profileID string, nonceHash, source []byte) error
	RunChallengeReleased(ctx context.Context, profileID string, nonceHash []byte) (bool, error)
	ReleaseRunChallenge(ctx context.Context, profileID string, nonceHash []byte, code string, now time.Time, dailyCap int) (runChallengeRelease, error)
	// RunPassAssisted reports whether the learner viewed the reference solution
	// before the challenge was issued.
	RunPassAssisted(ctx context.Context, profileID string, nonceHash []byte) (bool, error)
}

type runChallengeRelease struct {
	Released bool
	Limited  bool
}

// runChallengeNonceHash is the learning_run_challenges key for a learner's
// submission nonce (handleIssueRunChallenge derives the challenge id the same
// way).
func runChallengeNonceHash(profileID, nonce string) []byte {
	challengeID := sha256.Sum256([]byte("trusted-run-challenge:" + profileID + ":" + nonce))
	jti := base64.RawURLEncoding.EncodeToString(challengeID[:])
	sum := sha256.Sum256([]byte(jti))
	return sum[:]
}

// releasableJudgeCode reports whether the judge answered code without judging
// the source: a sandbox fault (runner-*), no hidden suite or certified support,
// a full queue, or a content version it has not certified.
func releasableJudgeCode(code string) bool {
	switch code {
	case "judge-hidden-unavailable", "judge-support-unavailable", "judge-busy", "content-version-uncertified":
		return true
	}
	return judgeFaultCode.MatchString(code)
}

// runQuotaRefunder is the optional runQuotaMeter method that returns a
// charged sandbox run. refunded is false when ref was never charged.
type runQuotaRefunder interface {
	refund(ctx context.Context, ownerID, ref string) (refunded bool, err error)
}

func (m engineRunQuotaMeter) refund(ctx context.Context, ownerID, ref string) (bool, error) {
	if m.e == nil {
		return false, nil
	}
	_, charged, err := m.e.MeterChargedAt(ctx, ownerID, entitlementkit.MeterSandboxRuns, reasonSandboxRun, ref)
	if err != nil || !charged {
		return false, err
	}
	if _, err := m.e.Refund(ctx, ownerID, entitlementkit.MeterSandboxRuns, 1, reasonSandboxRunRefund, ref); err != nil {
		return false, err
	}
	return true, nil
}

type releaseRunChallengeBody struct {
	Nonce string `json:"nonce"`
	// Code is the judge's error code for the refused challenge.
	Code string `json:"code"`
	// RetryAfterSeconds is the judge's Retry-After, passed back on judge-busy.
	RetryAfterSeconds int `json:"retryAfterSeconds,omitempty"`
}

type releaseRunChallengeResponse struct {
	Released bool `json:"released"`
	Refunded bool `json:"refunded"`
	// Reason says why nothing was released: "daily-limit".
	Reason            string         `json:"reason,omitempty"`
	RetryAfterSeconds int            `json:"retryAfterSeconds,omitempty"`
	Quota             map[string]any `json:"quota,omitempty"`
}

// handleReleaseRunChallenge returns a submit charge the judge never judged.
// The client calls it with the submission nonce and the judge's error code
// when the judge refused the challenge before running it (503 runner-* or
// judge-hidden-unavailable, 429 judge-busy, 409 content-version-uncertified).
// The challenge is revoked — it can no longer be re-issued or redeemed — and
// the charge for "submit:"+nonce refunded, at most runChallengeReleaseDailyCap
// times a day. Idempotent per nonce.
func (h *Handler) handleReleaseRunChallenge(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if !h.requireReleaseFeature(w, r, featureflags.RunAttestation) {
		return
	}
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	v2 := h.runAttestationV2
	if v2 == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "run verification not configured")
		return
	}
	states, ok := v2.store.(runChallengeStateStore)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "run challenge release unavailable")
		return
	}
	var body releaseRunChallengeBody
	if !decode(w, r, &body) {
		return
	}
	nonce := strings.TrimSpace(body.Nonce)
	if !runTokenNoncePattern.MatchString(nonce) {
		httputil.WriteErr(w, http.StatusBadRequest, "nonce must be 16-64 lowercase hex characters")
		return
	}
	code := strings.TrimSpace(body.Code)
	if !releasableJudgeCode(code) {
		httputil.WriteErr(w, http.StatusBadRequest, "code is not a judge refusal that can be released")
		return
	}
	now := v2.now().UTC()
	release, err := states.ReleaseRunChallenge(r.Context(), p.ID, runChallengeNonceHash(p.ID, nonce), code, now, runChallengeReleaseDailyCap)
	if errors.Is(err, ErrRunChallengeMissing) {
		httputil.WriteErr(w, http.StatusNotFound, "run challenge not found")
		return
	}
	if errors.Is(err, ErrRunChallengeConsumed) {
		httputil.WriteErr(w, http.StatusConflict, "run challenge already redeemed")
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "release run challenge failed")
		return
	}
	out := releaseRunChallengeResponse{Released: release.Released}
	if release.Limited {
		out.Reason = "daily-limit"
	}
	if release.Released {
		if refunder, ok := h.runQuota.(runQuotaRefunder); ok {
			out.Refunded, err = refunder.refund(r.Context(), p.ID, "run:submit:"+nonce)
			if err != nil {
				h.writeErr(w, r, err, http.StatusServiceUnavailable, "run allowance unavailable")
				return
			}
		}
	}
	if code == "judge-busy" && body.RetryAfterSeconds > 0 {
		out.RetryAfterSeconds = min(body.RetryAfterSeconds, 300)
		w.Header().Set("Retry-After", strconv.Itoa(out.RetryAfterSeconds))
	}
	if quota, ok, err := h.runQuotaFor(r.Context(), p, now); err == nil && ok {
		out.Quota = quota.body()
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

// runChallengeSource reads the optional sourceSha256 of a challenge request:
// the lowercase hex SHA-256 of the UTF-8 source the client will submit. The
// challenge carries it as source_sha256; the judge refuses any other source,
// and refuses unbound challenges once JUDGE_REQUIRE_SOURCE_BOUND_CHALLENGE is
// on (docs/code-run.md).
func runChallengeSource(w http.ResponseWriter, raw string) (string, bool) {
	source := strings.TrimSpace(raw)
	if source != "" && !validSHA256Hex(source) {
		httputil.WriteErr(w, http.StatusBadRequest, "sourceSha256 must be 64 lowercase hex characters")
		return "", false
	}
	return source, true
}

// requireCurrentRunProblem answers 404 for a problem that is not published and
// 409 content-version-stale for a version the catalog no longer serves.
func (h *Handler) requireCurrentRunProblem(w http.ResponseWriter, r *http.Request, problemID, version string) bool {
	state, current, err := h.runProblemVersion(r.Context(), problemID, version)
	switch {
	case err != nil:
		h.writeErr(w, r, err, http.StatusInternalServerError, "issue run challenge failed")
	case state == runProblemMissing:
		httputil.WriteErr(w, http.StatusNotFound, "problem not found")
	case state == runProblemStale:
		writeRunContentVersionStale(w, current)
	default:
		return true
	}
	return false
}

// bindRunChallengeSource stores the challenge's source binding; a retry of
// the same submission key must name the same source and a released one is
// not issued again.
func (h *Handler) bindRunChallengeSource(
	w http.ResponseWriter, r *http.Request, v2 *runAttestationV2, profileID string, nonceHash []byte, sourceSHA256 string,
) bool {
	states, ok := v2.store.(runChallengeStateStore)
	if !ok {
		return true
	}
	var source []byte
	if sourceSHA256 != "" {
		source, _ = hex.DecodeString(sourceSHA256)
	}
	switch err := states.BindRunChallengeSource(r.Context(), profileID, nonceHash, source); {
	case errors.Is(err, ErrRunChallengeMismatch):
		httputil.WriteErr(w, http.StatusConflict, "this submission key is already in use")
	case errors.Is(err, errRunChallengeReleased):
		httputil.WriteErr(w, http.StatusConflict, "this submission was released; submit again")
	case err != nil:
		h.writeErr(w, r, err, http.StatusInternalServerError, "issue run challenge failed")
	default:
		return true
	}
	return false
}

// refuseReleasedRunChallenge answers 409 for a result on a released challenge:
// its charge was refunded, so it cannot also be a pass.
func (h *Handler) refuseReleasedRunChallenge(
	w http.ResponseWriter, r *http.Request, v2 *runAttestationV2, profileID string, nonceHash []byte,
) bool {
	states, ok := v2.store.(runChallengeStateStore)
	if !ok {
		return true
	}
	released, err := states.RunChallengeReleased(r.Context(), profileID, nonceHash)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "verify run failed")
		return false
	}
	if released {
		httputil.WriteErr(w, http.StatusConflict, "run challenge unavailable")
		return false
	}
	return true
}

// runPassAssisted reports whether the learner viewed the reference solution
// before the challenge was issued: the pass completes the item but is not an
// attested solve (course_evidence.go). Best-effort: unknown reads false.
func (h *Handler) runPassAssisted(ctx context.Context, v2 *runAttestationV2, profileID string, nonceHash []byte) bool {
	states, ok := v2.store.(runChallengeStateStore)
	if !ok {
		return false
	}
	assisted, err := states.RunPassAssisted(ctx, profileID, nonceHash)
	if err != nil {
		slog.WarnContext(ctx, "learning: assisted flag unavailable", "error", err)
		return false
	}
	return assisted
}
