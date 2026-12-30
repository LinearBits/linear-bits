package content

import (
	"context"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/safe"
)

func (r *Repository) ContentProblemByID(ctx context.Context, id string) (*ContentProblem, error) {
	return r.loadProblem(ctx, id, false, true)
}

// ContentProblemByIDWithSecrets loads a public problem, optionally skipping
// solution source and quiz payloads when the caller already knows they will be
// redacted by paywall gating.
func (r *Repository) ContentProblemByIDWithSecrets(ctx context.Context, id string, includeSecrets bool) (*ContentProblem, error) {
	return r.loadProblem(ctx, id, false, includeSecrets)
}

// ContentProblemByCanonicalIDWithSecrets loads a public problem whose id is
// already a problems row id (after canonicalProblemRef). Skipping the alias
// lookup saves a round-trip on every studio open.
func (r *Repository) ContentProblemByCanonicalIDWithSecrets(ctx context.Context, problemID string, includeSecrets bool) (*ContentProblem, error) {
	if strings.TrimSpace(problemID) == "" {
		return nil, nil
	}
	return r.loadProblemRow(ctx, problemID, false, includeSecrets, false)
}

// ContentProblemBriefByCanonicalID loads the statement fields only — no svg,
// extra, tags, animations, solutions, or quiz. Studio open uses this so the
// brief is not blocked on the heavy columns or the paid-body queries.
func (r *Repository) ContentProblemBriefByCanonicalID(ctx context.Context, problemID string) (*ContentProblem, error) {
	if strings.TrimSpace(problemID) == "" {
		return nil, nil
	}
	return r.loadProblemRow(ctx, problemID, false, false, true)
}

func (r *Repository) AdminContentProblemByID(ctx context.Context, id string) (*ContentProblem, error) {
	return r.loadProblem(ctx, id, true, true)
}

// PublicItemIDsByProblemID returns published, non-archived item ids that reference
// the problem. Used to apply item paywalls when the client omits itemId.
func (r *Repository) PublicItemIDsByProblemID(ctx context.Context, problemID string) ([]string, error) {
	problemID = strings.TrimSpace(problemID)
	if problemID == "" {
		return nil, nil
	}
	byProblem, err := r.PublicItemIDsByProblemIDs(ctx, []string{problemID})
	if err != nil {
		return nil, err
	}
	return byProblem[problemID], nil
}

// ResolveProblemContentID maps a problems.id or a catalog items.id that
// references a problem onto the problems row id. Studio deep-links use the
// curated item id (e.g. "dijkstra") while content lives under the imported
// problem id (e.g. "imp-6-find-shortest-path-with-dijkstra-s").
func (r *Repository) ResolveProblemContentID(ctx context.Context, id string) (string, error) {
	id = strings.TrimSpace(id)
	if id == "" {
		return "", nil
	}
	var problemID string
	err := r.db.Pool().QueryRow(ctx, `
		select id from learn.problems where id = $1
		union all
		select nullif(btrim(problem_id), '') from learn.items
		 where id = $1 and problem_id is not null and btrim(problem_id) <> ''
		limit 1`, id).Scan(&problemID)
	if database.IsNoRows(err) {
		return id, nil
	}
	if err != nil {
		return "", err
	}
	if strings.TrimSpace(problemID) == "" {
		return id, nil
	}
	return problemID, nil
}

// ResolveProblemContentIDs is the batch form of ResolveProblemContentID: one
// round-trip for every requested alias. Missing rows map back to the original
// id, matching the single-id helper.
func (r *Repository) ResolveProblemContentIDs(ctx context.Context, ids []string) (map[string]string, error) {
	uniq := dedupeNonEmptyIDs(ids)
	out := make(map[string]string, len(uniq))
	for _, id := range uniq {
		out[id] = id
	}
	if len(uniq) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select q.id,
       coalesce(p.id, nullif(btrim(i.problem_id), ''), q.id) as resolved
  from unnest($1::text[]) as q(id)
  left join learn.problems p on p.id = q.id
  left join learn.items i
    on i.id = q.id
   and i.problem_id is not null
   and btrim(i.problem_id) <> ''`, uniq)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var requested, resolved string
		if err := rows.Scan(&requested, &resolved); err != nil {
			return nil, err
		}
		resolved = strings.TrimSpace(resolved)
		if resolved == "" {
			resolved = requested
		}
		out[requested] = resolved
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

func (r *Repository) loadProblem(ctx context.Context, id string, admin, includeSecrets bool) (*ContentProblem, error) {
	problemID, err := r.ResolveProblemContentID(ctx, id)
	if err != nil {
		return nil, err
	}
	if problemID == "" {
		return nil, nil
	}
	return r.loadProblemRow(ctx, problemID, admin, includeSecrets, false)
}

func (r *Repository) loadAdminProblemHeader(ctx context.Context, problemID string, updatedAt *time.Time) (*ContentProblem, error) {
	row, err := r.q.AdminContentProblemByID(ctx, problemID)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	p := ContentProblem{
		ID: row.ID, Title: row.Title, Difficulty: row.Difficulty,
		Summary: row.Summary, Pattern: row.Pattern, Visual: row.Visual,
		TimeComplexity: row.TimeComplexity, SpaceComplexity: row.SpaceComplexity,
		SourceURL: row.SourceUrl, Narrative: row.Narrative,
		RegionID: row.RegionID, RegionTitle: row.RegionTitle,
		Svg: row.Svg, Icon: row.Icon, PluginID: row.PluginID,
		Extra: rawOrNil(row.Extra), Archived: row.Archived,
		Tags: []string{}, Solutions: []ContentSolution{}, Quiz: []ContentQuestion{},
		UpdatedAt: updatedAt,
	}
	// Admin path still uses a separate gist lookup (column optional on older DBs).
	var gist string
	if err := r.db.Pool().QueryRow(ctx,
		`select coalesce(gist, '') from learn.problems where id = $1`, problemID,
	).Scan(&gist); err == nil {
		p.Gist = gist
	}
	return &p, nil
}

func (r *Repository) loadPublicProblemStatementHeader(ctx context.Context, problemID string) (*ContentProblem, error) {
	row, err := r.q.ContentProblemStatementByID(ctx, problemID)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &ContentProblem{
		ID: row.ID, Title: row.Title, Difficulty: row.Difficulty,
		Summary: row.Summary, Pattern: row.Pattern, Visual: row.Visual,
		TimeComplexity: row.TimeComplexity, SpaceComplexity: row.SpaceComplexity,
		SourceURL: row.SourceUrl, Narrative: row.Narrative,
		RegionID: row.RegionID, RegionTitle: row.RegionTitle,
		Icon: row.Icon, PluginID: row.PluginID, Gist: row.Gist,
		Archived: row.Archived,
		Tags:     []string{}, Solutions: []ContentSolution{}, Quiz: []ContentQuestion{},
	}, nil
}

func (r *Repository) loadPublicProblemHeader(ctx context.Context, problemID string) (*ContentProblem, error) {
	row, err := r.q.ContentProblemByID(ctx, problemID)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &ContentProblem{
		ID: row.ID, Title: row.Title, Difficulty: row.Difficulty,
		Summary: row.Summary, Pattern: row.Pattern, Visual: row.Visual,
		TimeComplexity: row.TimeComplexity, SpaceComplexity: row.SpaceComplexity,
		SourceURL: row.SourceUrl, Narrative: row.Narrative,
		RegionID: row.RegionID, RegionTitle: row.RegionTitle,
		Svg: row.Svg, Icon: row.Icon, PluginID: row.PluginID, Gist: row.Gist,
		Extra: rawOrNil(row.Extra), Archived: row.Archived,
		Tags: []string{}, Solutions: []ContentSolution{}, Quiz: []ContentQuestion{},
	}, nil
}

func (r *Repository) populateProblemDetails(ctx context.Context, p *ContentProblem, problemID string, admin, includeSecrets bool) error {
	// Tags + animations (and secrets when allowed) are independent after the
	// header row — fetch them concurrently so open-problem TTFB is one RTT
	// cluster instead of 5–7 serial round-trips.
	type qSrc struct {
		ID, Prompt, Explain, Difficulty string
		SortOrder                       int32
		Archived                        bool
	}
	var (
		tags      []string
		anims     []ProblemAnimation
		sols      []sqlcgen.ContentProblemSolutionsRow
		questions []qSrc
		choices   []sqlcgen.LearnQuizChoice
	)
	g, _ := safe.NewErrGroup(ctx)
	g.Go("content.problem_tags", func(gctx context.Context) error {
		var err error
		tags, err = r.q.ContentProblemTags(gctx, problemID)
		return err
	})
	g.Go("content.problem_animations", func(gctx context.Context) error {
		var err error
		anims, err = r.problemAnimations(gctx, problemID)
		return err
	})
	if includeSecrets {
		g.Go("content.problem_solutions", func(gctx context.Context) error {
			var err error
			sols, err = r.q.ContentProblemSolutions(gctx, problemID)
			return err
		})
		g.Go("content.problem_quiz_questions", func(gctx context.Context) error {
			pid := pgtype.Text{String: problemID, Valid: true}
			if admin {
				aq, err := r.q.AdminContentProblemQuizQuestions(gctx, pid)
				if err != nil {
					return err
				}
				for _, qq := range aq {
					questions = append(questions, qSrc{
						ID: qq.ID, Prompt: qq.Prompt, Explain: qq.Explain,
						SortOrder: qq.SortOrder, Archived: qq.Archived, Difficulty: qq.Difficulty,
					})
				}
				return nil
			}
			qq, err := r.q.ContentProblemQuizQuestions(gctx, pid)
			if err != nil {
				return err
			}
			for _, q := range qq {
				questions = append(questions, qSrc{
					ID: q.ID, Prompt: q.Prompt, Explain: q.Explain,
					SortOrder: q.SortOrder, Archived: q.Archived, Difficulty: q.Difficulty,
				})
			}
			return nil
		})
		g.Go("content.problem_quiz_choices", func(gctx context.Context) error {
			pid := pgtype.Text{String: problemID, Valid: true}
			var err error
			if admin {
				choices, err = r.q.AdminContentProblemQuizChoices(gctx, pid)
			} else {
				choices, err = r.q.ContentProblemQuizChoices(gctx, pid)
			}
			return err
		})
	}
	if err := g.Wait(); err != nil {
		return err
	}
	p.Tags = tags
	p.Animations = anims
	if !includeSecrets {
		return nil
	}
	for _, sol := range sols {
		p.Solutions = append(p.Solutions, ContentSolution{
			ID: sol.ID, Language: sol.Language, File: sol.File,
			Code: sol.Code, IsPrimary: sol.IsPrimary, SortOrder: int(sol.SortOrder),
			MethodSummary:         sol.MethodSummary,
			MethodTimeComplexity:  sol.MethodTimeComplexity,
			MethodSpaceComplexity: sol.MethodSpaceComplexity,
			ApproachID:            sol.ApproachID,
			ApproachLabel:         sol.ApproachLabel,
		})
	}
	qIndex := map[string]int{}
	for _, qq := range questions {
		qIndex[qq.ID] = len(p.Quiz)
		p.Quiz = append(p.Quiz, ContentQuestion{
			ID: qq.ID, Prompt: qq.Prompt, Explain: qq.Explain,
			SortOrder: int(qq.SortOrder), Archived: qq.Archived, Difficulty: qq.Difficulty,
			Choices: []ContentChoice{},
		})
	}
	for _, ch := range choices {
		if i, ok := qIndex[ch.QuestionID]; ok {
			p.Quiz[i].Choices = append(p.Quiz[i].Choices, ContentChoice{
				ID: ch.ID, Label: ch.Label, IsCorrect: ch.IsCorrect, SortOrder: int(ch.SortOrder),
			})
		}
	}
	if !admin {
		p.Quiz = uniqueProblemQuizPrompts(p.Quiz)
	}
	return nil
}

func uniqueProblemQuizPrompts(questions []ContentQuestion) []ContentQuestion {
	seen := make(map[string]struct{}, len(questions))
	unique := make([]ContentQuestion, 0, len(questions))
	for _, question := range questions {
		prompt := strings.Join(strings.Fields(strings.ToLower(question.Prompt)), " ")
		if _, exists := seen[prompt]; exists {
			continue
		}
		seen[prompt] = struct{}{}
		unique = append(unique, question)
	}
	return unique
}

func (r *Repository) ArchiveProblem(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	qtx := r.q.WithTx(tx)

	n, err := qtx.ArchiveProblem(ctx, id)
	if err != nil {
		return false, err
	}
	if n == 0 {
		return false, nil
	}
	pid := pgtype.Text{String: id, Valid: true}
	if _, err := qtx.ArchiveQuestionsByProblem(ctx, pid); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

// UnarchiveProblem restores a problem and the quiz questions ArchiveProblem
// archived with it (same transaction, same archived_at); a question archived
// on its own stays archived.
func (r *Repository) UnarchiveProblem(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	var restored int
	err := r.db.Pool().QueryRow(ctx, `
with archived as (
  select id, archived_at from learn.problems
  where id = $1 and archived_at is not null
  for update
), restored as (
  update learn.problems p set archived_at = null, updated_at = now()
  from archived a where p.id = a.id
  returning a.archived_at
), questions as (
  update learn.quiz_questions q set archived_at = null
  from restored r where q.problem_id = $1 and q.archived_at = r.archived_at
)
select count(*)::int from restored`, id).Scan(&restored)
	return restored > 0, err
}

func (r *Repository) DeleteProblem(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	n, err := r.q.DeleteProblem(ctx, id)
	return n > 0, err
}

func (r *Repository) ArchiveQuestion(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	n, err := r.q.ArchiveQuizQuestion(ctx, id)
	return n > 0, err
}

func (r *Repository) UnarchiveQuestion(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	n, err := r.q.UnarchiveQuizQuestion(ctx, id)
	return n > 0, err
}

func (r *Repository) DeleteQuestion(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	n, err := r.q.DeleteQuizQuestion(ctx, id)
	return n > 0, err
}
