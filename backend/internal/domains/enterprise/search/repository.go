package search

import (
	"context"
	"sort"
	"sync"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/pgkit"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// PlanSearcher searches prep plans owned by domains/learning/prep.
type PlanSearcher func(ctx context.Context, ownerID, query, likePattern string, limit int, titlesOnly bool) ([]Hit, error)

// GameSearcher searches games owned by domains/learning/games.
type GameSearcher func(ctx context.Context, query string, limit int) ([]Hit, error)

// OwnerBranchSearcher searches one canonical owner's records.
type OwnerBranchSearcher func(ctx context.Context, ownerID, query, likePattern string, limit int, titlesOnly bool) ([]Hit, error)

// OwnerSearchers supplies all canonical owner search functions for enterprise/search.
type OwnerSearchers struct {
	Interviews   OwnerBranchSearcher
	Boards       OwnerBranchSearcher
	Courses      OwnerBranchSearcher
	Items        OwnerBranchSearcher
	Articles     OwnerBranchSearcher
	Tickets      OwnerBranchSearcher
	Appointments OwnerBranchSearcher
}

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

// WithOwnerSearchers wires canonical owner branch searchers into enterprise/search.
func WithOwnerSearchers(s OwnerSearchers) RepositoryOption {
	return func(r *Repository) { r.owners = s }
}

// Repository fans out search queries across canonical domain owners.
type Repository struct {
	db          *database.DB
	searchPlans PlanSearcher
	searchGames GameSearcher
	owners      OwnerSearchers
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

type branchCall struct {
	fn    OwnerBranchSearcher
	kinds []string
}

func (r *Repository) branchesForScope(scope string) ([]branchCall, bool) {
	interview := branchCall{fn: r.owners.Interviews, kinds: []string{"interview"}}
	board := branchCall{fn: r.owners.Boards, kinds: []string{"room", "canvas"}}
	course := branchCall{fn: r.owners.Courses, kinds: []string{"course"}}
	item := branchCall{fn: r.owners.Items, kinds: []string{"lesson", "problem"}}
	article := branchCall{fn: r.owners.Articles, kinds: []string{"article"}}
	ticket := branchCall{fn: r.owners.Tickets, kinds: []string{"ticket"}}
	appointment := branchCall{fn: r.owners.Appointments, kinds: []string{"booking"}}
	switch scope {
	case "", "all":
		return []branchCall{interview, board, course, item, article, ticket, appointment}, true
	case "learn":
		return []branchCall{board, course, item, article, ticket, appointment}, true
	case "jobs":
		return []branchCall{interview}, true
	case "collab":
		return []branchCall{board}, true
	case "knowledge":
		return []branchCall{article}, true
	case "support":
		return []branchCall{ticket}, true
	case "bookings":
		return []branchCall{appointment}, true
	default:
		return nil, false
	}
}

func (r *Repository) Search(ctx context.Context, ownerID, query string, limit int) ([]Hit, error) {
	return r.search(ctx, ownerID, query, limit, nil, "")
}

// SearchScoped restricts the fan-out branches to owners that can match scope.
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
	if _, err := database.ParseUUID(ownerID); err != nil {
		return nil, err
	}
	if limit <= 0 {
		limit = defaultLimit
	}
	branches, ok := r.branchesForScope(scope)
	if !ok {
		return []Hit{}, nil
	}
	pat := "%" + pgkit.EscapeLike(query) + "%"
	titlesOnly := kinds != nil
	includeLearnExtras := scope == "" || scope == "all" || scope == "learn"

	var (
		mu  sync.Mutex
		out []Hit
	)
	appendHits := func(hits []Hit) {
		if len(hits) == 0 {
			return
		}
		mu.Lock()
		for _, h := range hits {
			if !kindAllowed(kinds, h.Kind) {
				continue
			}
			if titlesOnly {
				h.Subtitle = ""
				if h.Kind == "room" {
					h.URL = ""
				}
			}
			out = append(out, h)
		}
		mu.Unlock()
	}

	g, _ := safe.NewErrGroup(ctx)
	for _, b := range branches {
		if b.fn == nil || !anyKindAllowed(kinds, b.kinds) {
			continue
		}
		fn := b.fn
		name := "search.branch"
		if len(b.kinds) > 0 {
			name = "search.branch." + b.kinds[0]
		}
		g.Go(name, func(gctx context.Context) error {
			hits, err := fn(gctx, ownerID, query, pat, limit, titlesOnly)
			if err != nil {
				return err
			}
			appendHits(hits)
			return nil
		})
	}
	if includeLearnExtras && r.searchPlans != nil && kindAllowed(kinds, "plan") {
		g.Go("search.branch.plan", func(gctx context.Context) error {
			hits, err := r.searchPlans(gctx, ownerID, query, pat, limit, titlesOnly)
			if err != nil {
				return err
			}
			appendHits(hits)
			return nil
		})
	}
	if includeLearnExtras && r.searchGames != nil && kindAllowed(kinds, "game") {
		g.Go("search.branch.game", func(gctx context.Context) error {
			hits, err := r.searchGames(gctx, query, limit)
			if err != nil {
				return err
			}
			appendHits(hits)
			return nil
		})
	}
	if err := g.Wait(); err != nil {
		return nil, err
	}
	if len(out) == 0 {
		return []Hit{}, nil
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

func anyKindAllowed(kinds, candidates []string) bool {
	if kinds == nil {
		return true
	}
	for _, c := range candidates {
		if kindAllowed(kinds, c) {
			return true
		}
	}
	return false
}
