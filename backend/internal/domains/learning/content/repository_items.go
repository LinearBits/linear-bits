package content

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// ---- Items ----

func itemFromFields(
	id, courseID string,
	topicID pgtype.Text,
	kind, title, summary, svg, icon string,
	problemID, difficulty, curriculumRole pgtype.Text,
	estimatedMinutes, passPct pgtype.Int4,
	requiredForCompletion pgtype.Bool,
	prereqs, skillIDs, learningObjectives []string,
	contentVersion string,
	published bool,
	publishedAt pgtype.Timestamptz,
	sortOrder int32,
	lessonBody []byte,
	archived bool,
) *ContentItem {
	it := &ContentItem{
		ID: id, CourseID: courseID, TopicID: topicID.String,
		Kind: kind, Title: title, Summary: summary,
		Prereqs: prereqs, SortOrder: int(sortOrder),
		Svg: svg, Icon: icon, LessonBody: rawOrNil(lessonBody),
		Archived:              archived,
		CurriculumRole:        curriculumRole.String,
		RequiredForCompletion: requiredForCompletion.Bool,
		SkillIDs:              skillIDs, LearningObjectives: learningObjectives,
		ContentVersion: contentVersion, PassPct: intPtr(passPct),
		Published: published, PublishedAt: timestamptzPtr(publishedAt),
	}
	it.ProblemID = strPtr(problemID)
	if it.ProblemID != nil {
		it.PluginID = *it.ProblemID
	}
	it.Difficulty = strPtr(difficulty)
	it.EstimatedMinutes = intPtr(estimatedMinutes)
	return it
}

func itemUpsertParams(in ItemInput) postgres.UpsertItemParams {
	var prereqs any
	if in.Prereqs != nil {
		prereqs = in.Prereqs
	}
	var skillIDs any
	if in.SkillIDs != nil {
		skillIDs = in.SkillIDs
	}
	var learningObjectives any
	if in.LearningObjectives != nil {
		learningObjectives = in.LearningObjectives
	}
	return postgres.UpsertItemParams{
		ID:                    in.ID,
		CourseID:              in.CourseID,
		TopicID:               database.OptionalText(in.TopicID),
		ProblemID:             database.OptionalText(in.ProblemID),
		Kind:                  optionalStringIface(in.Kind),
		Title:                 database.OptionalText(in.Title),
		Summary:               database.OptionalText(in.Summary),
		Difficulty:            database.OptionalText(in.Difficulty),
		EstimatedMinutes:      optionalInt32(in.EstimatedMinutes),
		Prereqs:               prereqs,
		CurriculumRole:        database.OptionalText(in.CurriculumRole),
		RequiredForCompletion: optionalBool(in.RequiredForCompletion),
		SkillIds:              skillIDs,
		LearningObjectives:    learningObjectives,
		ContentVersion:        optionalStringIface(in.ContentVersion),
		PassPct:               optionalInt32(in.PassPct),
		SortOrder:             optionalInt32Iface(in.SortOrder),
		Svg:                   database.OptionalText(in.Svg),
		Icon:                  database.OptionalText(in.Icon),
		LessonBody:            in.LessonBody,
	}
}

func itemFromUpsertRow(row postgres.UpsertItemRow) *ContentItem {
	return itemFromFields(
		row.ID, row.CourseID, row.TopicID, row.Kind, row.Title, row.Summary, row.Svg, row.Icon,
		row.ProblemID, row.Difficulty, row.CurriculumRole,
		row.EstimatedMinutes, row.PassPct, row.RequiredForCompletion,
		row.Prereqs, row.SkillIds, row.LearningObjectives, row.ContentVersion,
		row.Published, row.PublishedAt,
		row.SortOrder, row.LessonBody, row.Archived,
	)
}

func itemFromUpdateRow(row postgres.UpdateItemRow, updatedAt *time.Time) *ContentItem {
	it := itemFromFields(
		row.ID, row.CourseID, row.TopicID, row.Kind, row.Title, row.Summary, row.Svg, row.Icon,
		row.ProblemID, row.Difficulty, row.CurriculumRole,
		row.EstimatedMinutes, row.PassPct, row.RequiredForCompletion,
		row.Prereqs, row.SkillIds, row.LearningObjectives, row.ContentVersion,
		row.Published, row.PublishedAt,
		row.SortOrder, row.LessonBody, row.Archived,
	)
	it.UpdatedAt = updatedAt
	return it
}

// validateItemPlacement runs inside the item write's transaction and locks the
// rows it reads, so a concurrent topic move cannot slip between check and write.
func validateItemPlacement(ctx context.Context, conn postgres.DBTX, id string, in ItemInput) error {
	courseID := in.CourseID
	var topicID pgtype.Text
	if in.TopicID != nil && *in.TopicID != "" {
		topicID = pgtype.Text{String: *in.TopicID, Valid: true}
	}
	if id != "" {
		var currentCourseID string
		var currentTopicID pgtype.Text
		err := conn.QueryRow(ctx, `select course_id, topic_id from public.items where id = $1 for update`, id).Scan(&currentCourseID, &currentTopicID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		if courseID == "" {
			courseID = currentCourseID
		}
		if in.TopicID == nil {
			topicID = currentTopicID
		}
	}
	if !topicID.Valid {
		return nil
	}
	var valid bool
	if err := conn.QueryRow(ctx, `select exists(select 1 from public.topics where id = $1 and course_id = $2 for share)`, topicID.String, courseID).Scan(&valid); err != nil {
		return err
	}
	if !valid {
		return errItemPlacement
	}
	return nil
}

func (r *Repository) ArchiveItem(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	qtx := r.db.Q.WithTx(tx)

	row, err := qtx.ItemTopicAndProblem(ctx, id)
	if database.IsNoRows(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}

	n, err := qtx.ArchiveItem(ctx, id)
	if err != nil {
		return false, err
	}
	if n == 0 {
		return false, nil
	}

	// Archive the linked problem only when no other active items still reference it.
	if row.ProblemID.Valid && row.ProblemID.String != "" {
		remaining, err := qtx.CountOtherActiveItemsForProblem(ctx, postgres.CountOtherActiveItemsForProblemParams{
			ProblemID: row.ProblemID,
			ExcludeID: id,
		})
		if err != nil {
			return false, err
		}
		if remaining == 0 {
			if _, err := qtx.ArchiveProblem(ctx, row.ProblemID.String); err != nil {
				return false, err
			}
			if _, err := qtx.ArchiveQuestionsByProblem(ctx, row.ProblemID); err != nil {
				return false, err
			}
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

// ReorderItem swaps the item with its neighbor in the same topic (delta -1 or +1).
// Returns the moved item, or (nil, nil) when the item is missing / already at the edge.
// reorderSortOrders returns the sort_order writes that swap siblings[idx] and
// siblings[swap] (siblings in sort_order, id order). When any two siblings
// share a sort_order (an import leaves every row at 0), the whole list is first
// renumbered densely in its current order: giving only the moved pair fresh
// values would sort them against the rest by stale ones.
func reorderSortOrders(siblings []postgres.ListTopicItemSortOrdersRow, idx, swap int) map[string]int32 {
	collides := false
	for i := 1; i < len(siblings); i++ {
		if siblings[i].SortOrder == siblings[i-1].SortOrder {
			collides = true
			break
		}
	}
	if !collides {
		return map[string]int32{
			siblings[idx].ID:  siblings[swap].SortOrder,
			siblings[swap].ID: siblings[idx].SortOrder,
		}
	}
	writes := map[string]int32{}
	for i, sibling := range siblings {
		order := int32(i)
		switch i {
		case idx:
			order = int32(swap)
		case swap:
			order = int32(idx)
		}
		if sibling.SortOrder != order {
			writes[sibling.ID] = order
		}
	}
	return writes
}

func (r *Repository) ReorderItem(ctx context.Context, id string, delta int) (*ContentItem, error) {
	defer r.cache.invalidateCatalog()
	if delta != -1 && delta != 1 {
		return nil, fmt.Errorf("delta must be -1 or 1")
	}

	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	qtx := r.db.Q.WithTx(tx)

	row, err := qtx.ItemTopicAndProblem(ctx, id)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if !row.TopicID.Valid {
		return nil, errItemNoTopic
	}

	siblings, err := qtx.ListTopicItemSortOrders(ctx, row.TopicID)
	if err != nil {
		return nil, err
	}
	idx := -1
	for i, s := range siblings {
		if s.ID == id {
			idx = i
			break
		}
	}
	if idx < 0 {
		return nil, nil
	}
	swap := idx + delta
	if swap >= 0 && swap < len(siblings) {
		writes := reorderSortOrders(siblings, idx, swap)
		ids := make([]string, 0, len(writes))
		for itemID := range writes {
			ids = append(ids, itemID)
		}
		sort.Strings(ids)
		// Lock every written row in global id order before writing any, as
		// publish does; writing in sibling order could deadlock against a
		// publish naming one as another's prerequisite.
		if err := lockItemRows(ctx, tx, ids); err != nil {
			return nil, err
		}
		for _, itemID := range ids {
			if _, err := qtx.SetItemSortOrder(ctx, postgres.SetItemSortOrderParams{
				ID: itemID, SortOrder: writes[itemID],
			}); err != nil {
				return nil, err
			}
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	updated, err := r.db.Q.GetItemByID(ctx, id)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return itemFromFields(
		updated.ID, updated.CourseID, updated.TopicID, updated.Kind, updated.Title, updated.Summary,
		updated.Svg, updated.Icon, updated.ProblemID, updated.Difficulty, updated.CurriculumRole,
		updated.EstimatedMinutes, updated.PassPct, updated.RequiredForCompletion,
		updated.Prereqs, updated.SkillIds, updated.LearningObjectives, updated.ContentVersion,
		updated.Published, updated.PublishedAt,
		updated.SortOrder, updated.LessonBody, updated.Archived,
	), nil
}

// UnarchiveItem restores an item and, when ArchiveItem took the item's problem
// down with it, that problem and its quiz questions. Restoring the item alone
// answered "restored" while every public read still hid it behind the
// archived problem.
func (r *Repository) UnarchiveItem(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	var problemID pgtype.Text
	err = tx.QueryRow(ctx,
		`select problem_id from public.items where id = $1 and archived_at is not null for update`, id,
	).Scan(&problemID)
	if database.IsNoRows(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if problemID.Valid && problemID.String != "" {
		// Runs while the item is still archived: its stamp is the evidence.
		if _, err := tx.Exec(ctx, unarchiveCascadedProblemSQL, problemID.String); err != nil {
			return false, err
		}
	}
	n, err := r.db.Q.WithTx(tx).UnarchiveItem(ctx, id)
	if err != nil || n == 0 {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

// unarchiveCascadedProblemSQL restores problem $1 when an item archive took it
// down, and the quiz questions that archive took with it. One transaction
// stamps every row it archives with the same now(), so a problem whose
// archived_at equals an archived item's was archived by that item; one an
// editor archived on its own is left alone.
const unarchiveCascadedProblemSQL = `
with cascaded as (
  select p.id, p.archived_at from public.problems p
  where p.id = $1 and p.archived_at is not null
    and exists (
      select 1 from public.items i
      where i.problem_id = p.id and i.archived_at = p.archived_at
    )
  for update of p
), restored as (
  update public.problems p set archived_at = null, updated_at = now()
  from cascaded c where p.id = c.id
  returning c.archived_at
)
update public.quiz_questions q set archived_at = null
from restored r
where q.problem_id = $1 and q.archived_at = r.archived_at`

// errItemHasLearnerRows refuses an item hard delete while learners hold
// progress under its id: none of those tables cascade, so an item later
// created under the same id would inherit the reads, results and drafts.
// Archive the item instead.
var errItemHasLearnerRows = errors.New("item still has learner progress")

const itemLearnerRowsQuery = `select exists(select 1 from public.lesson_reads where item_id = $1)
	or exists(select 1 from public.assessment_results where checkpoint_id = $1)
	or exists(select 1 from public.bookmarks where item_id = $1)
	or exists(select 1 from public.learning_notes where item_id = $1)
	or exists(select 1 from public.code_drafts where item_id = $1)
	or exists(select 1 from public.course_enrollments where last_item_id = $1)`

type rowQuerier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// refuseItemWithLearnerRows returns errItemHasLearnerRows when any learner
// progress row names the item.
func refuseItemWithLearnerRows(ctx context.Context, q rowQuerier, id string) error {
	var held bool
	if err := q.QueryRow(ctx, itemLearnerRowsQuery, id).Scan(&held); err != nil {
		return err
	}
	if held {
		return errItemHasLearnerRows
	}
	return nil
}

func (r *Repository) DeleteItem(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `select 1 from public.items where id = $1 for update`, id); err != nil {
		return false, err
	}
	if err := refuseItemWithLearnerRows(ctx, tx, id); err != nil {
		return false, err
	}
	n, err := r.db.Q.WithTx(tx).DeleteItem(ctx, id)
	if err != nil {
		return false, err
	}
	return n > 0, tx.Commit(ctx)
}
