package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// ListVerifiedProblems returns the public mirror: every problem currently
// marked verified, oldest review first so the payload is stable between calls.
func (r *Repository) ListVerifiedProblems(ctx context.Context) ([]publicProblemVerification, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errProblemVerificationStoreUnavailable
	}
	rows, err := r.db.Pool().Query(ctx, `
select item_id, verified_at
from public.problem_verifications
where verified
order by verified_at, item_id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []publicProblemVerification{}
	for rows.Next() {
		var row publicProblemVerification
		var at time.Time
		if err := rows.Scan(&row.ItemID, &at); err != nil {
			return nil, err
		}
		row.VerifiedAt = at.UTC().Format(time.RFC3339)
		out = append(out, row)
	}
	return out, rows.Err()
}

// ProblemVerification reads one problem's staff record. A problem nobody has
// reviewed yet answers verified=false at version 0, the CAS value a first write
// must send.
func (r *Repository) ProblemVerification(ctx context.Context, itemID string) (problemVerificationRecord, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return problemVerificationRecord{}, errProblemVerificationStoreUnavailable
	}
	return scanProblemVerification(ctx, r.db.Pool(), itemID, false)
}

type problemVerificationQuerier interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

func scanProblemVerification(
	ctx context.Context, q problemVerificationQuerier, itemID string, forUpdate bool,
) (problemVerificationRecord, error) {
	query := `
select verified, note, verified_at, verified_by_email, version, updated_at
from public.problem_verifications
where item_id = $1`
	if forUpdate {
		query += " for update"
	}
	record := problemVerificationRecord{ItemID: itemID}
	var verifiedAt *time.Time
	var updatedAt time.Time
	err := q.QueryRow(ctx, query, itemID).Scan(
		&record.Verified, &record.Note, &verifiedAt, &record.VerifiedBy, &record.Version, &updatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return problemVerificationRecord{ItemID: itemID}, nil
	}
	if err != nil {
		return problemVerificationRecord{}, err
	}
	if verifiedAt != nil {
		at := verifiedAt.UTC().Format(time.RFC3339)
		record.VerifiedAt = &at
	}
	at := updatedAt.UTC().Format(time.RFC3339)
	record.UpdatedAt = &at
	return record, nil
}

// SetProblemVerification marks or clears one problem's verification inside a
// single transaction: lock the row, check CAS, upsert, and write one audit
// entry named after the transition. Re-verifying an already verified problem
// refreshes the reviewer and date — a second review is still a review.
func (r *Repository) SetProblemVerification(
	ctx context.Context,
	itemID string,
	req problemVerificationRequest,
	audit memoryRoomAuditContext,
) (problemVerificationRecord, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return problemVerificationRecord{}, errProblemVerificationStoreUnavailable
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return problemVerificationRecord{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	// A transaction-scoped advisory lock serialises the very first write too,
	// when there is no row yet for FOR UPDATE to hold.
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtext('problem_verifications:' || $1))`, itemID); err != nil {
		return problemVerificationRecord{}, err
	}
	before, err := scanProblemVerification(ctx, tx, itemID, true)
	if err != nil {
		return problemVerificationRecord{}, err
	}
	if before.Version != req.ExpectedVersion {
		return problemVerificationRecord{}, errProblemVerificationConflict
	}

	var actor any
	if audit.ActorProfileID != "" {
		actor = audit.ActorProfileID
	}
	if _, err := tx.Exec(ctx, `
insert into public.problem_verifications
  (item_id, verified, note, verified_at, verified_by_profile_id, verified_by_email, version)
values ($1, $2, $3, case when $2 then now() end, case when $2 then $4::uuid end, case when $2 then $5 end, 1)
on conflict (item_id) do update set
  verified = excluded.verified,
  note = excluded.note,
  verified_at = case when excluded.verified then now() else problem_verifications.verified_at end,
  verified_by_profile_id = case when excluded.verified then excluded.verified_by_profile_id
                                else problem_verifications.verified_by_profile_id end,
  verified_by_email = case when excluded.verified then excluded.verified_by_email
                           else problem_verifications.verified_by_email end,
  version = problem_verifications.version + 1,
  updated_at = now()`,
		itemID, *req.Verified, req.Note, actor, sceneNullIfEmpty(audit.ActorEmail),
	); err != nil {
		return problemVerificationRecord{}, err
	}
	after, err := scanProblemVerification(ctx, tx, itemID, false)
	if err != nil {
		return problemVerificationRecord{}, err
	}
	if err := insertProblemVerificationAudit(ctx, tx, itemID, before, after, audit); err != nil {
		return problemVerificationRecord{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return problemVerificationRecord{}, err
	}
	return after, nil
}

func insertProblemVerificationAudit(
	ctx context.Context,
	tx pgx.Tx,
	itemID string,
	before problemVerificationRecord,
	after problemVerificationRecord,
	audit memoryRoomAuditContext,
) error {
	// The snapshots leave out the reviewer's address: the actor columns already
	// name who acted, and account erasure scrubs those, not JSON inside rows.
	before.VerifiedBy, after.VerifiedBy = nil, nil
	beforeJSON, err := json.Marshal(before)
	if err != nil {
		return err
	}
	afterJSON, err := json.Marshal(after)
	if err != nil {
		return err
	}
	action := "unverify"
	if after.Verified {
		action = "verify"
	}
	summary := fmt.Sprintf("%s problem %s", action, itemID)
	if after.Note != "" {
		summary += ": " + after.Note
	}
	_, err = tx.Exec(ctx, `
insert into kernel.audit_logs
  (tenant_id, source_domain, actor_profile_id, actor_id, actor_email, user_email, actor_role, role_type,
   action, resource, record_id, entity_id, summary, before_json, after_json, ip_address, user_agent, request_id)
values
  (kernel.system_tenant_id(), 'pad_admin', $1::uuid, $1::text, $2, $2, $3, $3,
   $4, 'problem_verifications', $5, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11)`,
		audit.ActorProfileID, sceneNullIfEmpty(audit.ActorEmail), sceneNullIfEmpty(audit.ActorRole),
		action, itemID, summary,
		string(beforeJSON), string(afterJSON),
		sceneNullIfEmpty(audit.IP), sceneNullIfEmpty(audit.UserAgent), sceneNullIfEmpty(audit.RequestID),
	)
	return err
}
