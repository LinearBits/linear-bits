package learning

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (r *Repository) ListMistakeEntries(ctx context.Context, profileID string, includeResolved bool, limit int) ([]MistakeEntry, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 || limit > 200 {
		limit = 100
	}
	rows, err := r.db.Pool().Query(ctx, `
select id::text, source_kind, item_id, title, topic, root_cause, prompt_excerpt, takeaway,
       confidence, next_review_at, review_count, resolved_at, created_at, updated_at
from public.learning_mistake_journal
where profile_id = $1
  and ($2 or resolved_at is null)
order by resolved_at is not null, next_review_at asc, updated_at desc
limit $3`, pid, includeResolved, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]MistakeEntry, 0, 16)
	for rows.Next() {
		var item MistakeEntry
		var resolved pgtype.Timestamptz
		if err := rows.Scan(
			&item.ID, &item.SourceKind, &item.ItemID, &item.Title, &item.Topic, &item.RootCause,
			&item.PromptExcerpt, &item.Takeaway, &item.Confidence, &item.NextReviewAt,
			&item.ReviewCount, &resolved, &item.CreatedAt, &item.UpdatedAt,
		); err != nil {
			return nil, err
		}
		if resolved.Valid {
			t := resolved.Time
			item.ResolvedAt = &t
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *Repository) CreateMistakeEntry(ctx context.Context, profileID string, in MistakeEntryInput, now time.Time) (MistakeEntry, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return MistakeEntry{}, err
	}
	nextReview := now.UTC().Add(time.Duration(nextReviewDelayDays(in.Confidence, 0)) * 24 * time.Hour)
	var item MistakeEntry
	var resolved pgtype.Timestamptz
	err = r.db.Pool().QueryRow(ctx, `
insert into public.learning_mistake_journal
  (profile_id, source_kind, item_id, title, topic, root_cause, prompt_excerpt, takeaway, confidence, next_review_at)
values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
returning id::text, source_kind, item_id, title, topic, root_cause, prompt_excerpt, takeaway,
          confidence, next_review_at, review_count, resolved_at, created_at, updated_at`,
		pid, in.SourceKind, in.ItemID, in.Title, in.Topic, in.RootCause,
		in.PromptExcerpt, in.Takeaway, in.Confidence, nextReview,
	).Scan(
		&item.ID, &item.SourceKind, &item.ItemID, &item.Title, &item.Topic, &item.RootCause,
		&item.PromptExcerpt, &item.Takeaway, &item.Confidence, &item.NextReviewAt,
		&item.ReviewCount, &resolved, &item.CreatedAt, &item.UpdatedAt,
	)
	if err != nil {
		return MistakeEntry{}, err
	}
	if resolved.Valid {
		t := resolved.Time
		item.ResolvedAt = &t
	}
	return item, nil
}

func (r *Repository) UpdateMistakeEntry(
	ctx context.Context,
	profileID, id string,
	takeaway, rootCause *string,
	confidence *int,
	advanceReview, resolve, reopen bool,
	now time.Time,
) (*MistakeEntry, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	mid, err := database.ParseUUID(id)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var currentConfidence, currentCount int
	err = tx.QueryRow(ctx, `
select confidence, review_count from public.learning_mistake_journal
where id = $1 and profile_id = $2 for update`, mid, pid).Scan(&currentConfidence, &currentCount)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}

	effConfidence := currentConfidence
	if confidence != nil {
		effConfidence = *confidence
	}
	var nextReview pgtype.Timestamptz
	newCount := currentCount
	if advanceReview {
		newCount++
		nextReview = pgtype.Timestamptz{
			Time:  now.UTC().Add(time.Duration(nextReviewDelayDays(effConfidence, newCount)) * 24 * time.Hour),
			Valid: true,
		}
	} else if confidence != nil {
		nextReview = pgtype.Timestamptz{
			Time:  now.UTC().Add(time.Duration(nextReviewDelayDays(effConfidence, newCount)) * 24 * time.Hour),
			Valid: true,
		}
	}

	var tk pgtype.Text
	if takeaway != nil {
		tk = pgtype.Text{String: *takeaway, Valid: true}
	}
	var rc pgtype.Text
	if rootCause != nil {
		rc = pgtype.Text{String: *rootCause, Valid: true}
	}
	var conf pgtype.Int2
	if confidence != nil {
		conf = pgtype.Int2{Int16: int16(*confidence), Valid: true}
	}

	var item MistakeEntry
	var resolved pgtype.Timestamptz
	err = tx.QueryRow(ctx, `
update public.learning_mistake_journal
set
  takeaway = coalesce($3, takeaway),
  root_cause = coalesce($4, root_cause),
  confidence = coalesce($5, confidence),
  review_count = $6,
  next_review_at = coalesce($7, next_review_at),
  resolved_at = case when $8 then null when $9 then coalesce(resolved_at, $10) else resolved_at end,
  updated_at = $10
where id = $1 and profile_id = $2
returning id::text, source_kind, item_id, title, topic, root_cause, prompt_excerpt, takeaway,
          confidence, next_review_at, review_count, resolved_at, created_at, updated_at`,
		mid, pid, tk, rc, conf, newCount, nextReview, reopen, resolve, now.UTC(),
	).Scan(
		&item.ID, &item.SourceKind, &item.ItemID, &item.Title, &item.Topic, &item.RootCause,
		&item.PromptExcerpt, &item.Takeaway, &item.Confidence, &item.NextReviewAt,
		&item.ReviewCount, &resolved, &item.CreatedAt, &item.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if resolved.Valid {
		t := resolved.Time
		item.ResolvedAt = &t
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *Repository) DeleteMistakeEntry(ctx context.Context, profileID, id string) (bool, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	mid, err := database.ParseUUID(id)
	if err != nil {
		return false, err
	}
	tag, err := r.db.Pool().Exec(ctx, `
delete from public.learning_mistake_journal where id = $1 and profile_id = $2`, mid, pid)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}
