package techskills

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Repository implements Store against Postgres (raw pgx, mirroring the browse
// taxonomy repository). Reads compose the category and relation graphs in Go.
type Repository struct{ db *database.DB }

// NewRepository constructs a techskills Repository.
func NewRepository(db *database.DB) *Repository { return &Repository{db: db} }

// Compile-time assertion that Repository satisfies Store.
var _ Store = (*Repository)(nil)

// Catalog loads the assembled public knowledge base from Postgres. Only a fresh,
// never-edited database uses the embedded bootstrap catalog.
func (r *Repository) Catalog(ctx context.Context) (*Catalog, error) {
	skills, err := r.listSkills(ctx, false)
	if err != nil {
		return nil, err
	}
	if len(skills) == 0 {
		recorded, err := r.db.SeedRunRecorded(ctx, techSkillsSeedName)
		if err != nil {
			return nil, err
		}
		if !recorded {
			var hasRows bool
			if err := r.db.Pool().QueryRow(ctx, `
				select exists(select 1 from public.tech_skills)
				    or exists(select 1 from public.tech_skill_categories)`).Scan(&hasRows); err != nil {
				return nil, err
			}
			if !hasRows {
				return nil, nil
			}
		}
	}
	categories, err := r.listCategories(ctx, false)
	if err != nil {
		return nil, err
	}
	return &Catalog{Categories: categories, Skills: skills}, nil
}

func (r *Repository) listCategories(ctx context.Context, includeArchived bool) ([]Category, error) {
	q := `
		select id, title, coalesce(summary, ''), coalesce(icon, ''), sort_order,
		       (archived_at is not null)
		from public.tech_skill_categories`
	if !includeArchived {
		q += ` where archived_at is null`
	}
	q += ` order by sort_order, id`

	rows, err := r.db.Pool().Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	categories := []Category{}
	for rows.Next() {
		var c Category
		if err := rows.Scan(&c.ID, &c.Title, &c.Summary, &c.Icon, &c.SortOrder, &c.Archived); err != nil {
			return nil, err
		}
		categories = append(categories, c)
	}
	return categories, rows.Err()
}

func (r *Repository) listSkills(ctx context.Context, includeArchived bool) ([]Skill, error) {
	return r.querySkills(ctx, includeArchived, "")
}

// querySkills loads the catalog, or a single skill when onlyID is set.
//
// Every write used to re-read the whole catalog (plus every category map and
// relation row) just to return the one row it had written, which made seeding
// O(n²). onlyID keeps that call path to a single skill.
func (r *Repository) querySkills(ctx context.Context, includeArchived bool, onlyID string) ([]Skill, error) {
	q := `
		select id, name, coalesce(lexicon_name, ''), kind, aliases, summary,
		       coalesce(description, ''),
		       when_to_use, when_not, pitfalls, interview_angles,
		       interview_questions, resume_signals, cheat_sheet,
		       coalesce(docs_url, ''),
		       usage_examples, review_points, production_checklist,
		       scale_profile, incident_playbooks, course_links, metadata,
		       coalesce(icon, ''), sort_order, (archived_at is not null)
		from public.tech_skills`
	args := []any{}
	where := []string{}
	if !includeArchived {
		where = append(where, `archived_at is null`)
	}
	if onlyID != "" {
		args = append(args, onlyID)
		where = append(where, fmt.Sprintf(`id = $%d`, len(args)))
	}
	if len(where) > 0 {
		q += ` where ` + strings.Join(where, ` and `)
	}
	q += ` order by sort_order, id`

	rows, err := r.db.Pool().Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	skills := []Skill{}
	index := make(map[string]int)
	for rows.Next() {
		var s Skill
		var whenToUseRaw, whenNotRaw, pitfallsRaw, interviewRaw, cheatRaw []byte
		var interviewQsRaw, resumeSignalsRaw, scaleRaw, incidentsRaw, courseLinksRaw []byte
		var usageRaw, reviewRaw, checklistRaw, metaRaw []byte
		if err := rows.Scan(
			&s.ID, &s.Name, &s.LexiconName, &s.Kind, &s.Aliases, &s.Summary,
			&s.Description,
			&whenToUseRaw, &whenNotRaw, &pitfallsRaw, &interviewRaw,
			&interviewQsRaw, &resumeSignalsRaw, &cheatRaw,
			&s.DocsURL,
			&usageRaw, &reviewRaw, &checklistRaw,
			&scaleRaw, &incidentsRaw, &courseLinksRaw, &metaRaw, &s.Icon, &s.SortOrder, &s.Archived,
		); err != nil {
			return nil, err
		}
		if err := unmarshalJSONSlice(whenToUseRaw, &s.WhenToUse); err != nil {
			return nil, err
		}
		if err := unmarshalJSONSlice(whenNotRaw, &s.WhenNot); err != nil {
			return nil, err
		}
		if err := unmarshalJSONSlice(pitfallsRaw, &s.Pitfalls); err != nil {
			return nil, err
		}
		if err := unmarshalJSONSlice(interviewRaw, &s.InterviewAngles); err != nil {
			return nil, err
		}
		if err := unmarshalJSONSlice(interviewQsRaw, &s.InterviewQuestions); err != nil {
			return nil, err
		}
		if len(resumeSignalsRaw) > 0 && string(resumeSignalsRaw) != "{}" && string(resumeSignalsRaw) != "null" {
			var rs ResumeSignals
			if err := json.Unmarshal(resumeSignalsRaw, &rs); err != nil {
				return nil, err
			}
			if rs.CanonicalCategory != "" || len(rs.ExpertiseLevels) > 0 || len(rs.StrongBulletPatterns) > 0 {
				s.ResumeSignals = &rs
			}
		}
		if err := unmarshalJSONSlice(cheatRaw, &s.CheatSheet); err != nil {
			return nil, err
		}
		if err := unmarshalJSONSlice(usageRaw, &s.UsageExamples); err != nil {
			return nil, err
		}
		if err := unmarshalJSONSlice(reviewRaw, &s.ReviewPoints); err != nil {
			return nil, err
		}
		if err := unmarshalJSONSlice(checklistRaw, &s.ProductionChecklist); err != nil {
			return nil, err
		}
		if len(scaleRaw) > 0 && string(scaleRaw) != "{}" && string(scaleRaw) != "null" {
			var sp ScaleProfile
			if err := json.Unmarshal(scaleRaw, &sp); err != nil {
				return nil, err
			}
			if sp.LatencyTier != "" || sp.OpsComplexity != "" || sp.BestForWorkload != "" {
				s.ScaleProfile = &sp
			}
		}
		if err := unmarshalJSONSlice(incidentsRaw, &s.IncidentPlaybooks); err != nil {
			return nil, err
		}
		if err := unmarshalJSONSlice(courseLinksRaw, &s.CourseLinks); err != nil {
			return nil, err
		}
		if len(metaRaw) > 0 {
			s.Metadata = json.RawMessage(metaRaw)
		}
		s.normalize()
		index[s.ID] = len(skills)
		skills = append(skills, s)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if err := r.attachCategories(ctx, skills, index); err != nil {
		return nil, err
	}
	if err := r.attachRelations(ctx, skills, index); err != nil {
		return nil, err
	}
	return skills, nil
}

func (r *Repository) attachCategories(ctx context.Context, skills []Skill, index map[string]int) error {
	if len(skills) == 0 {
		return nil
	}
	rows, err := r.db.Pool().Query(ctx, `
		select skill_id, category_id
		from public.tech_skill_category_map
		where skill_id = any($1)
		order by sort_order, category_id`, skillIDs(skills))
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var skillID, categoryID string
		if err := rows.Scan(&skillID, &categoryID); err != nil {
			return err
		}
		if i, ok := index[skillID]; ok {
			skills[i].CategoryIDs = append(skills[i].CategoryIDs, categoryID)
		}
	}
	return rows.Err()
}

func (r *Repository) attachRelations(ctx context.Context, skills []Skill, index map[string]int) error {
	if len(skills) == 0 {
		return nil
	}
	rows, err := r.db.Pool().Query(ctx, `
		select from_id, to_id, kind
		from public.tech_skill_relations
		where from_id = any($1)
		order by sort_order, to_id`, skillIDs(skills))
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var fromID string
		var rel Relation
		if err := rows.Scan(&fromID, &rel.ToID, &rel.Kind); err != nil {
			return err
		}
		if i, ok := index[fromID]; ok {
			skills[i].Related = append(skills[i].Related, rel)
		}
	}
	return rows.Err()
}

func skillIDs(skills []Skill) []string {
	ids := make([]string, 0, len(skills))
	for i := range skills {
		ids = append(ids, skills[i].ID)
	}
	return ids
}

func unmarshalJSONSlice[T any](raw []byte, dest *T) error {
	if len(raw) == 0 {
		return nil
	}
	return json.Unmarshal(raw, dest)
}
