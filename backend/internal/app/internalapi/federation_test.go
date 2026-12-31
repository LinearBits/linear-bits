package internalapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/identity/people"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	erphttp "github.com/LinearBits/linear-bits/shared/erpcontract/httpport"
	"github.com/LinearBits/linear-bits/shared/flagsync"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	jobhttp "github.com/LinearBits/linear-bits/shared/jobcontract/httpport"
	"github.com/LinearBits/linear-bits/shared/learncontract"
	learnhttp "github.com/LinearBits/linear-bits/shared/learncontract/httpport"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

type stubFlags struct{ vals map[string]bool }

func (s stubFlags) AllFlags(context.Context) map[string]bool { return s.vals }

type stubAISpend struct{ dayCents float64 }

func (s *stubAISpend) AddAccountDay(_ context.Context, _ string, _ time.Time, cost float64) error {
	s.dayCents += cost
	return nil
}
func (s *stubAISpend) AccountDayCents(context.Context, string, time.Time) (float64, error) {
	return s.dayCents, nil
}
func (s *stubAISpend) ReserveAccountReservation(_ context.Context, _ string, _ time.Time, cost float64, ceiling int64) (string, error) {
	if ceiling > 0 && s.dayCents+cost > float64(ceiling) {
		return "", aispend.ErrAccountDailyCeiling
	}
	s.dayCents += cost
	return "res-1", nil
}
func (s *stubAISpend) SettleAccountReservation(context.Context, string, float64, bool) error {
	return nil
}

type stubAIProviders struct{}

func (stubAIProviders) GetAIProviderForProfile(_ context.Context, _, p string) (jobcontract.AIProviderCredential, bool, error) {
	return jobcontract.AIProviderCredential{Provider: p, APIKey: "sk-test", HasAPIKey: true}, true, nil
}
func (stubAIProviders) GetActiveAIProviderForProfile(context.Context, string) (jobcontract.AIProviderCredential, bool, error) {
	return jobcontract.AIProviderCredential{Provider: "openai", APIKey: "sk-active", HasAPIKey: true}, true, nil
}
func (stubAIProviders) ListAIProviderIntegrations(context.Context, string) ([]jobcontract.AIProviderIntegrationStatus, error) {
	return []jobcontract.AIProviderIntegrationStatus{{Provider: "openai", Configured: true, Active: true}}, nil
}
func (stubAIProviders) GetAIFeatureRoutesForProfile(context.Context, string) (map[string]jobcontract.AIFeatureRoute, error) {
	return map[string]jobcontract.AIFeatureRoute{"coach": {Provider: "anthropic", Model: "claude-sonnet-4"}}, nil
}

type stubStorage struct{}

func (stubStorage) UploadToActiveStorage(_ context.Context, _, filename, contentType string, data []byte) (jobcontract.StorageUploadResult, error) {
	if filename == "fail" {
		return jobcontract.StorageUploadResult{}, jobcontract.ErrStorageNotConfigured
	}
	return jobcontract.StorageUploadResult{Provider: "google_drive", Filename: filename, ContentType: contentType, Size: int64(len(data))}, nil
}

type stubRevenue struct{ acked []erpbridge.RevenuePostingAckResult }

func (s *stubRevenue) Claim(context.Context, int) (erpbridge.RevenuePostingClaimBatch, error) {
	return erpbridge.RevenuePostingClaimBatch{
		LeaseToken: "rev_1",
		Jobs: []erpbridge.RevenuePostingClaimJob{{
			ID: "charge|cs_1", Event: erpcontract.PlatformRevenueEvent{Kind: "charge", StripeObjectID: "cs_1", AmountMinor: 1900, Currency: "usd"},
		}},
	}, nil
}
func (s *stubRevenue) Ack(_ context.Context, results []erpbridge.RevenuePostingAckResult) error {
	s.acked = append(s.acked, results...)
	return nil
}

type stubMisc struct{ notifCount, auditCount int }

func (stubMisc) LearnCatalogCourses(context.Context, []string) ([]erpcontract.LearnCatalogCourse, error) {
	return []erpcontract.LearnCatalogCourse{{ID: "go-basics", Title: "Go Basics"}}, nil
}
func (s *stubMisc) CreateInternal(context.Context, string, learncontract.NotificationInput) error {
	s.notifCount++
	return nil
}
func (s *stubMisc) RecordInternal(context.Context, learncontract.AuditEntry) error {
	s.auditCount++
	return nil
}
func (stubMisc) HasVerifiedEmailIdentity(context.Context, string, string) (bool, error) {
	return true, nil
}
func (stubMisc) VerifiedEmailIdentityProfileIDs(_ context.Context, m map[string]string) (map[string]bool, error) {
	out := make(map[string]bool, len(m))
	for k := range m {
		out[k] = true
	}
	return out, nil
}
func (stubMisc) FreeAccessConfigMatches(context.Context, int) (bool, error) { return true, nil }
func (stubMisc) NonAnonymousProfileExists(context.Context, string) (bool, error) {
	return true, nil
}
func (stubMisc) EligibleEducator(_ context.Context, id string) (learncontract.CoachingProfile, bool, error) {
	return learncontract.CoachingProfile{ID: id, DisplayName: "Coach"}, true, nil
}
func (stubMisc) ListEligibleEducators(context.Context, string, int) ([]learncontract.CoachingProfile, error) {
	return []learncontract.CoachingProfile{{ID: "c1", DisplayName: "Coach"}}, nil
}
func (stubMisc) CoachingProfilesByIDs(_ context.Context, ids []string) (map[string]learncontract.CoachingProfile, error) {
	return map[string]learncontract.CoachingProfile{ids[0]: {ID: ids[0], DisplayName: "Coach"}}, nil
}
func (stubMisc) WalletProfileByID(context.Context, string) (*learncontract.WalletProfile, error) {
	return &learncontract.WalletProfile{Email: "u@example.com", AccountStatus: "active"}, nil
}
func (stubMisc) OrbitProfilesByIDs(_ context.Context, ids []string) (map[string]learncontract.OrbitProfile, error) {
	return map[string]learncontract.OrbitProfile{ids[0]: {DisplayName: "Ada"}}, nil
}
func (stubMisc) PublicHolderByID(_ context.Context, id string) (*learncontract.HolderProfile, error) {
	return &learncontract.HolderProfile{ID: id, DisplayName: "Ada"}, nil
}
func (stubMisc) HolderSummariesByIDs(_ context.Context, ids []string) (map[string]learncontract.HolderProfile, error) {
	return map[string]learncontract.HolderProfile{ids[0]: {ID: ids[0], DisplayName: "Ada"}}, nil
}
func (stubMisc) DripProfilesByIDs(_ context.Context, ids []string) (map[string]learncontract.DripProfile, error) {
	return map[string]learncontract.DripProfile{ids[0]: {ID: ids[0], Email: "ada@example.com"}}, nil
}
func (stubMisc) ActiveRecipientEmailsByIDs(_ context.Context, ids []string) (map[string]string, error) {
	return map[string]string{ids[0]: "ada@example.com"}, nil
}
func (stubMisc) ReviewDigestViewerByID(context.Context, string, time.Time) (learncontract.DigestViewer, error) {
	return learncontract.DigestViewer{FullLibrary: true, Found: true}, nil
}
func (stubMisc) PaywalledRefs(context.Context, []string, []string, []string, []string) (map[string]bool, error) {
	return map[string]bool{"problem\x00p1": true}, nil
}
func (stubMisc) MLAccountBillingSignals(context.Context, []string, time.Time) (map[string]learncontract.BillingMLSignal, error) {
	return map[string]learncontract.BillingMLSignal{"u1": {IsYearly: 1}}, nil
}
func (stubMisc) ActiveProfilePaidStatus(_ context.Context, ids []string, _ time.Time) (map[string]bool, error) {
	return map[string]bool{ids[0]: true}, nil
}
func (stubMisc) MLPayingCohortCandidateIDs(context.Context, time.Time, int) ([]string, error) {
	return []string{"u1"}, nil
}
func (stubMisc) DailyProductFeedbackCounts(context.Context, time.Time, time.Time) (map[string]float64, error) {
	return map[string]float64{"2026-12-30": 3}, nil
}
func (stubMisc) ProductFeedbackCountsByProfiles(context.Context, []string, time.Time, time.Time) (map[string]int, error) {
	return map[string]int{"u1": 2}, nil
}
func (stubMisc) DailyCounts(context.Context, time.Time, time.Time) (map[string]float64, error) {
	return map[string]float64{"2026-12-30": 1}, nil
}
func (stubMisc) GetSessionForAttest(context.Context, string) (*learncontract.InterviewEvidence, error) {
	return &learncontract.InterviewEvidence{Title: "Mock", Rubric: json.RawMessage(`{}`), Timeline: json.RawMessage(`[]`)}, nil
}
func (stubMisc) ListApprovedParticipantIDs(context.Context, string) ([]string, error) {
	return []string{"u1"}, nil
}

func TestFederationServerAndAdapters(t *testing.T) {
	const secret = "federation-test-internal-secret-0123456789"
	verifier, err := serviceauth.NewVerifierWithIssuerScopes(secret, "linear-core", map[string][]string{
		"linear-jobs":  {"jobs"},
		"linear-erp":   {"erp"},
		"linear-learn": {"learn"},
	})
	if err != nil {
		t.Fatal(err)
	}
	misc := &stubMisc{}
	rev := &stubRevenue{}
	srvImpl := NewServer(Deps{
		Flags:              stubFlags{vals: map[string]bool{"learn": true, "erp": false}},
		LearnAuth:          misc,
		LearnProfiles:      misc,
		BillingCore:        misc,
		FeedbackMetrics:    misc,
		ClientErrorMetrics: misc,
		InterviewEvidence:  misc,
		RevenueLease:       rev,
		CatalogCourses:     misc,
		Notifications:      misc,
		Audit:              misc,
		AIProviders:        stubAIProviders{},
		AISpend:            &stubAISpend{},
		ActiveStorage:      stubStorage{},
	})

	forbidden := func(w http.ResponseWriter, _ *http.Request, _ error) { http.Error(w, "forbidden", http.StatusForbidden) }
	inner := http.NewServeMux()
	srvImpl.Mount(inner, Guards{
		ERPOnly:     serviceauth.RequireIssuers([]string{"linear-erp"}, forbidden),
		JobsOnly:    serviceauth.RequireIssuers([]string{"linear-jobs"}, forbidden),
		LearnOnly:   serviceauth.RequireIssuers([]string{"linear-learn"}, forbidden),
		LearnOrJobs: serviceauth.RequireIssuers([]string{"linear-learn", "linear-jobs"}, forbidden),
		AllServices: serviceauth.RequireIssuers([]string{"linear-learn", "linear-erp", "linear-jobs"}, forbidden),
	})
	guarded := serviceauth.Middleware(verifier, func(w http.ResponseWriter, _ *http.Request, _ error) {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
	})(inner)
	srv := httptest.NewServer(guarded)
	t.Cleanup(srv.Close)

	learnSigner, _ := serviceauth.NewSigner(secret, "linear-learn", time.Minute)
	learnClient, _ := learnhttp.NewClient(learnhttp.Config{BaseURL: srv.URL, Signer: learnSigner})

	gate, _ := flagsync.New(flagsync.Config{BaseURL: srv.URL, Signer: learnSigner, Scope: "learn"})
	if !gate.Enabled(t.Context(), "learn") || gate.Enabled(t.Context(), "erp") {
		t.Fatal("unexpected flagsync result")
	}
	cred, ok, err := learnClient.ResolveBYOKProvider(t.Context(), "u1", "coach", "")
	if err != nil || !ok || cred.Model != "claude-sonnet-4" {
		t.Fatalf("ResolveBYOKProvider = (%+v, %v, %v)", cred, ok, err)
	}
	if _, err := learnClient.ReserveAccountReservation(t.Context(), "u1", time.Now(), 40, 50); err != nil {
		t.Fatal(err)
	}
	if _, err := learnClient.ReserveAccountReservation(t.Context(), "u1", time.Now(), 20, 50); !errors.Is(err, aispend.ErrAccountDailyCeiling) {
		t.Fatalf("expected ErrAccountDailyCeiling, got %v", err)
	}
	if err := learnClient.SendNotification(t.Context(), learncontract.NotificationInput{RecipientProfileID: "u1", Kind: "cred", Title: "Ok"}); err != nil {
		t.Fatal(err)
	}
	if err := learnClient.RecordAudit(t.Context(), learncontract.AuditEntry{ActorProfileID: "u1", Action: "create", ResourceType: "problem"}); err != nil {
		t.Fatal(err)
	}
	if misc.notifCount != 1 || misc.auditCount != 1 {
		t.Fatalf("notif=%d audit=%d", misc.notifCount, misc.auditCount)
	}

	erpSigner, _ := serviceauth.NewSigner(secret, "linear-erp", time.Minute)
	erpClient, _ := erphttp.NewClient(erphttp.Config{BaseURL: srv.URL, Signer: erpSigner})
	batch, err := erpClient.ClaimPlatformRevenuePostings(t.Context(), "erp-1", 10)
	if err != nil || len(batch.Jobs) != 1 {
		t.Fatalf("Claim = (%+v, %v)", batch, err)
	}
	if err := erpClient.AckPlatformRevenuePostings(t.Context(), batch.LeaseToken, []erphttp.RevenuePostingAck{{ID: batch.Jobs[0].ID, Status: "posted"}}); err != nil {
		t.Fatal(err)
	}
	if courses, err := erpClient.ListLearnCatalogCourses(t.Context(), []string{"go-basics"}); err != nil || len(courses) != 1 {
		t.Fatalf("Courses = (%+v, %v)", courses, err)
	}

	jobsSigner, _ := serviceauth.NewSigner(secret, "linear-jobs", time.Minute)
	jobsClient, _ := jobhttp.NewClient(jobhttp.Config{BaseURL: srv.URL, Signer: jobsSigner})
	if up, err := jobsClient.UploadToActiveStorage(t.Context(), "u1", "cv.pdf", "application/pdf", []byte("ok")); err != nil || up.Provider != "google_drive" {
		t.Fatalf("Upload = (%+v, %v)", up, err)
	}
	if _, err := jobsClient.UploadToActiveStorage(t.Context(), "u1", "fail", "application/pdf", []byte("x")); !errors.Is(err, jobcontract.ErrStorageNotConfigured) {
		t.Fatalf("expected ErrStorageNotConfigured, got %v", err)
	}

	remoteVerifier, _ := serviceauth.NewVerifierWithIssuerScopes(secret, "linear-jobs", map[string][]string{"linear-core": {"platform"}})
	remoteMux := http.NewServeMux()
	remoteMux.Handle("POST /api/internal/v1/people/career-presence", serviceauth.Middleware(remoteVerifier, forbidden)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(jobcontract.CareerPresence{Resumes: 2})
	})))
	remoteMux.Handle("POST /api/internal/v1/privacy/export", serviceauth.Middleware(remoteVerifier, forbidden)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{"job_resumes": []string{"r1"}})
	})))
	remoteSrv := httptest.NewServer(remoteMux)
	t.Cleanup(remoteSrv.Close)

	fed, err := OpenFederation(config.CoreConfig{InternalServiceJWTSecret: secret, Federation: config.Federation{JobsInternalURL: remoteSrv.URL}})
	if err != nil {
		t.Fatal(err)
	}
	var src people.JobsSource = PeopleJobsSource{Client: fed.Jobs}
	p, ok, err := src.JobsPresence(t.Context(), "u1")
	if err != nil || !ok || p.Resumes != 2 {
		t.Fatalf("JobsPresence = (%+v, %v, %v)", p, ok, err)
	}
	coord := privacy.NewRemoteCoordinator(RemotePrivacyParticipants(fed, false)...)
	if sec, err := coord.Export(t.Context(), "u1", "u@example.com"); err != nil || len(sec) != 1 {
		t.Fatalf("RemoteCoordinator Export = (%v, %v)", sec, err)
	}
}
