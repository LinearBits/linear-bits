package learning

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type fakeCompanyLoopStore struct {
	Store
	playbooks []CompanyInterviewPlaybookDTO
	progress  map[string]map[string]CompanyLoopProgressDTO
}

func newFakeCompanyLoopStore() *fakeCompanyLoopStore {
	return &fakeCompanyLoopStore{
		playbooks: []CompanyInterviewPlaybookDTO{
			{
				CompanyID:       "google",
				CompanyName:     "Google",
				Headline:        "Scale-first engineering",
				ProcessSummary:  "Blind packet review",
				TypicalTimeline: "4-6 weeks",
				PlanTemplateID:  "company-google",
				Rounds: []CompanyInterviewRoundDTO{
					{
						ID:              "google-junior-1",
						CompanyID:       "google",
						Level:           "junior",
						SortOrder:       1,
						Title:           "Technical Phone Screen",
						RoundKind:       "coding",
						DurationMinutes: 45,
						Summary:         "Core graph/tree coding.",
						HighCut:         true,
						HighCutReason:   "Dry run discipline.",
						WhatItTests:     []string{"Constraints", "Complexity"},
						CandidateTips:   []string{"Dry run aloud"},
						SkillIDs:        []string{"big-o", "python"},
						CourseSlugs:     []string{"algorithms"},
					},
					{
						ID:              "google-senior-1",
						CompanyID:       "google",
						Level:           "senior",
						SortOrder:       1,
						Title:           "Large-Scale System Design (L5+)",
						RoundKind:       "system_design",
						DurationMinutes: 45,
						Summary:         "Open-ended distributed systems design.",
						HighCut:         true,
						HighCutReason:   "Primary L5 vs L4 down-leveling round.",
						WhatItTests:     []string{"Partitioning", "Quorums"},
						CandidateTips:   []string{"Drive bottlenecks proactively"},
						SkillIDs:        []string{"system-design", "distributed-systems"},
						CourseSlugs:     []string{"design"},
					},
				},
			},
		},
		progress: map[string]map[string]CompanyLoopProgressDTO{},
	}
}

func (f *fakeCompanyLoopStore) ListCompanyInterviewPlaybooks(_ context.Context) ([]CompanyInterviewPlaybookDTO, error) {
	return f.playbooks, nil
}

func (f *fakeCompanyLoopStore) ListCompanyLoopProgress(
	_ context.Context, ownerID string,
) (map[string]CompanyLoopProgressDTO, error) {
	out := map[string]CompanyLoopProgressDTO{}
	for k, v := range f.progress[ownerID] {
		out[k] = v
	}
	return out, nil
}

func (f *fakeCompanyLoopStore) CompanyExistsAndRoundLevels(
	_ context.Context, companyID string,
) (bool, map[string]string, error) {
	for _, pb := range f.playbooks {
		if pb.CompanyID == companyID {
			levels := map[string]string{}
			for _, r := range pb.Rounds {
				levels[r.ID] = r.Level
			}
			return true, levels, nil
		}
	}
	return false, nil, nil
}

func (f *fakeCompanyLoopStore) UpsertCompanyLoopProgress(
	_ context.Context, ownerID string, progress CompanyLoopProgressDTO,
) (CompanyLoopProgressDTO, error) {
	if f.progress[ownerID] == nil {
		f.progress[ownerID] = map[string]CompanyLoopProgressDTO{}
	}
	progress.UpdatedAt = time.Now().UTC()
	f.progress[ownerID][progress.CompanyID] = progress
	return progress, nil
}

func TestCompanyLoopsProjectSeniorPaywallForGuestsAndUnlockForPro(t *testing.T) {
	store := newFakeCompanyLoopStore()
	guest := memoryRoomBookAuth{code: http.StatusUnauthorized, message: "sign in required"}
	pro := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}

	// Guest gets junior in full and senior as a locked preview with rubrics withheld.
	guestMux := techPrepMux(store, guest)
	rec := httptest.NewRecorder()
	guestMux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/company-loops", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("guest GET company-loops status=%d body=%s", rec.Code, rec.Body.String())
	}
	var guestResp CompanyLoopsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &guestResp); err != nil {
		t.Fatalf("decode guest response: %v", err)
	}
	if guestResp.HasProLoops {
		t.Fatalf("expected guest HasProLoops=false")
	}
	rounds := guestResp.Playbooks[0].Rounds
	if rounds[0].Locked || len(rounds[0].WhatItTests) == 0 {
		t.Fatalf("expected junior round unlocked with full rubric: %+v", rounds[0])
	}
	if !rounds[1].Locked || rounds[1].MinPlan != "pro" || len(rounds[1].WhatItTests) != 0 || rounds[1].HighCutReason != "" {
		t.Fatalf("expected senior round locked with rubric withheld: %+v", rounds[1])
	}

	// Pro user receives full unlocked senior round.
	proMux := techPrepMux(store, pro)
	rec = httptest.NewRecorder()
	proMux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/company-loops", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("pro GET company-loops status=%d body=%s", rec.Code, rec.Body.String())
	}
	var proResp CompanyLoopsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &proResp); err != nil {
		t.Fatalf("decode pro response: %v", err)
	}
	if !proResp.HasProLoops || proResp.Playbooks[0].Rounds[1].Locked || len(proResp.Playbooks[0].Rounds[1].WhatItTests) == 0 {
		t.Fatalf("expected pro senior round unlocked: %+v", proResp.Playbooks[0].Rounds[1])
	}
}

func TestCompanyLoopProgressEnforcesProForMidSeniorAndPersistsForPro(t *testing.T) {
	store := newFakeCompanyLoopStore()
	free := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
	}}
	pro := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}

	freeMux := techPrepMux(store, free)
	rec := httptest.NewRecorder()
	freeMux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPut,
		"/api/learning/company-loops/google/progress",
		bytes.NewBufferString(`{"targetLevel":"senior","completedRoundIds":["google-senior-1"]}`),
	))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("free senior save status=%d want 403 body=%s", rec.Code, rec.Body.String())
	}

	proMux := techPrepMux(store, pro)
	rec = httptest.NewRecorder()
	proMux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPut,
		"/api/learning/company-loops/google/progress",
		bytes.NewBufferString(`{"targetLevel":"senior","completedRoundIds":["google-senior-1"],"notes":"Practice Raft quorums"}`),
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("pro senior save status=%d body=%s", rec.Code, rec.Body.String())
	}

	// Unknown round id fails cleanly with 400.
	rec = httptest.NewRecorder()
	proMux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPut,
		"/api/learning/company-loops/google/progress",
		bytes.NewBufferString(`{"targetLevel":"senior","completedRoundIds":["not-a-round"]}`),
	))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("unknown round status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}

	// Unknown company fails cleanly with 404.
	rec = httptest.NewRecorder()
	proMux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPut,
		"/api/learning/company-loops/unknown-co/progress",
		bytes.NewBufferString(`{"targetLevel":"junior","completedRoundIds":[]}`),
	))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("unknown company status=%d want 404 body=%s", rec.Code, rec.Body.String())
	}
}

func TestCompanyLoopsWithholdsCloudProgressFromFreeAndSanitizesStarter(t *testing.T) {
	store := newFakeCompanyLoopStore()
	ownerID := "33333333-3333-4333-8333-333333333333"
	store.progress[ownerID] = map[string]CompanyLoopProgressDTO{
		"google": {
			CompanyID:         "google",
			TargetLevel:       "senior",
			CompletedRoundIDs: []string{"google-junior-1", "google-senior-1"},
			Notes:             "Prior Pro notes",
		},
	}

	// Downgraded Free user has no personalization flag: cloud progress is withheld.
	freeMux := techPrepMux(store, memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: ownerID, PlanID: "free",
	}})
	rec := httptest.NewRecorder()
	freeMux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/company-loops", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("free GET status=%d", rec.Code)
	}
	var freeResp CompanyLoopsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &freeResp); err != nil {
		t.Fatalf("decode free response: %v", err)
	}
	if len(freeResp.Progress) != 0 || freeResp.HasProLoops {
		t.Fatalf("expected empty progress and HasProLoops=false for downgraded free viewer, got %+v", freeResp.Progress)
	}

	// Legacy Starter user (personalization without premium_content) keeps junior progress
	// only and has senior level/rounds clamped out of the read payload.
	starterMux := techPrepMux(store, memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: ownerID, PlanID: "starter", SubscriptionStatus: "active",
	}})
	rec = httptest.NewRecorder()
	starterMux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/company-loops", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("starter GET status=%d", rec.Code)
	}
	var starterResp CompanyLoopsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &starterResp); err != nil {
		t.Fatalf("decode starter response: %v", err)
	}
	got, ok := starterResp.Progress["google"]
	if !ok || got.TargetLevel != "junior" || len(got.CompletedRoundIDs) != 1 || got.CompletedRoundIDs[0] != "google-junior-1" {
		t.Fatalf("expected starter progress sanitized to junior only, got %+v", got)
	}
}
