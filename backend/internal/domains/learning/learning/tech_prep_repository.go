package learning

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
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
		Reviews:        []TechPrepReviewDTO{},
	}

	tx, err := r.db.Pool().BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return TechPrepStateResponse{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var catOrderRaw, studyPackRaw []byte
	var profileUpdated time.Time
	err = tx.QueryRow(ctx, `
select category_order, study_pack_items, updated_at
from learn.tech_prep_profiles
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
select skill_id, mastery, starred, flashcards_reviewed, incidents_solved, practiced_question_ids, notes, updated_at
from learn.tech_prep_skill_state
where profile_id = $1
order by updated_at desc, skill_id
limit $2`, uid, maxTechPrepSkillRows)
	if err != nil {
		return TechPrepStateResponse{}, err
	}
	for skillRows.Next() {
		var row TechPrepSkillStateDTO
		var practicedRaw []byte
		var updatedAt time.Time
		if err := skillRows.Scan(
			&row.SkillID, &row.Mastery, &row.Starred,
			&row.FlashcardsReviewed, &row.IncidentsSolved, &practicedRaw, &row.Notes, &updatedAt,
		); err != nil {
			skillRows.Close()
			return TechPrepStateResponse{}, err
		}
		if len(practicedRaw) > 0 {
			_ = json.Unmarshal(practicedRaw, &row.PracticedQuestionIDs)
		}
		if row.PracticedQuestionIDs == nil {
			row.PracticedQuestionIDs = []string{}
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
from learn.tech_prep_quiz_attempts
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

	if out.Reviews, err = listTechPrepReviews(ctx, tx, uid); err != nil {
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
insert into learn.tech_prep_profiles (profile_id, category_order, study_pack_items, updated_at)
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
	if state.PracticedQuestionIDs == nil {
		state.PracticedQuestionIDs = []string{}
	}
	practicedJSON, err := json.Marshal(state.PracticedQuestionIDs)
	if err != nil {
		return TechPrepSkillStateDTO{}, err
	}
	var updatedAt time.Time
	var practicedOut []byte
	err = r.db.Pool().QueryRow(ctx, `
insert into learn.tech_prep_skill_state (
    profile_id, skill_id, mastery, starred, flashcards_reviewed, incidents_solved, practiced_question_ids, notes, updated_at
) values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, now())
on conflict (profile_id, skill_id) do update set
    mastery = excluded.mastery,
    starred = excluded.starred,
    flashcards_reviewed = greatest(learn.tech_prep_skill_state.flashcards_reviewed, excluded.flashcards_reviewed),
    incidents_solved = greatest(learn.tech_prep_skill_state.incidents_solved, excluded.incidents_solved),
    practiced_question_ids = case
        when jsonb_array_length(excluded.practiced_question_ids) = 0 then learn.tech_prep_skill_state.practiced_question_ids
        else (
            select coalesce(jsonb_agg(distinct qid), '[]'::jsonb)
            from (
                select jsonb_array_elements_text(learn.tech_prep_skill_state.practiced_question_ids) as qid
                union
                select jsonb_array_elements_text(excluded.practiced_question_ids) as qid
            ) merged
        )
    end,
    notes = excluded.notes,
    updated_at = now()
returning flashcards_reviewed, incidents_solved, practiced_question_ids, updated_at`,
		uid, state.SkillID, state.Mastery, state.Starred,
		state.FlashcardsReviewed, state.IncidentsSolved, practicedJSON, state.Notes,
	).Scan(&state.FlashcardsReviewed, &state.IncidentsSolved, &practicedOut, &updatedAt)
	if err != nil {
		return TechPrepSkillStateDTO{}, err
	}
	state.PracticedQuestionIDs = []string{}
	if len(practicedOut) > 0 {
		_ = json.Unmarshal(practicedOut, &state.PracticedQuestionIDs)
	}
	state.UpdatedAt = updatedAt.UTC()
	return state, nil
}

func (r *Repository) SaveTechPrepQuestionPracticed(
	ctx context.Context, ownerID, skillID, questionID string, practiced bool,
) (TechPrepSkillStateDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return TechPrepSkillStateDTO{}, err
	}
	tx, err := r.db.Pool().BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return TechPrepSkillStateDTO{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var state TechPrepSkillStateDTO
	var practicedRaw []byte
	var updatedAt time.Time
	err = tx.QueryRow(ctx, `
insert into learn.tech_prep_skill_state (
    profile_id, skill_id, mastery, practiced_question_ids, updated_at
) values ($1, $2, case when $3 then 'studying' else 'not_started' end, '[]'::jsonb, now())
on conflict (profile_id, skill_id) do update set
    mastery = case
        when $3 and learn.tech_prep_skill_state.mastery = 'not_started' then 'studying'
        else learn.tech_prep_skill_state.mastery
    end,
    updated_at = now()
returning skill_id, mastery, starred, flashcards_reviewed, incidents_solved, practiced_question_ids, notes, updated_at`,
		uid, skillID, practiced,
	).Scan(
		&state.SkillID, &state.Mastery, &state.Starred,
		&state.FlashcardsReviewed, &state.IncidentsSolved,
		&practicedRaw, &state.Notes, &updatedAt,
	)
	if err != nil {
		return TechPrepSkillStateDTO{}, err
	}
	current := []string{}
	if len(practicedRaw) > 0 {
		_ = json.Unmarshal(practicedRaw, &current)
	}
	next := make([]string, 0, len(current)+1)
	found := false
	for _, id := range current {
		if id == questionID {
			found = true
			if practiced {
				next = append(next, id)
			}
			continue
		}
		next = append(next, id)
	}
	if practiced && !found && len(next) < maxTechPrepPracticedIDs {
		next = append(next, questionID)
	}
	nextJSON, err := json.Marshal(next)
	if err != nil {
		return TechPrepSkillStateDTO{}, err
	}
	err = tx.QueryRow(ctx, `
update learn.tech_prep_skill_state
set practiced_question_ids = $3::jsonb, updated_at = now()
where profile_id = $1 and skill_id = $2
returning updated_at`, uid, skillID, nextJSON).Scan(&updatedAt)
	if err != nil {
		return TechPrepSkillStateDTO{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return TechPrepSkillStateDTO{}, err
	}
	state.PracticedQuestionIDs = next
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
	defer func() { _ = tx.Rollback(ctx) }()

	var createdAt time.Time
	err = tx.QueryRow(ctx, `
insert into learn.tech_prep_quiz_attempts (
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
	var practicedRaw []byte
	var skillUpdatedAt time.Time
	err = tx.QueryRow(ctx, `
insert into learn.tech_prep_skill_state (
    profile_id, skill_id, mastery, flashcards_reviewed, incidents_solved, updated_at
) values ($1, $2, $3, $4, $5, now())
on conflict (profile_id, skill_id) do update set
    mastery = case
        when learn.tech_prep_skill_state.mastery = 'mastered' then 'mastered'
        when excluded.mastery = 'mastered' then 'mastered'
        when learn.tech_prep_skill_state.mastery = 'not_started' then 'studying'
        else learn.tech_prep_skill_state.mastery
    end,
    flashcards_reviewed = least($6, learn.tech_prep_skill_state.flashcards_reviewed + excluded.flashcards_reviewed),
    incidents_solved = least($7, learn.tech_prep_skill_state.incidents_solved + excluded.incidents_solved),
    updated_at = now()
returning skill_id, mastery, starred, flashcards_reviewed, incidents_solved, practiced_question_ids, notes, updated_at`,
		uid, attempt.SkillID, targetMastery, addCards, addIncidents,
		maxTechPrepFlashcardsCount, maxTechPrepIncidentsCount,
	).Scan(
		&updatedSkill.SkillID, &updatedSkill.Mastery, &updatedSkill.Starred,
		&updatedSkill.FlashcardsReviewed, &updatedSkill.IncidentsSolved,
		&practicedRaw, &updatedSkill.Notes, &skillUpdatedAt,
	)
	if err != nil {
		return TechPrepAttemptDTO{}, TechPrepSkillStatsDTO{}, nil, err
	}
	updatedSkill.PracticedQuestionIDs = []string{}
	if len(practicedRaw) > 0 {
		_ = json.Unmarshal(practicedRaw, &updatedSkill.PracticedQuestionIDs)
	}
	updatedSkill.UpdatedAt = skillUpdatedAt.UTC()

	var count int
	var bestPct int
	err = tx.QueryRow(ctx, `
select count(*)::int,
       coalesce(max(round((score::numeric * 100) / nullif(total, 0)))::int, 0)
from learn.tech_prep_quiz_attempts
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
