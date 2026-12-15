package content

import (
	"context"
	"strings"
)

func (r *Repository) PublicProblemPreviewRecords(
	ctx context.Context,
	itemIDs []string,
) ([]publicProblemPreviewRecord, error) {
	if len(itemIDs) == 0 {
		return []publicProblemPreviewRecord{}, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select
  i.id,
  p.title,
  coalesce(nullif(btrim(i.summary), ''), p.summary, ''),
  coalesce(nullif(btrim(i.difficulty), ''), p.difficulty, ''),
  coalesce(nullif(btrim(p.pattern), ''), c.title, ''),
  c.id,
  c.title,
  coalesce(m.oddity, ''),
  coalesce(m.turn, ''),
  p.id
from public.items i
join public.problems p
  on p.id = i.problem_id
 and p.archived_at is null
join public.courses c
  on c.id = i.course_id
 and c.archived_at is null
left join public.topics t
  on t.id = i.topic_id
 and t.course_id = i.course_id
 and t.archived_at is null
left join public.memory_room_specs m
  on m.item_id = i.id
where i.id = any($1::text[])
  and i.kind = 'problem'
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or t.id is not null)
order by array_position($1::text[], i.id)`, itemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	records := make([]publicProblemPreviewRecord, 0, len(itemIDs))
	indexByID := make(map[string]int, len(itemIDs))
	for rows.Next() {
		var (
			record           publicProblemPreviewRecord
			roomCaption, cue string
		)
		if err := rows.Scan(
			&record.Preview.ItemID,
			&record.Preview.Title,
			&record.Preview.Summary,
			&record.Preview.Difficulty,
			&record.Preview.Pattern,
			&record.Preview.Course.ID,
			&record.Preview.Course.Title,
			&roomCaption,
			&cue,
			&record.ProblemID,
		); err != nil {
			return nil, err
		}
		roomCaption = strings.TrimSpace(roomCaption)
		cue = strings.TrimSpace(cue)
		record.Preview.Room = PublicProblemPreviewRoom{Caption: roomCaption, Cue: cue}
		record.Preview.RelatedProblems = []PublicProblemPreviewLink{}
		records = append(records, record)
		indexByID[record.Preview.ItemID] = len(records) - 1
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	relatedRows, err := r.db.Pool().Query(ctx, `
select source_item_id, target_item_id
from public.memory_room_similar
where source_item_id = any($1::text[])
  and target_item_id = any($1::text[])
order by source_item_id, score desc, target_item_id`, itemIDs)
	if err != nil {
		return nil, err
	}
	defer relatedRows.Close()
	for relatedRows.Next() {
		var sourceID, targetID string
		if err := relatedRows.Scan(&sourceID, &targetID); err != nil {
			return nil, err
		}
		if index, ok := indexByID[sourceID]; ok {
			records[index].RelatedItemIDs = append(records[index].RelatedItemIDs, targetID)
		}
	}
	if err := relatedRows.Err(); err != nil {
		return nil, err
	}
	return records, nil
}

var _ publicProblemPreviewStore = (*Repository)(nil)
