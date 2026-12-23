package games

import (
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/games/sqlcgen"
)

func gameRowToMap(id, title string, sortOrder int32, active bool, createdAt time.Time) map[string]any {
	return map[string]any{
		"id": id, "title": title, "sortOrder": sortOrder, "active": active, "createdAt": createdAt,
	}
}

func listActiveGameRowToMap(g sqlcgen.ListActiveGamesRow) map[string]any {
	return gameRowToMap(g.ID, g.Title, g.SortOrder, g.Active, g.CreatedAt.Time)
}

func getGameByIDRowToMap(g sqlcgen.GetGameByIDRow) map[string]any {
	return gameRowToMap(g.ID, g.Title, g.SortOrder, g.Active, g.CreatedAt.Time)
}
