package content

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// ---- Catalog assembly ----

func (r *Repository) ContentCatalog(ctx context.Context) ([]ContentCourse, error) {
	return r.buildCatalog(ctx, false)
}

// CachedPublicCatalog returns the public catalog through the handler's
// singleflight TTL cache so internal callers (such as MCP) avoid rebuilding
// the full course tree from Postgres on every request.
func (h *Handler) CachedPublicCatalog(ctx context.Context) ([]ContentCourse, error) {
	return h.loadPublicCatalog(ctx)
}

func (r *Repository) AdminContentCatalog(ctx context.Context) ([]ContentCourse, error) {
	return r.buildCatalog(ctx, true)
}

func (r *Repository) AdminContentCatalogSummary(ctx context.Context) (*ContentCatalogSummary, error) {
	rows, err := r.q.AdminContentCourses(ctx)
	if err != nil {
		return nil, err
	}
	summary := &ContentCatalogSummary{Courses: len(rows)}
	for _, row := range rows {
		summary.Problems += int(row.ProblemCount)
	}
	return summary, nil
}

// PublicItemKindsByIDs returns the kind of every requested item id that is
// published and visible, in one query — same predicate as
// PublicContentItemByID, minus the columns only a single-item read needs.
// Ids absent from the result are unpublished, archived, or unknown.
func (r *Repository) PublicItemKindsByIDs(ctx context.Context, ids []string) (map[string]string, error) {
	return publicItemKindsByIDs(ctx, r.db.Pool(), ids)
}

func publicItemKindsByIDs(ctx context.Context, q itemQuerier, ids []string) (map[string]string, error) {
	uniq := dedupeNonEmptyIDs(ids)
	out := make(map[string]string, len(uniq))
	if len(uniq) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select i.id, i.kind
from learn.items i
join learn.courses c
  on c.id = i.course_id
 and c.archived_at is null
left join learn.topics t
  on t.id = i.topic_id
 and t.course_id = i.course_id
left join learn.problems p
  on p.id = i.problem_id
where i.id = any($1::text[])
  and i.archived_at is null
  and i.published_at is not null
  and (
    i.topic_id is null
    or (t.id is not null and t.archived_at is null)
  )
  and (
    i.kind <> 'problem'
    or (
      i.problem_id is not null
      and p.id is not null
      and p.archived_at is null
    )
  )`, uniq)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id, kind string
		if err := rows.Scan(&id, &kind); err != nil {
			return nil, err
		}
		out[id] = kind
	}
	return out, rows.Err()
}

func (r *Repository) PublicContentItemByID(ctx context.Context, id string) (*ContentItem, error) {
	row, err := r.q.PublicContentItemByID(ctx, id)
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
		Svg: row.Svg, Icon: row.Icon, LessonBody: rawOrNil(row.LessonBody),
		Archived:              row.Archived,
		CurriculumRole:        row.CurriculumRole.String,
		RequiredForCompletion: row.RequiredForCompletion.Bool,
		SkillIDs:              row.SkillIds, LearningObjectives: row.LearningObjectives,
		ContentVersion: row.ContentVersion, PassPct: database.PgInt4Ptr(row.PassPct),
		Published: row.Published, PublishedAt: timestamptzPtr(row.PublishedAt),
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
	if !isPublicContentItem(&it) {
		return nil, nil
	}
	return &it, nil
}

type catalogCourseSrc struct {
	ID, Title, Summary, Icon, Group, Family string
	SortOrder, ProblemCount                 int32
	Archived                                bool
}

type catalogTopicSrc struct {
	ID, CourseID, Title, Summary string
	SortOrder                    int32
	Archived                     bool
}

type catalogItemSrc struct {
	ID, CourseID, Kind, Title, Summary, Svg, Icon, PluginID string
	TopicID, ProblemID, Difficulty, CurriculumRole          pgtype.Text
	EstimatedMinutes, PassPct                               pgtype.Int4
	RequiredForCompletion                                   pgtype.Bool
	PublishedAt                                             pgtype.Timestamptz
	Prereqs, SkillIDs, LearningObjectives                   []string
	ContentVersion                                          string
	SortOrder                                               int32
	LessonBody                                              []byte
	Published, Archived                                     bool
}

func (r *Repository) loadAdminCatalogSources(ctx context.Context) ([]catalogCourseSrc, []catalogTopicSrc, []catalogItemSrc, error) {
	var (
		ac []sqlcgen.AdminContentCoursesRow
		at []sqlcgen.AdminContentTopicsRow
		ai []sqlcgen.AdminContentItemsRow
	)
	g, _ := safe.NewErrGroup(ctx)
	g.Go("content.admin_courses", func(gctx context.Context) error {
		var err error
		ac, err = r.q.AdminContentCourses(gctx)
		return err
	})
	g.Go("content.admin_topics", func(gctx context.Context) error {
		var err error
		at, err = r.q.AdminContentTopics(gctx)
		return err
	})
	g.Go("content.admin_items", func(gctx context.Context) error {
		var err error
		ai, err = r.q.AdminContentItems(gctx)
		return err
	})
	if err := g.Wait(); err != nil {
		return nil, nil, nil, err
	}
	coursesSrc := make([]catalogCourseSrc, 0, len(ac))
	for _, row := range ac {
		coursesSrc = append(coursesSrc, catalogCourseSrc{
			ID: row.ID, Title: row.Title, Summary: row.Summary, Icon: row.Icon,
			Group: row.Group, Family: row.Family, SortOrder: row.SortOrder,
			Archived: row.Archived, ProblemCount: row.ProblemCount,
		})
	}
	topicsSrc := make([]catalogTopicSrc, 0, len(at))
	for _, row := range at {
		topicsSrc = append(topicsSrc, catalogTopicSrc{
			ID: row.ID, CourseID: row.CourseID, Title: row.Title,
			Summary: row.Summary, SortOrder: row.SortOrder, Archived: row.Archived,
		})
	}
	itemsSrc := make([]catalogItemSrc, 0, len(ai))
	for _, row := range ai {
		itemsSrc = append(itemsSrc, catalogItemSrc{
			ID: row.ID, CourseID: row.CourseID, TopicID: row.TopicID, Kind: row.Kind,
			ProblemID: row.ProblemID, Title: row.Title, Summary: row.Summary,
			Difficulty: row.Difficulty, EstimatedMinutes: row.EstimatedMinutes,
			Prereqs: row.Prereqs, SortOrder: row.SortOrder, Svg: row.Svg,
			Icon: row.Icon, PluginID: row.PluginID, // lesson_body lazy-loaded per item
			CurriculumRole:        row.CurriculumRole,
			RequiredForCompletion: row.RequiredForCompletion,
			SkillIDs:              row.SkillIds, LearningObjectives: row.LearningObjectives,
			ContentVersion: row.ContentVersion, PassPct: row.PassPct,
			Published: row.Published, PublishedAt: row.PublishedAt,
			Archived: row.Archived,
		})
	}
	return coursesSrc, topicsSrc, itemsSrc, nil
}

func (r *Repository) loadPublicCatalogSources(ctx context.Context) ([]catalogCourseSrc, []catalogTopicSrc, []catalogItemSrc, error) {
	var (
		ac []sqlcgen.ContentCoursesRow
		at []sqlcgen.ContentTopicsRow
		ai []sqlcgen.ContentItemsRow
	)
	g, _ := safe.NewErrGroup(ctx)
	g.Go("content.courses", func(gctx context.Context) error {
		var err error
		ac, err = r.q.ContentCourses(gctx)
		return err
	})
	g.Go("content.topics", func(gctx context.Context) error {
		var err error
		at, err = r.q.ContentTopics(gctx)
		return err
	})
	g.Go("content.items", func(gctx context.Context) error {
		var err error
		ai, err = r.q.ContentItems(gctx)
		return err
	})
	if err := g.Wait(); err != nil {
		return nil, nil, nil, err
	}
	coursesSrc := make([]catalogCourseSrc, 0, len(ac))
	for _, row := range ac {
		coursesSrc = append(coursesSrc, catalogCourseSrc{
			ID: row.ID, Title: row.Title, Summary: row.Summary, Icon: row.Icon,
			Group: row.Group, Family: row.Family, SortOrder: row.SortOrder,
			Archived: row.Archived, ProblemCount: row.ProblemCount,
		})
	}
	topicsSrc := make([]catalogTopicSrc, 0, len(at))
	for _, row := range at {
		topicsSrc = append(topicsSrc, catalogTopicSrc{
			ID: row.ID, CourseID: row.CourseID, Title: row.Title,
			Summary: row.Summary, SortOrder: row.SortOrder, Archived: row.Archived,
		})
	}
	itemsSrc := make([]catalogItemSrc, 0, len(ai))
	for _, row := range ai {
		// Public catalog omits inline svg — browse/list UIs use icon + client
		// glyph fallbacks; detail endpoints still serve svg/gist.
		itemsSrc = append(itemsSrc, catalogItemSrc{
			ID: row.ID, CourseID: row.CourseID, TopicID: row.TopicID, Kind: row.Kind,
			ProblemID: row.ProblemID, Title: row.Title, Summary: row.Summary,
			Difficulty: row.Difficulty, EstimatedMinutes: row.EstimatedMinutes,
			Prereqs: row.Prereqs, SortOrder: row.SortOrder, Svg: "",
			Icon: row.Icon, PluginID: row.PluginID, // lesson_body lazy-loaded via PublicContentItemByID
			CurriculumRole:        row.CurriculumRole,
			RequiredForCompletion: row.RequiredForCompletion,
			SkillIDs:              row.SkillIds, LearningObjectives: row.LearningObjectives,
			ContentVersion: row.ContentVersion, PassPct: row.PassPct,
			Published: row.Published, PublishedAt: row.PublishedAt,
			Archived: row.Archived,
		})
	}
	return coursesSrc, topicsSrc, itemsSrc, nil
}

func assembleCatalog(
	coursesSrc []catalogCourseSrc,
	topicsSrc []catalogTopicSrc,
	itemsSrc []catalogItemSrc,
	admin bool,
	courseStamps, itemStamps map[string]time.Time,
) []ContentCourse {
	courses := make([]ContentCourse, 0, len(coursesSrc))
	index := make(map[string]int, len(coursesSrc))
	for _, row := range coursesSrc {
		c := ContentCourse{
			ID: row.ID, Title: row.Title, Summary: row.Summary, Icon: row.Icon,
			Group: row.Group, Family: row.Family, SortOrder: int(row.SortOrder),
			ProblemCount: int(row.ProblemCount), Archived: row.Archived,
			Topics: []ContentTopic{}, UpdatedAt: stampFor(courseStamps, row.ID),
		}
		index[c.ID] = len(courses)
		courses = append(courses, c)
	}

	topicIndex := make(map[string]struct{ course, topic int }, len(topicsSrc))
	for _, row := range topicsSrc {
		ci, ok := index[row.CourseID]
		if !ok {
			continue
		}
		courses[ci].Topics = append(courses[ci].Topics, ContentTopic{
			ID: row.ID, Title: row.Title, Summary: row.Summary,
			SortOrder: int(row.SortOrder), Archived: row.Archived, Items: []ContentItem{},
		})
		topicIndex[row.ID] = struct{ course, topic int }{ci, len(courses[ci].Topics) - 1}
	}

	for _, row := range itemsSrc {
		it := ContentItem{
			ID: row.ID, CourseID: row.CourseID, TopicID: row.TopicID.String,
			Kind: row.Kind, Title: row.Title, Summary: row.Summary,
			Prereqs: row.Prereqs, SortOrder: int(row.SortOrder),
			Svg: row.Svg, Icon: row.Icon, PluginID: row.PluginID,
			LessonBody: rawOrNil(row.LessonBody), Archived: row.Archived,
			CurriculumRole:        row.CurriculumRole.String,
			RequiredForCompletion: row.RequiredForCompletion.Bool,
			SkillIDs:              row.SkillIDs, LearningObjectives: row.LearningObjectives,
			ContentVersion: row.ContentVersion, PassPct: database.PgInt4Ptr(row.PassPct),
			Published: row.Published, PublishedAt: timestamptzPtr(row.PublishedAt),
			UpdatedAt: stampFor(itemStamps, row.ID),
		}
		if row.ProblemID.Valid {
			s := row.ProblemID.String
			it.ProblemID = &s
		}
		if it.PluginID == "" && it.ProblemID != nil {
			it.PluginID = *it.ProblemID
		}
		it.Difficulty = strPtr(row.Difficulty)
		it.EstimatedMinutes = database.PgInt4Ptr(row.EstimatedMinutes)
		loc, placed := topicIndex[row.TopicID.String]
		if !row.TopicID.Valid || !placed || courses[loc.course].ID != row.CourseID {
			if admin {
				if ci, ok := index[row.CourseID]; ok {
					courses[ci].UnplacedItems = append(courses[ci].UnplacedItems, it)
				}
			}
			continue
		}
		courses[loc.course].Topics[loc.topic].Items = append(courses[loc.course].Topics[loc.topic].Items, it)
	}
	return courses
}

func (r *Repository) enrichAdminCatalog(ctx context.Context, courses []ContentCourse) {
	if enrich, err := r.problemCatalogEnrichment(ctx); err == nil && len(enrich) > 0 {
		for ci := range courses {
			for ti := range courses[ci].Topics {
				for ii := range courses[ci].Topics[ti].Items {
					it := &courses[ci].Topics[ti].Items[ii]
					pid := it.ID
					if it.ProblemID != nil && *it.ProblemID != "" {
						pid = *it.ProblemID
					}
					e, ok := enrich[pid]
					if !ok {
						continue
					}
					if it.Gist == "" && e.Gist != "" {
						it.Gist = e.Gist
					}
					if it.Svg == "" && e.Svg != "" {
						it.Svg = e.Svg
					}
				}
			}
		}
	}
}

type problemEnrichment struct {
	Gist string
	Svg  string
}

func (r *Repository) problemCatalogEnrichment(ctx context.Context) (map[string]problemEnrichment, error) {
	rows, err := r.db.Pool().Query(ctx, `
		select id, coalesce(gist, ''), coalesce(svg, '')
		from learn.problems
		where archived_at is null
		  and (nullif(btrim(coalesce(gist, '')), '') is not null
		       or nullif(btrim(coalesce(svg, '')), '') is not null)`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string]problemEnrichment)
	for rows.Next() {
		var id, gist, svg string
		if err := rows.Scan(&id, &gist, &svg); err != nil {
			return nil, err
		}
		out[id] = problemEnrichment{Gist: gist, Svg: svg}
	}
	return out, rows.Err()
}
