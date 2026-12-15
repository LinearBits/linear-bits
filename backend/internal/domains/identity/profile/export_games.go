package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var exportGamesQueries = []privacy.ExportQuery{
	{
		Key: "game_stats", Table: "public.game_stats",
		SQL: `select game_id, mmr, wins, losses, draws, streak, best_streak,
                     matches_played, updated_at
                from public.game_stats where profile_id = $1`,
	},
}
