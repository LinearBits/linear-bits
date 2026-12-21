package content

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
)

func (r *Repository) ListPatternCards(ctx context.Context, includeArchived bool) ([]PatternCard, error) {
	if !includeArchived {
		return r.cache.loadCachedRepoPatternCards(ctx, func(ctx context.Context) ([]PatternCard, error) {
			return r.queryPatternCards(ctx, false)
		})
	}
	return r.queryPatternCards(ctx, true)
}

func (r *Repository) queryPatternCards(ctx context.Context, includeArchived bool) ([]PatternCard, error) {
	q := `
		select id, title, idea, coalesce(when_to_use, ''), coalesce(complexity, ''),
		       coalesce(real_world, ''), coalesce(interview_tip, ''),
		       coalesce(pitfall, ''), coalesce(tradeoff, ''), sort_order,
		       (archived_at is not null)
		from public.pattern_cards
		where deleted_at is null`
	if !includeArchived {
		q += ` and archived_at is null`
	}
	q += ` order by sort_order, id`

	rows, err := r.db.Pool().Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []PatternCard{}
	for rows.Next() {
		var c PatternCard
		if err := rows.Scan(
			&c.ID, &c.Title, &c.Idea, &c.WhenToUse, &c.Complexity,
			&c.RealWorld, &c.InterviewTip, &c.Pitfall, &c.Tradeoff,
			&c.SortOrder, &c.Archived,
		); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (r *Repository) UpsertPatternCard(ctx context.Context, in PatternCardInput) (*PatternCard, error) {
	defer r.cache.invalidatePatternCards()
	_, err := r.db.Pool().Exec(ctx, `
		insert into public.pattern_cards (
		  id, title, idea, when_to_use, complexity, real_world, interview_tip,
		  pitfall, tradeoff, sort_order, edited_by_admin_at
		) values (
		  $1, $2, $3, coalesce($4, ''), coalesce($5, ''), coalesce($6, ''),
		  coalesce($7, ''), $8, $9, coalesce($10, 0), now()
		)
		on conflict (id) do update set
		  title = excluded.title,
		  idea = excluded.idea,
		  when_to_use = excluded.when_to_use,
		  complexity = excluded.complexity,
		  real_world = excluded.real_world,
		  interview_tip = excluded.interview_tip,
		  pitfall = excluded.pitfall,
		  tradeoff = excluded.tradeoff,
		  sort_order = excluded.sort_order,
		  archived_at = null,
		  deleted_at = null,
		  edited_by_admin_at = now(),
		  updated_at = now()`,
		in.ID, in.Title, in.Idea, in.WhenToUse, in.Complexity, in.RealWorld,
		in.InterviewTip, in.Pitfall, in.Tradeoff, in.SortOrder)
	if err != nil {
		return nil, err
	}
	return r.getPatternCard(ctx, in.ID)
}

func (r *Repository) UpdatePatternCard(ctx context.Context, id string, in PatternCardInput) (*PatternCard, error) {
	defer r.cache.invalidatePatternCards()
	tag, err := r.db.Pool().Exec(ctx, `
		update public.pattern_cards set
		  title = coalesce(nullif($2, ''), title),
		  idea = coalesce(nullif($3, ''), idea),
		  when_to_use = coalesce($4, when_to_use),
		  complexity = coalesce($5, complexity),
		  real_world = coalesce($6, real_world),
		  interview_tip = coalesce($7, interview_tip),
		  pitfall = coalesce($8, pitfall),
		  tradeoff = coalesce($9, tradeoff),
		  sort_order = coalesce($10, sort_order),
		  edited_by_admin_at = now(),
		  updated_at = now()
		where id = $1 and deleted_at is null`,
		id, in.Title, in.Idea, in.WhenToUse, in.Complexity, in.RealWorld,
		in.InterviewTip, in.Pitfall, in.Tradeoff, in.SortOrder)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, nil
	}
	return r.getPatternCard(ctx, id)
}

func (r *Repository) ArchivePatternCard(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidatePatternCards()
	tag, err := r.db.Pool().Exec(ctx, `
		update public.pattern_cards
		set archived_at = now(), edited_by_admin_at = now(), updated_at = now()
		where id = $1 and archived_at is null and deleted_at is null`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *Repository) UnarchivePatternCard(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidatePatternCards()
	tag, err := r.db.Pool().Exec(ctx, `
		update public.pattern_cards
		set archived_at = null, edited_by_admin_at = now(), updated_at = now()
		where id = $1 and archived_at is not null and deleted_at is null`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *Repository) DeletePatternCard(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidatePatternCards()
	tag, err := r.db.Pool().Exec(ctx, `
		update public.pattern_cards
		set deleted_at = now(), edited_by_admin_at = now(), updated_at = now()
		where id = $1 and deleted_at is null`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *Repository) getPatternCard(ctx context.Context, id string) (*PatternCard, error) {
	var c PatternCard
	err := r.db.Pool().QueryRow(ctx, `
		select id, title, idea, coalesce(when_to_use, ''), coalesce(complexity, ''),
		       coalesce(real_world, ''), coalesce(interview_tip, ''),
		       coalesce(pitfall, ''), coalesce(tradeoff, ''), sort_order,
		       (archived_at is not null)
		from public.pattern_cards
		where id = $1 and deleted_at is null`, id).Scan(
		&c.ID, &c.Title, &c.Idea, &c.WhenToUse, &c.Complexity,
		&c.RealWorld, &c.InterviewTip, &c.Pitfall, &c.Tradeoff,
		&c.SortOrder, &c.Archived,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	return &c, nil
}
