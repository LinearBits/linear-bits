package app

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/erpcontract"
	erphttp "github.com/LinearBits/linear-bits/shared/erpcontract/httpport"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	jobhttp "github.com/LinearBits/linear-bits/shared/jobcontract/httpport"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

type stubInternalProfiles struct{}

func (stubInternalProfiles) ProfileSummaryByID(_ context.Context, id string) (*jobcontract.ProfileSummary, error) {
	if id == "missing" {
		return nil, nil
	}
	return &jobcontract.ProfileSummary{ID: id, DisplayName: "Ada Lovelace"}, nil
}
func (stubInternalProfiles) ProfileSummariesByIDs(_ context.Context, ids []string) (map[string]jobcontract.ProfileSummary, error) {
	out := make(map[string]jobcontract.ProfileSummary, len(ids))
	for _, id := range ids {
		out[id] = jobcontract.ProfileSummary{ID: id, DisplayName: "Ada"}
	}
	return out, nil
}
func (stubInternalProfiles) ProfileSummaryByVerifiedEmail(context.Context, string) (*jobcontract.ProfileSummary, error) {
	return &jobcontract.ProfileSummary{ID: "u-1", Email: "ada@example.com"}, nil
}
func (stubInternalProfiles) ListProfileSummariesWithEmail(context.Context, string, int) ([]jobcontract.ProfileSummary, error) {
	return []jobcontract.ProfileSummary{{ID: "u-1", Email: "ada@example.com"}}, nil
}
func (stubInternalProfiles) ListProfileIDsMatchingNameOrEmail(context.Context, string, int) ([]string, error) {
	return []string{"u-1"}, nil
}
func (stubInternalProfiles) ListProfileIDsMatchingEmail(context.Context, string, int) ([]string, error) {
	return []string{"u-1"}, nil
}

func TestInternalAPIAuthAndRoundTrip(t *testing.T) {
	const secret = "super-secret-internal-jwt-key-123456"
	verifier, err := serviceauth.NewVerifier(secret, "linear-core", []string{"linear-jobs", "linear-erp"})
	if err != nil {
		t.Fatal(err)
	}
	var gotEvent string
	mux := http.NewServeMux()
	newInternalAPIHandler(InternalCoreDeps{
		Verifier: verifier,
		Profiles: stubInternalProfiles{},
		ResolveSession: func(_ context.Context, cookie string) (*erpcontract.PadIdentity, int, string, error) {
			if cookie == "" {
				return nil, http.StatusUnauthorized, "unauthorized", nil
			}
			if cookie == "suspended=1" {
				return nil, http.StatusForbidden, "account suspended", nil
			}
			return &erpcontract.PadIdentity{ProfileID: "u-1", Email: "ada@example.com", IsImpersonating: cookie == "imp=1"}, 0, "", nil
		},
		PublishERPEvent: func(_ context.Context, eventType, _, _ string, _ map[string]any) error {
			gotEvent = eventType
			return nil
		},
	}).Mount(mux)

	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)

	// Missing token fails closed with 401.
	resp, err := http.Get(srv.URL + "/api/internal/v1/profiles/u-1/summary")
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("unauthenticated status = %d, want 401", resp.StatusCode)
	}

	// Jobs HTTP port round-trip.
	jobsSigner, err := serviceauth.NewSigner(secret, "linear-jobs", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	jobsClient, err := jobhttp.NewClient(jobhttp.Config{BaseURL: srv.URL, Signer: jobsSigner})
	if err != nil {
		t.Fatal(err)
	}
	sum, err := jobsClient.ProfileSummaryByID(t.Context(), "u-1")
	if err != nil || sum == nil || sum.DisplayName != "Ada Lovelace" {
		t.Fatalf("ProfileSummaryByID = (%+v, %v)", sum, err)
	}
	missing, err := jobsClient.ProfileSummaryByID(t.Context(), "missing")
	if err != nil || missing != nil {
		t.Fatalf("missing ProfileSummaryByID = (%+v, %v), want (nil, nil)", missing, err)
	}

	// ERP HTTP port round-trip.
	erpSigner, err := serviceauth.NewSigner(secret, "linear-erp", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	erpClient, err := erphttp.NewClient(erphttp.Config{BaseURL: srv.URL, Signer: erpSigner})
	if err != nil {
		t.Fatal(err)
	}
	ident, err := erpClient.ResolveSession(t.Context(), "sid=abc")
	if err != nil || ident == nil || ident.ProfileID != "u-1" {
		t.Fatalf("ResolveSession = (%+v, %v)", ident, err)
	}
	if err := erpClient.PublishDomainEvent(t.Context(), "sale.posted", "t-1", "s-1", nil); err != nil {
		t.Fatalf("PublishDomainEvent: %v", err)
	}
	if gotEvent != "sale.posted" {
		t.Fatalf("gotEvent = %q, want sale.posted", gotEvent)
	}

	// Cross-scope authorization: ERP token cannot access Jobs profile routes; Jobs token cannot post ERP events.
	erpTok, _ := erpSigner.Sign(serviceauth.IdentityClaims{Audience: "linear-core", Scope: "erp"})
	erpReq, err := http.NewRequestWithContext(t.Context(), http.MethodGet, srv.URL+"/api/internal/v1/profiles/u-1/summary", nil)
	if err != nil {
		t.Fatal(err)
	}
	erpReq.Header.Set(serviceauth.AuthorizationHeader, serviceauth.BearerPrefix+erpTok)
	erpResp, doErr := http.DefaultClient.Do(erpReq)
	if doErr != nil {
		t.Fatal(doErr)
	}
	_ = erpResp.Body.Close()
	if erpResp.StatusCode != http.StatusForbidden {
		t.Fatalf("erp calling jobs route status = %d, want 403", erpResp.StatusCode)
	}

	// Impersonation and 403 suspended propagation over Jobs ResolveSession.
	impIdent, status, _, err := jobsClient.ResolveSession(t.Context(), "imp=1")
	if err != nil || status != 0 || impIdent == nil || !impIdent.IsImpersonating {
		t.Fatalf("imp ResolveSession = (%+v, %d, %v), want IsImpersonating=true", impIdent, status, err)
	}
	_, suspStatus, _, _ := jobsClient.ResolveSession(t.Context(), "suspended=1")
	if suspStatus != http.StatusForbidden {
		t.Fatalf("suspended ResolveSession status = %d, want 403", suspStatus)
	}
}

type stubProfiles struct {
	jobcontract.ProfileLookupPort
}

type stubConflictUserFiles struct {
	jobcontract.UserFileStorePort
}

func (stubConflictUserFiles) UpsertResumeOriginalFile(context.Context, jobcontract.UserFile) (string, error) {
	return "", jobcontract.ErrUserFileKeyOwnedElsewhere
}

type stubAIPlatform struct {
	recorded []jobcontract.AIUsageEvent
}

func (stubAIPlatform) IsAIPlatformEligible(_ context.Context, profileID string) (bool, error) {
	return profileID == "u-1", nil
}
func (stubAIPlatform) GetPlatformAISettings(context.Context) (jobcontract.PlatformAISettings, error) {
	return jobcontract.PlatformAISettings{PlatformFallbackEnabled: true, DisabledProviders: []string{"legacy"}}, nil
}
func (s *stubAIPlatform) RecordAIUsageEvent(_ context.Context, event jobcontract.AIUsageEvent) error {
	s.recorded = append(s.recorded, event)
	return nil
}

type stubUnavailableEntitlements struct {
	jobcontract.EntitlementEngine
}

func (stubUnavailableEntitlements) Require(context.Context, jobcontract.ResolveOptions, string) (int, string) {
	return http.StatusOK, ""
}
func (stubUnavailableEntitlements) AllowanceFor(context.Context, jobcontract.ResolveOptions, string, time.Time) (jobcontract.Allowance, bool, error) {
	return jobcontract.Allowance{}, false, jobcontract.ErrAllowanceUnavailable
}
func (stubUnavailableEntitlements) SpendAllowance(context.Context, jobcontract.ResolveOptions, string, int, string, string, time.Time) (jobcontract.Allowance, bool, bool, error) {
	return jobcontract.Allowance{}, false, false, jobcontract.ErrAllowanceUnavailable
}

type stubReplayEntitlements struct {
	jobcontract.EntitlementEngine
	chargedAt time.Time
}

func (s stubReplayEntitlements) SpendAllowance(context.Context, jobcontract.ResolveOptions, string, int, string, string, time.Time) (jobcontract.Allowance, bool, bool, error) {
	return jobcontract.Allowance{Key: "tracked_jobs", Limit: 5, Remaining: 4, Replayed: true, ChargedAt: s.chargedAt}, true, true, nil
}
func (stubReplayEntitlements) GrantedByAnyPlan(_ context.Context, flag string) bool {
	return flag == "jobs_ai"
}
func (stubReplayEntitlements) MeterLimit(_ context.Context, _ jobcontract.ResolveOptions, key string) int {
	if key == "tracked_jobs" {
		return 25
	}
	return 0
}
func (stubReplayEntitlements) MonthlyApplyCredits(_ context.Context, _ jobcontract.ResolveOptions) int {
	return 100
}
func (stubReplayEntitlements) LimitReachedBody(a jobcontract.Allowance, feature string) map[string]any {
	return map[string]any{"reason": "usage_limit_reached", "key": a.Key, "limit": a.Limit, "min_plan": "starter", "feature": feature}
}
func (stubUnavailableEntitlements) Refund(context.Context, string, string, int, string, string) (int, error) {
	return 0, nil
}

func TestInternalAPIErrorStatusesAndCrossScope(t *testing.T) {
	const secret = "super-secret-internal-jwt-key-123456"
	verifier, err := serviceauth.NewVerifier(secret, "linear-core", []string{"linear-jobs", "linear-erp"})
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	newInternalAPIHandler(InternalCoreDeps{
		Verifier:     verifier,
		Profiles:     stubProfiles{},
		UserFiles:    stubConflictUserFiles{},
		Entitlements: stubUnavailableEntitlements{},
		ResolveSession: func(context.Context, string) (*erpcontract.PadIdentity, int, string, error) {
			return nil, http.StatusUnauthorized, "unauthorized", nil
		},
		PublishERPEvent: func(context.Context, string, string, string, map[string]any) error {
			return nil
		},
	}).Mount(mux)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)

	jobsSigner, err := serviceauth.NewSigner(secret, "linear-jobs", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	jobsClient, err := jobhttp.NewClient(jobhttp.Config{BaseURL: srv.URL, Signer: jobsSigner})
	if err != nil {
		t.Fatal(err)
	}

	// 409 maps to jobcontract.ErrUserFileKeyOwnedElsewhere.
	_, err = jobsClient.UpsertResumeOriginalFile(t.Context(), jobcontract.UserFile{OwnerProfileID: "u-1", StorageKey: "k-1"})
	if !errors.Is(err, jobcontract.ErrUserFileKeyOwnedElsewhere) {
		t.Fatalf("UpsertResumeOriginalFile err = %v, want ErrUserFileKeyOwnedElsewhere", err)
	}

	// 503 maps to jobcontract.ErrAllowanceUnavailable.
	_, _, err = jobsClient.AllowanceFor(t.Context(), jobcontract.ResolveOptions{ProfileID: "u-1"}, "ai_apply", time.Now().UTC())
	if !errors.Is(err, jobcontract.ErrAllowanceUnavailable) {
		t.Fatalf("AllowanceFor err = %v, want ErrAllowanceUnavailable", err)
	}

	jobsTok, err := jobsSigner.Sign(serviceauth.IdentityClaims{Audience: "linear-core", Scope: "jobs"})
	if err != nil {
		t.Fatal(err)
	}
	doJobs := func(path string, body []byte) int {
		req, reqErr := http.NewRequestWithContext(t.Context(), http.MethodPost, srv.URL+path, bytes.NewReader(body))
		if reqErr != nil {
			t.Fatal(reqErr)
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set(serviceauth.AuthorizationHeader, serviceauth.BearerPrefix+jobsTok)
		resp, doErr := http.DefaultClient.Do(req)
		if doErr != nil {
			t.Fatal(doErr)
		}
		defer resp.Body.Close()
		return resp.StatusCode
	}

	// 400 malformed now.
	if got := doJobs("/api/internal/v1/entitlements/allowance", []byte(`{"now":"not-a-timestamp"}`)); got != http.StatusBadRequest {
		t.Fatalf("malformed now status = %d, want 400", got)
	}
	// 413 oversized payload (>16KiB valid JSON prefix on /entitlements/allowance).
	oversized := append([]byte(`{"reason":"`), bytes.Repeat([]byte("a"), 20<<10)...)
	oversized = append(oversized, '"', '}')
	if got := doJobs("/api/internal/v1/entitlements/allowance", oversized); got != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversized body status = %d, want 413", got)
	}
	// 403 cross-scope: Jobs cannot publish ERP domain events.
	if got := doJobs("/api/internal/v1/events/erp", []byte(`{"event_type":"sale.posted"}`)); got != http.StatusForbidden {
		t.Fatalf("jobs calling /events/erp status = %d, want 403", got)
	}

	// SpendAllowance preserves Allowance.Replayed and Allowance.ChargedAt independently of Known.
	chargedAt := time.Date(2026, 12, 27, 12, 0, 0, 0, time.UTC)
	aiStub := &stubAIPlatform{}
	replayMux := http.NewServeMux()
	newInternalAPIHandler(InternalCoreDeps{
		Verifier:     verifier,
		Entitlements: stubReplayEntitlements{chargedAt: chargedAt},
		AIPlatform:   aiStub,
	}).Mount(replayMux)
	replaySrv := httptest.NewServer(replayMux)
	t.Cleanup(replaySrv.Close)
	replayClient, err := jobhttp.NewClient(jobhttp.Config{BaseURL: replaySrv.URL, Signer: jobsSigner})
	if err != nil {
		t.Fatal(err)
	}
	al, allowed, known, err := replayClient.SpendAllowance(t.Context(), jobcontract.ResolveOptions{ProfileID: "u-1"}, "tracked_jobs", 1, "add", "ref-1", chargedAt)
	if err != nil || !allowed || !known || !al.Replayed || !al.ChargedAt.Equal(chargedAt) {
		t.Fatalf("SpendAllowance replay = (al=%+v, allowed=%v, known=%v, err=%v)", al, allowed, known, err)
	}
	granted, err := replayClient.GrantedByAnyPlan(t.Context(), "jobs_ai")
	if err != nil || !granted {
		t.Fatalf("GrantedByAnyPlan(jobs_ai) = (%v, %v), want (true, nil)", granted, err)
	}
	notGranted, err := replayClient.GrantedByAnyPlan(t.Context(), "unreleased")
	if err != nil || notGranted {
		t.Fatalf("GrantedByAnyPlan(unreleased) = (%v, %v), want (false, nil)", notGranted, err)
	}
	if got := doJobs("/api/internal/v1/entitlements/spend", []byte(`{"amount":0}`)); got != http.StatusBadRequest {
		t.Fatalf("spend amount=0 status = %d, want 400", got)
	}
	if got := doJobs("/api/internal/v1/entitlements/refund", []byte(`{"amount":-2}`)); got != http.StatusBadRequest {
		t.Fatalf("refund amount=-2 status = %d, want 400", got)
	}
	if got := doJobs("/api/internal/v1/auth/resolve-session", []byte(`{"cookie":"a=b\r\nX-Injected: 1"}`)); got != http.StatusBadRequest {
		t.Fatalf("CRLF cookie status = %d, want 400", got)
	}
	limit, err := replayClient.MeterLimit(t.Context(), jobcontract.ResolveOptions{ProfileID: "u-1"}, "tracked_jobs")
	if err != nil || limit != 25 {
		t.Fatalf("MeterLimit = (%d, %v), want (25, nil)", limit, err)
	}
	credits, err := replayClient.MonthlyApplyCredits(t.Context(), jobcontract.ResolveOptions{ProfileID: "u-1"})
	if err != nil || credits != 100 {
		t.Fatalf("MonthlyApplyCredits = (%d, %v), want (100, nil)", credits, err)
	}
	body, err := replayClient.LimitReachedBody(t.Context(), jobcontract.Allowance{Key: "tracked_jobs", Limit: 5}, "tracked_jobs")
	if err != nil || body["min_plan"] != "starter" {
		t.Fatalf("LimitReachedBody = (%+v, %v), want min_plan=starter", body, err)
	}
	eligible, err := replayClient.IsAIPlatformEligible(t.Context(), "u-1")
	if err != nil || !eligible {
		t.Fatalf("IsAIPlatformEligible(u-1) = (%v, %v), want (true, nil)", eligible, err)
	}
	ineligible, err := replayClient.IsAIPlatformEligible(t.Context(), "u-2")
	if err != nil || ineligible {
		t.Fatalf("IsAIPlatformEligible(u-2) = (%v, %v), want (false, nil)", ineligible, err)
	}
	aiSettings, err := replayClient.GetPlatformAISettings(t.Context())
	if err != nil || !aiSettings.PlatformFallbackEnabled || len(aiSettings.DisabledProviders) != 1 || aiSettings.DisabledProviders[0] != "legacy" {
		t.Fatalf("GetPlatformAISettings = (%+v, %v)", aiSettings, err)
	}
	if err := replayClient.RecordAIUsageEvent(t.Context(), jobcontract.AIUsageEvent{
		ProfileID: "u-1", Feature: "tailor", Provider: "openai", Model: "gpt-4o-mini", Status: "ok", PromptTokens: 10, CompletionTokens: 5,
	}); err != nil {
		t.Fatalf("RecordAIUsageEvent: %v", err)
	}
	if len(aiStub.recorded) != 1 || aiStub.recorded[0].Feature != "tailor" {
		t.Fatalf("recorded AI usage events = %+v", aiStub.recorded)
	}
	if got := doJobs("/api/internal/v1/profiles/summaries", append([]byte(`{"ids":[`), append(bytes.Repeat([]byte(`"u",`), 201), []byte(`"end"]}`)...)...)); got != http.StatusBadRequest {
		t.Fatalf("too many profile summary IDs status = %d, want 400", got)
	}
}
