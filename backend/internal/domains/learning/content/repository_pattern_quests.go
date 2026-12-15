package content

import (
	"context"
)

// ListPatternQuests returns published quiz items whose lesson_body marks questKind=pattern.
// Metadata (draw/question counts, questKind) is projected via JSON operators so the
// full lesson_body is never transferred for the list endpoint.
//
// The version is picked as authoredCheckpointVersion picks it for the
// checkpoint and the grader: the item's own first, then the body's, then "1".
func (r *Repository) ListPatternQuests(ctx context.Context) ([]ContentPatternQuest, error) {
	const q = `
		select
		  i.id,
		  i.course_id,
		  coalesce(i.topic_id, ''),
		  coalesce(i.title, ''),
		  coalesce(i.summary, ''),
		  100 as pass_pct,
		  coalesce(nullif(btrim(coalesce(i.content_version, '')), ''), nullif(btrim(coalesce(i.lesson_body->>'contentVersion', '')), ''), '1'),
		  coalesce(nullif(btrim(coalesce(i.lesson_body->>'questKind', '')), ''), 'pattern'),
		  coalesce(jsonb_typeof(i.lesson_body->'drawCount'), 'null') as draw_type,
		  case
		    when jsonb_typeof(i.lesson_body->'drawCount') = 'number'
		     and (i.lesson_body->>'drawCount') ~ '^[0-9]{1,6}$'
		    then (i.lesson_body->>'drawCount')::int
		    else -1
		  end as draw_count,
		  coalesce(jsonb_array_length(coalesce(i.lesson_body->'questions', '[]'::jsonb)), 0)
		from public.items i
		join public.courses c
		  on c.id = i.course_id
		 and c.archived_at is null
		left join public.topics t
		  on t.id = i.topic_id
		 and t.course_id = i.course_id
		 and t.archived_at is null
		where i.kind = 'quiz'
		  and i.archived_at is null
		  and i.published_at is not null
		  and (i.topic_id is null or t.id is not null)
		  and i.id like '%-pattern-quest'
		  and (
		    i.lesson_body->>'questKind' is null
		    or btrim(coalesce(i.lesson_body->>'questKind', '')) = ''
		    or i.lesson_body->>'questKind' = 'pattern'
		  )
		  and jsonb_typeof(coalesce(i.lesson_body->'questions', 'null'::jsonb)) = 'array'
		order by i.course_id, i.id`

	rows, err := r.db.Pool().Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []ContentPatternQuest{}
	for rows.Next() {
		var (
			id, courseID, topicID, title, summary, version, questKind, drawType string
			passPct, drawCount, questionCount                                   int
		)
		if err := rows.Scan(
			&id, &courseID, &topicID, &title, &summary, &passPct, &version,
			&questKind, &drawType, &drawCount, &questionCount,
		); err != nil {
			return nil, err
		}
		if questionCount <= 0 {
			continue
		}
		var drawPtr *int
		if drawType != "null" {
			if drawCount <= 0 || drawCount > questionCount {
				continue
			}
			d := drawCount
			drawPtr = &d
		}
		out = append(out, ContentPatternQuest{
			ID: id, CourseID: courseID, TopicID: topicID, Title: title, Summary: summary,
			PassPct: passPct, DrawCount: drawPtr, QuestionCount: questionCount,
			ContentVersion: version, QuestKind: "pattern",
		})
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}
