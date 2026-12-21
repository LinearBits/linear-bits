package content

import (
	"context"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (r *Repository) UpdateItem(ctx context.Context, id string, in ItemInput) (*ContentItem, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := checkContentRevision(ctx, tx, "items", id, in.ExpectedUpdatedAt); err != nil {
		return nil, err
	}
	if err := validateItemPlacement(ctx, tx, id, in); err != nil {
		return nil, err
	}
	var prevDifficulty string
	if in.Difficulty != nil {
		if scanErr := tx.QueryRow(ctx, `
select coalesce(p.difficulty, i.difficulty, '')
from public.items i
left join public.problems p on p.id = i.problem_id
where i.id = $1`, id).Scan(&prevDifficulty); scanErr != nil && !database.IsNoRows(scanErr) {
			return nil, scanErr
		}
	}
	row, err := r.db.Q.WithTx(tx).UpdateItem(ctx, postgres.UpdateItemParams{
		ID:                    id,
		CourseID:              database.OptionalText(nullableStr(in.CourseID)),
		TopicID:               database.OptionalText(in.TopicID),
		ProblemID:             database.OptionalText(in.ProblemID),
		Kind:                  database.OptionalText(in.Kind),
		Title:                 database.OptionalText(in.Title),
		Summary:               database.OptionalText(in.Summary),
		Difficulty:            database.OptionalText(in.Difficulty),
		EstimatedMinutes:      optionalInt32(in.EstimatedMinutes),
		Prereqs:               in.Prereqs,
		CurriculumRole:        database.OptionalText(in.CurriculumRole),
		RequiredForCompletion: optionalBool(in.RequiredForCompletion),
		SkillIds:              in.SkillIDs,
		LearningObjectives:    in.LearningObjectives,
		ContentVersion:        database.OptionalText(in.ContentVersion),
		PassPct:               optionalInt32(in.PassPct),
		SortOrder:             optionalInt32(in.SortOrder),
		Svg:                   database.OptionalText(in.Svg),
		Icon:                  database.OptionalText(in.Icon),
		LessonBody:            in.LessonBody,
	})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if in.Difficulty != nil && row.Kind == "problem" && row.ProblemID.Valid && strings.TrimSpace(row.ProblemID.String) != "" {
		if _, err := tx.Exec(ctx, `
update public.problems set difficulty = $1, updated_at = now()
where id = $2 and difficulty is distinct from $1`, *in.Difficulty, row.ProblemID.String); err != nil {
			return nil, err
		}
		if err := syncProblemDifficultyAccess(ctx, tx, row.ProblemID.String, prevDifficulty, *in.Difficulty); err != nil {
			return nil, err
		}
	}
	updatedAt, err := contentUpdatedAt(ctx, tx, "items", id)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return itemFromUpdateRow(row, updatedAt), nil
}

// ---- Problems ----

func (r *Repository) UpsertProblem(ctx context.Context, in ProblemInput) (*ContentProblem, error) {
	defer r.cache.invalidateCatalog()
	var extra any
	if len(in.Extra) > 0 {
		extra = []byte(in.Extra)
	}
	// One transaction for the whole write: every replace* below is
	// delete-then-reinsert, so a failure between steps would leave the problem
	// stripped of its tags or solutions with nothing to restore them.
	tx, err := r.beginCreateTx(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := ensureContentIDFree(ctx, tx, "problems", in.ID); err != nil {
		return nil, err
	}
	qtx := r.db.Q.WithTx(tx)

	_, err = qtx.UpsertProblem(ctx, problemUpsertParams(in, extra))
	if err != nil {
		return nil, err
	}
	if err := setProblemGist(ctx, tx, in.ID, in.Gist); err != nil {
		return nil, err
	}
	if err := replaceProblemTags(ctx, qtx, in.ID, in.Tags); err != nil {
		return nil, err
	}
	if in.Solutions != nil {
		if err := replaceProblemSolutions(ctx, qtx, in.ID, in.Solutions); err != nil {
			return nil, err
		}
	}
	if in.Animations != nil {
		if err := replaceProblemAnimations(ctx, qtx, in.ID, in.Animations); err != nil {
			return nil, err
		}
	}
	// Only POST /api/content/problems reaches this, and ensureContentIDFree
	// refused an existing id, so the row is new: it follows explicit Access or
	// defaults from Difficulty (Easy -> Free, non-Easy -> Pro).
	if err := applyNewProblemAccess(ctx, tx, in.ID, in.Access, optionalDifficultyValue(in.Difficulty)); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return r.AdminContentProblemByID(ctx, in.ID)
}

func (r *Repository) UpdateProblem(ctx context.Context, id string, in ProblemInput) (*ContentProblem, error) {
	defer r.cache.invalidateCatalog()
	var extra []byte
	if len(in.Extra) > 0 {
		extra = []byte(in.Extra)
	}
	// See UpsertProblem: the replace* steps delete before they reinsert, so they
	// must share one transaction with the problem row update.
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := checkContentRevision(ctx, tx, "problems", id, in.ExpectedUpdatedAt); err != nil {
		return nil, err
	}
	var prevDifficulty string
	if in.Difficulty != nil {
		if scanErr := tx.QueryRow(ctx, `select coalesce(difficulty, '') from public.problems where id = $1`, id).Scan(&prevDifficulty); scanErr != nil && !database.IsNoRows(scanErr) {
			return nil, scanErr
		}
	}
	qtx := r.db.Q.WithTx(tx)

	_, err = qtx.UpdateProblem(ctx, problemUpdateParams(id, in, extra))
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if in.Difficulty != nil {
		if _, err := tx.Exec(ctx, `
update public.items set difficulty = $1, updated_at = now()
where problem_id = $2 and kind = 'problem' and difficulty is distinct from $1`, *in.Difficulty, id); err != nil {
			return nil, err
		}
		if err := syncProblemDifficultyAccess(ctx, tx, id, prevDifficulty, *in.Difficulty); err != nil {
			return nil, err
		}
	}
	if err := setProblemGist(ctx, tx, id, in.Gist); err != nil {
		return nil, err
	}
	if in.Tags != nil {
		if err := replaceProblemTags(ctx, qtx, id, in.Tags); err != nil {
			return nil, err
		}
	}
	if in.Solutions != nil {
		if err := replaceProblemSolutions(ctx, qtx, id, in.Solutions); err != nil {
			return nil, err
		}
	}
	if in.Animations != nil {
		if err := replaceProblemAnimations(ctx, qtx, id, in.Animations); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return r.AdminContentProblemByID(ctx, id)
}

func setProblemGist(ctx context.Context, tx pgx.Tx, id string, gist *string) error {
	if gist == nil {
		return nil
	}
	_, err := tx.Exec(ctx,
		`update public.problems set gist = nullif($2, ''), updated_at = now() where id = $1`,
		id, strings.TrimSpace(*gist))
	return err
}

func replaceProblemTags(ctx context.Context, q *postgres.Queries, problemID string, tags []string) error {
	if tags == nil {
		return nil
	}
	if err := q.ClearProblemTags(ctx, problemID); err != nil {
		return err
	}
	for _, tag := range tags {
		if tag == "" {
			continue
		}
		if err := q.UpsertTag(ctx, postgres.UpsertTagParams{
			ID:    tag,
			Label: pgtype.Text{String: tag, Valid: true},
		}); err != nil {
			return err
		}
		if err := q.SetProblemTags(ctx, postgres.SetProblemTagsParams{
			ProblemID: problemID,
			TagID:     tag,
		}); err != nil {
			return err
		}
	}
	return nil
}

func replaceProblemSolutions(ctx context.Context, q *postgres.Queries, problemID string, sols []ContentSolution) error {
	if err := q.ClearProblemSolutions(ctx, problemID); err != nil {
		return err
	}
	for i, sol := range sols {
		lang := sol.Language
		file := sol.File
		if file == "" {
			file = "solution"
		}
		primary := sol.IsPrimary
		sort := i
		if sol.SortOrder != 0 {
			sort = sol.SortOrder
		}
		if _, err := q.UpsertSolution(ctx, postgres.UpsertSolutionParams{
			ProblemID:             problemID,
			Language:              optionalStringIface(&lang),
			File:                  optionalStringIface(&file),
			Code:                  sol.Code,
			IsPrimary:             primary,
			SortOrder:             optionalInt32Iface(&sort),
			MethodSummary:         sol.MethodSummary,
			MethodTimeComplexity:  sol.MethodTimeComplexity,
			MethodSpaceComplexity: sol.MethodSpaceComplexity,
			ApproachID:            sol.ApproachID,
			ApproachLabel:         sol.ApproachLabel,
		}); err != nil {
			return err
		}
	}
	return nil
}

func replaceProblemAnimations(ctx context.Context, q *postgres.Queries, problemID string, anims []ProblemAnimation) error {
	if err := q.ClearProblemAnimations(ctx, problemID); err != nil {
		return err
	}
	for i, a := range anims {
		animationID := a.AnimationID
		if animationID == "" {
			continue
		}
		sort := i
		if a.SortOrder != 0 {
			sort = a.SortOrder
		}
		if err := q.UpsertProblemAnimation(ctx, postgres.UpsertProblemAnimationParams{
			ProblemID:   problemID,
			AnimationID: animationID,
			Label:       database.OptionalText(nullableStr(a.Label)),
			IsDefault:   a.IsDefault,
			SortOrder:   sort,
		}); err != nil {
			return err
		}
	}
	return nil
}

// ---- Questions ----

// UpsertQuestion backs the create endpoint only: it refuses an id that exists.
func (r *Repository) UpsertQuestion(ctx context.Context, in QuestionInput) (*ContentQuestion, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.beginCreateTx(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := ensureContentIDFree(ctx, tx, "quiz_questions", in.ID); err != nil {
		return nil, err
	}
	qtx := r.db.Q.WithTx(tx)

	row, err := qtx.UpsertQuizQuestion(ctx, postgres.UpsertQuizQuestionParams{
		ID:         in.ID,
		ProblemID:  database.OptionalText(in.ProblemID),
		Prompt:     in.Prompt,
		Explain:    database.OptionalText(in.Explain),
		SortOrder:  optionalInt32Iface(in.SortOrder),
		Difficulty: database.OptionalText(in.Difficulty),
	})
	if err != nil {
		return nil, err
	}
	q := &ContentQuestion{
		ID: row.ID, Prompt: row.Prompt, Explain: row.Explain,
		SortOrder: int(row.SortOrder), Archived: row.Archived, Difficulty: row.Difficulty,
		Choices: []ContentChoice{},
	}
	if in.Choices != nil {
		if err := replaceChoices(ctx, qtx, in.ID, in.Choices); err != nil {
			return nil, err
		}
	}
	choices, err := loadQuestionChoices(ctx, qtx, in.ID)
	if err != nil {
		return nil, err
	}
	q.Choices = choices
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return q, nil
}

func (r *Repository) UpdateQuestion(ctx context.Context, id string, in QuestionInput) (*ContentQuestion, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	qtx := r.db.Q.WithTx(tx)

	row, err := qtx.UpdateQuizQuestion(ctx, postgres.UpdateQuizQuestionParams{
		ID:         id,
		Prompt:     database.OptionalText(nullableStr(in.Prompt)),
		Explain:    database.OptionalText(in.Explain),
		SortOrder:  optionalInt32(in.SortOrder),
		ProblemID:  database.OptionalText(in.ProblemID),
		Difficulty: database.OptionalText(in.Difficulty),
	})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	q := &ContentQuestion{
		ID: row.ID, Prompt: row.Prompt, Explain: row.Explain,
		SortOrder: int(row.SortOrder), Archived: row.Archived, Difficulty: row.Difficulty,
		Choices: []ContentChoice{},
	}
	if in.Choices != nil {
		if err := replaceChoices(ctx, qtx, id, in.Choices); err != nil {
			return nil, err
		}
	}
	choices, err := loadQuestionChoices(ctx, qtx, id)
	if err != nil {
		return nil, err
	}
	q.Choices = choices
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return q, nil
}

func replaceChoices(ctx context.Context, q *postgres.Queries, questionID string, choices []ContentChoice) error {
	if err := q.ClearQuizChoices(ctx, questionID); err != nil {
		return err
	}
	for i, ch := range choices {
		cid := ch.ID
		if cid == "" {
			cid = questionID + "#" + strconv.Itoa(i)
		}
		correct := ch.IsCorrect
		sort := i
		if ch.SortOrder != 0 {
			sort = ch.SortOrder
		}
		if _, err := q.UpsertQuizChoice(ctx, postgres.UpsertQuizChoiceParams{
			ID:         cid,
			QuestionID: questionID,
			Label:      ch.Label,
			IsCorrect:  correct,
			SortOrder:  optionalInt32Iface(&sort),
		}); err != nil {
			if database.IsNoRows(err) {
				return errQuizChoiceIDConflict
			}
			return err
		}
	}
	return nil
}
