package app

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	contentsqlc "github.com/LinearBits/linear-bits/internal/domains/learning/content/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/domains/learning/games"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	learningsqlc "github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/jackc/pgx/v5/pgtype"
)

type prepTemplateItemAdapter struct{ content *content.Repository }

func (a prepTemplateItemAdapter) ResolvePlanTemplateItemMeta(ctx context.Context, itemIDs []string) (map[string]prep.TemplateItemMeta, error) {
	resolved, err := a.content.ResolvePlanTemplateItemMeta(ctx, itemIDs)
	if err != nil {
		return nil, err
	}
	out := make(map[string]prep.TemplateItemMeta, len(resolved))
	for id, meta := range resolved {
		out[id] = prep.TemplateItemMeta{
			ID:               meta.ID,
			Kind:             meta.Kind,
			Difficulty:       meta.Difficulty,
			EstimatedMinutes: meta.EstimatedMinutes,
			Resolved:         meta.Resolved,
		}
	}
	return out, nil
}

type gamesProfileAdapter struct{ profiles *profile.Repository }

func (a gamesProfileAdapter) ProfileAnonymousStatus(ctx context.Context, id string) (bool, bool, error) {
	return a.profiles.ProfileAnonymousStatus(ctx, id)
}

func (a gamesProfileAdapter) LeaderboardGlobalAccounts(ctx context.Context, limit int) ([]games.LeaderboardProfile, error) {
	rows, err := a.profiles.LeaderboardGlobalAccounts(ctx, limit)
	if err != nil {
		return nil, err
	}
	out := make([]games.LeaderboardProfile, len(rows))
	for i, row := range rows {
		out[i] = games.LeaderboardProfile{
			ID:          row.ID,
			DisplayName: row.DisplayName,
			AvatarSeed:  row.AvatarSeed,
			Level:       row.Level,
			XP:          row.XP,
		}
	}
	return out, nil
}

func (a gamesProfileAdapter) LeaderboardProfilesByIDs(ctx context.Context, ids []string) (map[string]games.LeaderboardProfile, error) {
	rows, err := a.profiles.LeaderboardProfilesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]games.LeaderboardProfile, len(rows))
	for id, row := range rows {
		out[id] = games.LeaderboardProfile{
			ID:          row.ID,
			DisplayName: row.DisplayName,
			AvatarSeed:  row.AvatarSeed,
			Level:       row.Level,
			XP:          row.XP,
		}
	}
	return out, nil
}

type generatorCatalogAdapter struct {
	content  *content.Repository
	learning *learning.Repository
}

func (a generatorCatalogAdapter) ListSessionCandidateItems(ctx context.Context, courseIDs []string) ([]contentsqlc.ListSessionCandidateItemsRow, error) {
	return a.content.ListSessionCandidateItems(ctx, courseIDs)
}

func (a generatorCatalogAdapter) ListSessionProblemProgress(ctx context.Context, profileID pgtype.UUID) ([]learningsqlc.ListSessionProblemProgressRow, error) {
	return a.learning.ListSessionProblemProgress(ctx, profileID)
}
