package search

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Repository implements Store with Postgres FTS + trigram fallback.
type Repository struct{ db *database.DB }

func NewRepository(db *database.DB) *Repository { return &Repository{db: db} }

var likeEscaper = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

// searchSQL only spans schemas Pad owns (public and unified crm_ops). Jobs
// records (linear_job.*) are searched via the injected JobsSearcher port.
const searchSQL = `
with q as (
  select websearch_to_tsquery('english', $2) as tsq,
         $2::text as raw,
         $3::text as pat,
         $5::text[] is not null as titles_only
),
hits as (
  (select 'plan'::text as kind,
          'learn'::text as category,
          id::text as id,
          title,
          left(coalesce(notes, ''), 120) as subtitle,
          ('/prep-plans/' || id::text) as url,
          greatest(case when q.titles_only then 0 else ts_rank(search_vector, q.tsq) end, similarity(title, q.raw) * 0.5)::float8 as score
   from public.prep_plans, q
   where owner_profile_id = $1
     and case when q.titles_only then title ilike q.pat escape '\'
              else search_vector @@ q.tsq or title % q.raw end
   order by 7 desc, 4 asc limit $4)

  union all

  (select 'interview',
          'jobs',
          id::text,
          title,
          left(coalesce(notes, ''), 120),
          ('/interview/' || id::text),
          greatest(case when q.titles_only then 0 else ts_rank(search_vector, q.tsq) end, similarity(title, q.raw) * 0.5)::float8
   from public.interview_sessions, q
   where owner_profile_id = $1
     and case when q.titles_only then title ilike q.pat escape '\'
              else search_vector @@ q.tsq or title % q.raw end
   order by 7 desc, 4 asc limit $4)

  union all

  (select case when board_kind = 'room' then 'room' else 'canvas' end,
          'collab',
          id::text,
          title,
          case when board_kind = 'room' and room_code is not null then 'Room ' || room_code else 'Canvas' end,
          case when board_kind = 'room' and room_code is not null then '/room/' || room_code else '/canvas/' || id::text end,
          greatest(case when q.titles_only then 0 else ts_rank(search_vector, q.tsq) end, similarity(title, q.raw) * 0.5)::float8
   from crm_ops.collab_boards, q
   where owner_profile_id = $1
     and archived_at is null
     and case when q.titles_only then title ilike q.pat escape '\'
              else search_vector @@ q.tsq or title % q.raw end
   order by 7 desc, 4 asc limit $4)

  union all

  (select 'game',
          'learn',
          id::text,
          title,
          'Arcade game',
          ('/games/' || id::text),
          greatest(ts_rank(search_vector, q.tsq), similarity(title, q.raw) * 0.5)::float8
   from public.games, q
   where active and (search_vector @@ q.tsq or title % q.raw)
   order by 7 desc, 4 asc limit $4)

  union all

  (select 'course',
          'learn',
          id,
          title,
          left(coalesce(summary, ''), 120),
          ('/learn/course/' || id),
          greatest(
            similarity(title, q.raw),
            case when lower(title) = lower(q.raw) then 0.95 when title ilike q.pat escape '\' then 0.68 else 0.45 end
          )::float8
   from public.courses, q
   where archived_at is null
     and (title ilike q.pat escape '\' or coalesce(summary, '') ilike q.pat escape '\')
   order by 7 desc, 4 asc limit $4)

  union all

  (select case when kind = 'lesson' then 'lesson' else 'problem' end,
          'learn',
          id,
          coalesce(nullif(title, ''), id),
          concat_ws(' · ', nullif(course_id, ''), nullif(difficulty, '')),
          ('/problem/' || id),
          greatest(
            similarity(coalesce(title, ''), q.raw),
            case when lower(coalesce(title, '')) = lower(q.raw) then 0.94 when coalesce(title, '') ilike q.pat escape '\' then 0.64 else 0.40 end
          )::float8
   from public.items, q
   where archived_at is null
     and published_at is not null
     and (coalesce(title, '') ilike q.pat escape '\' or coalesce(summary, '') ilike q.pat escape '\')
   order by 7 desc, 4 asc limit $4)

  union all

  (select 'article',
          'knowledge',
          slug,
          coalesce(nullif(title, ''), slug),
          left(coalesce(nullif(summary, ''), nullif(subtitle, ''), doc_kind), 120),
          ('/articles/' || slug),
          greatest(
            similarity(coalesce(title, ''), q.raw),
            case when coalesce(title, '') ilike q.pat escape '\' then 0.66 else 0.44 end
          )::float8
   from crm_ops.documents, q
   where tenant_id = kernel.system_tenant_id()
     and doc_kind = 'studio_article'
     and is_public
     and not coalesce(archived, false)
     and deleted_at is null
     and status = 'published'
     and nullif(slug, '') is not null
     and (
       coalesce(title, '') ilike q.pat escape '\'
       or coalesce(summary, '') ilike q.pat escape '\'
       or coalesce(subtitle, '') ilike q.pat escape '\'
     )
   order by 7 desc, 4 asc limit $4)

  union all

  (select 'ticket',
          'support',
          id,
          coalesce(nullif(subject, ''), coalesce(reference, 'Support ticket')),
          concat_ws(' · ', nullif(reference, ''), nullif(status, ''), nullif(kind, '')),
          '/feedback',
          case when coalesce(reference, '') ilike q.pat escape '\' then 0.88 else 0.58 end::float8
   from crm_ops.tickets, q
   where not coalesce(archived, false)
     and not coalesce(voided, false)
     and ticket_origin = 'product_feedback'
     and reporter_profile_id = $1
     and (not q.titles_only or coalesce(nullif(subject, ''), reference) ilike q.pat escape '\')
     and (
       coalesce(subject, '') ilike q.pat escape '\'
       or coalesce(description, '') ilike q.pat escape '\'
       or coalesce(reference, '') ilike q.pat escape '\'
     )
   order by 7 desc, 4 asc limit $4)

  union all

  (select 'booking',
          'bookings',
          id,
          coalesce(nullif(name, ''), nullif(invitee_name, ''), 'Scheduled meeting'),
          concat_ws(' · ', nullif(invitee_email, ''), nullif(status, ''), nullif(booking_origin, '')),
          '/scheduling',
          0.56::float8
   from crm_ops.appointments, q
   where not coalesce(archived, false)
     and not coalesce(voided, false)
     and (owner_profile_id = $1 or booker_profile_id = $1)
     and (not q.titles_only or coalesce(nullif(name, ''), invitee_name) ilike q.pat escape '\')
     and (
       coalesce(name, '') ilike q.pat escape '\'
       or coalesce(invitee_name, '') ilike q.pat escape '\'
       or coalesce(invitee_email, '') ilike q.pat escape '\'
       or coalesce(invitee_notes, '') ilike q.pat escape '\'
     )
   order by 7 desc, 4 asc limit $4)
)
select kind, category, id, title,
       case when $5::text[] is null then subtitle else '' end,
       case when $5::text[] is not null and kind = 'room' then '' else url end,
       score
from hits
where ($5::text[] is null or kind = any($5::text[]))
order by score desc, title asc
limit $4
`

func (r *Repository) Search(ctx context.Context, ownerID, query string, limit int) ([]Hit, error) {
	return r.SearchKinds(ctx, ownerID, query, limit, nil)
}

// SearchKinds applies a delegated allowlist before ranking the final page.
// A non-nil list limits private records to title matches and withholds
// subtitles and room codes. Nil retains the full first-party search.
func (r *Repository) SearchKinds(ctx context.Context, ownerID, query string, limit int, kinds []string) ([]Hit, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 {
		limit = defaultLimit
	}
	pat := "%" + likeEscaper.Replace(query) + "%"

	rows, err := r.db.Pool().Query(ctx, searchSQL, uid, query, pat, limit, kinds)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]Hit, 0, limit)
	for rows.Next() {
		var h Hit
		if err := rows.Scan(&h.Kind, &h.Category, &h.ID, &h.Title, &h.Subtitle, &h.URL, &h.Score); err != nil {
			return nil, err
		}
		out = append(out, h)
	}
	return out, rows.Err()
}
