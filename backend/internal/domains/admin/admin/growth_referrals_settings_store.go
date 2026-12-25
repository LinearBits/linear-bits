package admin

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var (
	errReferralCodeNotFound        = errors.New("referral code not found")
	errReferralSettingsAuditFailed = errors.New("referral settings audit failed")
)

func (h *Handler) updateReferralSettingsTx(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	in referralSettingsInput,
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx,
		`insert into platform.referral_program (id) values (true) on conflict (id) do nothing`); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `select 1 from platform.referral_program where id for update`); err != nil {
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
update platform.referral_program
set enabled = $1, referee_reward = $2, referrer_reward = $3, reward_cap = $4,
    reward_window_days = $5, milestones = $6::jsonb, share_message = $7,
    updated_at = now(), updated_by_profile_id = $8::uuid
where id`, next.Enabled, next.RefereeReward, next.ReferrerReward, next.RewardCap,
		next.RewardWindowDays, string(milestones), next.ShareMessage, actor.ID); err != nil {
		return err
	}
	before, _ := json.Marshal(referralSettingsAudit(current))
	after, _ := json.Marshal(referralSettingsAudit(next))
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: "growth.referral_settings_update", Resource: "referral_program", RecordID: "referral_program",
		Summary: "Updated the referral program: " + reason,
		Before:  before, After: after,
	}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (h *Handler) setReferralCodeDisabledTx(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	code, reason string,
	disable bool,
) (disabledAt *time.Time, disabledReason *string, err error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	var ownerID string
	var wasDisabled *time.Time
	if err := tx.QueryRow(ctx, `
select profile_id::text, disabled_at from platform.referral_codes where code = $1 for update`, code,
	).Scan(&ownerID, &wasDisabled); err != nil {
		if database.IsNoRows(err) {
			return nil, nil, errReferralCodeNotFound
		}
		return nil, nil, err
	}
	if disable {
		err = tx.QueryRow(ctx, `
update platform.referral_codes
set disabled_at = coalesce(disabled_at, now()), disabled_reason = $2
where code = $1
returning disabled_at, disabled_reason`, code, reason).Scan(&disabledAt, &disabledReason)
	} else {
		_, err = tx.Exec(ctx, `
update platform.referral_codes set disabled_at = null, disabled_reason = null where code = $1`, code)
	}
	if err != nil {
		return nil, nil, err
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
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: action, Resource: "referral_codes", RecordID: code, Summary: summary,
		Before: before, After: after,
	}); err != nil {
		return nil, nil, errors.Join(errReferralSettingsAuditFailed, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	return disabledAt, disabledReason, nil
}
