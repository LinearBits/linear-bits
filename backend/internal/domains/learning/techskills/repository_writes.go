package techskills

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
)

var (
	ErrSkillAlreadyExists = errors.New("tech skill already exists")
	ErrSkillNotFound      = errors.New("tech skill not found")
	ErrSkillMissing       = errors.New("tech skill missing after write")
	// ErrCategoryAlreadyExists is a create under an id that is already taken.
	ErrCategoryAlreadyExists = errors.New("tech skill category already exists")
	// ErrCategoryInUse is a delete of a category skills still belong to.
	ErrCategoryInUse = errors.New("tech skill category still has skills")
)

// SkillInput is the admin write payload for a skill.
type SkillInput struct {
	ID                  string                     `json:"id"`
	Name                string                     `json:"name"`
	LexiconName         string                     `json:"lexiconName"`
	Kind                string                     `json:"kind"`
	CategoryIDs         []string                   `json:"categoryIds"`
	Aliases             []string                   `json:"aliases"`
	Summary             string                     `json:"summary"`
	Description         string                     `json:"description"`
	WhenToUse           []string                   `json:"whenToUse"`
	WhenNot             []string                   `json:"whenNot"`
	Pitfalls            []Pitfall                  `json:"pitfalls"`
	InterviewAngles     []InterviewAngle           `json:"interviewAngles"`
	InterviewQuestions  []CuratedInterviewQuestion `json:"interviewQuestions"`
	ResumeSignals       *ResumeSignals             `json:"resumeSignals,omitempty"`
	CheatSheet          []CheatSheetEntry          `json:"cheatSheet"`
	DocsURL             string                     `json:"docsUrl"`
	UsageExamples       []UsageExample             `json:"usageExamples"`
	ReviewPoints        []ReviewPoint              `json:"reviewPoints"`
	ProductionChecklist []string                   `json:"productionChecklist"`
	ScaleProfile        *ScaleProfile              `json:"scaleProfile,omitempty"`
	IncidentPlaybooks   []IncidentPlaybook         `json:"incidentPlaybooks"`
	CourseLinks         []CourseBridge             `json:"courseLinks"`
	Related             []Relation                 `json:"related"`
	Icon                string                     `json:"icon"`
	SortOrder           *int                       `json:"sortOrder"`
	Metadata            json.RawMessage            `json:"metadata"`
}

// CategoryInput is the admin write payload for a category.
type CategoryInput struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Summary   string `json:"summary"`
	Icon      string `json:"icon"`
	SortOrder *int   `json:"sortOrder"`
}

// SkillExists reports whether a skill row already exists (create → 409 guard).
func (r *Repository) SkillExists(ctx context.Context, id string) (bool, error) {
	var exists bool
	err := r.db.Pool().QueryRow(ctx,
		`select exists(select 1 from public.tech_skills where id = $1)`, id).Scan(&exists)
	return exists, err
}

// CategoryExists reports whether a category with this id is stored.
func (r *Repository) CategoryExists(ctx context.Context, id string) (bool, error) {
	var exists bool
	err := r.db.Pool().QueryRow(ctx,
		`select exists(select 1 from public.tech_skill_categories where id = $1)`, id).Scan(&exists)
	return exists, err
}

// SeedCatalogIfEmpty bulk-inserts the embedded catalog once. The seed ledger
// keeps a deliberately emptied catalog authoritative on later edits and reads.
func (r *Repository) SeedCatalogIfEmpty(ctx context.Context, catalog *Catalog) error {
	if catalog == nil {
		return nil
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('linear-pad:tech-skills:seed', 0))`); err != nil {
		return err
	}
	var recorded bool
	if err := tx.QueryRow(ctx, `
		select exists(select 1 from public.seed_runs where name = 'tech_skills')`).Scan(&recorded); err != nil {
		return err
	}
	if recorded {
		return tx.Commit(ctx)
	}
	var existingSkills, existingCategories int
	if err := tx.QueryRow(ctx, `
		select (select count(*) from public.tech_skills),
		       (select count(*) from public.tech_skill_categories)`).Scan(
		&existingSkills, &existingCategories,
	); err != nil {
		return err
	}
	if existingSkills > 0 || existingCategories > 0 {
		if err := recordTechSkillsSeed(ctx, tx, "skipped", existingSkills); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}
	for i := range catalog.Categories {
		c := catalog.Categories[i]
		if err := upsertCategoryRow(ctx, tx, CategoryInput{
			ID: c.ID, Title: c.Title, Summary: c.Summary, Icon: c.Icon, SortOrder: &c.SortOrder,
		}); err != nil {
			return err
		}
	}
	prepared := make([]preparedSkill, len(catalog.Skills))
	for i := range catalog.Skills {
		s := catalog.Skills[i]
		order := s.SortOrder
		in := SkillInput{
			ID: s.ID, Name: s.Name, LexiconName: s.LexiconName, Kind: s.Kind,
			CategoryIDs: s.CategoryIDs, Aliases: s.Aliases, Summary: s.Summary,
			Description: s.Description, WhenToUse: s.WhenToUse, WhenNot: s.WhenNot,
			Pitfalls: s.Pitfalls, InterviewAngles: s.InterviewAngles,
			InterviewQuestions: s.InterviewQuestions, ResumeSignals: s.ResumeSignals,
			CheatSheet: s.CheatSheet, DocsURL: s.DocsURL,
			UsageExamples: s.UsageExamples, ReviewPoints: s.ReviewPoints,
			ProductionChecklist: s.ProductionChecklist,
			ScaleProfile:        s.ScaleProfile,
			IncidentPlaybooks:   s.IncidentPlaybooks,
			CourseLinks:         s.CourseLinks,
			Related:             s.Related, Icon: s.Icon, SortOrder: &order, Metadata: s.Metadata,
		}
		prepared[i], err = prepareSkill(in)
		if err != nil {
			return err
		}
	}
	// Insert every base row before graph edges so forward references in the
	// embedded catalog satisfy their foreign keys regardless of JSON order.
	for i := range prepared {
		if _, err := writeSkillRow(ctx, tx, prepared[i], skillWriteUpsert); err != nil {
			return err
		}
	}
	for i := range prepared {
		if err := replaceSkillLinks(ctx, tx, prepared[i].input); err != nil {
			return err
		}
	}
	if err := recordTechSkillsSeed(ctx, tx, "applied", len(catalog.Skills)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func recordTechSkillsSeed(ctx context.Context, tx pgx.Tx, status string, rowCount int) error {
	checksum := fmt.Sprintf("%x", sha256.Sum256(techSkillsJSON))
	_, err := tx.Exec(ctx, `
		insert into public.seed_runs(name, checksum, status, row_count, details)
		values ('tech_skills', $1, $2, $3, '{}'::jsonb)
		on conflict (name) do nothing`, checksum, status, rowCount)
	return err
}

// UpsertSkill inserts or updates a skill plus its category map and relations.
func (r *Repository) UpsertSkill(ctx context.Context, in SkillInput) (*Skill, error) {
	return r.writeSkill(ctx, in, skillWriteUpsert)
}

// CreateSkill inserts a new skill atomically and reports duplicate ids without
// racing a separate existence query.
func (r *Repository) CreateSkill(ctx context.Context, in SkillInput) (*Skill, error) {
	return r.writeSkill(ctx, in, skillWriteCreate)
}

// UpdateSkill changes an existing skill without recreating a row deleted or
// never created at the requested id.
func (r *Repository) UpdateSkill(ctx context.Context, in SkillInput) (*Skill, error) {
	return r.writeSkill(ctx, in, skillWriteUpdate)
}

type skillWriteMode uint8

const (
	skillWriteUpsert skillWriteMode = iota
	skillWriteCreate
	skillWriteUpdate
)

type preparedSkill struct {
	input            SkillInput
	usage            []byte
	review           []byte
	whenToUse        []byte
	whenNot          []byte
	pitfalls         []byte
	interview        []byte
	interviewQsArg   any
	resumeSignalsArg any
	cheat            []byte
	checklistArg     any
	scaleProfileArg  any
	incidentsArg     any
	courseLinksArg   any
	kind             string
	sortOrder        int
	metadataArg      any
}

func prepareSkill(in SkillInput) (preparedSkill, error) {
	var out preparedSkill
	out.input = in
	var err error
	out.usage, err = json.Marshal(nonNil(in.UsageExamples))
	if err != nil {
		return preparedSkill{}, err
	}
	out.review, err = json.Marshal(nonNil(in.ReviewPoints))
	if err != nil {
		return preparedSkill{}, err
	}
	out.whenToUse, err = json.Marshal(nonNil(in.WhenToUse))
	if err != nil {
		return preparedSkill{}, err
	}
	out.whenNot, err = json.Marshal(nonNil(in.WhenNot))
	if err != nil {
		return preparedSkill{}, err
	}
	out.pitfalls, err = json.Marshal(nonNil(in.Pitfalls))
	if err != nil {
		return preparedSkill{}, err
	}
	out.interview, err = json.Marshal(nonNil(in.InterviewAngles))
	if err != nil {
		return preparedSkill{}, err
	}
	if in.InterviewQuestions != nil {
		b, err := json.Marshal(in.InterviewQuestions)
		if err != nil {
			return preparedSkill{}, err
		}
		out.interviewQsArg = string(b)
	}
	if in.ResumeSignals != nil {
		b, err := json.Marshal(in.ResumeSignals)
		if err != nil {
			return preparedSkill{}, err
		}
		out.resumeSignalsArg = string(b)
	}
	out.cheat, err = json.Marshal(nonNil(in.CheatSheet))
	if err != nil {
		return preparedSkill{}, err
	}
	if in.ProductionChecklist != nil {
		b, err := json.Marshal(in.ProductionChecklist)
		if err != nil {
			return preparedSkill{}, err
		}
		out.checklistArg = string(b)
	}
	if in.ScaleProfile != nil {
		b, err := json.Marshal(in.ScaleProfile)
		if err != nil {
			return preparedSkill{}, err
		}
		out.scaleProfileArg = string(b)
	}
	if in.IncidentPlaybooks != nil {
		b, err := json.Marshal(storedIncidents(in.IncidentPlaybooks))
		if err != nil {
			return preparedSkill{}, err
		}
		out.incidentsArg = string(b)
	}
	if in.CourseLinks != nil {
		b, err := json.Marshal(in.CourseLinks)
		if err != nil {
			return preparedSkill{}, err
		}
		out.courseLinksArg = string(b)
	}
	if len(in.Metadata) > 0 {
		if !json.Valid(in.Metadata) {
			return preparedSkill{}, errors.New("invalid tech skill metadata")
		}
		out.metadataArg = string(in.Metadata)
	}
	out.kind = in.Kind
	if out.kind == "" {
		out.kind = "skill"
	}
	if in.SortOrder != nil {
		out.sortOrder = *in.SortOrder
	}
	return out, nil
}

const skillInsertSQL = `
	insert into public.tech_skills
	  (id, name, lexicon_name, kind, aliases, summary, description,
	   when_to_use, when_not, pitfalls, interview_angles,
	   interview_questions, resume_signals, cheat_sheet, docs_url,
	   usage_examples, review_points, production_checklist,
	   scale_profile, incident_playbooks, course_links, metadata, icon, sort_order)
	values ($1, $2, nullif($3, ''), $4, $5, $6, nullif($7, ''),
	        $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb,
	        coalesce($20::jsonb, '[]'::jsonb), coalesce($21::jsonb, '{}'::jsonb), $12::jsonb, coalesce($13, ''),
	        $14::jsonb, $15::jsonb, coalesce($19::jsonb, '[]'::jsonb),
	        coalesce($22::jsonb, '{}'::jsonb), coalesce($23::jsonb, '[]'::jsonb), coalesce($24::jsonb, '[]'::jsonb),
	        coalesce($16::jsonb, '{}'::jsonb), nullif($17, ''), $18)`

const skillUpsertSQL = skillInsertSQL + `
	on conflict (id) do update set
	  name = excluded.name,
	  lexicon_name = excluded.lexicon_name,
	  kind = excluded.kind,
	  aliases = excluded.aliases,
	  summary = excluded.summary,
	  description = excluded.description,
	  when_to_use = excluded.when_to_use,
	  when_not = excluded.when_not,
	  pitfalls = excluded.pitfalls,
	  interview_angles = excluded.interview_angles,
	  interview_questions = case when $20::jsonb is null then tech_skills.interview_questions else excluded.interview_questions end,
	  resume_signals = case when $21::jsonb is null then tech_skills.resume_signals else excluded.resume_signals end,
	  cheat_sheet = excluded.cheat_sheet,
	  docs_url = excluded.docs_url,
	  usage_examples = excluded.usage_examples,
	  review_points = excluded.review_points,
	  production_checklist = case when $19::jsonb is null then tech_skills.production_checklist else excluded.production_checklist end,
	  scale_profile = case when $22::jsonb is null then tech_skills.scale_profile else excluded.scale_profile end,
	  incident_playbooks = case when $23::jsonb is null then tech_skills.incident_playbooks else excluded.incident_playbooks end,
	  course_links = case when $24::jsonb is null then tech_skills.course_links else excluded.course_links end,
	  metadata = case when $16::jsonb is null then tech_skills.metadata else excluded.metadata end,
	  icon = excluded.icon,
	  sort_order = excluded.sort_order,
	  updated_at = now()`

const skillUpdateSQL = `
	update public.tech_skills set
	  name = $2,
	  lexicon_name = nullif($3, ''),
	  kind = $4,
	  aliases = $5,
	  summary = $6,
	  description = nullif($7, ''),
	  when_to_use = $8::jsonb,
	  when_not = $9::jsonb,
	  pitfalls = $10::jsonb,
	  interview_angles = $11::jsonb,
	  interview_questions = coalesce($20::jsonb, interview_questions),
	  resume_signals = coalesce($21::jsonb, resume_signals),
	  cheat_sheet = $12::jsonb,
	  docs_url = coalesce($13, ''),
	  usage_examples = $14::jsonb,
	  review_points = $15::jsonb,
	  production_checklist = coalesce($19::jsonb, production_checklist),
	  scale_profile = coalesce($22::jsonb, scale_profile),
	  incident_playbooks = coalesce($23::jsonb, incident_playbooks),
	  course_links = coalesce($24::jsonb, course_links),
	  metadata = coalesce($16::jsonb, metadata),
	  icon = nullif($17, ''),
	  sort_order = $18,
	  updated_at = now()
	where id = $1`

func writeSkillRow(ctx context.Context, tx pgx.Tx, in preparedSkill, mode skillWriteMode) (bool, error) {
	query := skillUpsertSQL
	switch mode {
	case skillWriteCreate:
		query = skillInsertSQL + ` on conflict (id) do nothing`
	case skillWriteUpdate:
		query = skillUpdateSQL
	}
	tag, err := tx.Exec(ctx, query,
		in.input.ID, in.input.Name, in.input.LexiconName, in.kind,
		nonNil(in.input.Aliases), in.input.Summary, in.input.Description,
		string(in.whenToUse), string(in.whenNot), string(in.pitfalls),
		string(in.interview), string(in.cheat), in.input.DocsURL,
		string(in.usage), string(in.review), in.metadataArg, in.input.Icon, in.sortOrder,
		in.checklistArg, in.interviewQsArg, in.resumeSignalsArg,
		in.scaleProfileArg, in.incidentsArg, in.courseLinksArg,
	)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *Repository) writeSkill(ctx context.Context, in SkillInput, mode skillWriteMode) (*Skill, error) {
	prepared, err := prepareSkill(in)
	if err != nil {
		return nil, err
	}

	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	written, err := writeSkillRow(ctx, tx, prepared, mode)
	if err != nil {
		return nil, err
	}
	if !written {
		if mode == skillWriteCreate {
			return nil, ErrSkillAlreadyExists
		}
		return nil, ErrSkillNotFound
	}
	if err := replaceSkillLinks(ctx, tx, in); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	skill, err := r.skillByID(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	if skill == nil {
		return nil, ErrSkillMissing
	}
	return skill, nil
}

func replaceSkillLinks(ctx context.Context, tx pgx.Tx, in SkillInput) error {
	// One round trip for the whole replace instead of one per row.
	batch := &pgx.Batch{}
	batch.Queue(`delete from public.tech_skill_category_map where skill_id = $1`, in.ID)
	for i, cid := range in.CategoryIDs {
		if cid == "" {
			continue
		}
		batch.Queue(`
			insert into public.tech_skill_category_map (skill_id, category_id, sort_order)
			values ($1, $2, $3)
			on conflict (skill_id, category_id) do update set sort_order = excluded.sort_order`,
			in.ID, cid, i)
	}

	batch.Queue(`delete from public.tech_skill_relations where from_id = $1`, in.ID)
	for i, rel := range in.Related {
		if rel.ToID == "" {
			continue
		}
		kind := rel.Kind
		if kind == "" {
			kind = "related"
		}
		batch.Queue(`
			insert into public.tech_skill_relations (from_id, to_id, kind, sort_order)
			values ($1, $2, $3, $4)
			on conflict (from_id, to_id, kind) do update set sort_order = excluded.sort_order`,
			in.ID, rel.ToID, kind, i)
	}
	return tx.SendBatch(ctx, batch).Close()
}

// DeleteSkill removes a skill (category map + relations cascade).
func (r *Repository) DeleteSkill(ctx context.Context, id string) (bool, error) {
	tag, err := r.db.Pool().Exec(ctx, `delete from public.tech_skills where id = $1`, id)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// CreateCategory inserts a new category and refuses an id that already exists
// (ErrCategoryAlreadyExists). The insert is the check, so two concurrent
// creates of one id cannot both succeed.
func (r *Repository) CreateCategory(ctx context.Context, in CategoryInput) (*Category, error) {
	sortOrder := 0
	if in.SortOrder != nil {
		sortOrder = *in.SortOrder
	}
	var category Category
	err := r.db.Pool().QueryRow(ctx, `
		insert into public.tech_skill_categories (id, title, summary, icon, sort_order)
		values ($1, $2, nullif($3, ''), nullif($4, ''), $5)
		on conflict (id) do nothing
		returning id, title, coalesce(summary, ''), coalesce(icon, ''), sort_order,
		          (archived_at is not null)`,
		in.ID, in.Title, in.Summary, in.Icon, sortOrder,
	).Scan(&category.ID, &category.Title, &category.Summary, &category.Icon,
		&category.SortOrder, &category.Archived)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrCategoryAlreadyExists
	}
	if err != nil {
		return nil, err
	}
	return &category, nil
}

// UpsertCategory inserts or updates a category (the PUT edit path).
func (r *Repository) UpsertCategory(ctx context.Context, in CategoryInput) (*Category, error) {
	sortOrder := 0
	if in.SortOrder != nil {
		sortOrder = *in.SortOrder
	}
	var category Category
	err := r.db.Pool().QueryRow(ctx, `
		insert into public.tech_skill_categories (id, title, summary, icon, sort_order)
		values ($1, $2, nullif($3, ''), nullif($4, ''), $5)
		on conflict (id) do update set
		  title = excluded.title,
		  summary = excluded.summary,
		  icon = excluded.icon,
		  sort_order = excluded.sort_order,
		  updated_at = now()
		returning id, title, coalesce(summary, ''), coalesce(icon, ''), sort_order,
		          (archived_at is not null)`,
		in.ID, in.Title, in.Summary, in.Icon, sortOrder,
	).Scan(&category.ID, &category.Title, &category.Summary, &category.Icon,
		&category.SortOrder, &category.Archived)
	if err != nil {
		return nil, err
	}
	return &category, nil
}

func upsertCategoryRow(ctx context.Context, tx pgx.Tx, in CategoryInput) error {
	sortOrder := 0
	if in.SortOrder != nil {
		sortOrder = *in.SortOrder
	}
	_, err := tx.Exec(ctx, `
		insert into public.tech_skill_categories (id, title, summary, icon, sort_order)
		values ($1, $2, nullif($3, ''), nullif($4, ''), $5)
		on conflict (id) do update set
		  title = excluded.title,
		  summary = excluded.summary,
		  icon = excluded.icon,
		  sort_order = excluded.sort_order,
		  updated_at = now()`,
		in.ID, in.Title, in.Summary, in.Icon, sortOrder,
	)
	return err
}

// DeleteCategory removes a category no skill belongs to. The map rows would
// cascade, silently uncategorizing every member, so a category still in use is
// refused with ErrCategoryInUse.
func (r *Repository) DeleteCategory(ctx context.Context, id string) (bool, error) {
	var linked int
	var deleted bool
	err := r.db.Pool().QueryRow(ctx, `
		with linked as (
		  select count(*)::int as n from public.tech_skill_category_map where category_id = $1
		), del as (
		  delete from public.tech_skill_categories
		  where id = $1 and (select n from linked) = 0
		  returning 1
		)
		select (select n from linked), exists (select 1 from del)`, id).Scan(&linked, &deleted)
	if err != nil {
		return false, err
	}
	if linked > 0 {
		return false, ErrCategoryInUse
	}
	return deleted, nil
}

func (r *Repository) skillByID(ctx context.Context, id string) (*Skill, error) {
	// Keyed read. This used to load the entire catalog and linear-scan it, so a
	// bootstrap seed of n skills did O(n²) work returning one row at a time.
	skills, err := r.querySkills(ctx, true, id)
	if err != nil {
		return nil, err
	}
	if len(skills) == 0 {
		return nil, nil
	}
	return &skills[0], nil
}

// nonNil keeps an absent list a JSON [] rather than null.
func nonNil[T any](v []T) []T {
	if v == nil {
		return []T{}
	}
	return v
}
