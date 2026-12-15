package learning

import (
	"context"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

type memoryRunChallenge struct {
	record    runChallengeRecord
	consumed  bool
	tokenHash []byte
}

type staticRunGrounding struct{ item *content.ContentItem }

func (s staticRunGrounding) PublicContentItemByID(context.Context, string) (*content.ContentItem, error) {
	return s.item, nil
}

func (s staticRunGrounding) PublicItemKindsByIDs(_ context.Context, ids []string) (map[string]string, error) {
	out := make(map[string]string, len(ids))
	if s.item == nil {
		return out, nil
	}
	for _, id := range ids {
		out[id] = s.item.Kind
	}
	return out, nil
}

type memoryRunChallengeStore struct {
	Store
	mu       sync.Mutex
	rows     map[string]*memoryRunChallenge
	progress int
	// lastJudgeBundle is the judge bundle digest of the last consumed result.
	lastJudgeBundle []byte
}

func (s *memoryRunChallengeStore) CreateRunChallenge(_ context.Context, in runChallengeRecord, maximum int) (runChallengeRecord, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.rows == nil {
		s.rows = map[string]*memoryRunChallenge{}
	}
	key := base64.RawURLEncoding.EncodeToString(in.NonceHash)
	if row := s.rows[key]; row != nil {
		stored := row.record
		if stored.ProfileID != in.ProfileID || stored.ProblemID != in.ProblemID ||
			stored.ContentVersion != in.ContentVersion || stored.PolicyVersion != in.PolicyVersion ||
			stored.Language != in.Language {
			return runChallengeRecord{}, ErrRunChallengeMismatch
		}
		return stored, nil
	}
	pending := 0
	for key, row := range s.rows {
		if !row.consumed && !row.record.ExpiresAt.After(in.IssuedAt) {
			delete(s.rows, key)
			continue
		}
		if row.record.ProfileID == in.ProfileID && !row.consumed {
			pending++
		}
	}
	if pending >= maximum {
		return runChallengeRecord{}, ErrRunChallengeCapacity
	}
	s.rows[key] = &memoryRunChallenge{record: in}
	return in, nil
}

func (s *memoryRunChallengeStore) ConsumeRunChallenge(_ context.Context, in acceptedRunResult) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	row := s.rows[base64.RawURLEncoding.EncodeToString(in.NonceHash)]
	if row == nil {
		return false, ErrRunChallengeMissing
	}
	stored := row.record
	if stored.ProfileID != in.ProfileID || stored.ProblemID != in.ProblemID ||
		stored.ContentVersion != in.ContentVersion || stored.PolicyVersion != in.PolicyVersion ||
		stored.Language != in.Language {
		return false, ErrRunChallengeMismatch
	}
	if row.consumed {
		if string(row.tokenHash) == string(in.ResultTokenHash) {
			return true, nil
		}
		return false, ErrRunChallengeConsumed
	}
	if in.ResultExpired || !stored.ExpiresAt.After(in.ConsumedAt) ||
		in.ResultIssuedAt.Before(stored.IssuedAt.Add(-runAttestationSkew)) ||
		in.ResultIssuedAt.After(stored.ExpiresAt.Add(runAttestationSkew)) {
		return false, ErrRunChallengeExpired
	}
	row.consumed = true
	row.tokenHash = append([]byte(nil), in.ResultTokenHash...)
	s.lastJudgeBundle = append([]byte(nil), in.JudgeBundleHash...)
	s.progress++
	return false, nil
}

type runV2Fixture struct {
	handler       *Handler
	store         *memoryRunChallengeStore
	apiPrivate    ed25519.PrivateKey
	resultPrivate ed25519.PrivateKey
	resultKID     string
	now           *time.Time
}

func newRunV2Fixture(t *testing.T) *runV2Fixture {
	t.Helper()
	apiSeed := bytesOf(1, ed25519.SeedSize)
	resultSeed := bytesOf(2, ed25519.SeedSize)
	resultPrivate := ed25519.NewKeyFromSeed(resultSeed)
	resultKID := "judge-current"
	store := &memoryRunChallengeStore{}
	now := time.Date(2026, time.August, 11, 12, 0, 0, 0, time.UTC)
	h := NewHandler(store, gradeTestAuth{profile: entitledLearner("11111111-1111-4111-8111-111111111111")})
	// `run_attestation` ships off, and the handlers no longer skip their release
	// check when no gate is injected — so the fixture has to switch it on the
	// way a configured deployment does.
	h.SetFeatureGate(featureflags.StaticGate{featureflags.RunAttestation: true})
	h.SetProblemGate(openProblemGate{})
	h.SetEntitlementEngine(runTokenEngine())
	h.aiGrounding = staticRunGrounding{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "two-sum", Kind: "problem", ContentVersion: "content-v3",
	})}
	err := h.ConfigureRunAttestationV2(RunAttestationV2Config{
		ChallengeSigningKey: base64.StdEncoding.EncodeToString(apiSeed),
		ChallengeSigningKID: "pad-current",
		ResultVerifyKeys: resultKID + ":" + base64.StdEncoding.EncodeToString(
			resultPrivate.Public().(ed25519.PublicKey),
		),
	})
	if err != nil {
		t.Fatalf("configure v2: %v", err)
	}
	h.runAttestationV2.now = func() time.Time { return now }
	return &runV2Fixture{
		handler: h, store: store, apiPrivate: ed25519.NewKeyFromSeed(apiSeed),
		resultPrivate: resultPrivate, resultKID: resultKID, now: &now,
	}
}

func bytesOf(value byte, count int) []byte {
	out := make([]byte, count)
	for i := range out {
		out[i] = value
	}
	return out
}

func (f *runV2Fixture) issue(t *testing.T, problemID, version, language string) (*httptest.ResponseRecorder, runChallengeClaims) {
	t.Helper()
	body, _ := json.Marshal(issueRunChallengeBody{
		ProblemID: problemID, ContentVersion: version, Language: language,
	})
	req := httptest.NewRequest(http.MethodPost, "/api/learning/run-challenges", strings.NewReader(string(body)))
	rec := httptest.NewRecorder()
	f.handler.handleIssueRunChallenge(rec, req)
	if rec.Code != http.StatusCreated {
		return rec, runChallengeClaims{}
	}
	var response struct {
		Challenge string `json:"challenge"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
		t.Fatalf("decode challenge response: %v", err)
	}
	parts := strings.Split(response.Challenge, ".")
	if len(parts) != 3 {
		t.Fatalf("malformed challenge: %q", response.Challenge)
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		t.Fatalf("decode challenge payload: %v", err)
	}
	var claims runChallengeClaims
	if err := json.Unmarshal(payload, &claims); err != nil {
		t.Fatalf("decode challenge claims: %v", err)
	}
	if !ed25519.Verify(f.apiPrivate.Public().(ed25519.PublicKey), []byte(parts[0]+"."+parts[1]), mustB64URL(t, parts[2])) {
		t.Fatal("challenge signature did not verify")
	}
	return rec, claims
}

func mustB64URL(t *testing.T, value string) []byte {
	t.Helper()
	out, err := base64.RawURLEncoding.DecodeString(value)
	if err != nil {
		t.Fatalf("decode base64url: %v", err)
	}
	return out
}

func (f *runV2Fixture) resultToken(t *testing.T, challenge runChallengeClaims, mutate func(*runResultClaims)) string {
	t.Helper()
	source := sha256.Sum256([]byte("package main"))
	claims := runResultClaims{
		V: 2, Iss: runResultIssuer, Aud: runResultAudience,
		JTI: "result-" + challenge.JTI, ChallengeJTI: challenge.JTI, Sub: challenge.Sub,
		ProblemID: challenge.ProblemID, ContentVersion: challenge.ContentVersion,
		Policy: challenge.Policy, Language: challenge.Language,
		SourceSHA256: strings.ToLower(base64ToHex(source[:])), Verdict: "accepted",
		Passed: 3, Total: 3, IAT: f.now.Unix(), EXP: f.now.Add(runResultMaxTTL).Unix(),
	}
	if mutate != nil {
		mutate(&claims)
	}
	token, err := signRunJWS(f.resultPrivate, f.resultKID, claims)
	if err != nil {
		t.Fatalf("sign result: %v", err)
	}
	return token
}

func base64ToHex(value []byte) string {
	const digits = "0123456789abcdef"
	out := make([]byte, len(value)*2)
	for i, b := range value {
		out[i*2] = digits[b>>4]
		out[i*2+1] = digits[b&15]
	}
	return string(out)
}

func verifyV2(f *runV2Fixture, token string) *httptest.ResponseRecorder {
	body, _ := json.Marshal(verifyRunV2Body{Result: token})
	rec := httptest.NewRecorder()
	f.handler.handleVerifyRunV2(rec, httptest.NewRequest(
		http.MethodPost, "/api/learning/verify-run-v2", strings.NewReader(string(body)),
	))
	return rec
}

func TestRunAttestationV2FailsClosedWithoutAGateAndRejectsAnonymous(t *testing.T) {
	// No gate injected: the release check falls back to the catalog default,
	// which for run_attestation is off.
	h := NewHandler(&memoryRunChallengeStore{}, gradeTestAuth{profile: entitledLearner("learner-1")})
	rec := httptest.NewRecorder()
	h.handleIssueRunChallenge(rec, httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{}`)))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Fatalf("the 503 was not the release refusal: body=%s", rec.Body.String())
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("disabled response cacheable: %v", rec.Header())
	}

	// Flag on, runner not provisioned: the second layer still refuses, and says
	// so differently. Without this case, switching the flag on in a deployment
	// with no signing key would be uncovered.
	unprovisioned := NewHandler(&memoryRunChallengeStore{},
		gradeTestAuth{profile: entitledLearner("learner-1")})
	unprovisioned.SetFeatureGate(featureflags.StaticGate{featureflags.RunAttestation: true})
	rec = httptest.NewRecorder()
	unprovisioned.handleIssueRunChallenge(rec,
		httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{}`)))
	if rec.Code != http.StatusServiceUnavailable ||
		!strings.Contains(rec.Body.String(), "run verification not configured") {
		t.Fatalf("want the unconfigured refusal, got %d: %s", rec.Code, rec.Body.String())
	}

	// The flag has to be ON here, or this asserts the release check rather than
	// the auth check. It used to pass only because a nil gate skipped the check.
	unauthenticated := NewHandler(&memoryRunChallengeStore{}, nil)
	unauthenticated.SetFeatureGate(featureflags.StaticGate{featureflags.RunAttestation: true})
	rec = httptest.NewRecorder()
	unauthenticated.handleIssueRunChallenge(rec, httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{}`)))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("unauthenticated response cacheable: %v", rec.Header())
	}
}

func TestRunAttestationV2ChallengeIsSignedAndServerOwnsPolicy(t *testing.T) {
	f := newRunV2Fixture(t)
	rec, claims := f.issue(t, "two-sum", "content-v3", "Go")
	if rec.Code != http.StatusCreated {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if claims.V != 2 || claims.Iss != runChallengeIssuer || claims.Aud != runChallengeAudience ||
		claims.Sub != "11111111-1111-4111-8111-111111111111" || claims.Policy != runPolicyV2 ||
		claims.ProblemID != "two-sum" || claims.ContentVersion != "content-v3" || claims.Language != "go" {
		t.Fatalf("unexpected claims: %+v", claims)
	}
	if claims.EXP-claims.IAT != int64(runChallengeTTL/time.Second) || len(claims.JTI) < 40 {
		t.Fatalf("unexpected challenge lifetime/nonce: %+v", claims)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("challenge response cacheable: %v", rec.Header())
	}
}

func TestRunAttestationV2UsesHostedAllowanceAndReplaysTheSameChallenge(t *testing.T) {
	f := newRunV2Fixture(t)
	*f.now = time.Now().UTC()
	f.handler.SetEntitlementEngine(tieredQuotaTestEngine(0, 2))
	f.handler.SetRunQuotaMeter(newMemoryRunQuotaMeter())

	body := `{"problemId":"two-sum","contentVersion":"content-v3","language":"go","nonce":"0123456789abcdef"}`
	request := func() *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		f.handler.handleIssueRunChallenge(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-challenges", strings.NewReader(body)))
		return rec
	}
	mint := func() map[string]any {
		rec := request()
		if rec.Code != http.StatusCreated {
			t.Fatalf("issue status=%d body=%s", rec.Code, rec.Body.String())
		}
		return decodeBody(t, rec)
	}

	first := mint()
	again := mint()
	if first["challenge"] != again["challenge"] || quotaOf(t, again)["remaining"] != float64(1) {
		t.Fatalf("replayed submit should retain its challenge and allowance: %v, %v", first, again)
	}

	f.handler.ConfigureRunnerSessionSecret(runTokenSecret)
	run := httptest.NewRecorder()
	f.handler.handleRunToken(run, httptest.NewRequest(http.MethodPost, "/api/learning/run-token", strings.NewReader(validNonce)))
	if run.Code != http.StatusOK || quotaOf(t, decodeBody(t, run))["remaining"] != float64(0) {
		t.Fatalf("sample must spend the other run on the same meter: %d %s", run.Code, run.Body.String())
	}

	body = strings.Replace(body, "0123456789abcdef", "1123456789abcdef", 1)
	if rec := request(); rec.Code != http.StatusPaymentRequired || decodeBody(t, rec)["reason"] != "usage_limit_reached" {
		t.Fatalf("submit must respect spent allowance: %d %s", rec.Code, rec.Body.String())
	}

	f.handler.auth = freeAuth()
	if rec := request(); rec.Code != http.StatusPaymentRequired || decodeBody(t, rec)["reason"] != "pro_required" {
		t.Fatalf("Free must be denied hosted submission: %d %s", rec.Code, rec.Body.String())
	}
}

// Without a charge time (unlimited or ungated runs) issuedAt is the request's
// own clock; a retry of the same nonce seconds later must get the stored
// challenge back, not a 409 for times that no longer match.
func TestRunAttestationV2RetryWithoutChargeTimeReissuesTheStoredChallenge(t *testing.T) {
	f := newRunV2Fixture(t)
	body := `{"problemId":"two-sum","contentVersion":"content-v3","language":"go","nonce":"0123456789abcdef"}`
	mint := func() map[string]any {
		t.Helper()
		rec := httptest.NewRecorder()
		f.handler.handleIssueRunChallenge(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-challenges", strings.NewReader(body)))
		if rec.Code != http.StatusCreated {
			t.Fatalf("issue status=%d body=%s", rec.Code, rec.Body.String())
		}
		return decodeBody(t, rec)
	}
	first := mint()
	*f.now = f.now.Add(7 * time.Second)
	again := mint()
	if first["challenge"] != again["challenge"] || first["expiresAt"] != again["expiresAt"] {
		t.Fatalf("retry minted a different challenge: %v vs %v", first, again)
	}
	*f.now = f.now.Add(runChallengeTTL)
	rec := httptest.NewRecorder()
	f.handler.handleIssueRunChallenge(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-challenges", strings.NewReader(body)))
	if rec.Code != http.StatusConflict {
		t.Fatalf("retry past the stored expiry status=%d, want 409", rec.Code)
	}
}

func TestRunAttestationV2CatalogAndPaywallChecks(t *testing.T) {
	f := newRunV2Fixture(t)
	f.handler.aiGrounding = staticRunGrounding{item: &content.ContentItem{
		ID: "two-sum", Kind: "problem", ContentVersion: "content-v3",
	}}
	if rec, _ := f.issue(t, "two-sum", "content-v3", "go"); rec.Code != http.StatusNotFound {
		t.Fatalf("unpublished status=%d body=%s", rec.Code, rec.Body.String())
	}
	f.handler.aiGrounding = staticRunGrounding{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "two-sum", Kind: "problem", ContentVersion: "content-v3",
	})}
	f.handler.SetProblemGate(lockedSyncGate{"two-sum": true})
	if rec, _ := f.issue(t, "two-sum", "content-v3", "go"); rec.Code != http.StatusPaymentRequired {
		t.Fatalf("locked status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// Catalog grounding is part of the trust boundary: with no grounding source the
// challenge must fail closed rather than mint a signed challenge for an id
// nothing validated. Unpublished and locked are covered above; this is the
// distinct "cannot check at all" branch.
func TestRunAttestationV2FailsClosedWithoutCatalogGrounding(t *testing.T) {
	f := newRunV2Fixture(t)
	f.handler.aiGrounding = nil
	rec, _ := f.issue(t, "two-sum", "content-v3", "go")
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status=%d want 500 body=%s", rec.Code, rec.Body.String())
	}
	if len(f.store.rows) != 0 {
		t.Fatalf("catalog-less challenge was issued: %+v", f.store.rows)
	}
}

func TestRunAttestationV2RejectsInvalidIdentifiersBeforeCatalogLookup(t *testing.T) {
	for name, tc := range map[string]struct{ problemID, version, language string }{
		"oversized problem":    {strings.Repeat("x", maxLearningID+1), "content-v3", "go"},
		"oversized version":    {"two-sum", strings.Repeat("v", 81), "go"},
		"unsupported language": {"two-sum", "content-v3", "brainfuck"},
		"NUL in problem":       {"two\x00sum", "content-v3", "go"},
		"NUL in version":       {"two-sum", "content\x00v3", "go"},
	} {
		t.Run(name, func(t *testing.T) {
			f := newRunV2Fixture(t)
			// Grounding would answer 404 for these ids, so a handler that checked
			// the catalog first would still look like it rejected them.
			f.handler.aiGrounding = nil
			rec, _ := f.issue(t, tc.problemID, tc.version, tc.language)
			if rec.Code != http.StatusBadRequest ||
				!strings.Contains(rec.Body.String(), "invalid run challenge") {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestRunAttestationV2CapsPendingChallengesUnderConcurrency(t *testing.T) {
	f := newRunV2Fixture(t)
	var created atomic.Int32
	var limited atomic.Int32
	var wg sync.WaitGroup
	for range 12 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			rec, _ := f.issue(t, "two-sum", "content-v3", "go")
			switch rec.Code {
			case http.StatusCreated:
				created.Add(1)
			case http.StatusTooManyRequests:
				limited.Add(1)
			default:
				t.Errorf("unexpected status=%d body=%s", rec.Code, rec.Body.String())
			}
		}()
	}
	wg.Wait()
	if created.Load() != maxPendingChallenges || limited.Load() != 12-maxPendingChallenges {
		t.Fatalf("created=%d limited=%d", created.Load(), limited.Load())
	}
}

func TestRunAttestationV2ConsumesOnceAndExactReplayIsIdempotent(t *testing.T) {
	f := newRunV2Fixture(t)
	_, challenge := f.issue(t, "two-sum", "content-v3", "java")
	token := f.resultToken(t, challenge, nil)
	if rec := verifyV2(f, token); rec.Code != http.StatusOK || strings.Contains(rec.Body.String(), `"replayed":true`) {
		t.Fatalf("first verify status=%d body=%s", rec.Code, rec.Body.String())
	}
	*f.now = f.now.Add(10 * time.Minute)
	if rec := verifyV2(f, token); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"replayed":true`) {
		t.Fatalf("expired exact replay status=%d body=%s", rec.Code, rec.Body.String())
	}
	if f.store.progress != 1 {
		t.Fatalf("progress writes=%d want 1", f.store.progress)
	}
}

func TestRunAttestationV2RejectsTamperAndWrongClaims(t *testing.T) {
	tests := []struct {
		name       string
		mutate     func(*runResultClaims)
		wantStatus int
	}{
		{name: "audience", mutate: func(c *runResultClaims) { c.Aud = "other" }, wantStatus: http.StatusForbidden},
		{name: "profile", mutate: func(c *runResultClaims) { c.Sub = "22222222-2222-4222-8222-222222222222" }, wantStatus: http.StatusForbidden},
		{name: "problem", mutate: func(c *runResultClaims) { c.ProblemID = "three-sum" }, wantStatus: http.StatusConflict},
		{name: "version", mutate: func(c *runResultClaims) { c.ContentVersion = "content-v4" }, wantStatus: http.StatusNotFound},
		{name: "policy", mutate: func(c *runResultClaims) { c.Policy = "canonical-v1" }, wantStatus: http.StatusForbidden},
		{name: "source digest", mutate: func(c *runResultClaims) { c.SourceSHA256 = strings.Repeat("z", 64) }, wantStatus: http.StatusForbidden},
		{name: "judge bundle digest", mutate: func(c *runResultClaims) { c.JudgeBundleSHA256 = "not-a-digest" }, wantStatus: http.StatusForbidden},
		{name: "future", mutate: func(c *runResultClaims) { c.IAT += 31; c.EXP += 31 }, wantStatus: http.StatusForbidden},
		{name: "too long", mutate: func(c *runResultClaims) { c.EXP = c.IAT + 121 }, wantStatus: http.StatusForbidden},
		{name: "not all passed", mutate: func(c *runResultClaims) { c.Passed = 2 }, wantStatus: http.StatusForbidden},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := newRunV2Fixture(t)
			_, challenge := f.issue(t, "two-sum", "content-v3", "go")
			rec := verifyV2(f, f.resultToken(t, challenge, tt.mutate))
			if rec.Code != tt.wantStatus {
				t.Fatalf("status=%d want=%d body=%s", rec.Code, tt.wantStatus, rec.Body.String())
			}
			if f.store.progress != 0 {
				t.Fatalf("invalid result wrote progress")
			}
		})
	}

	f := newRunV2Fixture(t)
	_, challenge := f.issue(t, "two-sum", "content-v3", "go")
	token := f.resultToken(t, challenge, nil)
	parts := strings.Split(token, ".")
	payload := mustB64URL(t, parts[1])
	payload[len(payload)/2] ^= 1
	parts[1] = base64.RawURLEncoding.EncodeToString(payload)
	if rec := verifyV2(f, strings.Join(parts, ".")); rec.Code != http.StatusForbidden {
		t.Fatalf("tamper status=%d body=%s", rec.Code, rec.Body.String())
	}

	unknownKID, _ := signRunJWS(f.resultPrivate, "retired-unknown", runResultClaims{
		V: 2, Iss: runResultIssuer, Aud: runResultAudience,
	})
	if rec := verifyV2(f, unknownKID); rec.Code != http.StatusForbidden {
		t.Fatalf("unknown kid status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestRunAttestationV2ExpiredUnusedAndConflictingReplayFailClosed(t *testing.T) {
	f := newRunV2Fixture(t)
	_, challenge := f.issue(t, "two-sum", "content-v3", "go")
	expired := f.resultToken(t, challenge, func(c *runResultClaims) {
		c.IAT = f.now.Add(-3 * time.Minute).Unix()
		c.EXP = f.now.Add(-time.Minute).Unix()
	})
	if rec := verifyV2(f, expired); rec.Code != http.StatusConflict {
		t.Fatalf("expired status=%d body=%s", rec.Code, rec.Body.String())
	}

	f = newRunV2Fixture(t)
	_, challenge = f.issue(t, "two-sum", "content-v3", "go")
	first := f.resultToken(t, challenge, nil)
	if rec := verifyV2(f, first); rec.Code != http.StatusOK {
		t.Fatalf("first status=%d body=%s", rec.Code, rec.Body.String())
	}
	conflict := f.resultToken(t, challenge, func(c *runResultClaims) { c.JTI += "-different" })
	if rec := verifyV2(f, conflict); rec.Code != http.StatusConflict {
		t.Fatalf("conflict status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestRunAttestationV2ConcurrentReplayWritesProgressOnce(t *testing.T) {
	f := newRunV2Fixture(t)
	_, challenge := f.issue(t, "two-sum", "content-v3", "go")
	token := f.resultToken(t, challenge, nil)
	var failures atomic.Int32
	var wg sync.WaitGroup
	for range 20 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if rec := verifyV2(f, token); rec.Code != http.StatusOK {
				failures.Add(1)
			}
		}()
	}
	wg.Wait()
	if failures.Load() != 0 || f.store.progress != 1 {
		t.Fatalf("failures=%d progress=%d", failures.Load(), f.store.progress)
	}
}

func TestRunAttestationV2KeyRotationAndConfigValidation(t *testing.T) {
	apiSeed := bytesOf(1, ed25519.SeedSize)
	current := ed25519.NewKeyFromSeed(bytesOf(2, ed25519.SeedSize))
	previous := ed25519.NewKeyFromSeed(bytesOf(3, ed25519.SeedSize))
	keys := "current:" + base64.StdEncoding.EncodeToString(current.Public().(ed25519.PublicKey)) +
		",previous:" + base64.StdEncoding.EncodeToString(previous.Public().(ed25519.PublicKey))
	sameKey := "same:" + base64.StdEncoding.EncodeToString(
		ed25519.NewKeyFromSeed(apiSeed).Public().(ed25519.PublicKey),
	)
	manyKeys := make([]string, 9)
	for index := range manyKeys {
		manyKeys[index] = fmt.Sprintf("key-%d:%s", index, base64.StdEncoding.EncodeToString(current.Public().(ed25519.PublicKey)))
	}
	h := NewHandler(&memoryRunChallengeStore{}, gradeTestAuth{profile: entitledLearner("learner-1")})
	if err := h.ConfigureRunAttestationV2(RunAttestationV2Config{
		ChallengeSigningKey: base64.StdEncoding.EncodeToString(apiSeed),
		ChallengeSigningKID: "pad-current", ResultVerifyKeys: keys,
	}); err != nil {
		t.Fatalf("rotated keys rejected: %v", err)
	}
	if len(h.runAttestationV2.resultKeys) != 2 {
		t.Fatalf("verify keys=%d", len(h.runAttestationV2.resultKeys))
	}
	for name, cfg := range map[string]RunAttestationV2Config{
		"partial":   {ChallengeSigningKey: base64.StdEncoding.EncodeToString(apiSeed)},
		"bad seed":  {ChallengeSigningKey: "bad", ChallengeSigningKID: "kid", ResultVerifyKeys: keys},
		"bad kid":   {ChallengeSigningKey: base64.StdEncoding.EncodeToString(apiSeed), ChallengeSigningKID: "bad kid", ResultVerifyKeys: keys},
		"kid chars": {ChallengeSigningKey: base64.StdEncoding.EncodeToString(apiSeed), ChallengeSigningKID: "bad@kid", ResultVerifyKeys: keys},
		"same key":  {ChallengeSigningKey: base64.StdEncoding.EncodeToString(apiSeed), ChallengeSigningKID: "kid", ResultVerifyKeys: sameKey},
		"duplicate": {ChallengeSigningKey: base64.StdEncoding.EncodeToString(apiSeed), ChallengeSigningKID: "kid", ResultVerifyKeys: keys + ",current:" + base64.StdEncoding.EncodeToString(current.Public().(ed25519.PublicKey))},
		"too many":  {ChallengeSigningKey: base64.StdEncoding.EncodeToString(apiSeed), ChallengeSigningKID: "kid", ResultVerifyKeys: strings.Join(manyKeys, ",")},
	} {
		t.Run(name, func(t *testing.T) {
			if err := h.ConfigureRunAttestationV2(cfg); err == nil {
				t.Fatal("invalid config accepted")
			}
		})
	}
}
