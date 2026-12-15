package learning

import (
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
)

// Learner state is keyed by catalog item id. Migration 375 retired one id of
// each same-problem twin pair and moved every stored row onto the surviving
// id, so an id a client sends is canonicalised (itemalias.Canonical) before it
// reaches a catalog or paywall gate or a store: an old link, cached catalog or
// unsynced device that still names a retired twin reads and writes the merged
// record instead of creating a second one the catalog no longer publishes.
//
// Ids that only embed an item id stay as sent: dojo:<gameId> rows name an
// arcade game (a retired twin's dojo is its own game), and memory-house:<locus>
// names a Memory House locus.

// canonicalItemID resolves a retired catalog item (or problem) id to the id
// that replaced it; any other id comes back trimmed and otherwise unchanged.
func canonicalItemID(id string) string { return itemalias.Canonical(id) }

// canonicalItemIDs canonicalises ids in place and drops the duplicates that
// leaves, keeping first positions.
func canonicalItemIDs(ids []string) []string { return itemalias.CanonicalIDs(ids) }

// cleanLearningItemID is cleanLearningID for an item or problem id.
func cleanLearningItemID(raw string) (string, bool) {
	id, ok := cleanLearningID(raw)
	if !ok {
		return id, false
	}
	return canonicalItemID(id), true
}

// requiredLearningItemID is requiredLearningID for an item or problem id.
func requiredLearningItemID(w http.ResponseWriter, raw, field string) (string, bool) {
	id, ok := requiredLearningID(w, raw, field)
	if !ok {
		return id, false
	}
	return canonicalItemID(id), true
}
