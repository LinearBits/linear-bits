package admin

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// ---------------------------------------------------------------- settings

type referralSettingsView struct {
	Enabled          bool                `json:"enabled"`
	RefereeReward    string              `json:"referee_reward"`
	ReferrerReward   string              `json:"referrer_reward"`
	RewardCap        int                 `json:"reward_cap"`
	RewardWindowDays int                 `json:"reward_window_days"`
	Milestones       []referralMilestone `json:"milestones"`
	ShareMessage     string              `json:"share_message"`
	UpdatedAt        *string             `json:"updated_at"`
	UpdatedByEmail   *string             `json:"updated_by_email"`
}

func referralSettingsViewOf(p referralProgram) referralSettingsView {
	milestones := p.Milestones
	if milestones == nil {
		milestones = []referralMilestone{}
	}
	return referralSettingsView{
		Enabled: p.Enabled, RefereeReward: p.RefereeReward, ReferrerReward: p.ReferrerReward,
		RewardCap: p.RewardCap, RewardWindowDays: p.RewardWindowDays, Milestones: milestones,
		ShareMessage: p.ShareMessage, UpdatedAt: rfc3339OrNil(p.UpdatedAt), UpdatedByEmail: p.UpdatedByEmail,
	}
}

func (h *Handler) handleGetReferralSettings(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	program, err := loadReferralProgramWith(r.Context(), h.db.Pool(), h.h1.Profiles)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not read the referral program")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, referralSettingsViewOf(program))
}

// referralSettingsInputError is a validation failure found under the row lock.
type referralSettingsInputError struct{ msg string }

func (e *referralSettingsInputError) Error() string { return e.msg }

func (h *Handler) handlePutReferralSettings(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	var in referralSettingsInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	// The reason is checked before the database so a missing one is a 400 on
	// any deploy; the rest is validated against the current row, under its lock.
	if reason := strings.TrimSpace(in.Reason); reason == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "a reason is required")
		return
	} else if utf8.RuneCountInString(reason) > referralMaxSettingsReason {
		httputil.WriteErr(w, http.StatusBadRequest, "reason must be at most 500 characters")
		return
	}
	ctx := r.Context()
	err := h.updateReferralSettingsTx(ctx, actor, audit.RequestMetaFromRequest(r), in)
	var inputErr *referralSettingsInputError
	if errors.As(err, &inputErr) {
		httputil.WriteErr(w, http.StatusBadRequest, inputErr.msg)
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	program, err := loadReferralProgramWith(ctx, h.db.Pool(), h.h1.Profiles)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not read the referral program")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, referralSettingsViewOf(program))
}

// referralSettingsAudit is the audited shape: the terms, without who/when
// (the audit row carries those itself).
func referralSettingsAudit(p referralProgram) map[string]any {
	milestones := p.Milestones
	if milestones == nil {
		milestones = []referralMilestone{}
	}
	return map[string]any{
		"enabled": p.Enabled, "referee_reward": p.RefereeReward, "referrer_reward": p.ReferrerReward,
		"reward_cap": p.RewardCap, "reward_window_days": p.RewardWindowDays,
		"milestones": milestones, "share_message": p.ShareMessage,
	}
}

// ---------------------------------------------------------------- codes

// readReferralCodeReason decodes { "reason": "…" }. An empty body is allowed
// when the reason is optional.
func readReferralCodeReason(w http.ResponseWriter, r *http.Request, required bool) (string, bool) {
	var body struct {
		Reason string `json:"reason"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10)).Decode(&body); err != nil &&
		!errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return "", false
	}
	reason := strings.TrimSpace(body.Reason)
	if required && reason == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "a reason is required")
		return "", false
	}
	if utf8.RuneCountInString(reason) > referralMaxSettingsReason {
		httputil.WriteErr(w, http.StatusBadRequest, "reason must be at most 500 characters")
		return "", false
	}
	return reason, true
}

func (h *Handler) handleDisableReferralCode(w http.ResponseWriter, r *http.Request) {
	h.setReferralCodeDisabled(w, r, true)
}

func (h *Handler) handleEnableReferralCode(w http.ResponseWriter, r *http.Request) {
	h.setReferralCodeDisabled(w, r, false)
}

// setReferralCodeDisabled switches one code off (new claims answer like an
// unknown code; claims already made stand) or back on. Disabling an already
// disabled code keeps its original disabled_at and replaces the reason.
func (h *Handler) setReferralCodeDisabled(w http.ResponseWriter, r *http.Request, disable bool) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	code, valid := normalizeReferralCode(r.PathValue("code"))
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "that does not look like a referral code")
		return
	}
	reason, ok := readReferralCodeReason(w, r, disable)
	if !ok {
		return
	}
	disabledAt, disabledReason, err := h.setReferralCodeDisabledTx(
		r.Context(), actor, audit.RequestMetaFromRequest(r), code, reason, disable,
	)
	if errors.Is(err, errReferralCodeNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "no referral code "+code)
		return
	}
	if errors.Is(err, errReferralSettingsAuditFailed) {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	out := map[string]any{"code": code, "disabled_at": rfc3339OrNil(disabledAt)}
	if disable {
		out["disabled_reason"] = disabledReason
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}
