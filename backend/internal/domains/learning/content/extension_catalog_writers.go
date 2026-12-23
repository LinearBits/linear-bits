package content

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
)

func writeExtensionCourse(ctx context.Context, tx pgx.Tx, paywalls ProblemPaywallWriter, packID, track, packIcon, family string, index int, course extensionCourse, legacy bool, adopted map[string]bool) error {
	icon := packIcon
	if icon == "" {
		icon = "BookOpen"
		if legacy {
			icon = "Braces"
		}
	}
	if err := upsertExtensionRow(ctx, tx, "courses", packID, `insert into public.courses (id, extension_pack_id, title, summary, icon, family, sort_order)
		values ($1, $2, $3, $4, $5, $6, $7)
		on conflict (id) do update set title = excluded.title, summary = excluded.summary,
			icon = case when $8 then courses.icon else excluded.icon end,
			family = case when $8 then courses.family else excluded.family end,
			sort_order = case when $8 then courses.sort_order else excluded.sort_order end, archived_at = null
		where courses.extension_pack_id = excluded.extension_pack_id`, course.ID, packID, course.Title, course.Summary, icon, family, 10000+index, legacy); err != nil {
		return err
	}
	if !legacy {
		category := extensionTopicBrowse{Title: course.Title, Summary: course.Summary, Icon: icon}
		if err := writeExtensionCategory(ctx, tx, packID, track, course.ID, course.ID, index, category, nil); err != nil {
			return err
		}
	}
	for topicIndex, topic := range course.Topics {
		if err := upsertExtensionRow(ctx, tx, "topics", packID, `insert into public.topics (id, extension_pack_id, course_id, title, summary, sort_order)
			values ($1, $2, $3, $4, $5, $6)
			on conflict (id) do update set course_id = excluded.course_id, title = excluded.title,
				summary = excluded.summary, sort_order = excluded.sort_order, archived_at = null
			where topics.extension_pack_id = excluded.extension_pack_id`, topic.ID, packID, course.ID, topic.Title, topic.Summary, topicIndex); err != nil {
			return err
		}
		if topic.Browse != nil {
			if err := writeExtensionCategory(ctx, tx, packID, track, course.ID, topic.ID, topicIndex, *topic.Browse, []string{topic.ID}); err != nil {
				return err
			}
		}
		for lessonIndex, lesson := range topic.Lessons {
			if adopted[lesson.ID] {
				if err := writeAdoptedLessonStudy(ctx, tx, packID, lesson); err != nil {
					return err
				}
				continue
			}
			if err := writeExtensionLesson(ctx, tx, packID, course.ID, topic.ID, lessonIndex, lesson); err != nil {
				return err
			}
		}
		order := len(topic.Lessons)
		for problemIndex, problem := range topic.Problems {
			if err := writeExtensionProblem(ctx, tx, paywalls, packID, course.ID, topic.ID, order+problemIndex, problem); err != nil {
				return err
			}
		}
		order += len(topic.Problems)
		for quizIndex, checkpoint := range topic.Checkpoints {
			if adopted[checkpoint.ID] {
				continue
			}
			if err := writeExtensionCheckpoint(ctx, tx, packID, course.ID, topic.ID, order+quizIndex, checkpoint); err != nil {
				return err
			}
		}
	}
	return nil
}

func writeExtensionCategory(ctx context.Context, tx pgx.Tx, packID, trackID, courseID, categoryID string, index int, category extensionTopicBrowse, topics []string) error {
	contract := "teach-practice-assess"
	if len(topics) != 0 {
		contract = "lesson-only"
	}
	if err := upsertExtensionRow(ctx, tx, "browse_categories", packID, `insert into public.browse_categories
		(id, extension_pack_id, title, summary, description, icon, sort_order, item_mode, curriculum_contract)
		values ($1, $2, $3, $4, $5, $6, $7, 'curriculum', $8)
		on conflict (id) do update set title = excluded.title, summary = excluded.summary, description = excluded.description,
			icon = excluded.icon, sort_order = case when $8 = 'lesson-only' then browse_categories.sort_order else excluded.sort_order end,
			archived_at = null
		where browse_categories.extension_pack_id = excluded.extension_pack_id`,
		categoryID, packID, category.Title, category.Summary, category.Description, category.Icon, 10000+index, contract); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `insert into public.browse_category_sources (category_id, course_id, topic_ids) values ($1, $2, $3)
		on conflict (category_id, course_id) do update set topic_ids = excluded.topic_ids`, categoryID, courseID, topics); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `insert into public.browse_track_categories (track_id, category_id, sort_order) values ($1, $2, $3)
		on conflict (track_id, category_id) do update set sort_order = excluded.sort_order`, trackID, categoryID, index)
	return err
}

func writeExtensionProblem(ctx context.Context, tx pgx.Tx, paywalls ProblemPaywallWriter, packID, courseID, topicID string, order int, p extensionProblem) error {
	var prevDifficulty string
	prevErr := tx.QueryRow(ctx, `select coalesce(difficulty, '') from public.problems where id = $1`, p.ID).Scan(&prevDifficulty)
	if prevErr != nil && !errors.Is(prevErr, pgx.ErrNoRows) {
		return prevErr
	}
	isNew := errors.Is(prevErr, pgx.ErrNoRows)
	if err := upsertExtensionRow(ctx, tx, "problems", packID, `insert into public.problems
		(id, extension_pack_id, title, summary, difficulty, narrative, time_complexity, space_complexity, plugin_id, extension_doodles)
		values ($1, $2, $3, $4, $5, $6, $7, $8, $1, $9)
		on conflict (id) do update set title = excluded.title, summary = excluded.summary, difficulty = excluded.difficulty,
			narrative = excluded.narrative, time_complexity = excluded.time_complexity,
			space_complexity = excluded.space_complexity, extension_doodles = excluded.extension_doodles,
			archived_at = null, updated_at = now()
		where problems.extension_pack_id = excluded.extension_pack_id`, p.ID, packID, p.Title, p.Summary,
		p.Difficulty, p.Narrative, p.TimeComplexity, p.SpaceComplexity, p.Doodles); err != nil {
		return err
	}
	required := p.Required == nil || *p.Required
	role := "core"
	if !required {
		role = "practice"
	}
	skills := extensionItemSkills(nil, topicID, courseID, p.Tags)
	objectives := extensionItemObjectives(nil, "Implement and verify "+strings.TrimSpace(p.Title)+".")
	if err := upsertExtensionRow(ctx, tx, "items", packID, `insert into public.items
		(id, extension_pack_id, course_id, topic_id, problem_id, kind, title, summary, difficulty, sort_order,
		prereqs, curriculum_role, required_for_completion, skill_ids, learning_objectives, published_at)
		values ($1, $2, $3, $4, $1, 'problem', $5, $6, $7, $8, $9, $10, $11, $12, $13, now())
		on conflict (id) do update set course_id = excluded.course_id, topic_id = excluded.topic_id,
			title = excluded.title, summary = excluded.summary, difficulty = excluded.difficulty, sort_order = excluded.sort_order,
			prereqs = excluded.prereqs, curriculum_role = excluded.curriculum_role,
			required_for_completion = excluded.required_for_completion,
			skill_ids = excluded.skill_ids, learning_objectives = excluded.learning_objectives,
			archived_at = null, published_at = coalesce(items.published_at, now())
		where items.extension_pack_id = excluded.extension_pack_id and items.kind = 'problem'`,
		p.ID, packID, courseID, topicID, p.Title, p.Summary, p.Difficulty, order, nonNilStrings(p.Prereqs),
		role, required, skills, objectives); err != nil {
		return err
	}
	if isNew {
		if err := applyNewProblemAccess(ctx, tx, paywalls, p.ID, "", p.Difficulty); err != nil {
			return err
		}
	} else if err := syncProblemDifficultyAccess(ctx, tx, p.ID, prevDifficulty, p.Difficulty); err != nil {
		return err
	}
	for _, table := range []string{"problem_animations", "solutions", "problem_tags"} {
		if _, err := tx.Exec(ctx, `delete from public.`+table+` where problem_id = $1`, p.ID); err != nil {
			return err
		}
	}
	for index, animation := range p.Animations {
		if _, err := tx.Exec(ctx, `insert into public.problem_animations (problem_id, animation_id, label, is_default, sort_order)
			values ($1, $2, $3, $4, $5)`, p.ID, animation.ID, animation.Label, animation.Default, index); err != nil {
			return err
		}
	}
	for index, solution := range p.Solutions {
		if _, err := tx.Exec(ctx, `insert into public.solutions (problem_id, language, file, code, is_primary, sort_order)
			values ($1, $2, $3, $4, $5, $6)`, p.ID, solution.Language, solution.File, solution.Code, index == 0, index); err != nil {
			return err
		}
	}
	for _, tag := range p.Tags {
		if _, err := tx.Exec(ctx, `insert into public.tags (id, label) values ($1, $1) on conflict do nothing`, tag); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `insert into public.problem_tags (problem_id, tag_id) values ($1, $2) on conflict do nothing`, p.ID, tag); err != nil {
			return err
		}
	}
	return nil
}

func extensionLessonBody(lesson extensionLesson) ([]byte, error) {
	if strings.TrimSpace(lesson.ContentVersion) == "" {
		return nil, fmt.Errorf("lesson %s needs a content version", lesson.ID)
	}
	if lesson.EstimatedMinutes != nil && (*lesson.EstimatedMinutes < 1 || *lesson.EstimatedMinutes > 600) {
		return nil, fmt.Errorf("lesson %s estimated minutes must be between 1 and 600", lesson.ID)
	}
	if len(lesson.Blocks) == 0 {
		return nil, fmt.Errorf("lesson %s needs at least one block", lesson.ID)
	}
	for index, raw := range lesson.Blocks {
		var block struct {
			Kind string `json:"kind"`
		}
		if err := json.Unmarshal(raw, &block); err != nil || !extensionLessonBlockKinds[block.Kind] {
			return nil, fmt.Errorf("lesson %s block %d has unsupported kind %q", lesson.ID, index, block.Kind)
		}
	}
	body := map[string]any{"blocks": lesson.Blocks}
	legacy := !strings.HasPrefix(lesson.ID, "ext-")
	if legacy {
		body["kind"] = "lesson"
		body["contentVersion"] = lesson.ContentVersion
		body["title"] = lesson.Title
		body["summary"] = lesson.Summary
		body["estimatedMinutes"] = lesson.EstimatedMinutes
		body["tags"] = nonNilStrings(lesson.Tags)
	}
	for key, raw := range map[string]json.RawMessage{
		"notebookContent": lesson.NotebookContent,
		"notebookComic":   lesson.NotebookComic,
	} {
		if len(raw) == 0 {
			continue
		}
		if !legacy || len(raw) > maxExtensionLessonBookBytes || !isJSONObject(raw) {
			return nil, fmt.Errorf("lesson %s has invalid %s", lesson.ID, key)
		}
		body[key] = raw
	}
	if err := addExtensionLessonBook(body, lesson); err != nil {
		return nil, err
	}
	return json.Marshal(body)
}

func isJSONObject(raw json.RawMessage) bool {
	trimmed := bytes.TrimSpace(raw)
	return len(trimmed) > 1 && trimmed[0] == '{'
}

// addExtensionLessonBook files a lesson's book into its stored body: the
// definition and quiz under notebookContent, the comic under notebookComic,
// and Animate / Doodles / Games / Similar under lessonBook.
func addExtensionLessonBook(body map[string]any, lesson extensionLesson) error {
	raw := bytes.TrimSpace(lesson.Book)
	if len(raw) == 0 || bytes.Equal(raw, []byte("null")) {
		return nil
	}
	fail := func(format string, args ...any) error {
		return fmt.Errorf("lesson %s book: %s", lesson.ID, fmt.Sprintf(format, args...))
	}
	if len(raw) > maxExtensionLessonBookBytes {
		return fail("is %d bytes (max %d)", len(raw), maxExtensionLessonBookBytes)
	}
	var book extensionLessonBook
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&book); err != nil {
		return fail("%v", err)
	}
	notebook := map[string]any{}
	for name, part := range map[string]json.RawMessage{
		"definition":    book.Definition,
		"anatomy":       book.Anatomy,
		"nestedCircles": book.NestedCircles,
		"verbFlow":      book.VerbFlow,
	} {
		if len(part) == 0 {
			continue
		}
		if !isJSONObject(part) {
			return fail("%s must be an object", name)
		}
		notebook[name] = part
	}
	if book.Quiz != nil {
		if len(book.Quiz) < 3 || len(book.Quiz) > 6 {
			return fail("quiz has %d questions (3-6)", len(book.Quiz))
		}
		for index, question := range book.Quiz {
			if strings.TrimSpace(question.Prompt) == "" || len(question.Choices) < 2 || len(question.Choices) > 4 ||
				question.AnswerIndex < 0 || question.AnswerIndex >= len(question.Choices) {
				return fail("quiz question %d needs a prompt, 2-4 choices and a valid answerIndex", index+1)
			}
		}
		notebook["quiz"] = map[string]any{"questions": book.Quiz}
	}
	if len(notebook) > 0 {
		body["notebookContent"] = notebook
	}
	if len(book.Comic) > 0 {
		if !isJSONObject(book.Comic) {
			return fail("comic must be an object")
		}
		body["notebookComic"] = book.Comic
	}
	study := map[string]any{}
	for name, part := range map[string]json.RawMessage{"animation": book.Animation, "doodles": book.Doodles} {
		if len(part) == 0 {
			continue
		}
		if !isJSONObject(part) {
			return fail("%s must be an object", name)
		}
		study[name] = part
	}
	if book.Game != "" {
		if !extensionID.MatchString(book.Game) {
			return fail("game %q is not a Dojo game id", book.Game)
		}
		study["game"] = book.Game
	}
	if book.Similar != nil {
		if len(book.Similar) == 0 || len(book.Similar) > 6 {
			return fail("similar lists %d ids (1-6)", len(book.Similar))
		}
		seen := make(map[string]bool, len(book.Similar))
		for _, id := range book.Similar {
			if !extensionID.MatchString(id) || id == lesson.ID {
				return fail("similar id %q is not another item id", id)
			}
			if seen[id] {
				return fail("similar lists %q twice", id)
			}
			seen[id] = true
		}
		study["similar"] = book.Similar
	}
	if len(study) > 0 {
		body["lessonBook"] = study
	}
	return nil
}

func writeAdoptedLessonStudy(ctx context.Context, tx pgx.Tx, packID string, lesson extensionLesson) error {
	body := map[string]any{}
	if err := addExtensionLessonBook(body, lesson); err != nil {
		return err
	}
	if len(body) == 0 {
		return nil
	}
	extras, err := json.Marshal(body)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `update public.items set lesson_body = coalesce(lesson_body, '{}'::jsonb) || $3::jsonb
		where id = $1 and extension_pack_id = $2 and kind = 'reading'`, lesson.ID, packID, extras)
	return err
}

func writeExtensionLesson(ctx context.Context, tx pgx.Tx, packID, courseID, topicID string, order int, lesson extensionLesson) error {
	body, err := extensionLessonBody(lesson)
	if err != nil {
		return err
	}
	legacy := !strings.HasPrefix(lesson.ID, "ext-")
	estimatedMinutes := lesson.EstimatedMinutes
	if legacy {
		estimatedMinutes = nil
	}
	skills := extensionItemSkills(lesson.SkillIDs, topicID, courseID, lesson.Tags)
	objectives := extensionItemObjectives(lesson.LearningObjectives, "Complete "+strings.TrimSpace(lesson.Title)+".")
	return upsertExtensionRow(ctx, tx, "items", packID, `insert into public.items
		(id, extension_pack_id, course_id, topic_id, kind, title, summary, estimated_minutes, sort_order, lesson_body,
		content_version, learning_objectives, prereqs, skill_ids, curriculum_role, required_for_completion, published_at)
		values ($1, $2, $3, $4, 'reading', $5, $6, $7, $8, $9, $10, $11, $12, $13, 'core', true, now())
		on conflict (id) do update set course_id = excluded.course_id, topic_id = excluded.topic_id,
			title = excluded.title, summary = excluded.summary, estimated_minutes = excluded.estimated_minutes,
			sort_order = excluded.sort_order, lesson_body = excluded.lesson_body, content_version = excluded.content_version,
			learning_objectives = excluded.learning_objectives, prereqs = excluded.prereqs, skill_ids = excluded.skill_ids, archived_at = null,
			published_at = case when $14 then items.published_at else coalesce(items.published_at, now()) end
		where items.extension_pack_id = excluded.extension_pack_id and items.kind = 'reading'`,
		lesson.ID, packID, courseID, topicID, lesson.Title, lesson.Summary, estimatedMinutes, order, body,
		lesson.ContentVersion, objectives, nonNilStrings(lesson.Prereqs), skills, legacy)
}

// extensionCheckpointPayload builds the stored lesson_body for a pack
// checkpoint and refuses one the grader could not score.
func extensionCheckpointPayload(checkpoint extensionCheckpoint) ([]byte, error) {
	body := map[string]any{
		"kind": "checkpoint", "contentVersion": checkpoint.ContentVersion, "questions": checkpoint.Questions,
	}
	if !strings.HasPrefix(checkpoint.ID, "ext-") {
		questions, err := legacyPackCheckpointQuestions(checkpoint.Questions)
		if err != nil {
			return nil, fmt.Errorf("checkpoint %s: %w", checkpoint.ID, err)
		}
		body["passPct"] = 100
		body["questions"] = questions
	}
	payload, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	if _, ok := checkpointFromItem(&ContentItem{
		ID: checkpoint.ID, Kind: "quiz", LessonBody: payload, ContentVersion: checkpoint.ContentVersion,
	}); !ok || strings.TrimSpace(checkpoint.ContentVersion) == "" {
		return nil, fmt.Errorf("checkpoint %s has invalid questions or content version", checkpoint.ID)
	}
	return payload, nil
}

func writeExtensionCheckpoint(ctx context.Context, tx pgx.Tx, packID, courseID, topicID string, order int, checkpoint extensionCheckpoint) error {
	payload, err := extensionCheckpointPayload(checkpoint)
	if err != nil {
		return err
	}
	skills := extensionItemSkills(checkpoint.SkillIDs, topicID, courseID, nil)
	objectives := extensionItemObjectives(checkpoint.LearningObjectives, "Pass "+strings.TrimSpace(checkpoint.Title)+" at 100%.")
	return upsertExtensionRow(ctx, tx, "items", packID, `insert into public.items
		(id, extension_pack_id, course_id, topic_id, kind, title, sort_order, lesson_body, content_version,
		prereqs, pass_pct, summary, estimated_minutes, skill_ids, learning_objectives, curriculum_role, required_for_completion, published_at)
		values ($1, $2, $3, $4, 'quiz', $5, $6, $7, $8, $9, 100, $10, $11, $12, $13, 'assessment', true, now())
		on conflict (id) do update set course_id = excluded.course_id, topic_id = excluded.topic_id,
			title = excluded.title, sort_order = excluded.sort_order, lesson_body = excluded.lesson_body,
			content_version = excluded.content_version, prereqs = excluded.prereqs, summary = excluded.summary,
			estimated_minutes = excluded.estimated_minutes, skill_ids = excluded.skill_ids,
			learning_objectives = excluded.learning_objectives, archived_at = null,
			published_at = case when $14 then items.published_at else coalesce(items.published_at, now()) end
		where items.extension_pack_id = excluded.extension_pack_id and items.kind = 'quiz'
		  and (items.lesson_body = excluded.lesson_body or items.content_version <> excluded.content_version)`,
		checkpoint.ID, packID, courseID, topicID, checkpoint.Title, order, payload, checkpoint.ContentVersion,
		nonNilStrings(checkpoint.Prereqs), checkpoint.Summary, checkpoint.EstimatedMinutes, skills,
		objectives, !strings.HasPrefix(checkpoint.ID, "ext-"))
}
