package search

import (
	"context"
	"sort"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/pgkit"
	"golang.org/x/sync/errgroup"
)

// PlanSearcher searches prep plans owned by domains/learning/prep.
type PlanSearcher func(ctx context.Context, ownerID, query, likePattern string, limit int, titlesOnly bool) ([]Hit, error)

// GameSearcher searches games owned by domains/learning/games.
type GameSearcher func(ctx context.Context, query string, limit int) ([]Hit, error)

// RepositoryOption configures domain searchers injected by internal/app.
type RepositoryOption func(*Repository)

// WithPlanSearcher wires prep-plan search into enterprise/search.
func WithPlanSearcher(fn PlanSearcher) RepositoryOption {
	return func(r *Repository) { r.searchPlans = fn }
}

// WithGameSearcher wires arcade-game search into enterprise/search.
func WithGameSearcher(fn GameSearcher) RepositoryOption {
	return func(r *Repository) { r.searchGames = fn }
}

// Repository implements Store with Postgres FTS + trigram fallback.
type Repository struct {
	db          *database.DB
	searchPlans PlanSearcher
	searchGames GameSearcher
}

func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{db: db}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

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
			pgkit.LiteralSQL(searchBranchInterview),
			pgkit.LiteralSQL(searchBranchBoard),
			pgkit.LiteralSQL(searchBranchCourse),
			pgkit.LiteralSQL(searchBranchItem),
			pgkit.LiteralSQL(searchBranchArticle),
			pgkit.LiteralSQL(searchBranchTicket),
			pgkit.LiteralSQL(searchBranchAppointment),
		}
	case "learn":
		// hitMatchesScope keeps every core category except jobs (interview).
		return []pgkit.SafeFragment{
			pgkit.LiteralSQL(searchBranchBoard),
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
	includeLearnExtras := scope == "" || scope == "all" || scope == "learn"
	var (
		out      []Hit
		planHits []Hit
		gameHits []Hit
	)
	g, gctx := errgroup.WithContext(ctx)
	g.Go(func() error {
		rows, err := r.db.Pool().Query(gctx, sqlText, uid, query, pat, limit, kinds)
		if err != nil {
			return err
		}
		defer rows.Close()
		local := make([]Hit, 0, limit)
		for rows.Next() {
			var h Hit
			if err := rows.Scan(&h.Kind, &h.Category, &h.ID, &h.Title, &h.Subtitle, &h.URL, &h.Score); err != nil {
				return err
			}
			local = append(local, h)
		}
		if err := rows.Err(); err != nil {
			return err
		}
		out = local
		return nil
	})
	if includeLearnExtras && r.searchPlans != nil && kindAllowed(kinds, "plan") {
		g.Go(func() error {
			hits, err := r.searchPlans(gctx, ownerID, query, pat, limit, kinds != nil)
			if err != nil {
				return err
			}
			planHits = hits
			return nil
		})
	}
	if includeLearnExtras && r.searchGames != nil && kindAllowed(kinds, "game") {
		g.Go(func() error {
			hits, err := r.searchGames(gctx, query, limit)
			if err != nil {
				return err
			}
			gameHits = hits
			return nil
		})
	}
	if err := g.Wait(); err != nil {
		return nil, err
	}
	if len(planHits) == 0 && len(gameHits) == 0 {
		return out, nil
	}
	for _, h := range planHits {
		if kinds != nil {
			h.Subtitle = ""
		}
		out = append(out, h)
	}
	for _, h := range gameHits {
		if kinds != nil {
			h.Subtitle = ""
		}
		out = append(out, h)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Score != out[j].Score {
			return out[i].Score > out[j].Score
		}
		return out[i].Title < out[j].Title
	})
	if len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}

func kindAllowed(kinds []string, target string) bool {
	if kinds == nil {
		return true
	}
	for _, k := range kinds {
		if k == target {
			return true
		}
	}
	return false
}
