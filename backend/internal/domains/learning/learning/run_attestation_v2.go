package learning

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	runChallengeIssuer   = "linear-pad-api"
	runChallengeAudience = "linear-learn-judge"
	runResultIssuer      = "linear-learn-judge"
	runResultAudience    = "linear-pad-api"
	runPolicyV2          = "canonical-v2"
	runChallengeTTL      = 5 * time.Minute
	runResultMaxTTL      = 2 * time.Minute
	runAttestationSkew   = 30 * time.Second
	maxPendingChallenges = 5
)

var (
	ErrRunChallengeCapacity = errors.New("too many pending run challenges")
	ErrRunChallengeMissing  = errors.New("run challenge not found")
	ErrRunChallengeMismatch = errors.New("run challenge binding mismatch")
	ErrRunChallengeExpired  = errors.New("run challenge expired")
	ErrRunChallengeConsumed = errors.New("run challenge already consumed")
)

// RunAttestationV2Config keeps the API challenge signer separate from the
// judge result verifiers. ResultVerifyKeys is a comma-separated list of
// kid:base64-public-key entries; retired keys stay listed during rotation.
type RunAttestationV2Config struct {
	ChallengeSigningKey string
	ChallengeSigningKID string
	ResultVerifyKeys    string
}

type runChallengeRecord struct {
	NonceHash      []byte
	ProfileID      string
	ProblemID      string
	ContentVersion string
	PolicyVersion  string
	Language       string
	IssuedAt       time.Time
	ExpiresAt      time.Time
}

type acceptedRunResult struct {
	NonceHash       []byte
	ProfileID       string
	ProblemID       string
	ContentVersion  string
	PolicyVersion   string
	Language        string
	ResultJTI       string
	ResultTokenHash []byte
	SourceHash      []byte
	JudgeBundleHash []byte
	ResultIssuedAt  time.Time
	ResultExpiresAt time.Time
	ResultExpired   bool
	ConsumedAt      time.Time
}

// RunChallengeStore owns the transactional challenge lifecycle. Implemented by
// Repository and kept separate from Store so narrow test doubles need not
// implement it.
type RunChallengeStore interface {
	// CreateRunChallenge stores the challenge, or finds the one an earlier
	// request for the same nonce stored, and returns the stored record.
	CreateRunChallenge(context.Context, runChallengeRecord, int) (runChallengeRecord, error)
	ConsumeRunChallenge(context.Context, acceptedRunResult) (replayed bool, err error)
}

type runAttestationV2 struct {
	store           RunChallengeStore
	challengeSigner ed25519.PrivateKey
	challengeKID    string
	resultKeys      map[string]ed25519.PublicKey
	now             func() time.Time
}

type runJWSHeader struct {
	Alg string `json:"alg"`
	Typ string `json:"typ"`
	KID string `json:"kid"`
}

type runChallengeClaims struct {
	V              int    `json:"v"`
	Iss            string `json:"iss"`
	Aud            string `json:"aud"`
	JTI            string `json:"jti"`
	Sub            string `json:"sub"`
	ProblemID      string `json:"problem_id"`
	ContentVersion string `json:"content_version"`
	Policy         string `json:"policy"`
	Language       string `json:"language"`
	// SourceSHA256 binds the challenge to one source; run_challenge_states.go.
	SourceSHA256 string `json:"source_sha256,omitempty"`
	IAT          int64  `json:"iat"`
	EXP          int64  `json:"exp"`
}

type runResultClaims struct {
	V              int    `json:"v"`
	Iss            string `json:"iss"`
	Aud            string `json:"aud"`
	JTI            string `json:"jti"`
	ChallengeJTI   string `json:"challenge_jti"`
	Sub            string `json:"sub"`
	ProblemID      string `json:"problem_id"`
	ContentVersion string `json:"content_version"`
	Policy         string `json:"policy"`
	Language       string `json:"language"`
	SourceSHA256   string `json:"source_sha256"`
	// JudgeBundleSHA256 is the digest of the judge bundle (tests and harness)
	// the run was graded against. Optional until every judge emits it.
	JudgeBundleSHA256 string `json:"judge_bundle_sha256,omitempty"`
	Verdict           string `json:"verdict"`
	Passed            int    `json:"passed"`
	Total             int    `json:"total"`
	IAT               int64  `json:"iat"`
	EXP               int64  `json:"exp"`
}

type issueRunChallengeBody struct {
	ProblemID         string `json:"problemId"`
	ContentVersion    string `json:"contentVersion"`
	Language          string `json:"language"`
	Nonce             string `json:"nonce,omitempty"`
	ExpectedProfileID string `json:"expectedProfileId,omitempty"`
	SourceSHA256      string `json:"sourceSha256,omitempty"`
}

type verifyRunV2Body struct {
	Result string `json:"result"`
}

func (h *Handler) ConfigureRunAttestationV2(cfg RunAttestationV2Config) error {
	keyRaw := strings.TrimSpace(cfg.ChallengeSigningKey)
	kid := strings.TrimSpace(cfg.ChallengeSigningKID)
	verifyRaw := strings.TrimSpace(cfg.ResultVerifyKeys)
	if keyRaw == "" && kid == "" && verifyRaw == "" {
		h.runAttestationV2 = nil
		return nil
	}
	if keyRaw == "" || kid == "" || verifyRaw == "" {
		return errors.New("run attestation v2 requires challenge signing key, kid, and result verify keys")
	}
	seed, err := decodeRunKey(keyRaw, ed25519.SeedSize)
	if err != nil {
		return fmt.Errorf("challenge signing key: %w", err)
	}
	if err := validateRunKID(kid); err != nil {
		return fmt.Errorf("challenge signing kid: %w", err)
	}
	resultKeys, err := parseRunPublicKeys(verifyRaw)
	if err != nil {
		return fmt.Errorf("result verify keys: %w", err)
	}
	challengeSigner := ed25519.NewKeyFromSeed(seed)
	challengePublic := challengeSigner.Public().(ed25519.PublicKey)
	for resultKID, resultKey := range resultKeys {
		if string(challengePublic) == string(resultKey) {
			return fmt.Errorf("result verify key %q must differ from the challenge signing key", resultKID)
		}
	}
	store, ok := h.repo.(RunChallengeStore)
	if !ok || store == nil {
		return errors.New("run attestation v2 challenge store unavailable")
	}
	h.runAttestationV2 = &runAttestationV2{
		store:           store,
		challengeSigner: challengeSigner,
		challengeKID:    kid,
		resultKeys:      resultKeys,
		now:             time.Now,
	}
	return nil
}

func (h *Handler) RunAttestationV2Configured() bool { return h.runAttestationV2 != nil }

// Both routes close on `run_attestation`; run-challenges also closes on
// `code_runner`. The code_runner table is above registerRunTokenRoutes.
func (h *Handler) registerRunAttestationV2Routes(mux httproute.Router) {
	free := httproute.With(mux, httproute.Free())
	free.HandleFunc("POST /api/learning/run-challenges", h.learnGated(h.handleIssueRunChallenge))
	free.HandleFunc("POST /api/learning/verify-run-v2", h.learnGated(h.handleVerifyRunV2))
	free.HandleFunc("POST /api/learning/run-challenges/release", h.learnGated(h.handleReleaseRunChallenge))
}

func (h *Handler) handleIssueRunChallenge(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	// The kill switch runs before any domain work, and unguarded: a handler
	// built without a gate falls back to the catalog default, which for this
	// flag is off. Guarding this with `h.flags != nil` skipped the check on
	// exactly the handlers whose gate was forgotten.
	if !h.requireReleaseFeature(w, r, featureflags.RunAttestation) {
		return
	}
	// A challenge is what the judge executes code against, so it is a new run
	// and closes with `code_runner` too. verify-run-v2 below stays open: it
	// checks a run that already happened. Policy: registerRunTokenRoutes.
	if !h.requireReleaseFeature(w, r, featureflags.CodeRunner) {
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
	var body issueRunChallengeBody
	if !decode(w, r, &body) {
		return
	}
	problemID := canonicalItemID(body.ProblemID)
	version := strings.TrimSpace(body.ContentVersion)
	language := strings.ToLower(strings.TrimSpace(body.Language))
	if problemID == "" || version == "" || language == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "problemId, contentVersion, and language required")
		return
	}
	if len(problemID) > maxLearningID || len(version) > 80 || !validRunnerLanguage(language) ||
		strings.ContainsRune(problemID, 0) || strings.ContainsRune(version, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid run challenge")
		return
	}
	sourceSHA256, ok := runChallengeSource(w, body.SourceSHA256)
	if !ok || !h.requireCurrentRunProblem(w, r, problemID, version) {
		return
	}
	if h.problemLocked(r.Context(), p, problemID) {
		writeProblemLocked(w)
		return
	}
	if expected := strings.TrimSpace(body.ExpectedProfileID); expected != "" && expected != p.ID {
		httputil.WriteErr(w, http.StatusPreconditionFailed, "account changed; try again from the current account")
		return
	}
	nonce := strings.TrimSpace(body.Nonce)
	if nonce != "" && !runTokenNoncePattern.MatchString(nonce) {
		httputil.WriteErr(w, http.StatusBadRequest, "nonce must be 16-64 lowercase hex characters")
		return
	}
	if nonce == "" {
		// Older clients have no retry key. Each request is a new submission.
		random := make([]byte, 24)
		if _, err := rand.Read(random); err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "issue run challenge failed")
			return
		}
		nonce = hex.EncodeToString(random)
	}
	denied, releaseCeiling := h.enforceRunCeiling(w, r, p)
	if denied {
		return
	}
	committed := false
	defer func() {
		if !committed {
			releaseCeiling()
		}
	}()
	// A submission and a sample run share one allowance but are distinct charge keys.
	chargeKey := "submit:" + nonce
	quota, _, ok := h.requireCodeExecution(w, r, "submit", chargeKey, problemID)
	if !ok {
		return
	}
	now := v2.now().UTC().Truncate(time.Second)
	issuedAt := now
	if !quota.ChargedAt.IsZero() {
		issuedAt = quota.ChargedAt.UTC().Truncate(time.Second)
	}
	expiresAt := issuedAt.Add(runChallengeTTL)
	if !expiresAt.After(now) || (quota.Replayed && quota.ChargedAt.IsZero()) {
		httputil.WriteErr(w, http.StatusConflict, runTokenExpiredMessage)
		return
	}
	// Keep the challenge identity stable on retries. One quota debit must not
	// be able to issue multiple live challenges with different problem data.
	challengeID := sha256.Sum256([]byte("trusted-run-challenge:" + p.ID + ":" + nonce))
	jti := base64.RawURLEncoding.EncodeToString(challengeID[:])

	nonceHash := sha256.Sum256([]byte(jti))
	refundCharge := func() {
		if quota.Replayed {
			return
		}
		if refunder, ok := h.runQuota.(runQuotaRefunder); ok {
			_, _ = refunder.refund(r.Context(), p.ID, "run:"+chargeKey)
		}
	}
	stored, err := v2.store.CreateRunChallenge(r.Context(), runChallengeRecord{
		NonceHash: nonceHash[:], ProfileID: p.ID, ProblemID: problemID,
		ContentVersion: version, PolicyVersion: runPolicyV2, Language: language,
		IssuedAt: issuedAt, ExpiresAt: expiresAt,
	}, maxPendingChallenges)
	if errors.Is(err, ErrRunChallengeCapacity) {
		refundCharge()
		w.Header().Set("Retry-After", "60")
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many pending run challenges")
		return
	}
	if errors.Is(err, ErrRunChallengeMismatch) {
		httputil.WriteErr(w, http.StatusConflict, "this submission key is already in use")
		return
	}
	if err != nil {
		refundCharge()
		h.writeErr(w, r, err, http.StatusInternalServerError, "issue run challenge failed")
		return
	}
	if !h.bindRunChallengeSource(w, r, v2, p.ID, nonceHash[:], sourceSHA256) {
		return
	}
	// A retry is signed with the times its row holds. Without a charge time
	// (unlimited or ungated runs) issuedAt is this request's clock, and the
	// row's own times are the only stable ones: comparing them answered every
	// retry after the first second with a 409.
	issuedAt, expiresAt = stored.IssuedAt.UTC(), stored.ExpiresAt.UTC()
	if !expiresAt.After(now) {
		httputil.WriteErr(w, http.StatusConflict, runTokenExpiredMessage)
		return
	}
	claims := runChallengeClaims{
		V: 2, Iss: runChallengeIssuer, Aud: runChallengeAudience,
		JTI: jti, Sub: p.ID, ProblemID: problemID, ContentVersion: version,
		Policy: runPolicyV2, Language: language, SourceSHA256: sourceSHA256,
		IAT: issuedAt.Unix(), EXP: expiresAt.Unix(),
	}
	challenge, err := signRunJWS(v2.challengeSigner, v2.challengeKID, claims)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "issue run challenge failed")
		return
	}
	committed = !quota.Replayed
	httputil.WriteJSON(w, http.StatusCreated, map[string]any{
		"challenge":     challenge,
		"expiresAt":     expiresAt.Format(time.RFC3339),
		"policyVersion": runPolicyV2,
		"quota":         quota.body(),
	})
}

func (h *Handler) handleVerifyRunV2(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	// The kill switch runs before any domain work, and unguarded: a handler
	// built without a gate falls back to the catalog default, which for this
	// flag is off. Guarding this with `h.flags != nil` skipped the check on
	// exactly the handlers whose gate was forgotten.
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
	var body verifyRunV2Body
	if !decode(w, r, &body) {
		return
	}
	token := strings.TrimSpace(body.Result)
	if token == "" || len(token) > 16_384 {
		httputil.WriteErr(w, http.StatusBadRequest, "result required")
		return
	}
	now := v2.now().UTC()
	claims, resultExpired, err := verifyRunResultJWS(token, v2.resultKeys, now)
	if err != nil || claims.Sub != p.ID {
		httputil.WriteErr(w, http.StatusForbidden, "invalid run result")
		return
	}
	published, err := h.publishedProblemForRun(r.Context(), claims.ProblemID, claims.ContentVersion)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "verify run failed")
		return
	}
	if !published {
		httputil.WriteErr(w, http.StatusNotFound, "problem not found")
		return
	}
	if h.problemLocked(r.Context(), p, claims.ProblemID) {
		writeProblemLocked(w)
		return
	}
	sourceHash, _ := hex.DecodeString(claims.SourceSHA256)
	judgeBundleHash, _ := hex.DecodeString(claims.JudgeBundleSHA256)
	nonceHash := sha256.Sum256([]byte(claims.ChallengeJTI))
	tokenHash := sha256.Sum256([]byte(token))
	if !h.refuseReleasedRunChallenge(w, r, v2, p.ID, nonceHash[:]) {
		return
	}
	replayed, err := v2.store.ConsumeRunChallenge(r.Context(), acceptedRunResult{
		NonceHash: nonceHash[:], ProfileID: claims.Sub, ProblemID: claims.ProblemID,
		ContentVersion: claims.ContentVersion, PolicyVersion: claims.Policy,
		Language: claims.Language, ResultJTI: claims.JTI,
		ResultTokenHash: tokenHash[:], SourceHash: sourceHash, JudgeBundleHash: judgeBundleHash,
		ResultIssuedAt:  time.Unix(claims.IAT, 0).UTC(),
		ResultExpiresAt: time.Unix(claims.EXP, 0).UTC(),
		ResultExpired:   resultExpired, ConsumedAt: now,
	})
	if errors.Is(err, ErrRunChallengeMissing) || errors.Is(err, ErrRunChallengeMismatch) ||
		errors.Is(err, ErrRunChallengeExpired) || errors.Is(err, ErrRunChallengeConsumed) {
		httputil.WriteErr(w, http.StatusConflict, "run challenge unavailable")
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "verify run failed")
		return
	}
	if !replayed {
		h.publishProblemVerified(claims.Sub, claims.ProblemID, claims.Language, claims.ContentVersion)
		h.recordActivityDay(r.Context(), claims.Sub, ActivityRun)
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"ok": true, "problemId": claims.ProblemID, "contentVersion": claims.ContentVersion,
		"policyVersion": claims.Policy, "language": claims.Language,
		"sourceSha256": claims.SourceSHA256, "runPassed": true, "replayed": replayed,
		"assisted": h.runPassAssisted(r.Context(), v2, p.ID, nonceHash[:]),
	})
}

func signRunJWS(key ed25519.PrivateKey, kid string, claims any) (string, error) {
	headerJSON, err := json.Marshal(runJWSHeader{Alg: "EdDSA", Typ: "JWT", KID: kid})
	if err != nil {
		return "", err
	}
	payloadJSON, err := json.Marshal(claims)
	if err != nil {
		return "", err
	}
	input := base64.RawURLEncoding.EncodeToString(headerJSON) + "." +
		base64.RawURLEncoding.EncodeToString(payloadJSON)
	sig := ed25519.Sign(key, []byte(input))
	return input + "." + base64.RawURLEncoding.EncodeToString(sig), nil
}

func verifyRunResultJWS(token string, keys map[string]ed25519.PublicKey, now time.Time) (runResultClaims, bool, error) {
	var claims runResultClaims
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return claims, false, errors.New("malformed JWS")
	}
	headerBytes, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return claims, false, errors.New("invalid JWS header")
	}
	var header runJWSHeader
	if err := json.Unmarshal(headerBytes, &header); err != nil || header.Alg != "EdDSA" || header.Typ != "JWT" {
		return claims, false, errors.New("invalid JWS header")
	}
	key, ok := keys[header.KID]
	if !ok {
		return claims, false, errors.New("unknown JWS kid")
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || !ed25519.Verify(key, []byte(parts[0]+"."+parts[1]), sig) {
		return claims, false, errors.New("invalid JWS signature")
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil || json.Unmarshal(payload, &claims) != nil {
		return claims, false, errors.New("invalid JWS payload")
	}
	issuedAt := time.Unix(claims.IAT, 0).UTC()
	expiresAt := time.Unix(claims.EXP, 0).UTC()
	if claims.V != 2 || claims.Iss != runResultIssuer || claims.Aud != runResultAudience ||
		claims.Policy != runPolicyV2 || claims.Verdict != "accepted" ||
		claims.JTI == "" || claims.ChallengeJTI == "" || claims.JTI == claims.ChallengeJTI ||
		claims.Sub == "" || claims.ProblemID == "" || claims.ContentVersion == "" ||
		len(claims.JTI) > 200 || len(claims.ChallengeJTI) > 200 || len(claims.Sub) > 200 ||
		len(claims.ProblemID) > maxLearningID || len(claims.ContentVersion) > 80 ||
		!validRunnerLanguage(claims.Language) || claims.Total <= 0 || claims.Passed != claims.Total ||
		expiresAt.Before(issuedAt) || expiresAt.Equal(issuedAt) || expiresAt.Sub(issuedAt) > runResultMaxTTL ||
		issuedAt.After(now.Add(runAttestationSkew)) || !validSHA256Hex(claims.SourceSHA256) ||
		(claims.JudgeBundleSHA256 != "" && !validSHA256Hex(claims.JudgeBundleSHA256)) {
		return claims, false, errors.New("invalid result claims")
	}
	return claims, !now.Before(expiresAt), nil
}

// certifiedRunnerLanguages is the set the trusted judge actually signs results
// for. The source of truth is linear-learn's judge bundle
// (server/judge/generated/judge-bundle.json, mirrored to the client as
// src/lib/run/judgeSupport.generated.ts); every problem in it certifies some
// subset of these three.
//
// This list used to also name javascript, typescript, cpp and rust. Nothing
// could ever sign a result in one of them, so a challenge minted for one was a
// row the learner could never redeem — a 409 several seconds later instead of
// the 400 the request deserved. Widen this only together with the bundle:
// TestCertifiedRunnerLanguages pins the pair.
var certifiedRunnerLanguages = map[string]bool{
	"go":     true,
	"java":   true,
	"python": true,
}

func validRunnerLanguage(language string) bool {
	return certifiedRunnerLanguages[language]
}

func validSHA256Hex(value string) bool {
	if len(value) != sha256.Size*2 || strings.ToLower(value) != value {
		return false
	}
	decoded, err := hex.DecodeString(value)
	return err == nil && len(decoded) == sha256.Size
}

func decodeRunKey(raw string, size int) ([]byte, error) {
	decoded, err := base64.StdEncoding.DecodeString(strings.TrimSpace(raw))
	if err != nil {
		decoded, err = base64.RawStdEncoding.DecodeString(strings.TrimSpace(raw))
	}
	if err != nil {
		return nil, errors.New("invalid base64")
	}
	if len(decoded) != size {
		return nil, fmt.Errorf("must decode to %d bytes", size)
	}
	return decoded, nil
}

func parseRunPublicKeys(raw string) (map[string]ed25519.PublicKey, error) {
	keys := make(map[string]ed25519.PublicKey)
	for _, entry := range strings.Split(raw, ",") {
		entry = strings.TrimSpace(entry)
		if entry == "" {
			continue
		}
		separator := strings.IndexByte(entry, ':')
		if separator < 0 {
			separator = strings.IndexByte(entry, '=')
		}
		if separator <= 0 || separator == len(entry)-1 {
			return nil, errors.New("expected kid:base64-public-key")
		}
		kid := strings.TrimSpace(entry[:separator])
		if err := validateRunKID(kid); err != nil {
			return nil, err
		}
		if _, exists := keys[kid]; exists {
			return nil, fmt.Errorf("duplicate kid %q", kid)
		}
		if len(keys) >= 8 {
			return nil, errors.New("at most 8 public keys supported")
		}
		decoded, err := decodeRunKey(strings.TrimSpace(entry[separator+1:]), ed25519.PublicKeySize)
		if err != nil {
			return nil, fmt.Errorf("kid %q: %w", kid, err)
		}
		keys[kid] = ed25519.PublicKey(decoded)
	}
	if len(keys) == 0 {
		return nil, errors.New("at least one public key required")
	}
	return keys, nil
}

func validateRunKID(kid string) error {
	if kid == "" || len(kid) > 64 {
		return errors.New("kid must be 1-64 URL-safe characters")
	}
	for _, r := range kid {
		if !((r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') ||
			(r >= '0' && r <= '9') || r == '.' || r == '_' || r == '-') {
			return errors.New("kid must be 1-64 URL-safe characters")
		}
	}
	return nil
}
