package learning

import "encoding/json"

const (
	maxDojoLevelResults = 128
	maxDojoLevelBytes   = 32 << 10
	maxDojoBestMoves    = 1<<53 - 1
)

type dojoLevelResult struct {
	Stars     int    `json:"stars"`
	BestMoves *int64 `json:"bestMoves"`
}

func normalizeDojoLevels(problemID string, raw json.RawMessage) []byte {
	if !isDojoProgressID(problemID) || len(raw) == 0 || len(raw) > maxDojoLevelBytes {
		return nil
	}
	var levels map[string]dojoLevelResult
	if json.Unmarshal(raw, &levels) != nil || len(levels) > maxDojoLevelResults {
		return nil
	}
	for id, result := range levels {
		clean, valid := cleanLearningItemID(id)
		if !valid || clean != id || result.Stars < 1 || result.Stars > 3 ||
			result.BestMoves == nil || *result.BestMoves < 0 || *result.BestMoves > maxDojoBestMoves {
			delete(levels, id)
		}
	}
	if len(levels) == 0 {
		return nil
	}
	canonical, _ := json.Marshal(levels)
	return canonical
}

func dojoLevelsFromColumn(raw []byte) json.RawMessage {
	if len(raw) <= len("{}") {
		return nil
	}
	return raw
}
