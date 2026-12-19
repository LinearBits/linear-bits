package content

import (
	"context"
	"errors"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
)

func (h *Handler) LoadPublishedRecallDojoProblem(ctx context.Context, p *identitykit.Profile, id string) (string, string, *entitlementkit.UnlockHint, error) {
	if h == nil || h.repo == nil || h.engine == nil || !h.engine.HasPaywallRegistry() ||
		((p == nil || p.IsAnonymous) && !h.freeLearningPolicy(ctx)) {
		return "", "", nil, errors.New("dojo content authorization unavailable")
	}
	id = itemalias.Canonical(id)
	canonical := false
	if resolver, ok := h.repo.(problemIDResolver); ok {
		resolved, err := resolver.ResolveProblemContentID(ctx, id)
		if err != nil {
			return "", "", nil, err
		}
		if resolved != "" {
			id, canonical = resolved, true
		}
	}
	// Only ID, PluginID and Archived are read below: the statement row is
	// enough, where the full load resolved the alias again and read every
	// solution, tag, animation and quiz row.
	var problem *ContentProblem
	var err error
	if brief, ok := h.repo.(problemBriefLoader); ok && canonical {
		problem, err = brief.ContentProblemBriefByCanonicalID(ctx, id)
	} else {
		problem, err = h.repo.ContentProblemByID(ctx, id)
	}
	if err != nil || problem == nil || problem.Archived {
		return "", "", nil, err
	}
	placements, err := h.repo.PublicItemIDsByProblemID(ctx, problem.ID)
	if err != nil || len(placements) == 0 {
		return "", "", nil, err
	}
	opts := resolveOpts(p)
	resolved, err := h.engine.Resolve(ctx, opts)
	if err != nil || resolved == nil {
		return "", "", nil, errors.New("dojo content authorization unavailable")
	}
	access := h.finishProblemAccess(ctx, problemAccess{
		opts: opts, res: resolved, offerCache: map[string]bool{}, includeSecrets: true,
	}, problem.ID, "", placements, true)
	pluginID := strings.TrimSpace(problem.PluginID)
	if pluginID == "" {
		pluginID = problem.ID
	}
	if access.locked || !access.includeSecrets {
		probe := *problem
		h.gateProblemAccess(ctx, access, &probe)
		probe.Unlock.Locked = true
		return problem.ID, pluginID, &probe.Unlock, nil
	}
	return problem.ID, pluginID, nil, nil
}
