package learning

import (
	"context"
	"encoding/json"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func decodeStringSlice(raw []byte) []string {
	if len(raw) == 0 {
		return []string{}
	}
	var out []string
	if err := json.Unmarshal(raw, &out); err != nil || out == nil {
		return []string{}
	}
	return out
}

func (r *Repository) ListCompanyInterviewPlaybooks(ctx context.Context) ([]CompanyInterviewPlaybookDTO, error) {
	tx, err := r.db.Pool().BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	pbRows, err := tx.Query(ctx, `
select company_id, company_name, headline, process_summary, typical_timeline, plan_template_id
from learn.company_interview_playbooks
order by company_name`)
	if err != nil {
		return nil, err
	}
	playbooks := make([]CompanyInterviewPlaybookDTO, 0, 16)
	indexByCompany := make(map[string]int, 16)
	for pbRows.Next() {
		var pb CompanyInterviewPlaybookDTO
		if err := pbRows.Scan(
			&pb.CompanyID, &pb.CompanyName, &pb.Headline,
			&pb.ProcessSummary, &pb.TypicalTimeline, &pb.PlanTemplateID,
		); err != nil {
			pbRows.Close()
			return nil, err
		}
		pb.Rounds = []CompanyInterviewRoundDTO{}
		indexByCompany[pb.CompanyID] = len(playbooks)
		playbooks = append(playbooks, pb)
	}
	pbRows.Close()
	if err := pbRows.Err(); err != nil {
		return nil, err
	}

	roundRows, err := tx.Query(ctx, `
select id, company_id, level, sort_order, title, round_kind, duration_minutes,
       summary, high_cut, high_cut_reason, what_it_tests, candidate_tips,
       skill_ids, course_slugs
from learn.company_interview_rounds
order by company_id,
         case level when 'junior' then 1 when 'mid' then 2 else 3 end,
         sort_order`)
	if err != nil {
		return nil, err
	}
	for roundRows.Next() {
		var round CompanyInterviewRoundDTO
		var whatRaw, tipsRaw, skillsRaw, coursesRaw []byte
		if err := roundRows.Scan(
			&round.ID, &round.CompanyID, &round.Level, &round.SortOrder,
			&round.Title, &round.RoundKind, &round.DurationMinutes,
			&round.Summary, &round.HighCut, &round.HighCutReason,
			&whatRaw, &tipsRaw, &skillsRaw, &coursesRaw,
		); err != nil {
			roundRows.Close()
			return nil, err
		}
		round.WhatItTests = decodeStringSlice(whatRaw)
		round.CandidateTips = decodeStringSlice(tipsRaw)
		round.SkillIDs = decodeStringSlice(skillsRaw)
		round.CourseSlugs = decodeStringSlice(coursesRaw)
		if idx, ok := indexByCompany[round.CompanyID]; ok {
			playbooks[idx].Rounds = append(playbooks[idx].Rounds, round)
		}
	}
	roundRows.Close()
	if err := roundRows.Err(); err != nil {
		return nil, err
	}
	return playbooks, nil
}

func (r *Repository) ListCompanyLoopProgress(
	ctx context.Context, ownerID string,
) (map[string]CompanyLoopProgressDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
select company_id, target_level, completed_round_ids, notes, updated_at
from learn.company_loop_progress
where profile_id = $1`, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string]CompanyLoopProgressDTO)
	for rows.Next() {
		var row CompanyLoopProgressDTO
		var roundsRaw []byte
		var updatedAt time.Time
		if err := rows.Scan(
			&row.CompanyID, &row.TargetLevel, &roundsRaw, &row.Notes, &updatedAt,
		); err != nil {
			return nil, err
		}
		row.CompletedRoundIDs = decodeStringSlice(roundsRaw)
		row.UpdatedAt = updatedAt.UTC()
		out[row.CompanyID] = row
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

func (r *Repository) CompanyExistsAndRoundLevels(
	ctx context.Context, companyID string,
) (bool, map[string]string, error) {
	var exists bool
	if err := r.db.Pool().QueryRow(ctx, `
select exists(select 1 from learn.company_interview_playbooks where company_id = $1)`,
		companyID).Scan(&exists); err != nil {
		return false, nil, err
	}
	if !exists {
		return false, nil, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select id, level from learn.company_interview_rounds where company_id = $1`, companyID)
	if err != nil {
		return false, nil, err
	}
	defer rows.Close()
	levels := make(map[string]string)
	for rows.Next() {
		var id, level string
		if err := rows.Scan(&id, &level); err != nil {
			return false, nil, err
		}
		levels[id] = level
	}
	if err := rows.Err(); err != nil {
		return false, nil, err
	}
	return true, levels, nil
}

func (r *Repository) UpsertCompanyLoopProgress(
	ctx context.Context, ownerID string, progress CompanyLoopProgressDTO,
) (CompanyLoopProgressDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return CompanyLoopProgressDTO{}, err
	}
	if progress.CompletedRoundIDs == nil {
		progress.CompletedRoundIDs = []string{}
	}
	roundsJSON, err := json.Marshal(progress.CompletedRoundIDs)
	if err != nil {
		return CompanyLoopProgressDTO{}, err
	}
	var updatedAt time.Time
	err = r.db.Pool().QueryRow(ctx, `
insert into learn.company_loop_progress (
    profile_id, company_id, target_level, completed_round_ids, notes, updated_at
) values ($1, $2, $3, $4::jsonb, $5, now())
on conflict (profile_id, company_id) do update set
    target_level = excluded.target_level,
    completed_round_ids = excluded.completed_round_ids,
    notes = excluded.notes,
    updated_at = now()
returning updated_at`,
		uid, progress.CompanyID, progress.TargetLevel, roundsJSON, progress.Notes,
	).Scan(&updatedAt)
	if err != nil {
		return CompanyLoopProgressDTO{}, err
	}
	progress.UpdatedAt = updatedAt.UTC()
	return progress, nil
}
