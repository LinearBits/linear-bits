package app

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/learning/games"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func newWiredSearchRepository(db *database.DB, prepRepo *prep.Repository, gamesRepo *games.Repository) *search.Repository {
	opts := []search.RepositoryOption{
		search.WithOwnerSearchers(newSearchOwnerSearchers(db)),
	}
	if prepRepo != nil {
		opts = append(opts, search.WithPlanSearcher(func(ctx context.Context, ownerID, query, likePattern string, limit int, titlesOnly bool) ([]search.Hit, error) {
			rows, err := prepRepo.SearchPrepPlans(ctx, ownerID, query, likePattern, limit, titlesOnly)
			if err != nil {
				return nil, err
			}
			out := make([]search.Hit, len(rows))
			for i, h := range rows {
				out[i] = search.Hit{
					Kind: h.Kind, Category: h.Category, ID: h.ID,
					Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score,
				}
			}
			return out, nil
		}))
	}
	if gamesRepo != nil {
		opts = append(opts, search.WithGameSearcher(func(ctx context.Context, query string, limit int) ([]search.Hit, error) {
			rows, err := gamesRepo.SearchGames(ctx, query, limit)
			if err != nil {
				return nil, err
			}
			out := make([]search.Hit, len(rows))
			for i, h := range rows {
				out[i] = search.Hit{
					Kind: h.Kind, Category: h.Category, ID: h.ID,
					Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score,
				}
			}
			return out, nil
		}))
	}
	return search.NewRepository(db, opts...)
}
