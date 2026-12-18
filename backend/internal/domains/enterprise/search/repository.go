package search

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/pgkit"
)

// Repository implements Store with Postgres FTS + trigram fallback.
type Repository struct{ db *database.DB }

func NewRepository(db *database.DB) *Repository { return &Repository{db: db} }

var likeEscaper = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

// Static per-branch SQL fragments assembled by scope so single-domain searches
// never pay sequential scans/trigram checks across unrelated tables.
// Every branch only spans schemas Pad owns (public and unified crm_ops).
const (
	searchCTEPrefix = `
with q as (
  select websearch_to_tsquery('english', $2) as tsq,
         $2::text as raw,
         $3::text as pat,
         $5::text[] is not null as titles_only
),
hits as (
`
	searchBranchPlan = `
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
   order by 7 desc, 4 asc limit $4)`

	searchBranchInterview = `
  (select 'interview'::text as kind,
          'jobs'::text as category,
          id::text as id,
          title,
          left(coalesce(notes, ''), 120) as subtitle,
          ('/interview/' || id::text) as url,
          greatest(case when q.titles_only then 0 else ts_rank(search_vector, q.tsq) end, similarity(title, q.raw) * 0.5)::float8 as score
   from public.interview_sessions, q
   where owner_profile_id = $1
     and case when q.titles_only then title ilike q.pat escape '\'
              else search_vector @@ q.tsq or title % q.raw end
   order by 7 desc, 4 asc limit $4)`

	searchBranchBoard = `
  (select case when board_kind = 'room' then 'room' else 'canvas' end as kind,
          'collab'::text as category,
          id::text as id,
          title,
          case when board_kind = 'room' and room_code is not null then 'Room ' || room_code else 'Canvas' end as subtitle,
          case when board_kind = 'room' and room_code is not null then '/room/' || room_code else '/canvas/' || id::text end as url,
          greatest(case when q.titles_only then 0 else ts_rank(search_vector, q.tsq) end, similarity(title, q.raw) * 0.5)::float8 as score
   from crm_ops.collab_boards, q
   where owner_profile_id = $1
     and archived_at is null
     and case when q.titles_only then title ilike q.pat escape '\'
              else search_vector @@ q.tsq or title % q.raw end
   order by 7 desc, 4 asc limit $4)`

	searchBranchGame = `
  (select 'game'::text as kind,
          'learn'::text as category,
          id::text as id,
          title,
          'Arcade game'::text as subtitle,
          ('/games/' || id::text) as url,
          greatest(ts_rank(search_vector, q.tsq), similarity(title, q.raw) * 0.5)::float8 as score
   from public.games, q
   where active and (search_vector @@ q.tsq or title % q.raw)
   order by 7 desc, 4 asc limit $4)`

	searchBranchCourse = `
  (select 'course'::text as kind,
          'learn'::text as category,
          id,
          title,
          left(coalesce(summary, ''), 120) as subtitle,
          ('/learn/course/' || id) as url,
          greatest(
            similarity(title, q.raw),
            case when lower(title) = lower(q.raw) then 0.95 when title ilike q.pat escape '\' then 0.68 else 0.45 end
          )::float8 as score
   from public.courses, q
   where archived_at is null
     and (title ilike q.pat escape '\' or summary ilike q.pat escape '\')
   order by 7 desc, 4 asc limit $4)`

	searchBranchItem = `
  (select case when kind = 'lesson' then 'lesson' else 'problem' end as kind,
          'learn'::text as category,
          id,
          coalesce(nullif(title, ''), id) as title,
          concat_ws(' · ', nullif(course_id, ''), nullif(difficulty, '')) as subtitle,
          ('/problem/' || id) as url,
          greatest(
            similarity(coalesce(title, ''), q.raw),
            case when lower(title) = lower(q.raw) then 0.94 when title ilike q.pat escape '\' then 0.64 else 0.40 end
          )::float8 as score
   from public.items, q
   where archived_at is null
     and published_at is not null
     and (title ilike q.pat escape '\' or summary ilike q.pat escape '\')
   order by 7 desc, 4 asc limit $4)`

	searchBranchArticle = `
  (select 'article'::text as kind,
          'knowledge'::text as category,
          slug as id,
          coalesce(nullif(title, ''), slug) as title,
          left(coalesce(nullif(summary, ''), nullif(subtitle, ''), doc_kind), 120) as subtitle,
          ('/articles/' || slug) as url,
          greatest(
            similarity(coalesce(title, ''), q.raw),
            case when title ilike q.pat escape '\' then 0.66 else 0.44 end
          )::float8 as score
   from crm_ops.documents, q
   where tenant_id = kernel.system_tenant_id()
     and doc_kind = 'studio_article'
     and is_public
     and not coalesce(archived, false)
     and deleted_at is null
     and status = 'published'
     and nullif(slug, '') is not null
     and (
       title ilike q.pat escape '\'
       or summary ilike q.pat escape '\'
       or subtitle ilike q.pat escape '\'
     )
   order by 7 desc, 4 asc limit $4)`

	searchBranchTicket = `
  (select 'ticket'::text as kind,
          'support'::text as category,
          id,
          coalesce(nullif(subject, ''), coalesce(reference, 'Support ticket')) as title,
          concat_ws(' · ', nullif(reference, ''), nullif(status, ''), nullif(kind, '')) as subtitle,
          '/feedback'::text as url,
          case when reference ilike q.pat escape '\' then 0.88 else 0.58 end::float8 as score
   from crm_ops.tickets, q
   where not coalesce(archived, false)
     and not coalesce(voided, false)
     and ticket_origin = 'product_feedback'
     and reporter_profile_id = $1
     and (not q.titles_only or coalesce(nullif(subject, ''), reference) ilike q.pat escape '\')
     and (
       subject ilike q.pat escape '\'
       or description ilike q.pat escape '\'
       or reference ilike q.pat escape '\'
     )
   order by 7 desc, 4 asc limit $4)`

	searchBranchAppointment = `
  (select 'booking'::text as kind,
          'bookings'::text as category,
          id,
          coalesce(nullif(name, ''), nullif(invitee_name, ''), 'Scheduled meeting') as title,
          concat_ws(' · ', nullif(invitee_email, ''), nullif(status, ''), nullif(booking_origin, '')) as subtitle,
          '/scheduling'::text as url,
          0.56::float8 as score
   from crm_ops.appointments, q
   where not coalesce(archived, false)
     and not coalesce(voided, false)
     and (owner_profile_id = $1 or booker_profile_id = $1)
     and (not q.titles_only or coalesce(nullif(name, ''), invitee_name) ilike q.pat escape '\')
     and (
       name ilike q.pat escape '\'
       or invitee_name ilike q.pat escape '\'
       or invitee_email ilike q.pat escape '\'
       or invitee_notes ilike q.pat escape '\'
     )
   order by 7 desc, 4 asc limit $4)`

	searchCTESuffix = `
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
)

func searchBranchesForScope(scope string) []pgkit.SafeFragment {
	switch scope {
	case "", "all":
		return []pgkit.SafeFragment{
			pgkit.LiteralSQL(searchBranchPlan),
			pgkit.LiteralSQL(searchBranchInterview),
			pgkit.LiteralSQL(searchBranchBoard),
			pgkit.LiteralSQL(searchBranchGame),
			pgkit.LiteralSQL(searchBranchCourse),
			pgkit.LiteralSQL(searchBranchItem),
			pgkit.LiteralSQL(searchBranchArticle),
			pgkit.LiteralSQL(searchBranchTicket),
			pgkit.LiteralSQL(searchBranchAppointment),
		}
	case "learn":
		// hitMatchesScope keeps every core category except jobs (interview).
		return []pgkit.SafeFragment{
			pgkit.LiteralSQL(searchBranchPlan),
			pgkit.LiteralSQL(searchBranchBoard),
			pgkit.LiteralSQL(searchBranchGame),
			pgkit.LiteralSQL(searchBranchCourse),
			pgkit.LiteralSQL(searchBranchItem),
			pgkit.LiteralSQL(searchBranchArticle),
			pgkit.LiteralSQL(searchBranchTicket),
			pgkit.LiteralSQL(searchBranchAppointment),
		}
	case "jobs":
		return []pgkit.SafeFragment{pgkit.LiteralSQL(searchBranchInterview)}
	case "collab":
		return []pgkit.SafeFragment{pgkit.LiteralSQL(searchBranchBoard)}
	case "knowledge":
		return []pgkit.SafeFragment{pgkit.LiteralSQL(searchBranchArticle)}
	case "support":
		return []pgkit.SafeFragment{pgkit.LiteralSQL(searchBranchTicket)}
	case "bookings":
		return []pgkit.SafeFragment{pgkit.LiteralSQL(searchBranchAppointment)}
	default:
		return nil
	}
}

func buildSearchSQL(scope string) (string, bool) {
	branches := searchBranchesForScope(scope)
	if len(branches) == 0 {
		return "", false
	}
	query := pgkit.JoinFragments([]pgkit.SafeFragment{
		pgkit.LiteralSQL(searchCTEPrefix),
		pgkit.JoinFragments(branches, "\n\n  union all\n"),
		pgkit.LiteralSQL(searchCTESuffix),
	}, "")
	return query.SQL(), true
}

func (r *Repository) Search(ctx context.Context, ownerID, query string, limit int) ([]Hit, error) {
	return r.search(ctx, ownerID, query, limit, nil, "")
}

// SearchScoped restricts the UNION ALL branches to tables that can match scope.
func (r *Repository) SearchScoped(ctx context.Context, ownerID, query string, limit int, scope string) ([]Hit, error) {
	return r.search(ctx, ownerID, query, limit, nil, scope)
}

// SearchKinds applies a delegated allowlist before ranking the final page.
// A non-nil list limits private records to title matches and withholds
// subtitles and room codes. Nil retains the full first-party search.
func (r *Repository) SearchKinds(ctx context.Context, ownerID, query string, limit int, kinds []string) ([]Hit, error) {
	return r.search(ctx, ownerID, query, limit, kinds, "")
}

func (r *Repository) search(ctx context.Context, ownerID, query string, limit int, kinds []string, scope string) ([]Hit, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 {
		limit = defaultLimit
	}
	sqlText, ok := buildSearchSQL(scope)
	if !ok {
		return []Hit{}, nil
	}
	pat := "%" + likeEscaper.Replace(query) + "%"

	rows, err := r.db.Pool().Query(ctx, sqlText, uid, query, pat, limit, kinds)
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
