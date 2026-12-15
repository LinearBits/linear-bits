package learning

import (
	"context"
	"encoding/binary"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

func (r *Repository) AcquireLearningAISharedReplyLease(ctx context.Context, key [32]byte) (func(), error) {
	if r.db.Pool().Config().MaxConns < 2 {
		return func() {}, nil
	}
	lockCtx, cancel := context.WithTimeout(ctx, 12*time.Second)
	defer cancel()
	releaseSlot, err := r.db.AcquirePinSlot(lockCtx)
	if err != nil {
		return nil, err
	}
	conn, err := r.db.Pool().Acquire(lockCtx)
	if err != nil {
		releaseSlot()
		return nil, err
	}
	lockID := int64(binary.BigEndian.Uint64(key[:8]))
	if _, err := conn.Exec(lockCtx, `select pg_advisory_lock($1::bigint)`, lockID); err != nil {
		closeLeaseConn(ctx, conn)
		releaseSlot()
		return nil, err
	}
	var once sync.Once
	return func() {
		once.Do(func() {
			unlockCtx, unlockCancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer unlockCancel()
			if _, err := conn.Exec(unlockCtx, `select pg_advisory_unlock($1::bigint)`, lockID); err != nil {
				closeLeaseConn(context.Background(), conn)
				releaseSlot()
				return
			}
			conn.Release()
			releaseSlot()
		})
	}, nil
}

// closeLeaseConn drops a connection whose session lock state is unknown rather
// than returning it to the pool. Bounded: on a stalled connection an unbounded
// close held the caller (and its pin slot) until TCP gave up.
func closeLeaseConn(ctx context.Context, conn *pgxpool.Conn) {
	closeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	_ = conn.Hijack().Close(closeCtx)
}

func (r *Repository) LearningAIProblemRevision(ctx context.Context, problemID string) (string, error) {
	var updatedAt time.Time
	err := r.db.Pool().QueryRow(ctx, `
select updated_at from public.problems where id = $1 and archived_at is null`, problemID).Scan(&updatedAt)
	if err != nil {
		return "", err
	}
	return updatedAt.UTC().Format(time.RFC3339Nano), nil
}

func (r *Repository) LookupLearningAIReply(
	ctx context.Context,
	ownerID string,
	key [32]byte,
	allowShared bool,
) (learningAIStoredReply, string, bool, error) {
	owner, err := database.ParseUUID(ownerID)
	if err != nil {
		return learningAIStoredReply{}, "", false, err
	}
	var reply learningAIStoredReply
	var policyHash []byte
	var contentHash []byte
	err = r.db.Pool().QueryRow(ctx, `
select id::text, content_hash, item_id, mode, hint_level, policy_version, policy_hash, provider, model, answer_text, updated_at
from public.learning_ai_saved_replies
where profile_id = $1 and cache_key = $2`, owner, key[:]).Scan(
		&reply.ID, &contentHash, &reply.ItemID, &reply.Mode, &reply.HintLevel, &reply.PolicyVersion, &policyHash,
		&reply.Provider, &reply.Model, &reply.Text, &reply.UpdatedAt,
	)
	if err == nil {
		reply.OwnerID, reply.Key = ownerID, key
		copy(reply.ContentHash[:], contentHash)
		copy(reply.PolicyHash[:], policyHash)
		return reply, "account", true, nil
	}
	if !database.IsNoRows(err) {
		return learningAIStoredReply{}, "", false, err
	}
	if !allowShared {
		return learningAIStoredReply{}, "", false, nil
	}
	err = r.db.Pool().QueryRow(ctx, `
select content_hash, item_id, mode, hint_level, policy_version, policy_hash, provider, model, answer_text, created_at
from public.learning_ai_shared_replies
where cache_key = $1`, key[:]).Scan(
		&contentHash, &reply.ItemID, &reply.Mode, &reply.HintLevel, &reply.PolicyVersion, &policyHash,
		&reply.Provider, &reply.Model, &reply.Text, &reply.UpdatedAt,
	)
	if database.IsNoRows(err) {
		return learningAIStoredReply{}, "", false, nil
	}
	if err != nil {
		return learningAIStoredReply{}, "", false, err
	}
	reply.Key = key
	copy(reply.ContentHash[:], contentHash)
	copy(reply.PolicyHash[:], policyHash)
	return reply, "shared", true, nil
}

type learningAIReplyExecer interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}

func saveLearningAIReply(
	ctx context.Context,
	exec learningAIReplyExecer,
	reply learningAIStoredReply,
	share bool,
) error {
	owner, err := database.ParseUUID(reply.OwnerID)
	if err != nil {
		return err
	}
	if share {
		_, err = exec.Exec(ctx, `
insert into public.learning_ai_shared_replies
  (cache_key, content_hash, item_id, mode, hint_level, policy_version, policy_hash, provider, model, answer_text)
values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
on conflict (cache_key) do update set
  answer_text = excluded.answer_text,
  created_at = now()`,
			reply.Key[:], reply.ContentHash[:], reply.ItemID, reply.Mode, reply.HintLevel,
			reply.PolicyVersion, reply.PolicyHash[:], reply.Provider, reply.Model, reply.Text,
		)
		if err != nil {
			return err
		}
	}
	_, err = exec.Exec(ctx, `
insert into public.learning_ai_saved_replies
  (id, profile_id, cache_key, content_hash, item_id, mode, hint_level,
   policy_version, policy_hash, provider, model, answer_text, created_at, updated_at)
values ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $13)
on conflict (profile_id, cache_key) do update set
  content_hash = excluded.content_hash,
  hint_level = excluded.hint_level,
  policy_version = excluded.policy_version,
  policy_hash = excluded.policy_hash,
  provider = excluded.provider,
  model = excluded.model,
  answer_text = excluded.answer_text,
  created_at = excluded.created_at,
  updated_at = excluded.updated_at`,
		reply.ID, owner, reply.Key[:], reply.ContentHash[:], reply.ItemID,
		reply.Mode, reply.HintLevel, reply.PolicyVersion, reply.PolicyHash[:], reply.Provider, reply.Model,
		reply.Text, reply.UpdatedAt,
	)
	return err
}

func (r *Repository) FinalizeLearningAICacheHit(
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
	updated, err := recordLearningAIAudit(ctx, tx, owner, record, false)
	if err != nil {
		return err
	}
	if !updated {
		return ErrLearningAIRequestDuplicate
	}
	if record.SavedReply != nil {
		if err := saveLearningAIReply(ctx, tx, *record.SavedReply, false); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

func (r *Repository) ListLearningAIHistory(
	ctx context.Context,
	ownerID, itemID string,
	contentHash [32]byte,
	policyVersion string,
	policyHash [32]byte,
	limit int,
) ([]learningAIStoredReply, error) {
	owner, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
select id::text, item_id, mode, hint_level, policy_version, provider, model, answer_text, updated_at
from public.learning_ai_saved_replies
where profile_id = $1 and item_id = $2 and content_hash = $3 and policy_version = $4 and policy_hash = $5
order by updated_at desc, id desc
limit $6`, owner, itemID, contentHash[:], policyVersion, policyHash[:], limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]learningAIStoredReply, 0, limit)
	for rows.Next() {
		var reply learningAIStoredReply
		if err := rows.Scan(
			&reply.ID, &reply.ItemID, &reply.Mode, &reply.HintLevel, &reply.PolicyVersion,
			&reply.Provider, &reply.Model, &reply.Text, &reply.UpdatedAt,
		); err != nil {
			return nil, err
		}
		result = append(result, reply)
	}
	return result, rows.Err()
}

func (r *Repository) DeleteLearningAIHistory(
	ctx context.Context,
	ownerID, id string,
) error {
	owner, err := database.ParseUUID(ownerID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
delete from public.learning_ai_saved_replies
where profile_id = $1 and id = $2::uuid`, owner, id)
	return err
}

func (r *Repository) ClearLearningAIHistory(ctx context.Context, ownerID string) error {
	owner, err := database.ParseUUID(ownerID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
delete from public.learning_ai_saved_replies where profile_id = $1`, owner)
	return err
}

var _ learningAIReplyStore = (*Repository)(nil)
var _ learningAISharedReplyLeaseStore = (*Repository)(nil)
var _ learningAICacheHitFinalizer = (*Repository)(nil)
var _ learningAIHistoryStore = (*Repository)(nil)
