package content

import (
	"context"
	"slices"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
)

// ProblemLockedForProfile reports whether p is barred from a problem, keyed by
// problem id rather than catalog item.
//
// Explicit problem paywalls, publication state and guest limits also govern
// evidence writes, not just the read endpoints.
func (h *Handler) ProblemLockedForProfile(ctx context.Context, p *identitykit.Profile, problemID string) bool {
	if h == nil || strings.TrimSpace(problemID) == "" {
		return true
	}
	canonicalID, _ := h.canonicalProblemRef(ctx, problemID)
	return h.evaluateProblemAccess(ctx, p, canonicalID, "").locked
}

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

// problemAccess is the request-scoped paywall decision for one problem GET.
// Built once so secrets loading and response gating share Resolve + placement discovery.
type problemAccess struct {
	opts       entitlementkit.ResolveOptions
	res        *entitlementkit.Resolved
	offerCache map[string]bool
	locked     bool
	unlock     entitlementkit.UnlockHint
	// hardLock records that at least one denying paywall was non-preview, so
	// gated fields must be stripped even if the displayed hint is a preview row.
	hardLock bool
	// readable records that EVERY denial was a positional/free-set gate, so the
	// body is served at the read tier. One authored paywall row clears it: a
	// purchase boundary is a full wall.
	readable       bool
	includeSecrets bool
}

// evaluateProblemAccess applies authored paywalls and publication checks to
// signed-in accounts; guest requests also retain curated limits.
//
// The placement list ALWAYS comes from the repo (PublicItemIDsByProblemID):
// a client-supplied itemId is never trusted as a placement — it may only
// annotate the UnlockHint, and only when it is a member of the real list.
// When placement discovery FAILS the request fails closed for every viewer:
// the requested item's explicit paywall row (or the synthetic positional
// paywall) is evaluated as a stand-in and secrets are withheld outright.
// Across the real placements:
//
//   - If ANY placement carries an explicit billing.paywalls item row, the
//     explicit rows alone decide: any denying row locks (authored intent),
//     even when another placement would be positionally free.
//   - Otherwise the positional rule applies: the problem is locked only if
//     ALL placements are positionally gated and none grants access — one
//     free-rank placement means the problem is free, so a problem reachable
//     through a legitimately free slot is never locked by a second placement
//     in a reference bank.
//
// The problem-level ("problem" ref_type) paywall row is checked separately
// and unconditionally, as before.
func (h *Handler) evaluateProblemAccess(ctx context.Context, p *identitykit.Profile, problemID, itemID string) problemAccess {
	access := problemAccess{
		opts:           resolveOpts(p),
		offerCache:     map[string]bool{},
		includeSecrets: true,
	}
	var (
		cachedPlacements []string
		cachedOK         bool
		placementsLoaded bool
	)
	getPlacements := func() ([]string, bool) {
		if !placementsLoaded {
			cachedPlacements, cachedOK = h.problemPlacements(ctx, problemID)
			placementsLoaded = true
		}
		return cachedPlacements, cachedOK
	}
	if h.freeLearningPolicy(ctx) {
		hasPaywall := false
		if h.engine != nil && h.engine.Registry != nil {
			if _, ok := h.engine.Registry.PaywallFor(ctx, "problem", problemID); ok {
				hasPaywall = true
			} else if h.proCourseWallApplies(ctx, problemID) {
				// A Pro course, or an unreadable snapshot while course walls
				// exist: never take the open shortcut (fails closed below).
				hasPaywall = true
			}
		}
		if !hasPaywall {
			placements, ok := getPlacements()
			if !ok || len(placements) == 0 {
				access.locked = true
				access.includeSecrets = false
				return access
			}
			if !h.guestItemRowApplies(ctx, access.opts, placements) {
				if h.guestFreeSetGatedPlacements(ctx, access.opts, placements) {
					access.locked = true
					access.readable = true
					access.includeSecrets = false
					access.unlock = guestTasterSignInHint()
				}
				return access
			}
		}
	}
	if access.opts.ProfileID != "" && !entitlementkit.Bypass(access.opts) {
		if h.engine == nil {
			access.locked = true
			access.includeSecrets = false
			return access
		}
		access.res = h.resolveAccount(ctx, access.opts)
		placements, ok := getPlacements()
		return h.finishProblemAccess(ctx, access, problemID, itemID, placements, ok)
	}
	if h.engine == nil {
		// With no engine no paywall can be evaluated at all. Before the read
		// tier the handler's own "sign in required" check was the backstop for
		// that misconfiguration; now that anonymous viewers are served, the
		// backstop has to live here or a service booted without an entitlement
		// engine would hand a visitor the solutions.
		if access.opts.ProfileID == "" {
			access.locked = true
			access.readable = true
			access.includeSecrets = false
			access.unlock = entitlementkit.UnlockHint{
				Locked:       true,
				MinPlan:      "free",
				RequiresAuth: true,
				Access:       entitlementkit.AccessRead,
			}
		}
		return access
	}
	if entitlementkit.Bypass(access.opts) {
		return access
	}
	access.res = h.resolveAccount(ctx, access.opts)

	placements, placementsOK := getPlacements()
	return h.finishProblemAccess(ctx, access, problemID, itemID, placements, placementsOK)
}

// guestItemRowApplies reports whether a legacy billing.paywalls item row on any
// placement still walls this viewer under the free-learning policy. Those rows
// reach guests only (docs/BILLING-ENGINE.md): the catalog card applies them to
// a guest, while accountHoldsItem opens them for a signed-in member. Without
// this the page's free-learning shortcut opened a problem its card locked.
func (h *Handler) guestItemRowApplies(ctx context.Context, opts entitlementkit.ResolveOptions, placements []string) bool {
	if opts.ProfileID != "" || h.engine == nil || h.engine.Registry == nil {
		return false
	}
	for _, id := range placements {
		if _, ok := h.engine.Registry.PaywallFor(ctx, "item", id); ok {
			return true
		}
	}
	return false
}

// finishProblemAccess applies item + problem paywall rules once Resolve and
// placements are already loaded (shared across batch write-path checks).
func (h *Handler) finishProblemAccess(
	ctx context.Context,
	access problemAccess,
	problemID, itemID string,
	placements []string,
	placementsOK bool,
) problemAccess {
	res := access.res
	if h == nil || h.engine == nil || h.engine.Registry == nil {
		access.locked = true
		access.includeSecrets = false
		return access
	}
	if access.opts.ProfileID != "" && h.accountHoldsProblem(ctx, access.opts, res, access.offerCache, problemID) {
		if !placementsOK || len(placements) == 0 {
			access.locked = true
			access.hardLock = true
			access.includeSecrets = false
		}
		return access
	}
	if placementsOK && len(placements) == 0 {
		access.locked = true
		access.hardLock = true
		access.readable = false
		access.includeSecrets = false
		return access
	}
	hasPaywall := false
	if h.engine != nil && h.engine.Registry != nil {
		if _, ok := h.engine.Registry.PaywallFor(ctx, "problem", problemID); ok {
			hasPaywall = true
		} else if h.proCourseWallApplies(ctx, problemID) {
			hasPaywall = true
		}
	}
	if !hasPaywall && h.freeLearningPolicy(ctx) && placementsOK && len(placements) > 0 &&
		!h.guestItemRowApplies(ctx, access.opts, placements) {
		if h.guestFreeSetGatedPlacements(ctx, access.opts, placements) {
			access.locked = true
			access.readable = true
			access.includeSecrets = false
			access.unlock = guestTasterSignInHint()
		}
		return access
	}
	// A problem-scoped grant is the whole problem, bought once: it clears the
	// item-level gate on every placement, the problem-level row, and the write
	// paths, exactly as premium_content does. Checked before any paywall so a
	// second placement in a reference bank cannot re-lock what was paid for.
	if res != nil && res.HasContent(entitlementkit.TokenTargetProblem, strings.TrimSpace(problemID)) {
		return access
	}
	clientItemID := strings.TrimSpace(itemID)
	if placementsOK && clientItemID != "" && !slices.Contains(placements, clientItemID) {
		clientItemID = ""
	}

	var (
		locked     bool
		hardLock   bool
		readable   = true
		firstDeny  entitlementkit.UnlockHint
		clientDeny *entitlementkit.UnlockHint
	)
	deny := func(id string, hint entitlementkit.UnlockHint, readTier bool) {
		hint = problemSignInHint(access.opts, hint)
		hint = lockHint(hint, readTier)
		if !readTier {
			readable = false
		}
		if !locked {
			firstDeny = hint
		}
		locked = true
		if !hint.Preview {
			hardLock = true
		}
		if clientItemID != "" && id == clientItemID {
			hc := hint
			clientDeny = &hc
		}
	}

	if !placementsOK {
		// Placement discovery failed: fail closed for EVERY viewer, since
		// explicit billing.paywalls item rows are only discoverable through
		// placements (admins returned above; premium_content holders pass
		// ContentAccessResolved). The gate is the requested item's explicit
		// row when one exists, else the synthetic positional paywall. The
		// requested id is client-supplied and unverifiable here, so secrets
		// are withheld below regardless of outcome, and the denial keeps the
		// plain MinPlanFor hint — this is a fail-closed stand-in, not a
		// proven positional lock, so no guest sign-in hint.
		pw, explicit := h.engine.Registry.PaywallFor(ctx, "item", clientItemID)
		if !explicit {
			pw = h.positionalPremiumPaywall(clientItemID)
		}
		if allowed, hint := entitlement.ContentAccessResolved(ctx, h.engine, access.opts, res, pw, access.offerCache); !allowed {
			deny("", hint, false)
		}
	} else {
		type placementRow struct {
			itemID string
			pw     entitlement.Paywall
		}
		var explicit []placementRow
		for _, id := range placements {
			if pw, ok := h.engine.Registry.PaywallFor(ctx, "item", id); ok {
				explicit = append(explicit, placementRow{itemID: id, pw: pw})
			}
		}
		if len(explicit) > 0 {
			for _, row := range explicit {
				allowed, hint := entitlement.ContentAccessResolved(ctx, h.engine, access.opts, res, row.pw, access.offerCache)
				if !allowed {
					deny(row.itemID, hint, false)
				}
			}
		} else if !h.freeLearningPolicy(ctx) && h.positionalGateApplies() && len(placements) > 0 {
			// The positional rule applies to every non-entitled viewer. The
			// curated free set may replace rank with its explicit allow-list.
			allGatedDenied := true
			var gatedDenies []placementRow
			var gatedHints []entitlementkit.UnlockHint
			for _, id := range placements {
				pw, gated := h.positionalPaywallFor(ctx, access.opts, id)
				if !gated {
					// One free-rank (or topic-less) placement frees the problem.
					allGatedDenied = false
					break
				}
				allowed, hint := entitlement.ContentAccessResolved(ctx, h.engine, access.opts, res, pw, access.offerCache)
				if allowed {
					allGatedDenied = false
					break
				}
				gatedDenies = append(gatedDenies, placementRow{itemID: id, pw: pw})
				gatedHints = append(gatedHints, problemSignInHint(access.opts, hint))
			}
			if allGatedDenied {
				for i, row := range gatedDenies {
					deny(row.itemID, gatedHints[i], true)
				}
			}
		}
	}

	if locked {
		access.locked = true
		access.hardLock = hardLock
		access.readable = readable
		access.unlock = firstDeny
		if clientDeny != nil {
			access.unlock = *clientDeny
		}
	}

	// A failed placement discovery withholds secrets unconditionally: the
	// stand-in gate above may have allowed via an unverified client-supplied
	// item id, and a preview-row denial would otherwise keep secrets loaded.
	// The read tier withholds them too — reading the statement never earns the
	// hidden tests a submission is graded against.
	withhold := access.hardLock || !placementsOK || (access.locked && access.readable)
	// The problem's own row and a Pro course (Content access) are the two plan
	// walls; both keep the read tier on a preview wall and name the plan that
	// opens them (never problemSignInHint's "free").
	for _, pw := range h.problemPlanWalls(ctx, access.opts, res, access.offerCache, problemID) {
		allowed, hint := entitlement.ContentAccessResolved(ctx, h.engine, access.opts, res, pw, access.offerCache)
		if !allowed {
			if !hint.Preview {
				withhold = true
			}
			access.locked = true
			if hint.Preview && !access.hardLock {
				access.readable = true
				hint = lockHint(hint, true)
			} else {
				access.hardLock = access.hardLock || access.readable || !hint.Preview
				access.readable = false
			}
			hint.RequiresAuth = access.opts.ProfileID == ""
			access.unlock = hint
		}
	}
	if access.hardLock || !placementsOK || (access.locked && access.readable) {
		withhold = true
	}
	access.includeSecrets = !withhold
	return access
}

func (h *Handler) gateProblemAccess(ctx context.Context, access problemAccess, prob *ContentProblem) {
	if prob == nil {
		return
	}
	freeLearning := h.freeLearningPolicy(ctx)
	// Applied before the engine check on purpose: evaluateProblemAccess falls
	// back to the read tier for anonymous viewers when no engine is wired, and
	// that denial has to reach the response.
	if access.locked {
		prob.Locked = true
		prob.Unlock = lockHint(access.unlock, access.readable)
		switch {
		case access.readable:
			stripProblemForRead(prob)
		case access.hardLock:
			stripProblemGatedFields(prob)
		case freeLearning:
			stripProblemGatedFields(prob)
		}
	}
	// Language ports are a Pro benefit even when the rest of the published
	// problem is freely readable. Keep only the free languages' source in
	// public payloads.
	paidLanguagesAllowed := entitlementkit.Bypass(access.opts) || access.res.HasFlag(entitlementkit.FlagExtraSolutions)
	if freeLearning && !paidLanguagesAllowed && access.opts.ProfileID != "" && len(prob.Solutions) > 0 {
		paidLanguagesAllowed = h.resolveAccount(ctx, access.opts).HasFlag(entitlementkit.FlagExtraSolutions)
	}
	if !paidLanguagesAllowed {
		h.stripPaidLanguageSolutions(ctx, prob)
	}
	if freeLearning {
		return
	}
	if h.engine == nil {
		if !entitlementkit.Bypass(access.opts) {
			stripAlternateSolutions(prob)
		}
		return
	}
	if pw, ok := h.engine.Registry.PaywallFor(ctx, "problem", prob.ID); ok && access.opts.ProfileID == "" {
		h.applyProblemPaywallResolved(ctx, access.opts, access.res, access.offerCache, prob, pw)
	}
	// Alternative solution approaches need either the Pro flag or a live
	// problem-scoped grant. A token unlock still opens alternate approaches
	// within the free languages, while the other ports remain Pro-only.
	if !entitlementkit.Bypass(access.opts) &&
		!access.res.HasFlag(entitlementkit.FlagExtraSolutions) &&
		!access.res.HasContent(entitlementkit.TokenTargetProblem, strings.TrimSpace(prob.ID)) {
		stripAlternateSolutions(prob)
	}
}

func (h *Handler) stripPaidLanguageSolutions(ctx context.Context, prob *ContentProblem) {
	if len(prob.Solutions) == 0 {
		return
	}
	kept := prob.Solutions[:0]
	seen := make(map[string]bool)
	for _, sol := range prob.Solutions {
		if h.IsFreeLanguage(ctx, sol.Language) {
			kept = append(kept, sol)
			continue
		}
		language := strings.ToLower(strings.TrimSpace(sol.Language))
		if language != "" && !isVariantSolutionFile(sol.File) && !seen[language] {
			prob.ProSolutionLanguages = append(prob.ProSolutionLanguages, language)
			seen[language] = true
		}
	}
	prob.Solutions = kept
}

// problemPlacements returns the published catalog item ids referencing the
// problem. The boolean reports whether discovery succeeded: false means the
// query failed and the caller must fail closed instead of skipping item-level
// gating. An empty list with true means the problem genuinely has no
// placements (only the problem-level paywall row applies then).
func (h *Handler) problemPlacements(ctx context.Context, problemID string) ([]string, bool) {
	if h.repo == nil {
		return nil, false
	}
	ids, err := h.repo.PublicItemIDsByProblemID(ctx, problemID)
	if err != nil {
		return nil, false
	}
	return ids, true
}

func (h *Handler) applyProblemPaywallResolved(
	ctx context.Context,
	opts entitlementkit.ResolveOptions,
	res *entitlementkit.Resolved,
	offerCache map[string]bool,
	prob *ContentProblem,
	pw entitlement.Paywall,
) {
	allowed, hint := entitlement.ContentAccessResolved(ctx, h.engine, opts, res, pw, offerCache)
	if allowed {
		return
	}
	applyProblemLock(prob, problemSignInHint(opts, hint))
}

func applyProblemLock(prob *ContentProblem, hint entitlementkit.UnlockHint) {
	hint = lockHint(hint, false)
	prob.Locked = true
	prob.Unlock = hint
	if !hint.Preview {
		stripProblemGatedFields(prob)
	}
}

// stripProblemForRead is the READ-tier redaction: it keeps what teaches and
// withholds what is sold.
//
// Kept: title, difficulty, summary, narrative, pattern name, illustration and
// its animation variants, region naming, card chrome, tags, source. A visitor
// reads the problem and the story around it, and the pattern name is the hook
// that makes the rest worth paying for.
//
// Withheld: every solution row, the quiz, the complexity analysis (that is the
// answer, stated), and `extra` — the render-only blob holding the assemble
// drill's code pieces. Hidden tests are withheld upstream by includeSecrets.
//
// Written as a WHITELIST — a rebuild from the fields named here — rather than
// as a list of blankings, so a field authored onto ContentProblem later is
// withheld until someone decides otherwise. The blanking form would have
// served it to visitors on the day it was added, silently, which is the one
// mistake this tier cannot afford. TestReadTierKeepsOnlyTheFieldsItNames fails
// when the struct grows, so the decision is forced rather than defaulted.
func stripProblemForRead(prob *ContentProblem) {
	*prob = ContentProblem{
		Locked:      prob.Locked,
		Unlock:      prob.Unlock,
		ID:          prob.ID,
		Title:       prob.Title,
		Difficulty:  prob.Difficulty,
		Summary:     prob.Summary,
		Pattern:     prob.Pattern,
		Visual:      prob.Visual,
		SourceURL:   prob.SourceURL,
		Narrative:   prob.Narrative,
		RegionID:    prob.RegionID,
		RegionTitle: prob.RegionTitle,
		Svg:         prob.Svg,
		Icon:        prob.Icon,
		Gist:        prob.Gist,
		PluginID:    prob.PluginID,
		Archived:    prob.Archived,
		Tags:        prob.Tags,
		Animations:  prob.Animations,
	}
}

func stripProblemGatedFields(prob *ContentProblem) {
	prob.Summary = ""
	prob.Pattern = ""
	prob.Visual = ""
	prob.TimeComplexity = ""
	prob.SpaceComplexity = ""
	prob.SourceURL = ""
	prob.Solutions = nil
	prob.Quiz = nil
	prob.Narrative = ""
	prob.RegionID = ""
	prob.RegionTitle = ""
	prob.Svg = ""
	prob.Icon = ""
	prob.Gist = ""
	prob.PluginID = ""
	prob.Extra = nil
	prob.Tags = nil
	prob.Animations = nil
}

// stripAlternateSolutions drops alternate-approach solution rows for viewers
// without the extra_solutions flag. Real data carries exactly one is_primary
// row per problem (the Go file); language ports are is_primary=false rows at
// the top level, while alternates live exclusively under variants/. The file
// path — not the primary flag — therefore decides which approaches remain.
// In-place filtering is safe:
// gateProblemAccess only runs on request-private rows loaded from the repo.
func stripAlternateSolutions(prob *ContentProblem) {
	if len(prob.Solutions) == 0 {
		return
	}
	kept := prob.Solutions[:0]
	for _, sol := range prob.Solutions {
		if sol.IsPrimary || !isVariantSolutionFile(sol.File) {
			kept = append(kept, sol)
		}
	}
	prob.Solutions = kept
}

// isVariantSolutionFile matches the variants/ prefix case- and
// space-insensitively so authoring drift ("Variants/", stray whitespace)
// cannot leak an alternate approach to unentitled viewers.
func isVariantSolutionFile(file string) bool {
	return strings.HasPrefix(strings.ToLower(strings.TrimSpace(file)), "variants/")
}
