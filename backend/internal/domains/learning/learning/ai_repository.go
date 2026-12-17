package learning

import (
	"context"
	"errors"
	"math"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

const learningAIMeterCleanupTimeout = 2 * time.Second

func normalizedLearningAILimit(limit int) int {
	if limit <= 0 {
		return 0
	}
	if limit > math.MaxInt32 {
		return math.MaxInt32
	}
	return limit
}

func learningAIHintLevel(level int) any {
	if level <= 0 {
		return nil
	}
	return level
}

func learningAINullableText(value string) any {
	value = strings.TrimSpace(value)
	if value == "" {
		return nil
	}
	return value
}

func insertPendingLearningAIAudit(
	ctx context.Context,
	tx pgx.Tx,
	owner pgtype.UUID,
	record LearningAIAuditRecord,
) error {
	var insertedRequestID string
	err := tx.QueryRow(ctx, `
insert into public.learning_ai_audit as audit (
  profile_id, request_id, mode, item_id, hint_level, policy_version,
  provider, fallback, fallback_reason, citation_ids, requested_at
)
values ($1, $2, $3, $4, $5, $6, 'pending', true, 'in_progress', $7, $8)
on conflict (profile_id, request_id) do update set
  provider = 'pending',
  fallback = true,
  fallback_reason = 'in_progress',
  citation_ids = excluded.citation_ids,
  quota_consumed = false,
  requested_at = excluded.requested_at,
  completed_at = null,
  updated_at = now()
where (
    audit.fallback_reason = 'quota_exceeded'
    or (audit.quota_consumed = false and audit.fallback = true and audit.completed_at is not null)
  )
  and audit.mode = excluded.mode
  and audit.item_id = excluded.item_id
  and audit.hint_level is not distinct from excluded.hint_level
  and audit.policy_version = excluded.policy_version
  and audit.citation_ids = excluded.citation_ids
returning request_id`,
		owner, record.RequestID, record.Mode, record.ItemID,
		learningAIHintLevel(record.HintLevel), record.PolicyVersion,
		record.CitationIDs, record.RequestedAt.UTC(),
	).Scan(&insertedRequestID)
	if database.IsNoRows(err) {
		return ErrLearningAIRequestDuplicate
	}
	return err
}

func lockedLearningAIHintLevel(
	ctx context.Context,
	tx pgx.Tx,
	owner pgtype.UUID,
	itemID string,
) (int, error) {
	var highest int
	err := tx.QueryRow(ctx, `
select highest_hint_level
from public.learning_ai_hint_progress
where profile_id = $1 and item_id = $2
for update`, owner, itemID).Scan(&highest)
	if database.IsNoRows(err) {
		return 0, nil
	}
	return highest, err
}

func validateLearningAIHintLevel(requested, highest int) error {
	if requested < 1 || requested > min(3, highest+1) {
		return ErrLearningAIHintProgression
	}
	return nil
}

func advanceLearningAIHintLevel(
	ctx context.Context,
	tx pgx.Tx,
	owner pgtype.UUID,
	itemID string,
	hintLevel int,
) error {
	_, err := tx.Exec(ctx, `
insert into public.learning_ai_hint_progress
  (profile_id, item_id, highest_hint_level, updated_at)
values ($1, $2, $3, now())
on conflict (profile_id, item_id) do update set
  highest_hint_level = greatest(
    public.learning_ai_hint_progress.highest_hint_level,
    excluded.highest_hint_level
  ),
  updated_at = now()`, owner, itemID, hintLevel)
	return err
}

// GuardLearningAIRequest durably enforces request-id idempotency and Socratic
// hint validation without consuming the repository's daily quota. Hint
// advancement waits for a successful non-fallback provider response.
func (r *Repository) GuardLearningAIRequest(
	ctx context.Context,
	record LearningAIAuditRecord,
) error {
	owner, err := database.ParseUUID(record.OwnerID)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := insertPendingLearningAIAudit(ctx, tx, owner, record); err != nil {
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

// CommitLearningAIHints advances the Socratic ladder after a successful response.
func (r *Repository) CommitLearningAIHints(
	ctx context.Context,
	record LearningAIAuditRecord,
) error {
	if record.Mode != "socratic_hint" || record.SkipHintCommit {
		return nil
	}
	owner, err := database.ParseUUID(record.OwnerID)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	highest, err := lockedLearningAIHintLevel(ctx, tx, owner, record.ItemID)
	if err != nil {
		return err
	}
	if err := validateLearningAIHintLevel(record.HintLevel, highest); err != nil {
		return err
	}
	if err := advanceLearningAIHintLevel(ctx, tx, owner, record.ItemID, record.HintLevel); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// ReleaseLearningAIReservation clears a pending/spent daily-usage reservation so
// a failed provider call neither burns quota nor latches the request id.
func (r *Repository) ReleaseLearningAIReservation(
	ctx context.Context,
	record LearningAIAuditRecord,
) error {
	owner, err := database.ParseUUID(record.OwnerID)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var consumed bool
	var requestedAt time.Time
	err = tx.QueryRow(ctx, `
select quota_consumed, requested_at
from public.learning_ai_audit
where profile_id = $1 and request_id = $2
  and provider = 'pending' and completed_at is null
for update`, owner, record.RequestID).Scan(&consumed, &requestedAt)
	if database.IsNoRows(err) {
		return nil
	}
	if err != nil {
		return err
	}
	if consumed {
		if _, err := tx.Exec(ctx, `
update public.learning_ai_daily_usage
set request_count = greatest(request_count - 1, 0), updated_at = now()
where profile_id = $1 and usage_day = $2::date`, owner, requestedAt.UTC()); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(ctx, `
delete from public.learning_ai_audit
where profile_id = $1 and request_id = $2`, owner, record.RequestID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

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

func (r *Repository) RemainingLearningAIQuota(
	ctx context.Context,
	ownerID string,
	at time.Time,
	limit int,
) (int, error) {
	owner, err := database.ParseUUID(ownerID)
	if err != nil {
		return 0, err
	}
	limit = normalizedLearningAILimit(limit)
	var used int
	err = r.db.Pool().QueryRow(ctx, `
select coalesce((
  select request_count
  from public.learning_ai_daily_usage
  where profile_id = $1 and usage_day = $2::date
), 0)`, owner, at.UTC()).Scan(&used)
	if err != nil {
		return 0, err
	}
	return max(0, limit-used), nil
}

func (r *Repository) ReserveLearningAIRequest(
	ctx context.Context,
	record LearningAIAuditRecord,
	limit int,
) (int, bool, error) {
	owner, err := database.ParseUUID(record.OwnerID)
	if err != nil {
		return 0, false, err
	}
	limit = normalizedLearningAILimit(limit)
	requestedAt := record.RequestedAt.UTC()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return 0, false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := insertPendingLearningAIAudit(ctx, tx, owner, record); err != nil {
		return 0, false, err
	}

	if record.Mode == "socratic_hint" {
		highestHint, err := lockedLearningAIHintLevel(ctx, tx, owner, record.ItemID)
		if err != nil {
			return 0, false, err
		}
		if err := validateLearningAIHintLevel(record.HintLevel, highestHint); err != nil {
			return 0, false, err
		}
	}

	var used int
	err = tx.QueryRow(ctx, `
insert into public.learning_ai_daily_usage as usage
  (profile_id, usage_day, request_count, updated_at)
select $1, $2::date, 1, now()
where $3::int > 0
on conflict (profile_id, usage_day) do update set
  request_count = usage.request_count + 1,
  updated_at = now()
where usage.request_count < $3::int
returning request_count`, owner, requestedAt, limit).Scan(&used)
	if database.IsNoRows(err) {
		if _, updateErr := tx.Exec(ctx, `
update public.learning_ai_audit
set provider = 'deterministic', fallback = true, fallback_reason = 'quota_exceeded',
    completed_at = now(), updated_at = now()
where profile_id = $1 and request_id = $2`, owner, record.RequestID); updateErr != nil {
			return 0, false, updateErr
		}
		if commitErr := tx.Commit(ctx); commitErr != nil {
			return 0, false, commitErr
		}
		return 0, false, nil
	}
	if err != nil {
		return 0, false, err
	}

	// Hint advancement waits for provider success (CommitLearningAIHints).
	if _, err := tx.Exec(ctx, `
update public.learning_ai_audit
set quota_consumed = true, fallback = false, fallback_reason = null, updated_at = now()
where profile_id = $1 and request_id = $2`, owner, record.RequestID); err != nil {
		return 0, false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, false, err
	}
	return max(0, limit-used), true, nil
}

type learningAIAuditExecer interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}

// recordLearningAIAudit writes a completed audit row. It may replace a
// quota_exceeded row (a retry of a denied id) and, only when finalizing that
// reservation (takeOverPending), the in-flight 'pending' row. A fallback that
// reuses an in-flight request id must not overwrite the reservation: the
// original request would then fail to finalize and its charged unit could no
// longer be refunded.
func recordLearningAIAudit(
	ctx context.Context,
	execer learningAIAuditExecer,
	owner pgtype.UUID,
	record LearningAIAuditRecord,
	takeOverPending bool,
) (bool, error) {
	provider := strings.TrimSpace(record.Provider)
	if provider == "" {
		provider = "deterministic"
	}
	requestedAt := record.RequestedAt.UTC()
	tag, err := execer.Exec(ctx, `
insert into public.learning_ai_audit as audit (
  profile_id, request_id, mode, item_id, hint_level, policy_version,
  provider, fallback, fallback_reason, citation_ids, requested_at, completed_at
)
values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
on conflict (profile_id, request_id) do update set
  mode = excluded.mode,
  item_id = excluded.item_id,
  hint_level = excluded.hint_level,
  policy_version = excluded.policy_version,
  provider = excluded.provider,
  fallback = excluded.fallback,
  fallback_reason = excluded.fallback_reason,
  citation_ids = excluded.citation_ids,
  completed_at = excluded.completed_at,
  updated_at = now()
where ($13::bool and audit.provider = 'pending')
   or audit.fallback_reason = 'quota_exceeded'`,
		owner, record.RequestID, record.Mode, record.ItemID,
		learningAIHintLevel(record.HintLevel), record.PolicyVersion,
		provider, record.Fallback, learningAINullableText(record.FallbackReason),
		record.CitationIDs, requestedAt, record.CompletedAt, takeOverPending,
	)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

func (r *Repository) RecordLearningAIAudit(
	ctx context.Context,
	record LearningAIAuditRecord,
) error {
	owner, err := database.ParseUUID(record.OwnerID)
	if err != nil {
		return err
	}
	_, err = recordLearningAIAudit(ctx, r.db.Pool(), owner, record, false)
	return err
}

func (r *Repository) FinalizeLearningAISuccess(
	ctx context.Context,
	record LearningAIAuditRecord,
) error {
	owner, err := database.ParseUUID(record.OwnerID)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if record.Mode == "socratic_hint" && !record.SkipHintCommit {
		highest, err := lockedLearningAIHintLevel(ctx, tx, owner, record.ItemID)
		if err != nil {
			return err
		}
		if err := validateLearningAIHintLevel(record.HintLevel, highest); err != nil {
			return err
		}
		if err := advanceLearningAIHintLevel(ctx, tx, owner, record.ItemID, record.HintLevel); err != nil {
			return err
		}
	}
	updated, err := recordLearningAIAudit(ctx, tx, owner, record, true)
	if err != nil {
		return err
	}
	if !updated {
		return ErrLearningAIRequestDuplicate
	}
	if record.SavedReply != nil {
		if err := saveLearningAIReply(ctx, tx, *record.SavedReply, record.ShareReply); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

var _ LearningAISafetyStore = (*Repository)(nil)
var _ LearningAIMeteredRequestStore = (*Repository)(nil)
var _ LearningAIRequestGuard = (*Repository)(nil)
var _ LearningAIReservationReleaser = (*Repository)(nil)
var _ LearningAIHintCommitter = (*Repository)(nil)
var _ LearningAISuccessFinalizer = (*Repository)(nil)
