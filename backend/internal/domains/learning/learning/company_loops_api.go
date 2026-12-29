package learning

import (
	"context"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	companyLoopLevelJunior = "junior"
	companyLoopLevelMid    = "mid"
	companyLoopLevelSenior = "senior"

	maxCompanyLoopCompletedRounds = 64
	maxCompanyLoopNotesRunes      = 4000
)

// CompanyInterviewRoundDTO is a single level-calibrated interview round.
// For Free/Starter/guest viewers without `company_loops`, mid and senior rounds
// carry Locked=true and withhold the deep rubric, candidate tips, high-cut
// rationale, and prep links.
type CompanyInterviewRoundDTO struct {
	ID              string   `json:"id"`
	CompanyID       string   `json:"companyId"`
	Level           string   `json:"level"`
	SortOrder       int      `json:"sortOrder"`
	Title           string   `json:"title"`
	RoundKind       string   `json:"roundKind"`
	DurationMinutes int      `json:"durationMinutes"`
	Summary         string   `json:"summary"`
	HighCut         bool     `json:"highCut"`
	HighCutReason   string   `json:"highCutReason,omitempty"`
	WhatItTests     []string `json:"whatItTests"`
	CandidateTips   []string `json:"candidateTips"`
	SkillIDs        []string `json:"skillIds"`
	CourseSlugs     []string `json:"courseSlugs"`
	Locked          bool     `json:"locked,omitempty"`
	MinPlan         string   `json:"minPlan,omitempty"`
}

// CompanyInterviewPlaybookDTO is one target company's full hiring loop playbook.
type CompanyInterviewPlaybookDTO struct {
	CompanyID       string                     `json:"companyId"`
	CompanyName     string                     `json:"companyName"`
	Headline        string                     `json:"headline"`
	ProcessSummary  string                     `json:"processSummary"`
	TypicalTimeline string                     `json:"typicalTimeline"`
	PlanTemplateID  string                     `json:"planTemplateId"`
	Rounds          []CompanyInterviewRoundDTO `json:"rounds"`
}

// CompanyLoopProgressDTO tracks a learner's target level and completed rounds.
type CompanyLoopProgressDTO struct {
	CompanyID         string    `json:"companyId"`
	TargetLevel       string    `json:"targetLevel"`
	CompletedRoundIDs []string  `json:"completedRoundIds"`
	Notes             string    `json:"notes"`
	UpdatedAt         time.Time `json:"updatedAt"`
}

// CompanyLoopsResponse is the typed payload for GET /api/learning/company-loops.
type CompanyLoopsResponse struct {
	Playbooks   []CompanyInterviewPlaybookDTO     `json:"playbooks"`
	Progress    map[string]CompanyLoopProgressDTO `json:"progress"`
	HasProLoops bool                              `json:"hasProLoops"`
}

// CompanyLoopProgressResponse wraps an updated progress record.
type CompanyLoopProgressResponse struct {
	Progress CompanyLoopProgressDTO `json:"progress"`
}

// CompanyLoopStore is the persistence surface for seeded playbooks and progress.
type CompanyLoopStore interface {
	ListCompanyInterviewPlaybooks(ctx context.Context) ([]CompanyInterviewPlaybookDTO, error)
	ListCompanyLoopProgress(ctx context.Context, ownerID string) (map[string]CompanyLoopProgressDTO, error)
	CompanyExistsAndRoundLevels(ctx context.Context, companyID string) (bool, map[string]string, error)
	UpsertCompanyLoopProgress(ctx context.Context, ownerID string, progress CompanyLoopProgressDTO) (CompanyLoopProgressDTO, error)
}

func (h *Handler) registerCompanyLoopRoutes(mux httproute.Router) {
	free := httproute.With(mux, httproute.Free(), httproute.Access(httproute.Delegated))
	saved := httproute.With(mux, httproute.Entitlement(entitlementkit.FlagPersonalization), httproute.Access(httproute.User))
	free.HandleFunc("GET /api/learning/company-loops", h.learnGated(h.handleGetCompanyLoops))
	saved.HandleFunc("PUT /api/learning/company-loops/{companyId}/progress", h.learnGated(h.handlePutCompanyLoopProgress))
}

func (h *Handler) companyLoopStore(w http.ResponseWriter) (CompanyLoopStore, bool) {
	return storeOrUnavailable[CompanyLoopStore](h, w, "company loop store unavailable")
}

func validCompanyLoopLevel(level string) bool {
	switch level {
	case companyLoopLevelJunior, companyLoopLevelMid, companyLoopLevelSenior:
		return true
	default:
		return false
	}
}

func isProCompanyLoopLevel(level string) bool {
	return level == companyLoopLevelMid || level == companyLoopLevelSenior
}

func projectCompanyPlaybooksForViewer(
	playbooks []CompanyInterviewPlaybookDTO, hasPro bool,
) []CompanyInterviewPlaybookDTO {
	out := make([]CompanyInterviewPlaybookDTO, len(playbooks))
	for i, pb := range playbooks {
		projected := pb
		rounds := make([]CompanyInterviewRoundDTO, len(pb.Rounds))
		for j, round := range pb.Rounds {
			if !hasPro && isProCompanyLoopLevel(round.Level) {
				rounds[j] = CompanyInterviewRoundDTO{
					ID:              round.ID,
					CompanyID:       round.CompanyID,
					Level:           round.Level,
					SortOrder:       round.SortOrder,
					Title:           round.Title,
					RoundKind:       round.RoundKind,
					DurationMinutes: round.DurationMinutes,
					Summary:         round.Summary,
					HighCut:         round.HighCut,
					WhatItTests:     []string{},
					CandidateTips:   []string{},
					SkillIDs:        []string{},
					CourseSlugs:     []string{},
					Locked:          true,
					MinPlan:         "pro",
				}
			} else {
				rCopy := round
				rCopy.Locked = false
				rCopy.MinPlan = ""
				rounds[j] = rCopy
			}
		}
		projected.Rounds = rounds
		out[i] = projected
	}
	return out
}

func projectCompanyProgressForViewer(
	playbooks []CompanyInterviewPlaybookDTO,
	saved map[string]CompanyLoopProgressDTO,
	hasPro bool,
) map[string]CompanyLoopProgressDTO {
	if len(saved) == 0 {
		return map[string]CompanyLoopProgressDTO{}
	}
	if hasPro {
		return saved
	}
	juniorRoundsByCompany := make(map[string]map[string]struct{}, len(playbooks))
	for _, pb := range playbooks {
		allowed := make(map[string]struct{})
		for _, r := range pb.Rounds {
			if !isProCompanyLoopLevel(r.Level) {
				allowed[r.ID] = struct{}{}
			}
		}
		juniorRoundsByCompany[pb.CompanyID] = allowed
	}
	out := make(map[string]CompanyLoopProgressDTO, len(saved))
	for companyID, row := range saved {
		allowed := juniorRoundsByCompany[companyID]
		filtered := make([]string, 0, len(row.CompletedRoundIDs))
		for _, roundID := range row.CompletedRoundIDs {
			if _, ok := allowed[roundID]; ok {
				filtered = append(filtered, roundID)
			}
		}
		sanitized := row
		if isProCompanyLoopLevel(sanitized.TargetLevel) {
			sanitized.TargetLevel = companyLoopLevelJunior
		}
		sanitized.CompletedRoundIDs = filtered
		out[companyID] = sanitized
	}
	return out
}

func (h *Handler) handleGetCompanyLoops(w http.ResponseWriter, r *http.Request) {
	store, ok := h.companyLoopStore(w)
	if !ok {
		return
	}
	playbooks, err := store.ListCompanyInterviewPlaybooks(r.Context())
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "company loops query failed")
		return
	}
	viewer := h.optionalViewer(r)
	hasPro, code, msg := h.viewerHasCompanyLoops(r.Context(), viewer)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	canReadSaved, code, msg := h.viewerHasPersonalization(r.Context(), viewer)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}

	progress := map[string]CompanyLoopProgressDTO{}
	if viewer != nil && canReadSaved {
		savedProgress, err := store.ListCompanyLoopProgress(r.Context(), viewer.ID)
		if err != nil {
			h.writeErr(w, r, err, http.StatusServiceUnavailable, "company loop progress unavailable")
			return
		}
		if savedProgress != nil {
			progress = projectCompanyProgressForViewer(playbooks, savedProgress, hasPro)
		}
	}

	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "Cookie")
	httputil.WriteJSON(w, http.StatusOK, CompanyLoopsResponse{
		Playbooks:   projectCompanyPlaybooksForViewer(playbooks, hasPro),
		Progress:    progress,
		HasProLoops: hasPro,
	})
}

// keepHiddenLoopProgress adds the mid and senior level and rounds stored for a
// company to a save from a viewer who can only see the junior ones.
func keepHiddenLoopProgress(stored CompanyLoopProgressDTO, roundLevels map[string]string, level string, rounds []string) (string, []string) {
	kept := slices.Clone(rounds)
	for _, id := range stored.CompletedRoundIDs {
		if isProCompanyLoopLevel(roundLevels[id]) && !slices.Contains(kept, id) {
			kept = append(kept, id)
		}
	}
	if isProCompanyLoopLevel(stored.TargetLevel) {
		level = stored.TargetLevel
	}
	return level, kept
}

func (h *Handler) handlePutCompanyLoopProgress(w http.ResponseWriter, r *http.Request) {
	viewer, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.companyLoopStore(w)
	if !ok {
		return
	}
	companyID, valid := validTechPrepID(r.PathValue("companyId"), 64)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid company id")
		return
	}
	var body struct {
		TargetLevel       string   `json:"targetLevel"`
		CompletedRoundIDs []string `json:"completedRoundIds"`
		Notes             string   `json:"notes"`
	}
	if !decode(w, r, &body) {
		return
	}
	if body.TargetLevel == "" {
		body.TargetLevel = companyLoopLevelJunior
	}
	if !validCompanyLoopLevel(body.TargetLevel) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid target level")
		return
	}
	if len(body.CompletedRoundIDs) > maxCompanyLoopCompletedRounds {
		httputil.WriteErr(w, http.StatusBadRequest, "too many completed rounds")
		return
	}
	if strings.ContainsRune(body.Notes, 0) || utf8.RuneCountInString(body.Notes) > maxCompanyLoopNotesRunes {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid notes")
		return
	}
	exists, roundLevels, err := store.CompanyExistsAndRoundLevels(r.Context(), companyID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "company lookup failed")
		return
	}
	if !exists {
		httputil.WriteErr(w, http.StatusNotFound, "company playbook not found")
		return
	}
	hasPro, code, msg := h.viewerHasCompanyLoops(r.Context(), viewer)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if isProCompanyLoopLevel(body.TargetLevel) && !hasPro {
		httputil.WriteErr(w, http.StatusForbidden, "pro required for mid and senior company loop playbooks")
		return
	}
	cleanRounds := make([]string, 0, len(body.CompletedRoundIDs))
	seen := make(map[string]struct{}, len(body.CompletedRoundIDs))
	for _, rawID := range body.CompletedRoundIDs {
		roundID, okID := validTechPrepID(rawID, 120)
		if !okID {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid round id")
			return
		}
		level, known := roundLevels[roundID]
		if !known {
			httputil.WriteErr(w, http.StatusBadRequest, "unknown round id for company")
			return
		}
		if isProCompanyLoopLevel(level) && !hasPro {
			httputil.WriteErr(w, http.StatusForbidden, "pro required for mid and senior company rounds")
			return
		}
		if _, dup := seen[roundID]; dup {
			continue
		}
		seen[roundID] = struct{}{}
		cleanRounds = append(cleanRounds, roundID)
	}
	visibleLevel, visibleRounds := body.TargetLevel, cleanRounds
	if !hasPro {
		// This viewer was never shown their saved mid and senior work, so a save
		// that leaves it out must not erase it.
		stored, err := store.ListCompanyLoopProgress(r.Context(), viewer.ID)
		if err != nil {
			h.writeErr(w, r, err, http.StatusServiceUnavailable, "company loop progress unavailable")
			return
		}
		body.TargetLevel, cleanRounds = keepHiddenLoopProgress(stored[companyID], roundLevels, body.TargetLevel, cleanRounds)
	}
	saved, err := store.UpsertCompanyLoopProgress(r.Context(), viewer.ID, CompanyLoopProgressDTO{
		CompanyID:         companyID,
		TargetLevel:       body.TargetLevel,
		CompletedRoundIDs: cleanRounds,
		Notes:             body.Notes,
	})
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "company loop progress save failed")
		return
	}
	saved.TargetLevel, saved.CompletedRoundIDs = visibleLevel, visibleRounds
	httputil.WriteJSON(w, http.StatusOK, CompanyLoopProgressResponse{Progress: saved})
}
