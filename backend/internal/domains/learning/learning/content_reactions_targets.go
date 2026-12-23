package learning

import (
	"context"
	"errors"
	"regexp"
	"strings"
)

// maxContentReactionsPerAccount bounds one account's reaction rows. The whole
// library is about 1,150 scenes, 500 animations and 460 games, so a learner
// who reacted to everything stays well under it; a script minting votes on
// made-up ids does not grow the table (or the scene tally) without bound.
const maxContentReactionsPerAccount = 5000

// ErrContentReactionLimit is a new vote from an account at the cap. Changing
// or clearing a vote it already holds is always allowed.
var ErrContentReactionLimit = errors.New("content reaction limit reached")

const (
	problemDojoGamePrefix   = "problem:"
	problemArcadeGamePrefix = "problem-arcade:"
	// alternateReplaySeparator joins a problem's plugin id and an approach in
	// an alternate-solution replay id (`<problem>--<approach>`).
	alternateReplaySeparator = "--"
)

// dojoGameIDPattern is the shape of a base dojo game id ("two-pointers").
// The game registry lives in the Learn bundle, so the API checks the shape
// and the per-account cap bounds the rest.
var dojoGameIDPattern = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)

// contentReactionTargetLookup answers what the embedded books cannot: scenes
// an admin created or retired, and which ids name a problem.
type contentReactionTargetLookup interface {
	MemorySceneReactionTarget(ctx context.Context, problemID, sceneID string) (created, retired bool, err error)
	KnownProblemPlugin(ctx context.Context, id string) (bool, error)
}

// contentReactionTargetExists reports whether entityID names something a
// learner can react to. A vote used to be stored for any well-formed id, so
// made-up ids grew the table that every scene read tallies.
func (h *Handler) contentReactionTargetExists(
	ctx context.Context,
	store ContentReactionStore,
	entityType, entityID string,
) (bool, error) {
	lookup, _ := store.(contentReactionTargetLookup)
	switch entityType {
	case ContentReactionScene:
		problemID, sceneID, ok := splitSceneContentReactionID(entityID)
		if !ok {
			return false, nil
		}
		return sceneReactionTargetExists(ctx, &h.sceneBook, lookup, problemID, sceneID)
	case ContentReactionAnimation:
		return problemPluginExists(ctx, lookup, entityID)
	case ContentReactionGame:
		switch {
		case strings.HasPrefix(entityID, problemDojoGamePrefix):
			pluginID := strings.TrimPrefix(entityID, problemDojoGamePrefix)
			if _, ok := h.recallDojos.lookup(pluginID); ok {
				return true, nil
			}
			return problemPluginExists(ctx, lookup, pluginID)
		case strings.HasPrefix(entityID, problemArcadeGamePrefix):
			return problemPluginExists(ctx, lookup, strings.TrimPrefix(entityID, problemArcadeGamePrefix))
		default:
			return len(entityID) <= 64 && dojoGameIDPattern.MatchString(entityID), nil
		}
	default:
		return false, nil
	}
}

// sceneReactionTargetExists: a scene in the book or one an admin created, not
// retired and not a removed illustration. The front illustration ("front-scene")
// is drawn by the client for problems with or without a book entry, so it only
// needs a known problem.
func sceneReactionTargetExists(
	ctx context.Context,
	book *sceneBookCache,
	lookup contentReactionTargetLookup,
	problemID, sceneID string,
) (bool, error) {
	if isRemovedIllustration(problemID, sceneID) {
		return false, nil
	}
	if err := book.load(); err != nil {
		return false, err
	}
	problem, inBook := book.problemByID[problemID]
	if sceneID == platformFrontSceneID {
		if inBook {
			return true, nil
		}
		return problemPluginExists(ctx, lookup, problemID)
	}
	sampled := false
	if inBook {
		for _, sample := range problem.Samples {
			if sample.ID == sceneID {
				sampled = true
				break
			}
		}
	}
	if lookup == nil {
		return sampled, nil
	}
	created, retired, err := lookup.MemorySceneReactionTarget(ctx, problemID, sceneID)
	if err != nil {
		return false, err
	}
	return (sampled || created) && !retired, nil
}

// problemPluginExists accepts a problem, plugin, animation or item id, and an
// alternate-solution replay of one. Without a lookup (a store with no
// database) the id cannot be checked and the per-account cap is the bound.
func problemPluginExists(ctx context.Context, lookup contentReactionTargetLookup, id string) (bool, error) {
	id = strings.TrimSpace(id)
	if id == "" || strings.Contains(id, ":") {
		return false, nil
	}
	if lookup == nil {
		return true, nil
	}
	if base, _, alternate := strings.Cut(id, alternateReplaySeparator); alternate && base != "" {
		if ok, err := lookup.KnownProblemPlugin(ctx, id); ok || err != nil {
			return ok, err
		}
		return lookup.KnownProblemPlugin(ctx, base)
	}
	return lookup.KnownProblemPlugin(ctx, id)
}

func (r *Repository) MemorySceneReactionTarget(
	ctx context.Context,
	problemID, sceneID string,
) (created, retired bool, err error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return false, false, errorsSceneRetirementStoreUnavailable()
	}
	err = r.db.Pool().QueryRow(ctx, `
select
  exists (
    select 1 from public.memory_scene_overrides
    where problem_id = $1 and scene_id = $2 and source = $3
  ),
  exists (
    select 1 from public.memory_scene_retirements
    where problem_id = $1 and scene_id = $2
  )`, problemID, sceneID, memorySceneSourceCreated).Scan(&created, &retired)
	return created, retired, err
}

func (r *Repository) KnownProblemPlugin(ctx context.Context, id string) (bool, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return false, errorsSceneRetirementStoreUnavailable()
	}
	var known bool
	err := r.db.Pool().QueryRow(ctx, `
select exists (select 1 from public.problems where id = $1 or plugin_id = $1)
    or exists (select 1 from public.problem_animations where animation_id = $1)
    or exists (select 1 from public.items where id = $1 and kind = 'problem')`, id).Scan(&known)
	return known, err
}

// problemPluginBatchLookup answers KnownProblemPlugin for many ids in one
// round trip. A preference push may name up to maxMemoryScenePreferencesPush
// front illustrations of problems outside the book, each a lookup of its own.
type problemPluginBatchLookup interface {
	KnownProblemPlugins(ctx context.Context, ids []string) (map[string]bool, error)
}

func (r *Repository) KnownProblemPlugins(ctx context.Context, ids []string) (map[string]bool, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errorsSceneRetirementStoreUnavailable()
	}
	out := make(map[string]bool, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select q.id,
  exists (select 1 from public.problems where id = q.id or plugin_id = q.id)
  or exists (select 1 from public.problem_animations where animation_id = q.id)
  or exists (select 1 from public.items where id = q.id and kind = 'problem')
from unnest($1::text[]) as q(id)`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var known bool
		if err := rows.Scan(&id, &known); err != nil {
			return nil, err
		}
		out[id] = known
	}
	return out, rows.Err()
}

var (
	_ contentReactionTargetLookup = (*Repository)(nil)
	_ problemPluginBatchLookup    = (*Repository)(nil)
)

// sceneReactionTargetKey names one (problem, scene) pair.
type sceneReactionTargetKey struct{ problemID, sceneID string }

type sceneReactionTargetVerdict struct{ created, retired bool }

// sceneReactionTargetBatchLookup answers MemorySceneReactionTarget for many
// pairs in one round trip. A preference push carries up to
// maxMemoryScenePreferencesPush pairs; asking one query per pair made every
// converge push a run of thousands of sequential database calls.
type sceneReactionTargetBatchLookup interface {
	MemorySceneReactionTargets(ctx context.Context, keys []sceneReactionTargetKey) (map[sceneReactionTargetKey]sceneReactionTargetVerdict, error)
}

func (r *Repository) MemorySceneReactionTargets(
	ctx context.Context,
	keys []sceneReactionTargetKey,
) (map[sceneReactionTargetKey]sceneReactionTargetVerdict, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errorsSceneRetirementStoreUnavailable()
	}
	out := make(map[sceneReactionTargetKey]sceneReactionTargetVerdict, len(keys))
	if len(keys) == 0 {
		return out, nil
	}
	problemIDs := make([]string, len(keys))
	sceneIDs := make([]string, len(keys))
	for i, k := range keys {
		problemIDs[i], sceneIDs[i] = k.problemID, k.sceneID
	}
	rows, err := r.db.Pool().Query(ctx, `
select k.problem_id, k.scene_id,
  exists (
    select 1 from public.memory_scene_overrides o
    where o.problem_id = k.problem_id and o.scene_id = k.scene_id and o.source = $3
  ),
  exists (
    select 1 from public.memory_scene_retirements rt
    where rt.problem_id = k.problem_id and rt.scene_id = k.scene_id
  )
from unnest($1::text[], $2::text[]) as k(problem_id, scene_id)`,
		problemIDs, sceneIDs, memorySceneSourceCreated)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var k sceneReactionTargetKey
		var v sceneReactionTargetVerdict
		if err := rows.Scan(&k.problemID, &k.sceneID, &v.created, &v.retired); err != nil {
			return nil, err
		}
		out[k] = v
	}
	return out, rows.Err()
}

var _ sceneReactionTargetBatchLookup = (*Repository)(nil)

// prefetchedSceneReactionTargets serves MemorySceneReactionTarget from one
// batch answer and memoizes KnownProblemPlugin, so sceneReactionTargetExists
// keeps a single rule while a whole push costs O(1) scene round trips.
type prefetchedSceneReactionTargets struct {
	base     contentReactionTargetLookup
	verdicts map[sceneReactionTargetKey]sceneReactionTargetVerdict
	plugins  map[string]bool
}

func prefetchSceneReactionTargets(
	ctx context.Context,
	book *sceneBookCache,
	lookup contentReactionTargetLookup,
	keys []sceneReactionTargetKey,
) (contentReactionTargetLookup, error) {
	batch, ok := lookup.(sceneReactionTargetBatchLookup)
	if !ok {
		return lookup, nil
	}
	verdicts, err := batch.MemorySceneReactionTargets(ctx, keys)
	if err != nil {
		return nil, err
	}
	plugins := map[string]bool{}
	if pluginBatch, ok := lookup.(problemPluginBatchLookup); ok {
		if ids := frontScenePluginIDs(book, keys); len(ids) > 0 {
			if plugins, err = pluginBatch.KnownProblemPlugins(ctx, ids); err != nil {
				return nil, err
			}
		}
	}
	return &prefetchedSceneReactionTargets{base: lookup, verdicts: verdicts, plugins: plugins}, nil
}

// frontScenePluginIDs lists the ids sceneReactionTargetExists hands
// problemPluginExists: the front illustration of a problem outside the book,
// and the base of an alternate-solution replay id.
func frontScenePluginIDs(book *sceneBookCache, keys []sceneReactionTargetKey) []string {
	if book.load() != nil {
		return nil
	}
	seen := make(map[string]bool, len(keys))
	out := make([]string, 0, len(keys))
	add := func(id string) {
		if id != "" && !strings.Contains(id, ":") && !seen[id] {
			seen[id] = true
			out = append(out, id)
		}
	}
	for _, k := range keys {
		if k.sceneID != platformFrontSceneID {
			continue
		}
		if _, inBook := book.problemByID[k.problemID]; inBook {
			continue
		}
		id := strings.TrimSpace(k.problemID)
		add(id)
		if base, _, alternate := strings.Cut(id, alternateReplaySeparator); alternate {
			add(base)
		}
	}
	return out
}

func (p *prefetchedSceneReactionTargets) MemorySceneReactionTarget(
	ctx context.Context, problemID, sceneID string,
) (bool, bool, error) {
	if v, ok := p.verdicts[sceneReactionTargetKey{problemID, sceneID}]; ok {
		return v.created, v.retired, nil
	}
	return p.base.MemorySceneReactionTarget(ctx, problemID, sceneID)
}

func (p *prefetchedSceneReactionTargets) KnownProblemPlugin(ctx context.Context, id string) (bool, error) {
	if known, ok := p.plugins[id]; ok {
		return known, nil
	}
	known, err := p.base.KnownProblemPlugin(ctx, id)
	if err == nil {
		p.plugins[id] = known
	}
	return known, err
}
