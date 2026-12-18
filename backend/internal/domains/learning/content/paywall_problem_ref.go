package content

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
)

type problemIDResolver interface {
	ResolveProblemContentID(ctx context.Context, id string) (string, error)
}

// problemBriefLoader loads a problem's statement row only, by canonical id.
type problemBriefLoader interface {
	ContentProblemBriefByCanonicalID(ctx context.Context, problemID string) (*ContentProblem, error)
}

type problemIDBatchResolver interface {
	ResolveProblemContentIDs(ctx context.Context, ids []string) (map[string]string, error)
}

// canonicalProblemRef maps a problems.id or a catalog items.id onto the
// problems row the paywall must evaluate. The second return is the original
// catalog item id when the caller passed one, so unlock hints can name that
// placement. Repositories that do not resolve aliases leave the id unchanged.
//
// A retired twin (itemalias) resolves through its canonical catalog item, so
// the gate decides — and the loader serves — the problem that replaced it.
func (h *Handler) canonicalProblemRef(ctx context.Context, id string) (problemID, itemHint string) {
	id = itemalias.Canonical(id)
	if id == "" || h == nil || h.repo == nil {
		return id, ""
	}
	resolver, ok := h.repo.(problemIDResolver)
	if !ok {
		return id, ""
	}
	resolved, err := resolver.ResolveProblemContentID(ctx, id)
	if err != nil {
		return id, ""
	}
	resolved = strings.TrimSpace(resolved)
	if resolved == "" {
		return id, ""
	}
	if resolved != id {
		return resolved, id
	}
	return resolved, ""
}

func (h *Handler) canonicalProblemRefs(ctx context.Context, ids []string) map[string]string {
	out := make(map[string]string, len(ids))
	pending := make([]string, 0, len(ids))
	// Keys stay the ids the caller passed; a retired twin is looked up as its
	// canonical item (see canonicalProblemRef).
	lookup := make(map[string]string, len(ids))
	for _, id := range ids {
		out[id] = id
		lookup[id] = itemalias.Canonical(id)
		pending = append(pending, lookup[id])
	}
	if h == nil || h.repo == nil || len(pending) == 0 {
		for _, id := range ids {
			out[id] = lookup[id]
		}
		return out
	}
	if batch, ok := h.repo.(problemIDBatchResolver); ok {
		resolved, err := batch.ResolveProblemContentIDs(ctx, pending)
		if err == nil {
			for _, id := range ids {
				canon := strings.TrimSpace(resolved[lookup[id]])
				if canon == "" {
					canon = lookup[id]
				}
				out[id] = canon
			}
			return out
		}
	}
	for _, id := range ids {
		canon, _ := h.canonicalProblemRef(ctx, id)
		if canon == "" {
			canon = lookup[id]
		}
		out[id] = canon
	}
	return out
}
