package content

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// AdminContentItemByID lazy-loads the one field AdminContentItems omits from
// the catalog tree: lesson_body. The editor must call this — and see it
// succeed — before it lets an operator save a reading/quiz item, or a save
// issued against the catalog-tree shape overwrites a real lesson with the
// empty draft the tree never carried. See Learn infra flaw audit item 198.
func (r *Repository) AdminContentItemByID(ctx context.Context, id string) (*ContentItem, error) {
	updatedAt, err := contentUpdatedAt(ctx, r.db.Pool(), "items", id)
	if err != nil {
		return nil, err
	}
	row, err := r.q.AdminContentItemByID(ctx, id)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	it := ContentItem{
		ID: row.ID, CourseID: row.CourseID, TopicID: row.TopicID.String,
		Kind: row.Kind, Title: row.Title, Summary: row.Summary,
		Prereqs: row.Prereqs, SortOrder: int(row.SortOrder),
		Svg: row.Svg, Icon: row.Icon, PluginID: row.PluginID,
		LessonBody:            rawOrNil(row.LessonBody),
		Archived:              row.Archived,
		CurriculumRole:        row.CurriculumRole.String,
		RequiredForCompletion: row.RequiredForCompletion.Bool,
		SkillIDs:              row.SkillIds, LearningObjectives: row.LearningObjectives,
		ContentVersion: row.ContentVersion, PassPct: database.PgInt4Ptr(row.PassPct),
		Published: row.Published, PublishedAt: timestamptzPtr(row.PublishedAt),
		UpdatedAt: updatedAt,
	}
	if row.ProblemID.Valid {
		s := row.ProblemID.String
		it.ProblemID = &s
	}
	if row.Difficulty.Valid {
		s := row.Difficulty.String
		it.Difficulty = &s
	}
	it.EstimatedMinutes = database.PgInt4Ptr(row.EstimatedMinutes)
	return &it, nil
}

func (r *Repository) buildCatalog(ctx context.Context, admin bool) ([]ContentCourse, error) {
	var coursesSrc []catalogCourseSrc
	var topicsSrc []catalogTopicSrc
	var itemsSrc []catalogItemSrc
	// Admin-only revision tokens, read before the rows (see contentUpdatedAt).
	var courseStamps, itemStamps map[string]time.Time
	var err error

	if admin {
		if courseStamps, err = contentUpdatedAtByID(ctx, r.db.Pool(), "courses"); err != nil {
			return nil, err
		}
		if itemStamps, err = contentUpdatedAtByID(ctx, r.db.Pool(), "items"); err != nil {
			return nil, err
		}
		coursesSrc, topicsSrc, itemsSrc, err = r.loadAdminCatalogSources(ctx)
	} else {
		coursesSrc, topicsSrc, itemsSrc, err = r.loadPublicCatalogSources(ctx)
	}
	if err != nil {
		return nil, err
	}

	courses := assembleCatalog(coursesSrc, topicsSrc, itemsSrc, admin, courseStamps, itemStamps)

	// Admin catalog keeps problem gist/svg enrichment for the content studio.
	// Public catalog skips it — those fields bloat bootstrap JSON and Learn
	// already falls back to static glyphs/gists when empty.
	if admin {
		r.enrichAdminCatalog(ctx, courses)
	}

	return courses, nil
}

// PublicItemIDsByProblemIDs returns published placement item ids for many live
// problems in one query. Every requested id is present as a key (empty slice when none).
func (r *Repository) PublicItemIDsByProblemIDs(ctx context.Context, problemIDs []string) (map[string][]string, error) {
	uniq := dedupeNonEmptyIDs(problemIDs)
	out := make(map[string][]string, len(uniq))
	for _, id := range uniq {
		out[id] = nil
	}
	if len(uniq) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select i.problem_id, i.id
from learn.items i
join learn.problems p
  on p.id = i.problem_id
 and p.archived_at is null
join learn.courses c
  on c.id = i.course_id
 and c.archived_at is null
left join learn.topics t
  on t.id = i.topic_id
 and t.course_id = i.course_id
 and t.archived_at is null
where i.problem_id = any($1::text[])
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or t.id is not null)
order by i.problem_id, i.sort_order, i.id`, uniq)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var problemID, itemID string
		if err := rows.Scan(&problemID, &itemID); err != nil {
			return nil, err
		}
		out[problemID] = append(out[problemID], itemID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for id, list := range out {
		if list == nil {
			out[id] = []string{}
		}
	}
	return out, nil
}

// problemAnimations returns the ordered animations a problem owns. Falls back to
// a single self-referencing entry when the problem_animations table has no rows
// for it (e.g. a database migrated but not backfilled).
func (r *Repository) problemAnimations(ctx context.Context, problemID string) ([]ProblemAnimation, error) {
	rows, err := r.db.Pool().Query(ctx,
		`select animation_id, coalesce(label, ''), is_default, sort_order
		 from learn.problem_animations
		 where problem_id = $1
		 order by sort_order, animation_id`, problemID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []ProblemAnimation{}
	for rows.Next() {
		var a ProblemAnimation
		if err := rows.Scan(&a.AnimationID, &a.Label, &a.IsDefault, &a.SortOrder); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(out) == 0 {
		out = append(out, ProblemAnimation{AnimationID: problemID, Label: "Default", IsDefault: true})
	}
	return out, nil
}

func (r *Repository) loadProblemRow(ctx context.Context, problemID string, admin, includeSecrets, headerOnly bool) (*ContentProblem, error) {
	var p *ContentProblem
	var err error
	if admin {
		var updatedAt *time.Time
		updatedAt, err = contentUpdatedAt(ctx, r.db.Pool(), "problems", problemID)
		if err != nil {
			return nil, err
		}
		p, err = r.loadAdminProblemHeader(ctx, problemID, updatedAt)
	} else if headerOnly {
		return r.loadPublicProblemStatementHeader(ctx, problemID)
	} else {
		p, err = r.loadPublicProblemHeader(ctx, problemID)
	}
	if err != nil || p == nil {
		return p, err
	}
	if err := r.populateProblemDetails(ctx, p, problemID, admin, includeSecrets); err != nil {
		return nil, err
	}
	return p, nil
}

// ---- Courses & Topics (guarded create/update) ----

// UpsertCourse backs the create endpoint only: it refuses an id that exists.
func (r *Repository) UpsertCourse(ctx context.Context, in CourseInput) (*ContentCourse, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.beginCreateTx(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := ensureContentIDFree(ctx, tx, "courses", in.ID); err != nil {
		return nil, err
	}
	row, err := r.q.WithTx(tx).UpsertCourse(ctx, sqlcgen.UpsertCourseParams{
		ID:        in.ID,
		Title:     in.Title,
		Summary:   database.OptionalText(in.Summary),
		Icon:      database.OptionalText(in.Icon),
		GroupName: optionalStringIface(in.Group),
		Family:    optionalStringIface(in.Family),
		SortOrder: optionalInt32Iface(in.SortOrder),
	})
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &ContentCourse{
		ID: row.ID, Title: row.Title, Summary: row.Summary, Icon: row.Icon,
		Group: row.Group, Family: row.Family, SortOrder: int(row.SortOrder),
		Archived: row.Archived, Topics: []ContentTopic{},
	}, nil
}

func (r *Repository) UpdateCourse(ctx context.Context, id string, in CourseInput) (*ContentCourse, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := checkContentRevision(ctx, tx, "courses", id, in.ExpectedUpdatedAt); err != nil {
		return nil, err
	}
	row, err := r.q.WithTx(tx).UpdateCourse(ctx, sqlcgen.UpdateCourseParams{
		ID:        id,
		Title:     database.OptionalText(nullableStr(in.Title)),
		Summary:   database.OptionalText(in.Summary),
		Icon:      database.OptionalText(in.Icon),
		GroupName: database.OptionalText(in.Group),
		Family:    database.OptionalText(in.Family),
		SortOrder: optionalInt32(in.SortOrder),
	})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	updatedAt, err := contentUpdatedAt(ctx, tx, "courses", id)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &ContentCourse{
		ID: row.ID, Title: row.Title, Summary: row.Summary, Icon: row.Icon,
		Group: row.Group, Family: row.Family, SortOrder: int(row.SortOrder),
		Archived: row.Archived, Topics: []ContentTopic{}, UpdatedAt: updatedAt,
	}, nil
}

// UpsertTopic backs the create endpoint only: it refuses an id that exists.
func (r *Repository) UpsertTopic(ctx context.Context, in TopicInput) (*ContentTopic, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.beginCreateTx(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := ensureContentIDFree(ctx, tx, "topics", in.ID); err != nil {
		return nil, err
	}
	row, err := r.q.WithTx(tx).UpsertTopic(ctx, sqlcgen.UpsertTopicParams{
		ID:        in.ID,
		CourseID:  in.CourseID,
		Title:     in.Title,
		Summary:   database.OptionalText(in.Summary),
		SortOrder: optionalInt32Iface(in.SortOrder),
	})
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &ContentTopic{
		ID: row.ID, Title: row.Title, Summary: row.Summary,
		SortOrder: int(row.SortOrder), Archived: row.Archived, Items: []ContentItem{},
	}, nil
}

// ---- Items (guarded create/update) ----

// UpsertItem backs the create endpoint only: it refuses an id that exists.
func (r *Repository) UpsertItem(ctx context.Context, in ItemInput) (*ContentItem, error) {
	tx, err := r.beginCreateTx(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := ensureContentIDFree(ctx, tx, "items", in.ID); err != nil {
		return nil, err
	}
	if err := validateItemPlacement(ctx, tx, "", in); err != nil {
		return nil, err
	}
	row, err := r.q.WithTx(tx).UpsertItem(ctx, itemUpsertParams(in))
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	r.cache.invalidateCatalog()
	return itemFromUpsertRow(row), nil
}

func (r *Repository) CreateItemWithProblem(ctx context.Context, in ItemInput) (*ContentItem, error) {
	tx, err := r.beginCreateTx(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := ensureContentIDFree(ctx, tx, "items", in.ID); err != nil {
		return nil, err
	}
	if err := validateItemPlacement(ctx, tx, "", in); err != nil {
		return nil, err
	}

	title := in.ID
	if in.Title != nil {
		title = *in.Title
	}
	difficulty := "Medium"
	if in.Difficulty != nil {
		difficulty = *in.Difficulty
	}
	if _, err := tx.Exec(ctx,
		`insert into learn.problems (id, title, difficulty, plugin_id) values ($1, $2, $3, $1)`,
		in.ID, title, difficulty,
	); err != nil {
		return nil, err
	}
	if err := applyNewProblemAccess(ctx, tx, r.paywalls, in.ID, in.Access, difficulty); err != nil {
		return nil, err
	}
	row, err := r.q.WithTx(tx).UpsertItem(ctx, itemUpsertParams(in))
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	r.cache.invalidateCatalog()
	return itemFromUpsertRow(row), nil
}
