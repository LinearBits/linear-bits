package feedback

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// Thread persistence for migration 158.

// AddReply appends one message and refreshes the denormalised thread state on
// the parent row in the same transaction, so reply_count / last_reply_role can
// never disagree with the actual thread.
func (r *Repository) AddReply(ctx context.Context, feedbackID string, rp Reply) (Reply, error) {
	fid, err := database.ParseUUID(feedbackID)
	if err != nil {
		return Reply{}, err
	}
	var authorID any
	if rp.authorID != nil && *rp.authorID != "" {
		uid, err := database.ParseUUID(*rp.authorID)
		if err != nil {
			return Reply{}, err
		}
		authorID = uid
	}

	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return Reply{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	out := Reply{FeedbackID: feedbackID, AuthorRole: rp.AuthorRole, AuthorName: rp.AuthorName, Body: rp.Body}
	var key any
	if rp.idempotencyKey != "" {
		key = rp.idempotencyKey
	}
	// A key already on this thread (migration 347) inserts nothing: the reply
	// it names is returned as a replay and the thread counters stay put. A
	// concurrent duplicate waits on the unique index and lands here too.
	tid := database.PgUUIDString(fid)
	err = tx.QueryRow(ctx, `
insert into crm_ops.ticket_comments
  (tenant_id, company_id, ticket_id, author_role, author_profile_id, author_name, body, idempotency_key)
values (
  coalesce((select t.tenant_id from crm_ops.tickets t where t.id = $1), kernel.system_tenant_id()),
  kernel.system_company_id(),
  $1, $2, $3, $4, $5, $6
)
on conflict (ticket_id, author_role, idempotency_key) where idempotency_key is not null do nothing
returning id::text, created_at`,
		tid, rp.AuthorRole, authorID, rp.AuthorName, rp.Body, key).Scan(&out.ID, &out.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) && key != nil {
		return r.replayReply(ctx, tx, tid, rp)
	}
	if err != nil {
		return Reply{}, err
	}

	// first_response_at is only ever set once, and only by an operator: it is
	// the support SLA clock ("how long did this person wait for a human").
	if _, err := tx.Exec(ctx, addReplyRefreshTicketSQL, tid, rp.AuthorRole); err != nil {
		return Reply{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Reply{}, err
	}
	return out, nil
}

const addReplyRefreshTicketSQL = `
update crm_ops.tickets
set reply_count = reply_count + 1,
    last_reply_at = now(),
    last_reply_role = $2,
    first_response_at = case
      when $2 = 'operator' and first_response_at is null then now()
      else first_response_at
    end,
    status = case
      when $2 = 'reporter' and status in ('resolved', 'declined', 'duplicate') then 'in_progress'
      else status
    end,
    resolved_at = case
      when $2 = 'reporter' and status in ('resolved', 'declined', 'duplicate') then null
      else resolved_at
    end,
    resolved_by_profile_id = case
      when $2 = 'reporter' and status in ('resolved', 'declined', 'duplicate') then null
      else resolved_by_profile_id
    end,
    duplicate_of = case
      when $2 = 'reporter' and status in ('resolved', 'declined', 'duplicate') then null
      else duplicate_of
    end,
    updated_at = now()
where id = $1 and ticket_origin = 'product_feedback'`

// replayReply returns the reply an earlier request stored under the same key.
// The same key with a different message, or from a different author, is a
// client bug and is refused rather than reported as the earlier reply.
func (r *Repository) replayReply(ctx context.Context, tx pgx.Tx, fid any, rp Reply) (Reply, error) {
	var prior Reply
	var priorAuthor *string
	var sentAt *time.Time
	err := tx.QueryRow(ctx, `
select id::text, ticket_id::text, author_role, coalesce(author_name, ''), coalesce(body, ''),
       author_profile_id::text, email_sent_at, coalesce(email_error, ''), created_at
from crm_ops.ticket_comments
where ticket_id = $1 and author_role = $2 and idempotency_key = $3`,
		fid, rp.AuthorRole, rp.idempotencyKey).Scan(&prior.ID, &prior.FeedbackID, &prior.AuthorRole,
		&prior.AuthorName, &prior.Body, &priorAuthor, &sentAt, &prior.EmailError, &prior.CreatedAt)
	if err != nil {
		return Reply{}, err
	}
	sameAuthor := (priorAuthor == nil && (rp.authorID == nil || *rp.authorID == "")) ||
		(priorAuthor != nil && rp.authorID != nil && strings.EqualFold(*priorAuthor, *rp.authorID))
	if prior.Body != rp.Body || !sameAuthor {
		return Reply{}, errReplyKeyReused
	}
	prior.sentAt = sentAt
	prior.EmailSent = sentAt != nil
	prior.replayed = true
	return prior, nil
}

// ListReplies loads threads for many tickets in one query. The admin inbox and
// the reporter's own list both render N threads; doing this per row was the
// obvious N+1 and is why the signature takes a slice.
func (r *Repository) ListReplies(ctx context.Context, feedbackIDs []string) (map[string][]Reply, error) {
	out := map[string][]Reply{}
	if len(feedbackIDs) == 0 {
		return out, nil
	}
	ids := make([]string, 0, len(feedbackIDs))
	for _, raw := range feedbackIDs {
		uid, err := database.ParseUUID(raw)
		if err != nil {
			// A malformed id in the batch must not fail the whole page.
			continue
		}
		ids = append(ids, database.PgUUIDString(uid))
	}
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select id::text, ticket_id::text, author_role, coalesce(author_name, ''), coalesce(body, ''),
       email_sent_at, coalesce(email_error, ''), created_at
from crm_ops.ticket_comments
where ticket_id = any($1::text[])
  -- ERP operators share this table: an internal note, or a comment they
  -- voided or archived, is not part of the reporter's conversation.
  and not coalesce(internal, false)
  and not coalesce(voided, false)
  and not coalesce(archived, false)
order by created_at asc`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var rp Reply
		var sentAt *time.Time
		if err := rows.Scan(&rp.ID, &rp.FeedbackID, &rp.AuthorRole, &rp.AuthorName,
			&rp.Body, &sentAt, &rp.EmailError, &rp.CreatedAt); err != nil {
			return nil, err
		}
		rp.sentAt = sentAt
		rp.EmailSent = sentAt != nil
		out[rp.FeedbackID] = append(out[rp.FeedbackID], rp)
	}
	return out, rows.Err()
}

func (r *Repository) MarkReplyDelivery(ctx context.Context, replyID string, sentAt *time.Time, deliveryErr string) error {
	rid, err := database.ParseUUID(replyID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
update crm_ops.ticket_comments
set email_sent_at = $2, email_error = $3
where id = $1`, database.PgUUIDString(rid), sentAt, clip(deliveryErr, 500))
	return err
}

// ReopenForReporterReply moves a closed ticket back to in_progress.
func (r *Repository) ReopenForReporterReply(ctx context.Context, feedbackID string) error {
	fid, err := database.ParseUUID(feedbackID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
update crm_ops.tickets
set status = 'in_progress', resolved_at = null, resolved_by_profile_id = null, duplicate_of = null, updated_at = now()
where id = $1 and ticket_origin = 'product_feedback' and status in ('resolved', 'declined', 'duplicate')`, database.PgUUIDString(fid))
	return err
}

// SupportSLA is the answer to "are we actually replying to people".
type SupportSLA struct {
	Open              int      `json:"open"`
	AwaitingUs        int      `json:"awaitingUs"`
	NeverAnswered     int      `json:"neverAnswered"`
	OldestWaitingDays *float64 `json:"oldestWaitingDays"`
	MedianFirstReplyH *float64 `json:"medianFirstReplyHours"`
}

// SupportSLASnapshot powers the ops dashboard's support tile.
func (r *Repository) SupportSLASnapshot(ctx context.Context) (SupportSLA, error) {
	var s SupportSLA
	err := r.db.Pool().QueryRow(ctx, `
with open_rows as (
  select created_at, first_response_at, last_reply_role
  from crm_ops.tickets
  where ticket_origin = 'product_feedback'
    and status not in ('resolved', 'declined', 'duplicate', 'closed')
)
select
  (select count(*) from open_rows),
  -- "awaiting us" is anything nobody on staff has answered since the last
  -- thing the reporter said.
  (select count(*) from open_rows where last_reply_role in ('', 'reporter')),
  (select count(*) from open_rows where first_response_at is null),
  (select extract(epoch from (now() - min(created_at))) / 86400.0
     from open_rows where first_response_at is null),
  (select percentile_cont(0.5) within group (
     order by extract(epoch from (first_response_at - created_at)) / 3600.0)
   from crm_ops.tickets
   where ticket_origin = 'product_feedback'
     and first_response_at is not null and created_at > now() - interval '30 days')`,
	).Scan(&s.Open, &s.AwaitingUs, &s.NeverAnswered, &s.OldestWaitingDays, &s.MedianFirstReplyH)
	if errors.Is(err, pgx.ErrNoRows) {
		return s, nil
	}
	return s, err
}
