package prep

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/sessionplan"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxGenerateFocusCategories = 30
	maxGenerateSeedLength      = 200
)

// GenerateSessionRequest is a handler-validated generate call.
type GenerateSessionRequest struct {
	BudgetMinutes     int
	FocusCategories   []string
	Seed              string
	Difficulty        string
	IncludeMastered   bool
	IncludeDueReviews bool
	Now               time.Time
	ItemsLocked       func(itemIDs []string) map[string]bool
}

// SessionDraftGenerator produces a draft session for the signed-in learner.
type SessionDraftGenerator interface {
	GenerateDraft(ctx context.Context, ownerID string, req GenerateSessionRequest) (*sessionplan.SessionDraft, error)
}

func (h *Handler) SetSessionGenerator(g SessionDraftGenerator) {
	h.generator = g
}

// generationParamsEcho is returned to the client, which passes it verbatim
// into plan create for provenance (capped there at maxGenerationParamsBytes).
type generationParamsEcho struct {
	BudgetMinutes   int       `json:"budgetMinutes"`
	FocusCategories []string  `json:"focusCategories,omitempty"`
	Difficulty      string    `json:"difficulty,omitempty"`
	Seed            string    `json:"seed"`
	GeneratedAt     time.Time `json:"generatedAt"`
	PolicyVersion   string    `json:"policyVersion"`
}

func (h *Handler) handleGeneratePrepPlan(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if code, msg := h.requirePlansAccess(ctx, p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if h.generator == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "session generation unavailable")
		return
	}
	var body struct {
		BudgetMinutes   int      `json:"budgetMinutes"`
		FocusCategories []string `json:"focusCategories"`
		Seed            string   `json:"seed"`
		Difficulty      string   `json:"difficulty"`
		IncludeMastered bool     `json:"includeMastered"`
	}
	if !decodePrepJSON(w, r, &body, true) {
		return
	}
	if strings.TrimSpace(body.Seed) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "seed required")
		return
	}
	if len(body.Seed) > maxGenerateSeedLength {
		httputil.WriteErr(w, http.StatusBadRequest, "seed too long")
		return
	}
	if len(body.FocusCategories) > maxGenerateFocusCategories {
		httputil.WriteErr(w, http.StatusBadRequest, "too many focus categories")
		return
	}
	for _, category := range body.FocusCategories {
		if strings.TrimSpace(category) == "" || len(category) > maxPrepPlanItemID || strings.ContainsRune(category, 0) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid focus category")
			return
		}
	}
	switch body.Difficulty {
	case "", "Easy", "Medium", "Hard":
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "invalid difficulty")
		return
	}
	if h.itemGate == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "item access unavailable")
		return
	}

	generatedAt := time.Now().UTC()
	draft, err := h.generator.GenerateDraft(ctx, p.ID, GenerateSessionRequest{
		BudgetMinutes:     body.BudgetMinutes,
		FocusCategories:   body.FocusCategories,
		Seed:              body.Seed,
		Difficulty:        body.Difficulty,
		IncludeMastered:   body.IncludeMastered,
		IncludeDueReviews: h.reviewContinuityEnabled(ctx),
		Now:               generatedAt,
		ItemsLocked: func(itemIDs []string) map[string]bool {
			return h.itemGate.ItemsLockedForProfileIDs(ctx, p, itemIDs)
		},
	})
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "generation failed")
		return
	}
	if draft == nil {
		httputil.LogAndWriteErr(w, errors.New("session generator returned nil draft"), http.StatusInternalServerError, "generation failed")
		return
	}
	draftItemIDs := make([]string, len(draft.Items))
	for i := range draft.Items {
		draftItemIDs[i] = draft.Items[i].ItemID
	}
	if rejectLockedPrepItems(w, draftItemIDs, h.itemGate.ItemsLockedForProfileIDs(ctx, p, draftItemIDs)) {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		sessionplan.SessionDraft
		GenerationParams generationParamsEcho `json:"generationParams"`
	}{
		SessionDraft: *draft,
		GenerationParams: generationParamsEcho{
			BudgetMinutes:   draft.BudgetMinutes,
			FocusCategories: body.FocusCategories,
			Difficulty:      body.Difficulty,
			Seed:            body.Seed,
			GeneratedAt:     generatedAt,
			PolicyVersion:   draft.PolicyVersion,
		},
	})
}
