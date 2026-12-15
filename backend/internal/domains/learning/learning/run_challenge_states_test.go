package learning

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
)

// stateRunChallengeStore adds the challenge-state table to the memory store.
type stateRunChallengeStore struct {
	*memoryRunChallengeStore
	sources  map[string][]byte
	released map[string]string
	assisted bool
}

func newStateRunChallengeStore() *stateRunChallengeStore {
	return &stateRunChallengeStore{memoryRunChallengeStore: &memoryRunChallengeStore{},
		sources: map[string][]byte{}, released: map[string]string{}}
}

func (s *stateRunChallengeStore) BindRunChallengeSource(_ context.Context, _ string, nonceHash, source []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	key := base64.RawURLEncoding.EncodeToString(nonceHash)
	if _, ok := s.released[key]; ok {
		return errRunChallengeReleased
	}
	stored, ok := s.sources[key]
	if !ok || stored == nil {
		stored = source
		s.sources[key] = source
	}
	if !bytes.Equal(stored, source) {
		return ErrRunChallengeMismatch
	}
	return nil
}

func (s *stateRunChallengeStore) RunChallengeReleased(_ context.Context, _ string, nonceHash []byte) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, ok := s.released[base64.RawURLEncoding.EncodeToString(nonceHash)]
	return ok, nil
}

func (s *stateRunChallengeStore) ReleaseRunChallenge(
	_ context.Context, _ string, nonceHash []byte, code string, _ time.Time, dailyCap int,
) (runChallengeRelease, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	key := base64.RawURLEncoding.EncodeToString(nonceHash)
	row := s.rows[key]
	if row == nil {
		return runChallengeRelease{}, ErrRunChallengeMissing
	}
	if row.consumed {
		return runChallengeRelease{}, ErrRunChallengeConsumed
	}
	if _, ok := s.released[key]; ok {
		return runChallengeRelease{Released: true}, nil
	}
	if len(s.released) >= dailyCap {
		return runChallengeRelease{Limited: true}, nil
	}
	s.released[key] = code
	return runChallengeRelease{Released: true}, nil
}

func (s *stateRunChallengeStore) RunPassAssisted(context.Context, string, []byte) (bool, error) {
	return s.assisted, nil
}

func (m *memoryRunQuotaMeter) refund(_ context.Context, ownerID, ref string) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	chargedAt, ok := m.spent[ownerID+"|"+ref]
	if !ok {
		return false, nil
	}
	if _, done := m.spent[ownerID+"|refund|"+ref]; done {
		return true, nil
	}
	m.spent[ownerID+"|refund|"+ref] = chargedAt
	m.balance[m.key(ownerID, chargedAt)]++
	return true, nil
}

func newStateRunV2Fixture(t *testing.T) (*runV2Fixture, *stateRunChallengeStore, *memoryRunQuotaMeter) {
	t.Helper()
	f := newRunV2Fixture(t)
	store := newStateRunChallengeStore()
	f.handler.runAttestationV2.store = store
	f.store = store.memoryRunChallengeStore
	*f.now = time.Now().UTC()
	meter := newMemoryRunQuotaMeter()
	f.handler.SetEntitlementEngine(tieredQuotaTestEngine(0, 3))
	f.handler.SetRunQuotaMeter(meter)
	return f, store, meter
}

func issueBody(t *testing.T, h *Handler, body string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	h.handleIssueRunChallenge(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-challenges", strings.NewReader(body)))
	return rec
}

func challengeClaimsOf(t *testing.T, rec *httptest.ResponseRecorder) runChallengeClaims {
	t.Helper()
	var response struct {
		Challenge string `json:"challenge"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	parts := strings.Split(response.Challenge, ".")
	if len(parts) != 3 {
		t.Fatalf("malformed challenge %q", response.Challenge)
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		t.Fatal(err)
	}
	var claims runChallengeClaims
	if err := json.Unmarshal(payload, &claims); err != nil {
		t.Fatal(err)
	}
	return claims
}

func TestNormalizeContentVersionMatchesTheJudge(t *testing.T) {
	cases := map[string]string{
		"": "1.0.0", "1": "1.0.0", "1.0": "1.0.0", "1.0.0": "1.0.0", " 01.2 ": "1.2.0",
		"2.3.4": "2.3.4", "content-v3": "content-v3", "1.0.0-beta": "1.0.0-beta",
	}
	for in, want := range cases {
		if got := normalizeContentVersion(in); got != want {
			t.Errorf("normalizeContentVersion(%q) = %q, want %q", in, got, want)
		}
	}
}

// The challenge carries the client's source digest as source_sha256, which
// the judge checks; a retry of the same submission key must name the same
// source, and a malformed digest is refused before anything is charged.
func TestRunChallengeBindsTheSubmittedSource(t *testing.T) {
	f, _, meter := newStateRunV2Fixture(t)
	digest := sha256.Sum256([]byte("package main"))
	source := hex.EncodeToString(digest[:])
	body := `{"problemId":"two-sum","contentVersion":"content-v3","language":"go","nonce":"0123456789abcdef","sourceSha256":"` + source + `"}`
	rec := issueBody(t, f.handler, body)
	if rec.Code != http.StatusCreated {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if claims := challengeClaimsOf(t, rec); claims.SourceSHA256 != source {
		t.Fatalf("source_sha256 = %q, want %q", claims.SourceSHA256, source)
	}
	if again := issueBody(t, f.handler, body); again.Code != http.StatusCreated {
		t.Fatalf("same-source retry status=%d body=%s", again.Code, again.Body.String())
	}
	other := sha256.Sum256([]byte("package other"))
	swapped := strings.Replace(body, source, hex.EncodeToString(other[:]), 1)
	if rec := issueBody(t, f.handler, swapped); rec.Code != http.StatusConflict {
		t.Fatalf("a retry naming other source status=%d body=%s", rec.Code, rec.Body.String())
	}
	before := len(meter.spent)
	for _, bad := range []string{strings.ToUpper(source), "abc", source + "00"} {
		malformed := strings.Replace(strings.Replace(body, source, bad, 1), "0123456789abcdef", "2123456789abcdef", 1)
		if rec := issueBody(t, f.handler, malformed); rec.Code != http.StatusBadRequest {
			t.Fatalf("%q status=%d body=%s", bad, rec.Code, rec.Body.String())
		}
	}
	if len(meter.spent) != before {
		t.Fatal("a refused challenge was charged")
	}
	unbound := issueBody(t, f.handler, `{"problemId":"two-sum","contentVersion":"content-v3","language":"go","nonce":"3123456789abcdef"}`)
	if unbound.Code != http.StatusCreated || challengeClaimsOf(t, unbound).SourceSHA256 != "" {
		t.Fatalf("an older client's unbound challenge: %d %s", unbound.Code, unbound.Body.String())
	}
}

// Challenges are issued only for the catalog's current version, compared the
// way the judge compares them, and a stale page is told so before a charge.
func TestRunChallengeRefusesAStaleContentVersion(t *testing.T) {
	f, _, meter := newStateRunV2Fixture(t)
	f.handler.aiGrounding = staticRunGrounding{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "two-sum", Kind: "problem", ContentVersion: "1.0.0",
	})}
	if rec := issueBody(t, f.handler, `{"problemId":"two-sum","contentVersion":"1","language":"go","nonce":"0123456789abcdef"}`); rec.Code != http.StatusCreated {
		t.Fatalf("1 vs 1.0.0 status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec := issueBody(t, f.handler, `{"problemId":"two-sum","contentVersion":"0.9","language":"go","nonce":"1123456789abcdef"}`)
	var body runContentVersionStaleResponse
	if rec.Code != http.StatusConflict || json.Unmarshal(rec.Body.Bytes(), &body) != nil ||
		body.Code != "content-version-stale" || body.CurrentVersion != "1.0.0" {
		t.Fatalf("stale status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(meter.spent) != 1 {
		t.Fatalf("charges = %v, a stale challenge must cost nothing", meter.spent)
	}
}

func releaseChallenge(h *Handler, body string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	h.handleReleaseRunChallenge(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-challenges/release", strings.NewReader(body)))
	return rec
}

// A submit the judge refused before judging (sandbox fault, no hidden suite,
// a full queue) is refunded once, and its challenge can be neither re-issued
// nor redeemed afterwards. A verdict is not a refusal.
func TestReleaseRunChallengeRefundsAJudgeRefusalOnce(t *testing.T) {
	f, store, meter := newStateRunV2Fixture(t)
	const nonce = "0123456789abcdef"
	issue := `{"problemId":"two-sum","contentVersion":"content-v3","language":"go","nonce":"` + nonce + `"}`
	rec := issueBody(t, f.handler, issue)
	if rec.Code != http.StatusCreated {
		t.Fatalf("issue status=%d body=%s", rec.Code, rec.Body.String())
	}
	claims := challengeClaimsOf(t, rec)
	remaining := quotaOf(t, decodeBody(t, rec))["remaining"]

	for _, code := range []string{"wrong-answer", "compile-error", "rate-limited", ""} {
		if rec := releaseChallenge(f.handler, `{"nonce":"`+nonce+`","code":"`+code+`"}`); rec.Code != http.StatusBadRequest {
			t.Fatalf("code %q status=%d body=%s", code, rec.Code, rec.Body.String())
		}
	}
	released := releaseChallenge(f.handler, `{"nonce":"`+nonce+`","code":"judge-busy","retryAfterSeconds":12}`)
	var out releaseRunChallengeResponse
	if released.Code != http.StatusOK || json.Unmarshal(released.Body.Bytes(), &out) != nil || !out.Released || !out.Refunded {
		t.Fatalf("release status=%d body=%s", released.Code, released.Body.String())
	}
	if released.Header().Get("Retry-After") != "12" || out.RetryAfterSeconds != 12 {
		t.Fatalf("judge-busy Retry-After not passed back: %v %+v", released.Header(), out)
	}
	if out.Quota["remaining"] != remaining.(float64)+1 {
		t.Fatalf("quota after refund = %v, was %v", out.Quota, remaining)
	}
	again := releaseChallenge(f.handler, `{"nonce":"`+nonce+`","code":"runner-unavailable"}`)
	if again.Code != http.StatusOK || quotaOf(t, decodeBody(t, again))["remaining"] != out.Quota["remaining"] {
		t.Fatalf("a second release refunded again: %s", again.Body.String())
	}
	if rec := issueBody(t, f.handler, issue); rec.Code != http.StatusConflict {
		t.Fatalf("a released submission was re-issued: %d %s", rec.Code, rec.Body.String())
	}
	if rec := verifyV2(f, f.resultToken(t, claims, nil)); rec.Code != http.StatusConflict {
		t.Fatalf("a released challenge was redeemed: %d %s", rec.Code, rec.Body.String())
	}
	if len(store.released) != 1 || meter.balance == nil {
		t.Fatalf("released = %v", store.released)
	}
	if rec := releaseChallenge(f.handler, `{"nonce":"9123456789abcdef","code":"judge-busy"}`); rec.Code != http.StatusNotFound {
		t.Fatalf("unknown challenge status=%d", rec.Code)
	}
}

func TestReleaseRunChallengeIsCappedPerDay(t *testing.T) {
	f, store, _ := newStateRunV2Fixture(t)
	for i := range runChallengeReleaseDailyCap + 1 {
		nonce := strings.Repeat("a", 15) + string(rune('0'+i))
		if rec := issueBody(t, f.handler, `{"problemId":"two-sum","contentVersion":"content-v3","language":"go","nonce":"`+nonce+`"}`); rec.Code != http.StatusCreated {
			t.Fatalf("issue %d status=%d body=%s", i, rec.Code, rec.Body.String())
		}
		*f.now = f.now.Add(time.Second)
		rec := releaseChallenge(f.handler, `{"nonce":"`+nonce+`","code":"runner-unavailable"}`)
		var out releaseRunChallengeResponse
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		if i < runChallengeReleaseDailyCap && (!out.Released || !out.Refunded) {
			t.Fatalf("release %d = %s", i, rec.Body.String())
		}
		if i == runChallengeReleaseDailyCap && (out.Released || out.Refunded || out.Reason != "daily-limit") {
			t.Fatalf("release over the cap = %s", rec.Body.String())
		}
		// A released challenge stays pending until it expires; age it out so
		// the pending-challenge cap does not stop the next issue.
		store.mu.Lock()
		for _, row := range store.rows {
			row.record.ExpiresAt = f.now.Add(-time.Hour)
		}
		store.mu.Unlock()
	}
}

// verify-run-v2 says whether the pass was assisted, so the client can tell
// the learner after the run.
func TestVerifyRunReportsAnAssistedPass(t *testing.T) {
	f, store, _ := newStateRunV2Fixture(t)
	store.assisted = true
	rec := issueBody(t, f.handler, `{"problemId":"two-sum","contentVersion":"content-v3","language":"go","nonce":"0123456789abcdef"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("issue status=%d body=%s", rec.Code, rec.Body.String())
	}
	verified := verifyV2(f, f.resultToken(t, challengeClaimsOf(t, rec), nil))
	if verified.Code != http.StatusOK || decodeBody(t, verified)["assisted"] != true {
		t.Fatalf("verify status=%d body=%s", verified.Code, verified.Body.String())
	}
}
