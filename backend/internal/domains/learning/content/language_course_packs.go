package content

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/jackc/pgx/v5"
)

// Keep the installed bank's original choice identity and payload schema.
func legacyPackCheckpointQuestions(raw json.RawMessage) ([]map[string]any, error) {
	var packQuestions []struct {
		ID      string `json:"id"`
		Prompt  string `json:"prompt"`
		Explain string `json:"explain"`
		Choices []struct {
			Label   string `json:"label"`
			Correct bool   `json:"correct"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(raw, &packQuestions); err != nil {
		return nil, err
	}
	questions := make([]map[string]any, 0, len(packQuestions))
	for _, question := range packQuestions {
		choices := make([]map[string]any, 0, len(question.Choices))
		for _, choice := range question.Choices {
			choices = append(choices, map[string]any{"label": choice.Label, "isCorrect": choice.Correct})
		}
		questions = append(questions, map[string]any{
			"id": question.ID, "prompt": question.Prompt, "explain": question.Explain, "choices": choices,
		})
	}
	return questions, nil
}

func languagePackCourseID(packID string) string {
	switch packID {
	case "go":
		return "golang-tiny"
	case "java":
		return "java-micro-coding"
	case "python":
		return "python-micro-coding"
	}
	return ""
}

func extensionCoursePrefix(packID, id string) string {
	if legacyID := languagePackCourseID(packID); legacyID != "" {
		if id == legacyID || strings.HasPrefix(id, legacyID+"-") {
			return legacyID
		}
		if strings.HasPrefix(id, packID+"-") {
			return packID + "-"
		}
	}
	return "ext-" + packID + "-"
}

// Transfer only rows already attached to this course and present in the pack.
// The IDs stay in place for progress, attempts, saved items, and incoming links.
func adoptLanguagePack(ctx context.Context, tx pgx.Tx, packID string, course extensionCourse) (map[string]bool, error) {
	var topics, readings, quizzes, categories []string
	for _, topic := range course.Topics {
		topics = append(topics, topic.ID)
		if topic.Browse != nil {
			categories = append(categories, topic.ID)
		}
		for _, lesson := range topic.Lessons {
			readings = append(readings, lesson.ID)
		}
		for _, checkpoint := range topic.Checkpoints {
			quizzes = append(quizzes, checkpoint.ID)
		}
	}
	for _, table := range []string{"courses", "browse_tracks"} {
		if _, err := tx.Exec(ctx, `update public.`+table+` set extension_pack_id = $2
			where id = $1 and extension_pack_id is null`, course.ID, packID); err != nil {
			return nil, err
		}
	}
	if _, err := tx.Exec(ctx, `update public.topics set extension_pack_id = $2
		where course_id = $1 and extension_pack_id is null and id = any($3::text[])`,
		course.ID, packID, topics); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, `update public.items set extension_pack_id = $2
		where course_id = $1 and extension_pack_id is null
		  and ((kind = 'reading' and id = any($3::text[])) or (kind = 'quiz' and id = any($4::text[])))
		returning id`, course.ID, packID, readings, quizzes)
	if err != nil {
		return nil, err
	}
	itemIDs, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return nil, err
	}
	adopted := make(map[string]bool, len(itemIDs))
	for _, id := range itemIDs {
		adopted[id] = true
	}
	_, err = tx.Exec(ctx, `update public.browse_categories c set extension_pack_id = $2
		where c.extension_pack_id is null and c.id = any($3::text[])
		  and exists (select 1 from public.browse_category_sources s where s.category_id = c.id and s.course_id = $1)
		  and not exists (select 1 from public.browse_category_sources s where s.category_id = c.id and s.course_id <> $1)`,
		course.ID, packID, categories)
	return adopted, err
}
