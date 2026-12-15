package learning

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

func scorePercent(score, total int) int {
	if total <= 0 {
		return 0
	}
	return clampPct(int(math.Round(float64(score) * 100 / float64(total))))
}

func (r *Repository) GetTechPrepState(ctx context.Context, ownerID string) (TechPrepStateResponse, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return TechPrepStateResponse{}, err
	}
	out := TechPrepStateResponse{
		Profile: TechPrepProfileDTO{
			CategoryOrder:  []string{},
			StudyPackItems: []TechStudyPackItemDTO{},
		},
		Skills:         []TechPrepSkillStateDTO{},
		RecentAttempts: []TechPrepAttemptDTO{},
		StatsBySkill:   map[string]TechPrepSkillStatsDTO{},
	}

	tx, err := r.db.Pool().BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return TechPrepStateResponse{}, err
	}
	defer tx.Rollback(ctx)

	var catOrderRaw, studyPackRaw []byte
	var profileUpdated time.Time
	err = tx.QueryRow(ctx, `
select category_order, study_pack_items, updated_at
from public.tech_prep_profiles
where profile_id = $1`, uid).Scan(&catOrderRaw, &studyPackRaw, &profileUpdated)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return TechPrepStateResponse{}, err
	}
	if err == nil {
		if len(catOrderRaw) > 0 {
			_ = json.Unmarshal(catOrderRaw, &out.Profile.CategoryOrder)
		}
		if len(studyPackRaw) > 0 {
			_ = json.Unmarshal(studyPackRaw, &out.Profile.StudyPackItems)
		}
		if out.Profile.CategoryOrder == nil {
			out.Profile.CategoryOrder = []string{}
		}
		if out.Profile.StudyPackItems == nil {
			out.Profile.StudyPackItems = []TechStudyPackItemDTO{}
		}
		ts := profileUpdated.UTC()
		out.Profile.UpdatedAt = &ts
	}

	skillRows, err := tx.Query(ctx, `
select skill_id, mastery, starred, flashcards_reviewed, incidents_solved, notes, updated_at
from public.tech_prep_skill_state
where profile_id = $1
order by updated_at desc, skill_id
limit $2`, uid, maxTechPrepSkillRows)
	if err != nil {
		return TechPrepStateResponse{}, err
	}
	for skillRows.Next() {
		var row TechPrepSkillStateDTO
		var updatedAt time.Time
		if err := skillRows.Scan(
			&row.SkillID, &row.Mastery, &row.Starred,
			&row.FlashcardsReviewed, &row.IncidentsSolved, &row.Notes, &updatedAt,
		); err != nil {
			skillRows.Close()
			return TechPrepStateResponse{}, err
		}
		row.UpdatedAt = updatedAt.UTC()
		out.Skills = append(out.Skills, row)
	}
	skillRows.Close()
	if err := skillRows.Err(); err != nil {
		return TechPrepStateResponse{}, err
	}

	attemptRows, err := tx.Query(ctx, `
select id::text, skill_id, mode, score, total, duration_seconds, created_at
from public.tech_prep_quiz_attempts
where profile_id = $1
order by created_at desc
limit $2`, uid, maxTechPrepRecentAttempts)
	if err != nil {
		return TechPrepStateResponse{}, err
	}
	for attemptRows.Next() {
		var row TechPrepAttemptDTO
		var createdAt time.Time
		if err := attemptRows.Scan(
			&row.ID, &row.SkillID, &row.Mode,
			&row.Score, &row.Total, &row.DurationSeconds, &createdAt,
		); err != nil {
			attemptRows.Close()
			return TechPrepStateResponse{}, err
		}
		row.CreatedAt = createdAt.UTC()
		out.RecentAttempts = append(out.RecentAttempts, row)

		pct := scorePercent(row.Score, row.Total)
		st, exists := out.StatsBySkill[row.SkillID]
		if !exists {
			ts := row.CreatedAt
			st = TechPrepSkillStatsDTO{
				SkillID:        row.SkillID,
				AttemptCount:   1,
				BestScorePct:   pct,
				LatestScorePct: pct,
				LastAttemptAt:  &ts,
			}
		} else {
			st.AttemptCount++
			if pct > st.BestScorePct {
				st.BestScorePct = pct
			}
		}
		out.StatsBySkill[row.SkillID] = st
	}
	attemptRows.Close()
	if err := attemptRows.Err(); err != nil {
		return TechPrepStateResponse{}, err
	}

	return out, nil
}

func (r *Repository) UpsertTechPrepProfile(
	ctx context.Context, ownerID string, profile TechPrepProfileDTO,
) (TechPrepProfileDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return TechPrepProfileDTO{}, err
	}
	if profile.CategoryOrder == nil {
		profile.CategoryOrder = []string{}
	}
	if profile.StudyPackItems == nil {
		profile.StudyPackItems = []TechStudyPackItemDTO{}
	}
	catJSON, err := json.Marshal(profile.CategoryOrder)
	if err != nil {
		return TechPrepProfileDTO{}, err
	}
	packJSON, err := json.Marshal(profile.StudyPackItems)
	if err != nil {
		return TechPrepProfileDTO{}, err
	}
	var updatedAt time.Time
	err = r.db.Pool().QueryRow(ctx, `
insert into public.tech_prep_profiles (profile_id, category_order, study_pack_items, updated_at)
values ($1, $2::jsonb, $3::jsonb, now())
on conflict (profile_id) do update set
    category_order = excluded.category_order,
    study_pack_items = excluded.study_pack_items,
    updated_at = now()
returning updated_at`, uid, catJSON, packJSON).Scan(&updatedAt)
	if err != nil {
		return TechPrepProfileDTO{}, err
	}
	ts := updatedAt.UTC()
	profile.UpdatedAt = &ts
	return profile, nil
}

func (r *Repository) UpsertTechPrepSkillState(
	ctx context.Context, ownerID string, state TechPrepSkillStateDTO,
) (TechPrepSkillStateDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return TechPrepSkillStateDTO{}, err
	}
	var updatedAt time.Time
	err = r.db.Pool().QueryRow(ctx, `
insert into public.tech_prep_skill_state (
    profile_id, skill_id, mastery, starred, flashcards_reviewed, incidents_solved, notes, updated_at
) values ($1, $2, $3, $4, $5, $6, $7, now())
on conflict (profile_id, skill_id) do update set
    mastery = excluded.mastery,
    starred = excluded.starred,
    flashcards_reviewed = greatest(public.tech_prep_skill_state.flashcards_reviewed, excluded.flashcards_reviewed),
    incidents_solved = greatest(public.tech_prep_skill_state.incidents_solved, excluded.incidents_solved),
    notes = excluded.notes,
    updated_at = now()
returning flashcards_reviewed, incidents_solved, updated_at`,
		uid, state.SkillID, state.Mastery, state.Starred,
		state.FlashcardsReviewed, state.IncidentsSolved, state.Notes,
	).Scan(&state.FlashcardsReviewed, &state.IncidentsSolved, &updatedAt)
	if err != nil {
		return TechPrepSkillStateDTO{}, err
	}
	state.UpdatedAt = updatedAt.UTC()
	return state, nil
}

func (r *Repository) InsertTechPrepAttempt(
	ctx context.Context, ownerID string, attempt TechPrepAttemptDTO,
) (TechPrepAttemptDTO, TechPrepSkillStatsDTO, *TechPrepSkillStateDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return TechPrepAttemptDTO{}, TechPrepSkillStatsDTO{}, nil, err
	}
	tx, err := r.db.Pool().BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return TechPrepAttemptDTO{}, TechPrepSkillStatsDTO{}, nil, err
	}
	defer tx.Rollback(ctx)

	var createdAt time.Time
	err = tx.QueryRow(ctx, `
insert into public.tech_prep_quiz_attempts (
    profile_id, skill_id, mode, score, total, duration_seconds
) values ($1, $2, $3, $4, $5, $6)
returning id::text, created_at`,
		uid, attempt.SkillID, attempt.Mode, attempt.Score, attempt.Total, attempt.DurationSeconds,
	).Scan(&attempt.ID, &createdAt)
	if err != nil {
		return TechPrepAttemptDTO{}, TechPrepSkillStatsDTO{}, nil, err
	}
	attempt.CreatedAt = createdAt.UTC()

	pct := scorePercent(attempt.Score, attempt.Total)
	targetMastery := techPrepMasteryStudying
	if attempt.Mode == techPrepModeQuiz && pct >= 85 {
		targetMastery = techPrepMasteryMastered
	}
	addCards := 0
	addIncidents := 0
	if attempt.Mode == techPrepModeFlashcard {
		addCards = attempt.Total
	} else if attempt.Mode == techPrepModeIncident {
		addIncidents = attempt.Score
	}

	var updatedSkill TechPrepSkillStateDTO
	var skillUpdatedAt time.Time
	err = tx.QueryRow(ctx, `
insert into public.tech_prep_skill_state (
    profile_id, skill_id, mastery, flashcards_reviewed, incidents_solved, updated_at
) values ($1, $2, $3, $4, $5, now())
on conflict (profile_id, skill_id) do update set
    mastery = case
        when public.tech_prep_skill_state.mastery = 'mastered' then 'mastered'
        when excluded.mastery = 'mastered' then 'mastered'
        when public.tech_prep_skill_state.mastery = 'not_started' then 'studying'
        else public.tech_prep_skill_state.mastery
    end,
    flashcards_reviewed = least($6, public.tech_prep_skill_state.flashcards_reviewed + excluded.flashcards_reviewed),
    incidents_solved = least($7, public.tech_prep_skill_state.incidents_solved + excluded.incidents_solved),
    updated_at = now()
returning skill_id, mastery, starred, flashcards_reviewed, incidents_solved, notes, updated_at`,
		uid, attempt.SkillID, targetMastery, addCards, addIncidents,
		maxTechPrepFlashcardsCount, maxTechPrepIncidentsCount,
	).Scan(
		&updatedSkill.SkillID, &updatedSkill.Mastery, &updatedSkill.Starred,
		&updatedSkill.FlashcardsReviewed, &updatedSkill.IncidentsSolved,
		&updatedSkill.Notes, &skillUpdatedAt,
	)
	if err != nil {
		return TechPrepAttemptDTO{}, TechPrepSkillStatsDTO{}, nil, err
	}
	updatedSkill.UpdatedAt = skillUpdatedAt.UTC()

	var count int
	var bestPct int
	err = tx.QueryRow(ctx, `
select count(*)::int,
       coalesce(max(round((score::numeric * 100) / nullif(total, 0)))::int, 0)
from public.tech_prep_quiz_attempts
where profile_id = $1 and skill_id = $2`, uid, attempt.SkillID).Scan(&count, &bestPct)
	if err != nil {
		return TechPrepAttemptDTO{}, TechPrepSkillStatsDTO{}, nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return TechPrepAttemptDTO{}, TechPrepSkillStatsDTO{}, nil, err
	}
	ts := attempt.CreatedAt
	stats := TechPrepSkillStatsDTO{
		SkillID:        attempt.SkillID,
		AttemptCount:   count,
		BestScorePct:   clampPct(bestPct),
		LatestScorePct: pct,
		LastAttemptAt:  &ts,
	}
	return attempt, stats, &updatedSkill, nil
}
