package content

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// ErrProblemAccessUnavailable means the batch gate could not decide, as
// opposed to deciding "locked": the entitlement registry, the account's
// entitlements, the catalog snapshot behind Pro-course walls, or the placement
// query failed.
var ErrProblemAccessUnavailable = errors.New("problem access unavailable")

// ProblemsLockedForProfile batches paywall checks for progress/attempts/reviews
// sync: one entitlement Resolve + one placements query, shared offer cache.
//
// It fails CLOSED: a source it cannot read marks every id locked. Write paths
// rely on that. A read path must use ProblemsLockedForProfileChecked instead,
// or an outage reaches the client as a successful empty list.
func (h *Handler) ProblemsLockedForProfile(
	ctx context.Context, p *identitykit.Profile, problemIDs []string,
) map[string]bool {
	out, _ := h.problemsLockedForProfile(ctx, p, problemIDs, false)
	return out
}

// ProblemsLockedForProfileChecked is ProblemsLockedForProfile that reports an
// unreadable source as ErrProblemAccessUnavailable instead of folding it into
// "locked". Learner-state reads answer 503 on the error, so the client keeps
// its local copy rather than replacing it with an outage's empty list.
func (h *Handler) ProblemsLockedForProfileChecked(
	ctx context.Context, p *identitykit.Profile, problemIDs []string,
) (map[string]bool, error) {
	return h.problemsLockedForProfile(ctx, p, problemIDs, true)
}

// courseWallsUnreadable reports that Pro-course walls exist but the catalog
// snapshot mapping placements to courses cannot be read, the state in which
// proCourseWall fails closed.
func (h *Handler) courseWallsUnreadable(ctx context.Context) bool {
	if !h.engine.HasPaywallRefType(ctx, "course") {
		return false
	}
	_, ok := h.loadCatalogSnapshot(ctx)
	return !ok
}

func (h *Handler) problemsLockedForProfile(
	ctx context.Context, p *identitykit.Profile, problemIDs []string, checked bool,
) (map[string]bool, error) {
	out := make(map[string]bool, len(problemIDs))
	uniq := make([]string, 0, len(problemIDs))
	seen := make(map[string]struct{}, len(problemIDs))
	for _, id := range problemIDs {
		id = strings.TrimSpace(id)
		if id == "" {
			continue
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		uniq = append(uniq, id)
		out[id] = true
	}
	if len(uniq) == 0 {
		return out, nil
	}
	if h == nil {
		return out, ErrProblemAccessUnavailable
	}
	if checked {
		if h.engine == nil || !h.engine.HasPaywallRegistry() {
			return out, fmt.Errorf("%w: entitlement registry not wired", ErrProblemAccessUnavailable)
		}
		if err := h.engine.LoadPaywallCatalog(ctx); err != nil {
			return out, fmt.Errorf("%w: entitlement registry: %w", ErrProblemAccessUnavailable, err)
		}
		if !entitlementkit.Bypass(resolveOpts(p)) && h.courseWallsUnreadable(ctx) {
			return out, fmt.Errorf("%w: catalog snapshot unreadable", ErrProblemAccessUnavailable)
		}
	}
	if h.freeLearningPolicy(ctx) {
		if h.repo == nil {
			return out, fmt.Errorf("%w: content store not wired", ErrProblemAccessUnavailable)
		}
		canonical := h.canonicalProblemRefs(ctx, uniq)
		ids := make([]string, 0, len(uniq))
		for _, id := range uniq {
			ids = append(ids, canonical[id])
		}
		placements, err := h.repo.PublicItemIDsByProblemIDs(ctx, ids)
		if err != nil {
			return out, fmt.Errorf("%w: placements: %w", ErrProblemAccessUnavailable, err)
		}
		opts := resolveOpts(p)
		bypass := entitlementkit.Bypass(opts)
		var res *entitlementkit.Resolved
		if !bypass && h.engine != nil {
			res = h.resolveAccount(ctx, opts)
			if res == nil && checked {
				return out, fmt.Errorf("%w: account entitlements unresolved", ErrProblemAccessUnavailable)
			}
		}
		offerCache := map[string]bool{}
		for _, id := range uniq {
			canonID := canonical[id]
			if len(placements[canonID]) == 0 {
				out[id] = true
				continue
			}
			if h.engine != nil && h.engine.HasPaywallRegistry() && !bypass &&
				// A problem-scoped grant (token unlock, purchase) clears every
				// wall on the problem, as on the page (accountHoldsProblem);
				// the course wall below is keyed by course and cannot see it.
				!res.HasContent(entitlementkit.TokenTargetProblem, canonID) {
				// Same walls as the problem page (a held offer row opens a
				// Pro-course problem); an unreadable snapshot fails closed
				// through the returned course wall.
				denied := false
				for _, pw := range h.problemPlanWalls(ctx, opts, res, offerCache, canonID) {
					if allowed, _ := h.engine.ContentAccessResolved(ctx, opts, res, pw, offerCache); !allowed {
						denied = true
						break
					}
				}
				if denied {
					out[id] = true
					continue
				}
			}
			if h.guestFreeSetGatedPlacements(ctx, opts, placements[canonID]) {
				out[id] = true
				continue
			}
			out[id] = false
		}
		return out, nil
	}
	opts := resolveOpts(p)
	if h.engine == nil || !h.engine.HasPaywallRegistry() {
		return out, fmt.Errorf("%w: entitlement registry not wired", ErrProblemAccessUnavailable)
	}
	if entitlementkit.Bypass(opts) {
		for id := range out {
			out[id] = false
		}
		return out, nil
	}
	res := h.resolveAccount(ctx, opts)
	if res == nil && checked {
		return out, fmt.Errorf("%w: account entitlements unresolved", ErrProblemAccessUnavailable)
	}
	canonByOrig := h.canonicalProblemRefs(ctx, uniq)
	canonicals := make([]string, 0, len(uniq))
	for _, id := range uniq {
		canonicals = append(canonicals, canonByOrig[id])
	}
	placementsByProblem := map[string][]string{}
	placementsOK := false
	var placementsErr error
	if h.repo != nil {
		byProblem, perr := h.repo.PublicItemIDsByProblemIDs(ctx, canonicals)
		if perr == nil {
			placementsByProblem = byProblem
			placementsOK = true
		} else {
			placementsErr = fmt.Errorf("%w: placements: %w", ErrProblemAccessUnavailable, perr)
		}
	} else {
		placementsErr = fmt.Errorf("%w: content store not wired", ErrProblemAccessUnavailable)
	}
	if placementsErr != nil && checked {
		return out, placementsErr
	}
	offerCache := map[string]bool{}
	for _, id := range uniq {
		access := problemAccess{
			opts:           opts,
			res:            res,
			offerCache:     offerCache,
			includeSecrets: true,
		}
		canonicalID := canonByOrig[id]
		var placements []string
		ok := placementsOK
		if ok {
			placements = placementsByProblem[canonicalID]
			if placements == nil {
				placements = []string{}
			}
		}
		access = h.finishProblemAccess(ctx, access, canonicalID, "", placements, ok)
		out[id] = access.locked
	}
	return out, placementsErr
}

// gateProbe is the part of a catalog item that a paywall decision reads: its
// identity, the topic/course rows that can wall it, and the problem behind it.
//
// Every ID-only entry point (prep plans, memory rooms, AI grounding, grade
// keys) builds its probe through here so none of them can drop a field the gate
// needs. ProblemID is the one that matters most under the token meter:
// accountHoldsProblem reads an empty id as "no problem behind this item, so
// nothing to charge" and opens it, which turns a probe that merely forgot the id
// into a free pass for every signed-in account.
func gateProbe(id, kind, courseID, topicID string, problemID *string) ContentItem {
	probe := ContentItem{ID: id, Kind: kind, CourseID: courseID, TopicID: topicID}
	if problemID != nil && *problemID != "" {
		linked := *problemID
		probe.ProblemID = &linked
	}
	return probe
}

// snapshotProbe builds the probe for a catalog item from the shared snapshot,
// the same source the catalog read path derives its items from.
func snapshotProbe(snapshot *catalogSnapshot, ref catalogItemRef) ContentItem {
	var problemID *string
	if linked, ok := snapshot.problemIDByItem[ref.ID]; ok {
		problemID = &linked
	}
	return gateProbe(ref.ID, ref.Kind, ref.CourseID, ref.TopicID, problemID)
}

// lockedForProbes is the single gating loop behind every item-keyed bridge: one
// entitlement Resolve for the whole batch, then gateItemResolved per probe, so
// the bridges cannot drift from the catalog read path.
func (h *Handler) lockedForProbes(
	ctx context.Context, p *identitykit.Profile, probes map[string]ContentItem,
) map[string]bool {
	if h == nil || h.engine == nil || len(probes) == 0 {
		return make(map[string]bool, len(probes))
	}
	opts := resolveOpts(p)
	res := h.resolveAccount(ctx, opts)
	return lockedForProbesResolved(ctx, h, opts, res, probes)
}

func lockedForProbesResolved(
	ctx context.Context,
	h *Handler,
	opts entitlementkit.ResolveOptions,
	res *entitlementkit.Resolved,
	probes map[string]ContentItem,
) map[string]bool {
	out := make(map[string]bool, len(probes))
	if h == nil || h.engine == nil || len(probes) == 0 {
		return out
	}
	offerCache := map[string]bool{}
	for id, item := range probes {
		probe := item
		h.gateItemResolved(ctx, opts, res, offerCache, &probe)
		out[id] = probe.Locked
	}
	return out
}

// ItemLockedForProfile reports whether p is barred from the item's body. A
// thin single-item call over lockedForProbes, so there is exactly one gating
// implementation (via gateItemResolved) instead of two that could silently
// diverge. It forwards the caller's own course, topic and problem ids: the
// caller already holds the full item, and dropping them would skip topic- and
// course-level paywall rows and read a problem as having nothing to charge.
func (h *Handler) ItemLockedForProfile(ctx context.Context, p *identitykit.Profile, item *ContentItem) bool {
	if h == nil || item == nil {
		return true
	}
	if h.engine == nil {
		return true
	}
	probe := gateProbe(item.ID, item.Kind, item.CourseID, item.TopicID, item.ProblemID)
	return h.lockedForProbes(ctx, p, map[string]ContentItem{item.ID: probe})[item.ID]
}

// ItemsLockedForProfile batches item paywall checks: one entitlement Resolve
// for the whole batch instead of one per item, mirroring
// ProblemsLockedForProfile. kinds is id -> item kind (from PublicItemKindsByIDs);
// ids missing from kinds are simply absent from the result, matching how callers
// already drop unknown ids upstream.
//
// The kind alone is not enough to gate an item, so each probe is completed from
// the catalog snapshot. A problem-kind item whose problem cannot be resolved
// stays LOCKED: the alternative reads it as having nothing to charge.
func (h *Handler) ItemsLockedForProfile(
	ctx context.Context, p *identitykit.Profile, kinds map[string]string,
) map[string]bool {
	if h == nil || h.engine == nil || len(kinds) == 0 {
		return make(map[string]bool, len(kinds))
	}
	var snapshot *catalogSnapshot
	if h.repo != nil {
		if s, err := h.publicCatalogSnapshot(ctx); err == nil {
			snapshot = s
		}
	}
	probes := make(map[string]ContentItem, len(kinds))
	unresolved := make(map[string]bool)
	for id, kind := range kinds {
		probe := ContentItem{ID: id, Kind: kind}
		if snapshot != nil {
			if ref, ok := snapshot.itemByID[id]; ok {
				probe = snapshotProbe(snapshot, ref)
			}
		}
		if probe.Kind == problemItemKind && probe.ProblemID == nil {
			unresolved[id] = true
			continue
		}
		probes[id] = probe
	}
	out := h.lockedForProbes(ctx, p, probes)
	for id := range unresolved {
		out[id] = true
	}
	return out
}

// ItemsLockedForProfileIDs is the ID-only bridge used by prep plans and other
// domains that persist catalog references but do not own content rows. Unknown,
// unpublished, and lookup-failed ids stay locked so a forged id cannot bypass
// policy merely because it has no paywall row.
func (h *Handler) ItemsLockedForProfileIDs(
	ctx context.Context, p *identitykit.Profile, ids []string,
) map[string]bool {
	locked, _ := itemsLockedForProfileIDs(ctx, h, p, ids, false)
	return locked
}

func itemsLockedForProfileIDs(
	ctx context.Context, h *Handler, p *identitykit.Profile, ids []string, checked bool,
) (map[string]bool, error) {
	locked := make(map[string]bool, len(ids))
	unique := make([]string, 0, len(ids))
	seen := make(map[string]bool, len(ids))
	for _, id := range ids {
		locked[id] = true
		if id == "" || strings.TrimSpace(id) != id || seen[id] {
			continue
		}
		seen[id] = true
		unique = append(unique, id)
	}
	if h == nil || h.repo == nil || len(unique) == 0 {
		return locked, nil
	}
	snapshot, err := h.publicCatalogSnapshot(ctx)
	if err != nil {
		return locked, err
	}
	if snapshot == nil {
		return locked, errCatalogSnapshotUnavailable
	}
	var res *entitlementkit.Resolved
	opts := resolveOpts(p)
	if h.engine != nil {
		res = h.resolveAccount(ctx, opts)
		if checked && !entitlementkit.Bypass(opts) && res == nil {
			return nil, fmt.Errorf("%w: account entitlements unresolved", ErrProblemAccessUnavailable)
		}
	}
	items := make(map[string]ContentItem, len(unique))
	for _, id := range unique {
		ref, ok := snapshot.itemByID[id]
		if !ok {
			continue
		}
		items[id] = snapshotProbe(snapshot, ref)
	}
	if len(items) == 0 {
		return locked, nil
	}
	for id, isLocked := range lockedForProbesResolved(ctx, h, opts, res, items) {
		locked[id] = isLocked
	}
	return locked, nil
}

var errCatalogSnapshotUnavailable = errors.New("catalog snapshot unavailable")

// ItemsLockedForProfileIDsChecked is ItemsLockedForProfileIDs for sync writes:
// a failed catalog or account entitlement read is an error the caller can
// answer 503 to, instead of every id coming back locked and the learner's rows
// being dropped as paywalled.
func (h *Handler) ItemsLockedForProfileIDsChecked(
	ctx context.Context, p *identitykit.Profile, ids []string,
) (map[string]bool, error) {
	if err := h.catalogSnapshotErr(ctx, ids); err != nil {
		return nil, err
	}
	return itemsLockedForProfileIDs(ctx, h, p, ids, true)
}

// ItemsBarredForProfileIDsChecked is ItemsBarredForProfileIDs for sync writes,
// with the same failed-catalog-read error as ItemsLockedForProfileIDsChecked.
func (h *Handler) ItemsBarredForProfileIDsChecked(
	ctx context.Context, p *identitykit.Profile, ids []string,
) (map[string]bool, error) {
	if err := h.catalogSnapshotErr(ctx, ids); err != nil {
		return nil, err
	}
	return h.ItemsBarredForProfileIDs(ctx, p, ids), nil
}

// catalogSnapshotErr is the catalog read the unchecked item gates fold into
// "every id locked", reported as an error.
func (h *Handler) catalogSnapshotErr(ctx context.Context, ids []string) error {
	if h == nil || h.repo == nil || len(ids) == 0 {
		return nil
	}
	snapshot, err := h.publicCatalogSnapshot(ctx)
	if err != nil {
		return err
	}
	if snapshot == nil {
		return errCatalogSnapshotUnavailable
	}
	return nil
}

// ItemsBarredForProfileIDs is ItemsLockedForProfileIDs minus the read tier: an
// item the viewer may still READ (a Pro-library problem's statement, migration
// 306) is not barred, while an item they may neither practise nor read is.
// Learner marks (bookmarks, tags) use it, because a reader may keep a mark on
// a problem they can open the page of. Unknown and lookup-failed ids stay
// barred, as they stay locked above.
func (h *Handler) ItemsBarredForProfileIDs(
	ctx context.Context, p *identitykit.Profile, ids []string,
) map[string]bool {
	barred := make(map[string]bool, len(ids))
	unique := make([]string, 0, len(ids))
	seen := make(map[string]bool, len(ids))
	for _, id := range ids {
		barred[id] = true
		if id == "" || strings.TrimSpace(id) != id || seen[id] {
			continue
		}
		seen[id] = true
		unique = append(unique, id)
	}
	if h == nil || h.repo == nil || h.engine == nil || len(unique) == 0 {
		return barred
	}
	snapshot, err := h.publicCatalogSnapshot(ctx)
	if err != nil || snapshot == nil {
		return barred
	}
	opts := resolveOpts(p)
	res := h.resolveAccount(ctx, opts)
	offerCache := map[string]bool{}
	for _, id := range unique {
		ref, ok := snapshot.itemByID[id]
		if !ok {
			continue
		}
		probe := snapshotProbe(snapshot, ref)
		h.gateItemResolved(ctx, opts, res, offerCache, &probe)
		barred[id] = probe.Locked && !probe.Unlock.Readable()
	}
	return barred
}
