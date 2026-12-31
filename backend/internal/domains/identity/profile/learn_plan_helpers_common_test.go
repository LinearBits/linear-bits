package profile

import "strings"

func learnCovers(key tableColumn) bool {
	if learnEmbedded {
		return false
	}
	return strings.HasPrefix(key.table, "learn.")
}
