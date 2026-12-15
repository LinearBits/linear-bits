package admin

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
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
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	program, err := loadReferralProgram(r.Context(), h.db.Pool())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read the referral program")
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
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	err = func() error {
		if _, err := tx.Exec(ctx,
			`insert into public.referral_program (id) values (true) on conflict (id) do nothing`); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `select 1 from public.referral_program where id for update`); err != nil {
			return err
		}
		current, err := loadReferralProgram(ctx, tx)
		if err != nil {
			return err
		}
		next, reason, err := in.apply(current)
		if err != nil {
			return &referralSettingsInputError{msg: err.Error()}
		}
		milestones, err := json.Marshal(next.Milestones)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
update public.referral_program
set enabled = $1, referee_reward = $2, referrer_reward = $3, reward_cap = $4,
    reward_window_days = $5, milestones = $6::jsonb, share_message = $7,
    updated_at = now(), updated_by_profile_id = $8::uuid
where id`, next.Enabled, next.RefereeReward, next.ReferrerReward, next.RewardCap,
			next.RewardWindowDays, string(milestones), next.ShareMessage, actor.ID); err != nil {
			return err
		}
		before, _ := json.Marshal(referralSettingsAudit(current))
		after, _ := json.Marshal(referralSettingsAudit(next))
		return insertAudit(ctx, tx, actor, r, auditEntry{
			Action: "growth.referral_settings_update", Resource: "referral_program", RecordID: "referral_program",
			Summary: "Updated the referral program: " + reason,
			Before:  before, After: after,
		})
	}()
	var inputErr *referralSettingsInputError
	if errors.As(err, &inputErr) {
		httputil.WriteErr(w, http.StatusBadRequest, inputErr.msg)
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	program, err := loadReferralProgram(ctx, h.db.Pool())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read the referral program")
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
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	var ownerID string
	var wasDisabled *time.Time
	if err := tx.QueryRow(ctx, `
select profile_id::text, disabled_at from public.referral_codes where code = $1 for update`, code,
	).Scan(&ownerID, &wasDisabled); err != nil {
		if database.IsNoRows(err) {
			httputil.WriteErr(w, http.StatusNotFound, "no referral code "+code)
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	var disabledAt *time.Time
	var disabledReason *string
	if disable {
		err = tx.QueryRow(ctx, `
update public.referral_codes
set disabled_at = coalesce(disabled_at, now()), disabled_reason = $2
where code = $1
returning disabled_at, disabled_reason`, code, reason).Scan(&disabledAt, &disabledReason)
	} else {
		_, err = tx.Exec(ctx, `
update public.referral_codes set disabled_at = null, disabled_reason = null where code = $1`, code)
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	action, summary := "growth.referral_code_enable", "Re-enabled referral code "+code
	if disable {
		action, summary = "growth.referral_code_disable", "Disabled referral code "+code
	}
	if reason != "" {
		summary += ": " + reason
	}
	before, _ := json.Marshal(map[string]any{"code": code, "profile_id": ownerID, "disabled": wasDisabled != nil})
	after, _ := json.Marshal(map[string]any{"code": code, "profile_id": ownerID, "disabled": disable})
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: action, Resource: "referral_codes", RecordID: code, Summary: summary,
		Before: before, After: after,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	out := map[string]any{"code": code, "disabled_at": rfc3339OrNil(disabledAt)}
	if disable {
		out["disabled_reason"] = disabledReason
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}
