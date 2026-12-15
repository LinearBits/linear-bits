package certifications

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type testCred struct {
	ID          string `json:"id"`
	PublicSlug  string `json:"publicSlug"`
	Status      string `json:"status,omitempty"`
	SubjectKind string `json:"subjectKind,omitempty"`
}

type fakeAuth struct {
	p *identitykit.Profile
}

func (f fakeAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if f.p == nil {
		return nil, http.StatusUnauthorized, "sign in required"
	}
	return f.p, 0, ""
}

type fakeEvidence struct {
	ev  Evidence
	err error
}

func (f fakeEvidence) StandingEvidence(context.Context, string, time.Time) (Evidence, error) {
	return f.ev, f.err
}

type fakeMint struct {
	cred      *testCred
	code      int
	msg       string
	got       *ClaimEvidence
	held      *testCred
	heldQuery string
	// unavailableCode makes IssuanceAvailable refuse.
	unavailableCode int
}

func (f *fakeMint) IssuanceAvailable() (int, string) {
	if f.unavailableCode != 0 {
		return f.unavailableCode, "credential issuance temporarily paused"
	}
	return 0, ""
}

func (f *fakeMint) HeldCertification(_ context.Context, holder, certID, version string) (any, string, bool, error) {
	f.heldQuery = holder + "|" + certID + "|" + version
	if f.held == nil {
		return nil, "", false, nil
	}
	return f.held, f.held.Status, true, nil
}

func (f *fakeMint) IssueCertification(
	_ context.Context,
	_ string,
	in ClaimEvidence,
) (any, int, string) {
	cp := in
	f.got = &cp
	return f.cred, f.code, f.msg
}

func TestStandingUsesTheSameEvidenceAsClaim(t *testing.T) {
	h := NewHandler()
	source := fakeEvidence{ev: Evidence{
		ProblemsSolved: 24, CoursesCompleted: 1,
		BestDayStreak: 7, DailyChallenges: 3, ReviewReps: 9,
	}}
	mux := http.NewServeMux()
	h.Register(mux)
	getStanding := func() *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/certifications/standing", nil))
		return rec
	}
	h.ConfigureClaim(fakeAuth{}, source, nil)
	if rec := getStanding(); rec.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated standing status = %d", rec.Code)
	}
	h.ConfigureClaim(fakeAuth{p: &identitykit.Profile{ID: "learner-1"}}, source, &fakeMint{})
	rec := getStanding()
	var got Evidence
	want := Evidence{ProblemsSolved: 24, CoursesCompleted: 1, BestDayStreak: 7, DailyChallenges: 3, ReviewReps: 9}
	if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &got) != nil || got != want {
		t.Fatalf("standing status = %d, evidence = %+v, want %+v", rec.Code, got, want)
	}
	claim := httptest.NewRecorder()
	mux.ServeHTTP(claim, httptest.NewRequest(http.MethodPost, "/api/certifications/dsa-foundations/claim", nil))
	if claim.Code != http.StatusConflict {
		t.Fatalf("claim status = %d", claim.Code)
	}
}

func TestClaimRequiresEligibility(t *testing.T) {
	h := NewHandler()
	h.ConfigureClaim(
		fakeAuth{p: &identitykit.Profile{ID: "learner-1"}},
		fakeEvidence{ev: Evidence{ProblemsSolved: 1}},
		&fakeMint{cred: &testCred{PublicSlug: "slug"}},
	)
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/certifications/dsa-foundations/claim", nil))
	if rec.Code != http.StatusConflict {
		t.Fatalf("status = %d, want 409; body %s", rec.Code, rec.Body.String())
	}
}

func TestClaimMintsWhenEligible(t *testing.T) {
	mint := &fakeMint{cred: &testCred{ID: "c1", PublicSlug: "verify-me", SubjectKind: "certification"}}
	h := NewHandler()
	h.ConfigureClaim(
		fakeAuth{p: &identitykit.Profile{ID: "learner-1"}},
		fakeEvidence{ev: Evidence{
			ProblemsSolved: 25, CoursesCompleted: 1,
		}},
		mint,
	)
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/certifications/dsa-foundations/claim", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body %s", rec.Code, rec.Body.String())
	}
	var cred testCred
	if err := json.Unmarshal(rec.Body.Bytes(), &cred); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if cred.PublicSlug != "verify-me" {
		t.Fatalf("slug = %q", cred.PublicSlug)
	}
	if mint.got == nil || mint.got.ProblemsSolved != 25 || mint.got.CertificationID != "dsa-foundations" {
		t.Fatalf("mint input = %+v", mint.got)
	}
}

func TestClaimUsesBestStudyDayStreakNotCurrent(t *testing.T) {
	mint := &fakeMint{cred: &testCred{ID: "c1", PublicSlug: "verify-me"}}
	h := NewHandler()
	// DayStreak is the best run (rules.go), so a 45-day streak that ended days
	// ago — current streak 0 — still satisfies the 7-day requirement.
	h.ConfigureClaim(
		fakeAuth{p: &identitykit.Profile{ID: "learner-1"}},
		fakeEvidence{ev: Evidence{
			ProblemsSolved: 100, CoursesCompleted: 3, DailyChallenges: 10,
			BestDayStreak: 45,
		}},
		mint,
	)
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/certifications/dsa-practitioner/claim", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body %s", rec.Code, rec.Body.String())
	}
	if mint.got == nil || mint.got.BestDayStreak != 45 {
		t.Fatalf("mint input = %+v", mint.got)
	}
}

func TestClaimUnknownCertification(t *testing.T) {
	h := NewHandler()
	h.ConfigureClaim(
		fakeAuth{p: &identitykit.Profile{ID: "learner-1"}},
		fakeEvidence{},
		&fakeMint{},
	)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/certifications/nope/claim", nil))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", rec.Code)
	}
}

// Re-claiming a certificate the learner already holds answers with that
// credential before evidence, the certificate_claims spend or issuance run. The
// allowance is keyed per period, so a re-claim in a later month used to spend
// it again just to re-sign the same row.
func TestClaimOfAHeldCertificateSpendsNothing(t *testing.T) {
	cert, _ := RuleByID("dsa-foundations")
	held := &testCred{ID: "c-held", PublicSlug: "held-slug", SubjectKind: "certification"}
	mint := &fakeMint{held: held, cred: &testCred{ID: "c-new"}}
	h := NewHandler()
	h.ConfigureClaim(
		fakeAuth{p: &identitykit.Profile{ID: "learner-1", PlanID: "free"}},
		fakeEvidence{err: errors.New("evidence must not be read for a held certificate")},
		mint,
	)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/certifications/dsa-foundations/claim", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("held re-claim status = %d, want 200; body %s", rec.Code, rec.Body.String())
	}
	var got testCred
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.ID != "c-held" || got.PublicSlug != "held-slug" || mint.got != nil {
		t.Fatalf("held re-claim answered %+v (minted again: %v), want the held credential", got, mint.got != nil)
	}
	if mint.heldQuery != "learner-1|dsa-foundations|"+cert.Version {
		t.Fatalf("held lookup = %q", mint.heldQuery)
	}
}

// A paused or unsigned mint is refused before the certificate_claims spend:
// the spend is per period, so a refused claim retried next month paid twice.
func TestClaimRefusesBeforeSpendingWhenIssuanceIsUnavailable(t *testing.T) {
	mint := &fakeMint{unavailableCode: http.StatusServiceUnavailable, cred: &testCred{ID: "c1"}}
	h := NewHandler()
	h.ConfigureClaim(
		fakeAuth{p: &identitykit.Profile{ID: "learner-1"}},
		fakeEvidence{ev: Evidence{ProblemsSolved: 25, CoursesCompleted: 1}},
		mint,
	)
	h.SetEntitlementEngine(entitlement.NewMemoryEngine(nil, nil, nil))
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/certifications/dsa-foundations/claim", nil))
	if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), "issuance temporarily paused") {
		t.Fatalf("status = %d body %s, want the mint's 503 before any allowance spend", rec.Code, rec.Body.String())
	}
	if mint.got != nil {
		t.Fatal("claim reached IssueCertification although issuance was unavailable")
	}
}

// A revoked certificate was answered 200 with status "revoked", which read as
// a fresh award; the revocation is final and says so.
func TestClaimOfARevokedCertificateIsRefused(t *testing.T) {
	held := &testCred{ID: "c-held", Status: StatusRevoked, SubjectKind: "certification"}
	mint := &fakeMint{held: held, cred: &testCred{ID: "c-new"}}
	h := NewHandler()
	h.ConfigureClaim(
		fakeAuth{p: &identitykit.Profile{ID: "learner-1"}},
		fakeEvidence{err: errors.New("evidence must not be read for a revoked certificate")},
		mint,
	)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/certifications/dsa-foundations/claim", nil))
	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "revoked") || mint.got != nil {
		t.Fatalf("status = %d body %s minted=%v, want 409 revoked", rec.Code, rec.Body.String(), mint.got != nil)
	}
}
