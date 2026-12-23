package credential

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
)

// fakeAuth returns a fixed signed-in profile (or an anonymous/unauth one).
type fakeAuth struct {
	profile *identitykit.Profile
	code    int
	msg     string
}

func (f fakeAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return f.profile, f.code, f.msg
}

// fakeStore is an in-memory Store for handler tests (no Postgres).
type fakeStore struct {
	problem          *ProblemEvidenceInput
	problemOK        bool
	lastProblemQuery string
	interview        *InterviewEvidenceInput
	interviewOK      bool
	timeline         []byte
	issued           *IssueParams
	identity         IssueIdentity
	signature        IssueSignature
	public           *PublicCredential
	revokeOK         bool
	revokeHolder     string
}

func (s *fakeStore) GetProblemEvidence(_ context.Context, _, problemID string) (*ProblemEvidenceInput, bool, error) {
	s.lastProblemQuery = problemID
	return s.problem, s.problemOK, nil
}

// evidenceStore is the credential store composed with a course evidence rule,
// as internal/app composes it.
type evidenceStore struct {
	Store
	CourseEvidenceSource
}

func withCourseEvidence(h *Handler, src CourseEvidenceSource) {
	h.repo = evidenceStore{Store: h.repo, CourseEvidenceSource: src}
}

// fakeCourseEvidence answers the course evidence port.
type fakeCourseEvidence struct {
	evidence      CourseEvidence
	err           error
	lastProfileID string
	lastCourseID  string
}

func (f *fakeCourseEvidence) CourseEvidence(_ context.Context, profileID, courseID string) (CourseEvidence, error) {
	f.lastProfileID, f.lastCourseID = profileID, courseID
	out := f.evidence
	out.CourseID = courseID
	return out, f.err
}
func (s *fakeStore) GetInterviewForAttest(_ context.Context, _, _ string) (*InterviewEvidenceInput, []byte, bool, error) {
	return s.interview, s.timeline, s.interviewOK, nil
}
func (s *fakeStore) Issue(_ context.Context, p IssueParams) (*Credential, error) {
	signature, err := p.Sign(p.ProposedIdentity)
	if err != nil {
		return nil, err
	}
	s.issued = &p
	s.identity = p.ProposedIdentity
	s.signature = signature
	return &Credential{
		ID: p.ProposedIdentity.CredentialID, ProfileID: p.HolderProfileID, SubjectKind: p.SubjectKind,
		SubjectID: p.SubjectID, ContentVersion: p.ContentVersion, Status: StatusIssued,
		PublicSlug: p.ProposedIdentity.PublicSlug, VerifyPath: "/verify/" + p.ProposedIdentity.PublicSlug,
		SigningKeyID: signature.SigningKeyID, IssuedAt: p.ProposedIdentity.IssuedAt,
	}, nil
}
func (s *fakeStore) List(context.Context, string) ([]Credential, error) { return nil, nil }
func (s *fakeStore) FindHeld(context.Context, string, string, string, string) (*Credential, bool, error) {
	return nil, false, nil
}
func (s *fakeStore) GetPublic(_ context.Context, _ string) (*PublicCredential, bool, error) {
	return s.public, s.public != nil, nil
}
func (s *fakeStore) Revoke(_ context.Context, id, _, _ string) (*RevokedCredential, bool, error) {
	if !s.revokeOK {
		return nil, false, nil
	}
	return &RevokedCredential{ID: id, HolderProfileID: s.revokeHolder, SubjectKind: SubjectInterview, SubjectID: "interview-1"}, true, nil
}
func (s *fakeStore) RotateSlug(context.Context, string, string, string) (*Credential, bool, error) {
	return nil, false, nil
}

func signedInHandler(t *testing.T, store Store, opts ...HandlerOption) *Handler {
	t.Helper()
	t.Setenv(issuanceQuiesceEnv, "")
	auth := fakeAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}}
	h := NewHandler(store, auth, opts...)
	h.signer = newTestSigner(t) // NewHandler's env-loaded signer may be nil in CI
	return h
}

func do(h *Handler, method, target, body string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(method, target, strings.NewReader(body))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestIssueProblem_GateAndSignature(t *testing.T) {
	at := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	store := &fakeStore{
		problemOK: true,
		problem: &ProblemEvidenceInput{
			ProblemID: "two-sum", RunPassed: true, RunPassedVersion: "v3",
			RunPassedAt: &at,
		},
	}
	h := signedInHandler(t, store)

	rec := do(h, "POST", "/api/credentials", `{"subjectId":"two-sum","contentVersion":"v3"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body)
	}
	var cred Credential
	if err := json.Unmarshal(rec.Body.Bytes(), &cred); err != nil {
		t.Fatal(err)
	}
	if store.issued == nil || store.signature.JWS == "" {
		t.Fatal("expected a signed credential to be persisted")
	}
	// The persisted JWS must verify against the signer's key.
	if _, _, err := h.signer.VerifyCompactJWS(store.signature.JWS); err != nil {
		t.Fatalf("issued JWS does not verify: %v", err)
	}
	if store.issued.ContentVersion != "v3" || cred.SubjectID != "two-sum" {
		t.Fatalf("unexpected credential: %+v", cred)
	}
}

func TestIssueProblem_NoRunEvidence(t *testing.T) {
	store := &fakeStore{problemOK: true, problem: &ProblemEvidenceInput{ProblemID: "x", RunPassed: false}}
	h := signedInHandler(t, store)
	rec := do(h, "POST", "/api/credentials", `{"subjectId":"x"}`)
	if rec.Code != http.StatusConflict {
		t.Fatalf("expected 409 for missing run evidence, got %d", rec.Code)
	}
}

func TestIssueProblem_VersionMismatch(t *testing.T) {
	store := &fakeStore{problemOK: true, problem: &ProblemEvidenceInput{
		ProblemID: "x", RunPassed: true, RunPassedVersion: "v2",
	}}
	h := signedInHandler(t, store)
	rec := do(h, "POST", "/api/credentials", `{"subjectId":"x","contentVersion":"v3"}`)
	if rec.Code != http.StatusConflict {
		t.Fatalf("expected 409 for version mismatch, got %d", rec.Code)
	}
}

func TestIssueProblem_RequiresSignIn(t *testing.T) {
	auth := fakeAuth{profile: &identitykit.Profile{ID: "a", IsAnonymous: true}}
	h := NewHandler(&fakeStore{}, auth)
	h.signer = newTestSigner(t)
	rec := do(h, "POST", "/api/credentials", `{"subjectId":"x"}`)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for anonymous, got %d", rec.Code)
	}
}

func TestIssueTrack_GateAndSignature(t *testing.T) {
	at := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	store := &fakeStore{}
	h := signedInHandler(t, store)
	withCourseEvidence(h, &fakeCourseEvidence{evidence: CourseEvidence{
		Complete: true, CompletedAt: &at,
		Items: []CourseEvidenceItem{
			{ItemID: "b", Kind: "reading", ContentVersion: "v1", EvidenceVersion: "v1", Complete: true},
			{ItemID: "a", Kind: "quiz", ContentVersion: "v1", EvidenceVersion: "v1", Complete: true},
		},
	}})
	rec := do(h, "POST", "/api/credentials", `{"subjectKind":"track","subjectId":"arrays"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body)
	}
	if store.issued == nil || store.issued.SubjectKind != SubjectTrack || store.issued.ContentVersion != "v1" {
		t.Fatalf("expected track credential, got %+v", store.issued)
	}
}

// B1: the credential issues exactly when the course evidence is complete;
// unwired, it refuses rather than re-deriving completion.
func TestIssueTrack_FollowsCourseEvidence(t *testing.T) {
	incomplete := CourseEvidence{Items: []CourseEvidenceItem{
		{ItemID: "a", Kind: "reading", ContentVersion: "1", Complete: true},
		{ItemID: "p", Kind: "problem", ContentVersion: "1"},
	}}
	for name, tc := range map[string]struct {
		src  CourseEvidenceSource
		want int
	}{
		"incomplete":  {&fakeCourseEvidence{evidence: incomplete}, http.StatusConflict},
		"no items":    {&fakeCourseEvidence{evidence: CourseEvidence{Complete: true}}, http.StatusConflict},
		"unwired":     {nil, http.StatusServiceUnavailable},
		"store error": {&fakeCourseEvidence{err: context.DeadlineExceeded}, http.StatusInternalServerError},
	} {
		t.Run(name, func(t *testing.T) {
			store := &fakeStore{}
			h := signedInHandler(t, store)
			if tc.src != nil {
				withCourseEvidence(h, tc.src)
			}
			rec := do(h, "POST", "/api/credentials", `{"subjectKind":"track","subjectId":"arrays"}`)
			if rec.Code != tc.want || store.issued != nil {
				t.Fatalf("status=%d issued=%v, want %d and nothing issued", rec.Code, store.issued != nil, tc.want)
			}
		})
	}
}

// B9: a renamed course is issued under its canonical id, so one course clear
// cannot mint two credentials under two spellings.
func TestIssueTrackCanonicalizesRenamedCourseID(t *testing.T) {
	itemalias.SetCourseAliases(nil, map[string]string{"old-arrays": "arrays"})
	t.Cleanup(func() { itemalias.SetCourseAliases(nil, nil) })
	src := &fakeCourseEvidence{evidence: CourseEvidence{Complete: true, Items: []CourseEvidenceItem{
		{ItemID: "a", Kind: "reading", ContentVersion: "1", EvidenceVersion: "1", Complete: true},
	}}}
	store := &fakeStore{}
	h := signedInHandler(t, store)
	withCourseEvidence(h, src)
	rec := do(h, "POST", "/api/credentials", `{"subjectKind":"track","subjectId":"old-arrays"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body)
	}
	if src.lastCourseID != "arrays" || store.issued == nil || store.issued.SubjectID != "arrays" {
		t.Fatalf("queried=%q issued=%+v, want canonical arrays", src.lastCourseID, store.issued)
	}
}

// F3: a problem whose only verified run followed a reference-solution view is
// not issuable as a problem credential.
func TestIssueProblem_RefusesAssistedPass(t *testing.T) {
	store := &fakeStore{problemOK: true, problem: &ProblemEvidenceInput{
		ProblemID: "x", RunPassed: true, RunPassedAssisted: true, RunPassedVersion: "1",
	}}
	h := signedInHandler(t, store)
	rec := do(h, "POST", "/api/credentials", `{"subjectId":"x"}`)
	if rec.Code != http.StatusConflict || store.issued != nil {
		t.Fatalf("status=%d issued=%v, want 409 and nothing issued", rec.Code, store.issued != nil)
	}
}

func TestPublicVerify_FoundAndMissing(t *testing.T) {
	store := &fakeStore{}
	h := signedInHandler(t, store)
	_, store.public = anchoredCredentialFixture(t, h.signer, "credential-public", "abc")
	if rec := do(h, "GET", "/api/credentials/public/abc", ""); rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for known slug, got %d", rec.Code)
	}
	store.public = nil
	if rec := do(h, "GET", "/api/credentials/public/missing", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for unknown slug, got %d", rec.Code)
	}
}

// A revoked credential is a withdrawn one: its link must stop naming the
// holder or showing their evidence (interview attestations issued before the
// bundle dropped host text also carry the session title and recommendation).
// An issued one must keep the evidence its signed payload hashes.
func TestPublicVerifyRedactsHolderAndEvidenceOnlyFromWithdrawnCredentials(t *testing.T) {
	store := &fakeStore{}
	h := signedInHandler(t, store)
	revokedAt := time.Now().UTC()
	store.public = &PublicCredential{
		Status: StatusRevoked, SubjectKind: SubjectInterview, SubjectID: "interview-1",
		RevokedAt: &revokedAt, JWS: "header.payload.signature",
		Holder: PublicHolder{DisplayName: "Jane Doe", Username: "jane"},
		Evidence: map[string]any{
			"interviewId": "interview-1", "title": "Interview with Jane Doe",
			"recommendation": "strong hire", "rubricScores": []any{int64(4)},
		},
	}

	rec := do(h, http.MethodGet, "/api/credentials/public/abc", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("revoked credential status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got PublicCredential
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatal(err)
	}
	if got.JWS != "" {
		t.Fatalf("revoked credential served its proof: %q", got.JWS)
	}
	if _, ok := got.Evidence["title"]; ok {
		t.Fatalf("revoked interview credential served the session title: %v", got.Evidence)
	}
	if _, ok := got.Evidence["recommendation"]; ok {
		t.Fatalf("revoked interview credential served the recommendation: %v", got.Evidence)
	}
	if len(got.Evidence) != 0 || got.Holder != (PublicHolder{}) {
		t.Fatalf("revoked credential still identifies its holder: holder=%+v evidence=%v", got.Holder, got.Evidence)
	}
	if got.Status != StatusRevoked || got.RevokedAt == nil {
		t.Fatalf("revocation not reported: %+v", got)
	}

	// An issued credential is untouched: its evidence must still hash to the
	// signed payload, or the server's own trust check answers 503.
	_, store.public = anchoredCredentialFixture(t, h.signer, "credential-public", "abc")
	if rec := do(h, http.MethodGet, "/api/credentials/public/abc", ""); rec.Code != http.StatusOK {
		t.Fatalf("issued credential status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestTokenMetadataUsesLinearBitsCustomerBrand(t *testing.T) {
	store := &fakeStore{}
	h := signedInHandler(t, store)
	_, store.public = anchoredCredentialFixture(t, h.signer, "credential-public", "abc")

	rec := do(h, http.MethodGet, "/api/credentials/public/abc/metadata", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("metadata status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	var got struct {
		Name        string `json:"name"`
		Description string `json:"description"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatalf("decode metadata: %v", err)
	}
	if !strings.HasPrefix(got.Name, "LinearBits — ") {
		t.Fatalf("metadata name=%q want LinearBits prefix", got.Name)
	}
	if !strings.Contains(got.Description, "issued by LinearBits.") {
		t.Fatalf("metadata description=%q want LinearBits issuer", got.Description)
	}
}

func TestPublicVerifyRejectsActiveCredentialMismatch(t *testing.T) {
	store := &fakeStore{}
	h := signedInHandler(t, store)
	_, store.public = anchoredCredentialFixture(t, h.signer, "credential-public", "abc")
	store.public.Evidence = map[string]any{"passed": false}

	if rec := do(h, http.MethodGet, "/api/credentials/public/abc", ""); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("active mismatched credential status=%d want=%d", rec.Code, http.StatusServiceUnavailable)
	}
}

func TestPublicVerifyFailsClosedWithoutProductionVerifier(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	store := &fakeStore{}
	h := signedInHandler(t, store)
	_, store.public = anchoredCredentialFixture(t, h.signer, "credential-public", "abc")
	h.signer = nil

	if rec := do(h, http.MethodGet, "/api/credentials/public/abc", ""); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("missing production verifier status=%d want=%d", rec.Code, http.StatusServiceUnavailable)
	}
}

func TestIssuanceQuiesceParsingFailsClosed(t *testing.T) {
	for _, test := range []struct {
		value string
		want  bool
	}{
		{value: "", want: false},
		{value: "false", want: false},
		{value: "0", want: false},
		{value: "true", want: true},
		{value: "1", want: true},
		{value: "invalid", want: true},
	} {
		t.Run(test.value, func(t *testing.T) {
			t.Setenv(issuanceQuiesceEnv, test.value)
			if got := config.LoadCredentialSigning().IssuanceQuiesced; got != test.want {
				t.Fatalf("quiesced=%t want=%t", got, test.want)
			}
		})
	}
}

func TestIssuanceQuiesceBlocksMintingButKeepsVerificationLive(t *testing.T) {
	t.Setenv(issuanceQuiesceEnv, "true")
	store := &fakeStore{
		problemOK: true,
		problem: &ProblemEvidenceInput{
			ProblemID: "two-sum", RunPassed: true, RunPassedVersion: "v1",
		},
	}
	auth := fakeAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}}
	h := NewHandler(store, auth)
	h.signer = newTestSigner(t)
	_, store.public = anchoredCredentialFixture(t, h.signer, "credential-public", "abc")

	for _, target := range []string{
		"/api/credentials",
		"/api/interviews/interview-id/attest",
	} {
		rec := do(h, http.MethodPost, target, `{}`)
		if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), "temporarily paused") {
			t.Fatalf("POST %s status=%d body=%s", target, rec.Code, rec.Body.String())
		}
	}
	if _, code, message := h.IssueCertification(t.Context(), auth.profile.ID, CertificationEvidenceInput{
		CertificationID: "certification-id",
		RulesVersion:    "v1",
	}); code != http.StatusServiceUnavailable || !strings.Contains(message, "temporarily paused") {
		t.Fatalf("certification quiesce code=%d message=%q", code, message)
	}
	if _, code, message := h.issue(t.Context(), issueRequest{
		holderProfileID: auth.profile.ID,
		subjectKind:     SubjectProblem,
		subjectID:       "direct-caller",
		contentVersion:  "v1",
		bundle:          map[string]any{"passed": true},
	}); code != http.StatusServiceUnavailable || !strings.Contains(message, "temporarily paused") {
		t.Fatalf("shared issuance quiesce code=%d message=%q", code, message)
	}
	if rec := do(h, http.MethodGet, "/api/credentials/public/abc", ""); rec.Code != http.StatusOK {
		t.Fatalf("public verification status=%d want=%d", rec.Code, http.StatusOK)
	}
	if rec := do(h, http.MethodGet, "/.well-known/linearbits-credential-jwks.json", ""); rec.Code != http.StatusOK {
		t.Fatalf("JWKS status=%d want=%d", rec.Code, http.StatusOK)
	}

	// The switch is read at process construction, matching the deploy transition
	// in the runbook. An explicit false value resumes issuance on the next start.
	t.Setenv(issuanceQuiesceEnv, "false")
	resumed := NewHandler(store, auth)
	resumed.signer = h.signer
	if rec := do(resumed, http.MethodPost, "/api/credentials", `{"subjectId":"two-sum","contentVersion":"v1"}`); rec.Code != http.StatusOK {
		t.Fatalf("resumed issuance status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestJWKS_Availability(t *testing.T) {
	h := signedInHandler(t, &fakeStore{})
	rec := do(h, "GET", "/.well-known/linearbits-credential-jwks.json", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 JWKS, got %d", rec.Code)
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("JWKS cache policy=%q want no-store", got)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || body["keys"] == nil {
		t.Fatalf("bad JWKS body: %s", rec.Body)
	}

	h.signer = nil
	if rec := do(h, "GET", "/.well-known/linearbits-credential-jwks.json", ""); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 when signing unconfigured, got %d", rec.Code)
	}
}

// The attest route lives under /api/interviews/{id}/attest and is registered on
// the same mux as the interview handler's routes. Go 1.22's ServeMux panics on
// ambiguous patterns, so prove the credential routes coexist with the interview
// handler's exact patterns without a registration panic.
func TestRoutesCoexistWithInterviewHandler(t *testing.T) {
	defer func() {
		if r := recover(); r != nil {
			t.Fatalf("route registration panicked: %v", r)
		}
	}()
	mux := http.NewServeMux()
	signedInHandler(t, &fakeStore{}).Register(mux)
	// Mirror internal/interview/api.go Register patterns.
	for _, p := range []string{
		"GET /api/interviews",
		"POST /api/interviews",
		"GET /api/interviews/token/{token}",
		"GET /api/interviews/{id}",
		"PATCH /api/interviews/{id}",
		"POST /api/interviews/{id}/end",
		"POST /api/interviews/{id}/reopen",
		"POST /api/interviews/{id}/rotate-token",
	} {
		mux.HandleFunc(p, func(http.ResponseWriter, *http.Request) {})
	}
}

func TestRevoke_NotFound(t *testing.T) {
	store := &fakeStore{revokeOK: false}
	h := signedInHandler(t, store)
	if rec := do(h, "POST", "/api/credentials/some-id/revoke", `{}`); rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 when nothing revoked, got %d", rec.Code)
	}
	store.revokeOK = true
	if rec := do(h, "POST", "/api/credentials/some-id/revoke", `{"reason":"mistake"}`); rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on revoke, got %d", rec.Code)
	}
}

func TestRevokeByAttesterNotifiesTheHolder(t *testing.T) {
	const holder = "22222222-2222-4222-8222-222222222222"
	store := &fakeStore{revokeOK: true, revokeHolder: holder}
	bus := domainevents.New(domainevents.Options{})
	t.Cleanup(func() { bus.Close(time.Second) })
	var got []domainevents.Event[domainevents.CredentialIssuedPayload]
	var mu sync.Mutex
	domainevents.Subscribe(bus, domainevents.CredentialIssued, "test", func(_ context.Context, e domainevents.Event[domainevents.CredentialIssuedPayload]) {
		mu.Lock()
		got = append(got, e)
		mu.Unlock()
	})
	h := signedInHandler(t, store, WithEventBus(bus)) // signed in as the attesting host
	if rec := do(h, "POST", "/api/credentials/cred-1/revoke", `{"reason":"mistake"}`); rec.Code != http.StatusOK {
		t.Fatalf("revoke status=%d", rec.Code)
	}
	bus.Wait()
	mu.Lock()
	defer mu.Unlock()
	if len(got) != 1 || got[0].ProfileID != holder || !got[0].Payload.Revoked || got[0].Payload.SubjectID != "interview-1" {
		t.Fatalf("revoke event = %+v, want one revoked event for the holder %s", got, holder)
	}
}

func TestAttestInterview_RequiresParticipant(t *testing.T) {
	hostID := "11111111-1111-4111-8111-111111111111"
	candidate := "22222222-2222-4222-8222-222222222222"
	stranger := "33333333-3333-4333-8333-333333333333"
	interviewID := "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"

	store := &fakeStore{
		interviewOK: true,
		timeline:    []byte(`[]`),
		interview: &InterviewEvidenceInput{
			InterviewID:           interviewID,
			Title:                 "Loop invariants",
			ParticipantProfileIDs: []string{hostID, candidate},
		},
	}
	h := signedInHandler(t, store)

	// Arbitrary holder rejected.
	rec := do(h, "POST", "/api/interviews/"+interviewID+"/attest",
		`{"holderProfileId":"`+stranger+`"}`)
	if rec.Code != http.StatusConflict {
		t.Fatalf("stranger holder: status = %d, want 409 (body=%s)", rec.Code, rec.Body.String())
	}

	// Evidenced candidate allowed.
	rec = do(h, "POST", "/api/interviews/"+interviewID+"/attest",
		`{"holderProfileId":"`+candidate+`"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("candidate holder: status = %d, want 200 (body=%s)", rec.Code, rec.Body.String())
	}
	if store.issued == nil || store.issued.HolderProfileID != candidate {
		t.Fatalf("issued holder = %+v", store.issued)
	}
}

// The public verify page shows the candidate's name and the host's scores. The
// host must not get its locator: only the candidate, from their own list, can
// choose to publish it.
func TestAttestInterview_WithholdsPublicLocatorFromHost(t *testing.T) {
	hostID := "11111111-1111-4111-8111-111111111111"
	candidate := "22222222-2222-4222-8222-222222222222"
	interviewID := "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
	store := &fakeStore{
		interviewOK: true,
		timeline:    []byte(`[]`),
		interview: &InterviewEvidenceInput{
			InterviewID:           interviewID,
			ParticipantProfileIDs: []string{hostID, candidate},
			RubricScores:          []int64{4, 5, 3},
		},
	}
	h := signedInHandler(t, store)
	rec := do(h, "POST", "/api/interviews/"+interviewID+"/attest", `{"holderProfileId":"`+candidate+`"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d (body=%s)", rec.Code, rec.Body.String())
	}
	slug := store.identity.PublicSlug
	if slug == "" {
		t.Fatal("issued credential has no public slug")
	}
	if body := rec.Body.String(); strings.Contains(body, slug) {
		t.Fatalf("host response carries the candidate's public locator: %s", body)
	}
	var cred Credential
	if err := json.Unmarshal(rec.Body.Bytes(), &cred); err != nil {
		t.Fatal(err)
	}
	if cred.ID == "" || cred.PublicSlug != "" || cred.VerifyPath != "" {
		t.Fatalf("host view = %+v, want the credential without its locator", cred)
	}
}

func TestAttestInterview_RejectsSelfAttestation(t *testing.T) {
	hostID := "11111111-1111-4111-8111-111111111111"
	interviewID := "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
	store := &fakeStore{
		interviewOK: true,
		timeline:    []byte(`[]`),
		interview: &InterviewEvidenceInput{
			InterviewID:           interviewID,
			ParticipantProfileIDs: []string{hostID},
			RubricScores:          []int64{5, 5, 5},
		},
	}
	h := signedInHandler(t, store)
	for _, holder := range []string{hostID, strings.ToUpper(hostID)} {
		rec := do(h, "POST", "/api/interviews/"+interviewID+"/attest", `{"holderProfileId":"`+holder+`"}`)
		if rec.Code != http.StatusConflict {
			t.Fatalf("host attesting %s: status = %d, want 409 (body=%s)", holder, rec.Code, rec.Body.String())
		}
	}
	if store.issued != nil {
		t.Fatalf("self-attestation minted a credential: %+v", store.issued)
	}
}

func TestAttestInterview_RejectsEmptyParticipantEvidence(t *testing.T) {
	interviewID := "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
	holder := "22222222-2222-4222-8222-222222222222"
	store := &fakeStore{
		interviewOK: true,
		timeline:    []byte(`[]`),
		interview: &InterviewEvidenceInput{
			InterviewID: interviewID,
			Title:       "No participants recorded",
			// empty ParticipantProfileIDs → fail closed
		},
	}
	h := signedInHandler(t, store)
	rec := do(h, "POST", "/api/interviews/"+interviewID+"/attest",
		`{"holderProfileId":"`+holder+`"}`)
	if rec.Code != http.StatusConflict {
		t.Fatalf("status = %d, want 409 when no participant evidence", rec.Code)
	}
}

func TestHolderIsInterviewParticipant(t *testing.T) {
	if holderIsInterviewParticipant("a", nil) {
		t.Fatal("empty participants must reject")
	}
	if !holderIsInterviewParticipant("a", []string{"b", "a"}) {
		t.Fatal("listed holder must pass")
	}
	if holderIsInterviewParticipant("c", []string{"a", "b"}) {
		t.Fatal("unlisted holder must fail")
	}
}

// A client contentVersion used to name a separate credential per value, so a
// host could mint any number of credentials from one interview.
func TestAttestInterview_IgnoresClientContentVersion(t *testing.T) {
	hostID := "11111111-1111-4111-8111-111111111111"
	candidate := "22222222-2222-4222-8222-222222222222"
	interviewID := "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
	store := &fakeStore{
		interviewOK: true,
		timeline:    []byte(`[]`),
		interview: &InterviewEvidenceInput{
			InterviewID:           interviewID,
			ParticipantProfileIDs: []string{hostID, candidate},
		},
	}
	h := signedInHandler(t, store)
	rec := do(h, "POST", "/api/interviews/"+interviewID+"/attest",
		`{"holderProfileId":"`+candidate+`","contentVersion":"interview-2"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d (body=%s)", rec.Code, rec.Body.String())
	}
	if store.issued == nil || store.issued.ContentVersion != "interview" {
		t.Fatalf("issued = %+v, want contentVersion pinned to interview", store.issued)
	}
}

// /public/{slug} refuses a tampered trust record with 503; the token metadata
// endpoint kept advertising it as issued with its evidence hash.
func TestTokenMetadataRefusesATamperedIssuedCredential(t *testing.T) {
	store := &fakeStore{}
	h := signedInHandler(t, store)
	_, store.public = anchoredCredentialFixture(t, h.signer, "credential-public", "abc")
	store.public.EvidenceHashHex = strings.Repeat("0", 64)

	if rec := do(h, http.MethodGet, "/api/credentials/public/abc", ""); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("public status=%d, want 503 for a tampered record", rec.Code)
	}
	rec := do(h, http.MethodGet, "/api/credentials/public/abc/metadata", "")
	if rec.Code != http.StatusServiceUnavailable || strings.Contains(rec.Body.String(), "issued") {
		t.Fatalf("metadata status=%d body=%s, want 503", rec.Code, rec.Body.String())
	}
}

func TestIssueProblemCanonicalizesRetiredTwinSubjectID(t *testing.T) {
	store := &fakeStore{
		problemOK: true,
		problem: &ProblemEvidenceInput{
			ProblemID:        "longest-substring",
			ContentVersion:   "1",
			RunPassed:        true,
			RunPassedVersion: "1",
		},
	}
	h := signedInHandler(t, store)
	rec := do(h, http.MethodPost, "/api/credentials",
		`{"subjectKind":"problem","subjectId":"prep-strings-longest-substring-with-unique"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s, want 200", rec.Code, rec.Body.String())
	}
	if store.lastProblemQuery != "longest-substring" || store.issued == nil || store.issued.SubjectID != "longest-substring" {
		t.Fatalf("queried=%q issued=%+v, want canonical longest-substring", store.lastProblemQuery, store.issued)
	}
}

func TestTokenMetadataRedactsRevokedCredentialEvidenceHashAndAnchor(t *testing.T) {
	store := &fakeStore{}
	h := signedInHandler(t, store)
	_, store.public = anchoredCredentialFixture(t, h.signer, "credential-revoked", "revoked-slug")
	store.public.Status = StatusRevoked

	rec := do(h, http.MethodGet, "/api/credentials/public/revoked-slug/metadata", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("metadata status=%d body=%s, want 200", rec.Code, rec.Body.String())
	}
	body := rec.Body.String()
	if strings.Contains(body, "Evidence Hash") || strings.Contains(body, "Anchor Status") || strings.Contains(body, store.public.EvidenceHashHex) {
		t.Fatalf("revoked credential metadata leaked withdrawn evidence/anchor fields: %s", body)
	}
}

// One interview is one credential subject: another spelling of the same UUID
// (uppercase, or the separators the parser does not check) must key the same
// subject rather than mint a second credential.
func TestAttestInterview_CanonicalizesInterviewAndHolderIDs(t *testing.T) {
	hostID := "11111111-1111-4111-8111-111111111111"
	candidate := "2222aaaa-2222-4222-8222-222222222222"
	canonical := "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
	for _, spelling := range []string{
		"AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA",
		"aaaaaaaa_aaaa_4aaa_8aaa_aaaaaaaaaaaa",
	} {
		store := &fakeStore{
			interviewOK: true,
			timeline:    []byte(`[]`),
			interview: &InterviewEvidenceInput{
				InterviewID:           canonical,
				ParticipantProfileIDs: []string{hostID, candidate},
			},
		}
		h := signedInHandler(t, store)
		rec := do(h, "POST", "/api/interviews/"+spelling+"/attest",
			`{"holderProfileId":"`+strings.ToUpper(candidate)+`"}`)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s: status = %d, want 200 (body=%s)", spelling, rec.Code, rec.Body.String())
		}
		if store.issued == nil || store.issued.SubjectID != canonical || store.issued.HolderProfileID != candidate {
			t.Fatalf("%s: issued = %+v, want subject %s holder %s", spelling, store.issued, canonical, candidate)
		}
	}
}
