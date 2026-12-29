package learning

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type RecallDojoProblemLoader interface {
	LoadPublishedRecallDojoProblem(context.Context, *identitykit.Profile, string) (problemID, pluginID string, unlock *entitlementkit.UnlockHint, err error)
}

func (h *Handler) registerRecallDojoRoutes(mux httproute.Router) {
	free := httproute.With(mux, httproute.Access(httproute.Delegated), httproute.Free())
	private := func(next http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			setTokenCacheHeaders(w)
			next(w, r)
		}
	}
	free.HandleFunc("GET /api/learning/recall-dojo/{problemId}", h.learnGated(private(h.handleGetRecallDojo)))
	free.HandleFunc("POST /api/learning/recall-dojo/{problemId}/grade", h.learnGated(private(h.handleGradeRecallDojo)))
	free.HandleFunc("POST /api/learning/recall-dojo/{problemId}/unlock", h.learnGated(private(h.handleUnlockRecallDojo)))
}

type recallDojoProgress struct {
	CompletedLevelIDs []string   `json:"completedLevelIds"`
	Completed         bool       `json:"completed"`
	CompletedAt       *time.Time `json:"completedAt,omitempty"`
}

type recallDojoPublicLevel struct {
	ID        string             `json:"id"`
	Kind      string             `json:"kind"`
	Title     string             `json:"title"`
	Objective string             `json:"objective"`
	Prompt    string             `json:"prompt"`
	Options   []RecallDojoOption `json:"options"`
}

type recallDojoAccess struct {
	problemID  string
	profile    *identitykit.Profile
	definition *RecallDojoDefinition
}

func (h *Handler) recallDojoAccess(w http.ResponseWriter, r *http.Request, requireDojo bool) (*recallDojoAccess, bool) {
	var p *identitykit.Profile
	if freeLearningPolicy(r.Context(), h.engine) {
		p = h.optionalViewer(r)
	} else {
		var ok bool
		p, ok = h.ownerProfile(w, r)
		if !ok {
			return nil, false
		}
	}
	id, ok := requiredLearningItemID(w, r.PathValue("problemId"), "problemId")
	if !ok {
		return nil, false
	}
	if h.recallDojoProblems == nil || h.engine == nil || !h.engine.HasRegistry() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "dojo access unavailable")
		return nil, false
	}
	problemID, pluginID, unlock, err := h.recallDojoProblems.LoadPublishedRecallDojoProblem(r.Context(), p, id)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "dojo access unavailable")
		return nil, false
	}
	definition, found := h.recallDojos.lookup(pluginID)
	if problemID == "" || !found {
		httputil.WriteErr(w, http.StatusNotFound, "recall dojo not found")
		return nil, false
	}
	deny := func(reason, message string) {
		p := httputil.NewProblem(r, http.StatusForbidden, "forbidden", message)
		p.Reason = reason
		details := map[string]any{
			"problemId": problemID,
			"pluginId":  pluginID,
			"gameId":    definition.Descriptor.GameID,
		}
		if unlock != nil {
			details["unlock"] = unlock
		}
		p.Details = details
		httputil.WriteProblem(w, r, p)
	}
	if unlock != nil {
		deny("problem_access_required", "Open this problem before starting its Recall Dojo.")
		return nil, false
	}
	if requireDojo && !freeLearningPolicy(r.Context(), h.engine) {
		resolved, err := h.engine.Resolve(r.Context(), tokenResolveOptions(p))
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "dojo access unavailable")
			return nil, false
		}
		if resolved == nil {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "dojo access unavailable")
			return nil, false
		}
		if resolved.MeterLimit(entitlementkit.MeterLearnTokens) != entitlementkit.Unlimited &&
			!resolved.HasContent(entitlementkit.TokenTargetDojo, definition.Descriptor.GameID) {
			deny("dojo_access_required", "This Recall Dojo needs its own token unlock.")
			return nil, false
		}
	}
	return &recallDojoAccess{problemID: problemID, profile: p, definition: definition}, true
}

func recallDojoAssessmentID(definition *RecallDojoDefinition) string {
	return fmt.Sprintf("recall-dojo:%x", sha256.Sum256([]byte(definition.Descriptor.GameID+"\x00"+definition.ContentVersion)))
}

func isRecallDojoAssessment(id string) bool { return strings.HasPrefix(id, "recall-dojo:") }

func recallDojoSavedProgress(definition *RecallDojoDefinition, row *AssessmentResultDTO) (recallDojoProgress, error) {
	progress := recallDojoProgress{CompletedLevelIDs: []string{}}
	if row == nil {
		return progress, nil
	}
	if len(row.CorrectQuestionIds) > len(definition.Levels) {
		return progress, errors.New("invalid dojo progress")
	}
	for index, id := range row.CorrectQuestionIds {
		if id != definition.Levels[index].ID {
			return progress, errors.New("invalid dojo progress")
		}
		progress.CompletedLevelIDs = append(progress.CompletedLevelIDs, id)
	}
	progress.Completed = len(progress.CompletedLevelIDs) == len(definition.Levels)
	if progress.Completed && row.PassedAt == nil || !progress.Completed && row.PassedAt != nil {
		return progress, errors.New("invalid dojo completion")
	}
	progress.CompletedAt = row.PassedAt
	return progress, nil
}

func (h *Handler) handleGetRecallDojo(w http.ResponseWriter, r *http.Request) {
	access, ok := h.recallDojoAccess(w, r, true)
	if !ok {
		return
	}
	if h.repo == nil && h.canSavePersonalization(r.Context(), access.profile) {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "dojo progress unavailable")
		return
	}
	definition := access.definition
	var row *AssessmentResultDTO
	if h.canSavePersonalization(r.Context(), access.profile) {
		var err error
		row, err = h.repo.GetAssessmentForGrade(r.Context(), access.profile.ID, recallDojoAssessmentID(definition))
		if err != nil {
			h.writeErr(w, r, err, http.StatusServiceUnavailable, "dojo progress unavailable")
			return
		}
	}
	progress, err := recallDojoSavedProgress(definition, row)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "dojo progress unavailable")
		return
	}
	levels := make([]recallDojoPublicLevel, 0, len(definition.Levels))
	for _, level := range definition.Levels {
		levels = append(levels, recallDojoPublicLevel{ID: level.ID, Kind: level.Kind, Title: level.Title,
			Objective: level.Objective, Prompt: level.Prompt, Options: level.Options})
	}
	httputil.WriteJSON(w, http.StatusOK, recallDojoResponse{
		ProblemID:      access.problemID,
		PluginID:       definition.Descriptor.PluginID,
		GameID:         definition.Descriptor.GameID,
		Title:          definition.Descriptor.Title,
		Summary:        definition.Descriptor.Summary,
		ContentVersion: definition.ContentVersion,
		Levels:         levels,
		Progress:       progress,
	})
}

type recallDojoGradeRequest struct {
	ContentVersion string `json:"contentVersion"`
	LevelID        string `json:"levelId"`
	OptionID       string `json:"optionId"`
}

// errRecallDojoOrder is shown to the learner verbatim (409 body).
//
//lint:ignore ST1005 user-facing sentence
var errRecallDojoOrder = errors.New("This dojo stage changed. Reload the dojo before continuing.")

func (h *Handler) handleGradeRecallDojo(w http.ResponseWriter, r *http.Request) {
	access, ok := h.recallDojoAccess(w, r, true)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var body recallDojoGradeRequest
	if !decode(w, r, &body) {
		return
	}
	definition := access.definition
	if body.ContentVersion != definition.ContentVersion {
		httputil.WriteErr(w, http.StatusConflict, "This dojo changed. Reload it before submitting an answer.")
		return
	}
	index := slices.IndexFunc(definition.Levels, func(level RecallDojoLevel) bool { return level.ID == body.LevelID })
	if index < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown dojo stage")
		return
	}
	level := definition.Levels[index]
	if !slices.ContainsFunc(level.Options, func(option RecallDojoOption) bool { return option.ID == body.OptionID }) {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown dojo option")
		return
	}
	correct := body.OptionID == level.AnswerID
	if !h.canSavePersonalization(r.Context(), access.profile) {
		completed := make([]string, 0, index+1)
		for _, prior := range definition.Levels[:index] {
			completed = append(completed, prior.ID)
		}
		if correct {
			completed = append(completed, level.ID)
		}
		progress := recallDojoProgress{CompletedLevelIDs: completed,
			Completed: correct && len(completed) == len(definition.Levels)}
		h.recordLearnerActivity(r.Context(), access.profile, ActivityRecall)
		saved := false
		httputil.WriteJSON(w, http.StatusOK, recallDojoGradeResponse{
			ProblemID:       access.problemID,
			PluginID:        definition.Descriptor.PluginID,
			GameID:          definition.Descriptor.GameID,
			ContentVersion:  definition.ContentVersion,
			LevelID:         level.ID,
			OptionID:        body.OptionID,
			Correct:         correct,
			CorrectOptionID: level.AnswerID,
			Explanation:     level.Explanation,
			Progress:        progress,
			Saved:           &saved,
		})
		return
	}
	locker, ok := h.repo.(checkpointGradeLocker)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "dojo grading unavailable")
		return
	}
	key := recallDojoAssessmentID(definition)
	var progress recallDojoProgress
	err := locker.WithCheckpointGradeLock(r.Context(), access.profile.ID, key, func(ctx context.Context) error {
		row, err := h.repo.GetAssessmentForGrade(ctx, access.profile.ID, key)
		if err != nil {
			return err
		}
		progress, err = recallDojoSavedProgress(definition, row)
		if err != nil {
			return err
		}
		passed := len(progress.CompletedLevelIDs)
		if index > passed {
			return errRecallDojoOrder
		}
		if !correct || index < passed {
			return nil
		}
		ids := append(slices.Clone(progress.CompletedLevelIDs), level.ID)
		now := time.Now().UTC()
		var completedAt *time.Time
		if len(ids) == len(definition.Levels) {
			completedAt = &now
		}
		rows, err := h.repo.UpsertAssessments(ctx, access.profile.ID, []AssessmentResultDTO{{
			CheckpointID: key, BestPct: len(ids) * 100 / len(definition.Levels), Attempts: len(ids),
			PassedAt: completedAt, UpdatedAt: now, CorrectQuestionIds: ids,
		}})
		if err != nil {
			return err
		}
		if store, ok := h.repo.(checkpointPassVersionStore); ok && completedAt != nil {
			if err := store.RecordCheckpointPassVersion(ctx, access.profile.ID, key, definition.ContentVersion); err != nil {
				return err
			}
		}
		for _, saved := range rows {
			if saved.CheckpointID == key && slices.Equal(saved.CorrectQuestionIds, ids) {
				progress, err = recallDojoSavedProgress(definition, &saved)
				return err
			}
		}
		return errors.New("dojo save was not acknowledged")
	})
	if errors.Is(err, errRecallDojoOrder) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "dojo progress could not be saved")
		return
	}
	h.recordLearnerActivity(r.Context(), access.profile, ActivityRecall)
	httputil.WriteJSON(w, http.StatusOK, recallDojoGradeResponse{
		ProblemID:       access.problemID,
		PluginID:        definition.Descriptor.PluginID,
		GameID:          definition.Descriptor.GameID,
		ContentVersion:  definition.ContentVersion,
		LevelID:         level.ID,
		OptionID:        body.OptionID,
		Correct:         correct,
		CorrectOptionID: level.AnswerID,
		Explanation:     level.Explanation,
		Progress:        progress,
	})
}

func (h *Handler) handleUnlockRecallDojo(w http.ResponseWriter, r *http.Request) {
	// A wallet-token unlock, so it freezes with `token_unlocks`; the policy is
	// above registerTokenRoutes (tokens_api.go).
	if !h.requireReleaseFeature(w, r, featureflags.TokenUnlocks) {
		return
	}
	access, ok := h.recallDojoAccess(w, r, false)
	if !ok {
		return
	}
	if freeLearningPolicy(r.Context(), h.engine) {
		httputil.WriteJSON(w, http.StatusOK, tokenUnlockResponse{
			OK:              true,
			Cost:            0,
			Unlimited:       true,
			AlreadyUnlocked: true,
			TargetID:        access.definition.Descriptor.GameID,
		})
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	var body struct {
		ExpectedCost *int `json:"expected_cost"`
	}
	if !decode(w, r, &body) {
		return
	}
	if body.ExpectedCost == nil || *body.ExpectedCost < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "expected_cost must be a non-negative integer")
		return
	}
	price, available, err := h.engine.TokenPriceForE(r.Context(), entitlementkit.TokenActionDojoSession)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "dojo token price unavailable")
		return
	}
	if !available || price.TargetKind != entitlementkit.TokenTargetDojo {
		httputil.WriteErr(w, http.StatusNotFound, "dojo token access unavailable")
		return
	}
	result, err := h.engine.SpendForUnlock(r.Context(), tokenResolveOptions(access.profile),
		entitlementkit.TokenActionDojoSession, access.definition.Descriptor.GameID, *body.ExpectedCost)
	if errors.Is(err, entitlementkit.ErrTokenPriceChanged) {
		httputil.WriteJSON(w, http.StatusConflict, tokenPriceChangedResponse{Error: "token price changed", Cost: result.Cost})
		return
	}
	if errors.Is(err, entitlementkit.ErrTokenActionUnknown) {
		httputil.WriteErr(w, http.StatusNotFound, "dojo token access unavailable")
		return
	}
	if errors.Is(err, entitlementkit.ErrTokenUnlockRevoked) {
		httputil.WriteErr(w, http.StatusConflict, "token unlock revoked")
		return
	}
	if errors.Is(err, entitlementkit.ErrInsufficientTokens) {
		httputil.WriteJSON(w, http.StatusPaymentRequired, insufficientTokensResponse{Error: "insufficient tokens", Cost: result.Cost, Balance: result.Balance})
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "dojo unlock unavailable")
		return
	}
	h.notifyIfWalletJustEmptied(r.Context(), access.profile, result)
	h.notifyIfWalletLow(r.Context(), access.profile, result)
	balance := result.Balance
	response := tokenUnlockResponse{
		OK:              true,
		ActionKey:       entitlementkit.TokenActionDojoSession,
		TargetID:        access.definition.Descriptor.GameID,
		Cost:            result.Cost,
		Balance:         &balance,
		Unlimited:       result.Unlimited,
		AlreadyUnlocked: result.AlreadyUnlocked,
	}
	if !result.ExpiresAt.IsZero() {
		expiresAt := result.ExpiresAt
		response.ExpiresAt = &expiresAt
	}
	httputil.WriteJSON(w, http.StatusOK, response)
}
