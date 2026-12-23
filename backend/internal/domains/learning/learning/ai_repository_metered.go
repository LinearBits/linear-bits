package learning

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

const learningAIMeterCleanupTimeout = 2 * time.Second

func (r *Repository) prepareLearningAIMeteredRequest(
	ctx context.Context,
	owner pgtype.UUID,
	record LearningAIAuditRecord,
	token string,
) error {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var requestID string
	err = tx.QueryRow(ctx, `
insert into public.learning_ai_audit as audit (
  profile_id, request_id, mode, item_id, hint_level, policy_version,
  provider, fallback, fallback_reason, citation_ids, requested_at
)
values ($1, $2, $3, $4, $5, $6, $7, true, 'in_progress', $8, $9)
on conflict (profile_id, request_id) do update set
  provider = excluded.provider,
  fallback = true,
  fallback_reason = 'in_progress',
  quota_consumed = false,
  requested_at = excluded.requested_at,
  completed_at = null,
  updated_at = now()
where audit.mode = excluded.mode
  and audit.item_id = excluded.item_id
  and audit.hint_level is not distinct from excluded.hint_level
  and audit.policy_version = excluded.policy_version
  and audit.citation_ids = excluded.citation_ids
  and (
    audit.fallback_reason = 'quota_exceeded'
    or (audit.quota_consumed = false and audit.fallback = true and audit.completed_at is not null)
    or (
      audit.fallback_reason = 'in_progress'
      and audit.provider like 'pending:%'
      and audit.updated_at < now() - interval '5 minutes'
    )
  )
returning request_id`,
		owner, record.RequestID, record.Mode, record.ItemID,
		learningAIHintLevel(record.HintLevel), record.PolicyVersion,
		token, record.CitationIDs, record.RequestedAt.UTC(),
	).Scan(&requestID)
	if database.IsNoRows(err) {
		return ErrLearningAIRequestDuplicate
	}
	if err != nil {
		return err
	}
	if record.Mode == "socratic_hint" {
		highest, err := lockedLearningAIHintLevel(ctx, tx, owner, record.ItemID)
		if err != nil {
			return err
		}
		if err := validateLearningAIHintLevel(record.HintLevel, highest); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

func (r *Repository) finishLearningAIMeteredRequest(
	ctx context.Context,
	owner pgtype.UUID,
	record LearningAIAuditRecord,
	token string,
	allowed bool,
) error {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var found bool
	err = tx.QueryRow(ctx, `
select true
from public.learning_ai_audit
where profile_id = $1 and request_id = $2
  and provider = $3 and fallback_reason = 'in_progress'
for update`, owner, record.RequestID, token).Scan(&found)
	if database.IsNoRows(err) {
		return ErrLearningAIRequestDuplicate
	}
	if err != nil {
		return err
	}
	if !found {
		return ErrLearningAIRequestDuplicate
	}
	if !allowed {
		if _, err := tx.Exec(ctx, `
update public.learning_ai_audit
set provider = 'deterministic', fallback = true,
    fallback_reason = 'quota_exceeded', completed_at = now(), updated_at = now()
where profile_id = $1 and request_id = $2 and provider = $3`, owner, record.RequestID, token); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}
	// Hint advancement waits for provider success (CommitLearningAIHints).
	if record.Mode == "socratic_hint" {
		highest, err := lockedLearningAIHintLevel(ctx, tx, owner, record.ItemID)
		if err != nil {
			return err
		}
		if err := validateLearningAIHintLevel(record.HintLevel, highest); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(ctx, `
update public.learning_ai_audit
set provider = 'pending', quota_consumed = true, fallback = false,
    fallback_reason = null, updated_at = now()
where profile_id = $1 and request_id = $2 and provider = $3`, owner, record.RequestID, token); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *Repository) releaseLearningAIMeteredRequest(
	ctx context.Context,
	owner pgtype.UUID,
	requestID string,
	token string,
) error {
	_, err := r.db.Pool().Exec(ctx, `
delete from public.learning_ai_audit
where profile_id = $1 and request_id = $2 and provider = $3
  and fallback_reason = 'in_progress'`, owner, requestID, token)
	return err
}

func (r *Repository) cleanupLearningAIMeteredRequest(
	ctx context.Context,
	owner pgtype.UUID,
	requestID string,
	token string,
) error {
	cleanupCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), learningAIMeterCleanupTimeout)
	defer cancel()
	return r.releaseLearningAIMeteredRequest(cleanupCtx, owner, requestID, token)
}

// ReserveLearningAIMeteredRequest persists a short reservation, releases its
// database connection, and only then calls the external entitlement meter.
func (r *Repository) ReserveLearningAIMeteredRequest(
	ctx context.Context,
	record LearningAIAuditRecord,
	refund learningAIMeterRefund,
	spend learningAIMeterSpend,
) (int, bool, error) {
	owner, err := database.ParseUUID(record.OwnerID)
	if err != nil {
		return 0, false, err
	}
	if spend == nil {
		return 0, false, ErrAIQuotaUnavailable
	}
	tokenID, err := database.NewUUID()
	if err != nil {
		return 0, false, err
	}
	token := "pending:" + tokenID
	if err := r.prepareLearningAIMeteredRequest(ctx, owner, record, token); err != nil {
		return 0, false, err
	}

	remaining, allowed, err := spend(ctx)
	if err != nil {
		return 0, false, errors.Join(err, r.cleanupLearningAIMeteredRequest(ctx, owner, record.RequestID, token))
	}
	if err := r.finishLearningAIMeteredRequest(ctx, owner, record, token, allowed); err != nil {
		cleanupErr := r.cleanupLearningAIMeteredRequest(ctx, owner, record.RequestID, token)
		// The meter already charged this request; without a refund a failed
		// finish (or a lost race) would silently burn the learner's unit.
		var refundErr error
		if allowed && refund != nil {
			refundCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), learningAIMeterCleanupTimeout)
			refundErr = refund(refundCtx)
			cancel()
		}
		return 0, false, errors.Join(err, cleanupErr, refundErr)
	}
	return remaining, allowed, nil
}

// ReleaseLearningAIMeteredRequest refunds the entitlement meter and clears the
// durable request latch after a provider failure or withheld response.
func (r *Repository) ReleaseLearningAIMeteredRequest(
	ctx context.Context,
	record LearningAIAuditRecord,
	refund learningAIMeterRefund,
) error {
	owner, err := database.ParseUUID(record.OwnerID)
	if err != nil {
		return err
	}
	var pending bool
	err = r.db.Pool().QueryRow(ctx, `
select provider = 'pending' and completed_at is null
from public.learning_ai_audit
where profile_id = $1 and request_id = $2`, owner, record.RequestID).Scan(&pending)
	if database.IsNoRows(err) {
		return nil
	}
	if err != nil {
		return err
	}
	if !pending {
		return nil
	}
	if refund != nil {
		if err := refund(ctx); err != nil {
			return err
		}
	}
	_, err = r.db.Pool().Exec(ctx, `
delete from public.learning_ai_audit
where profile_id = $1 and request_id = $2
  and provider = 'pending' and completed_at is null`, owner, record.RequestID)
	return err
}
