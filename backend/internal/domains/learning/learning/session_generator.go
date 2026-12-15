package learning

import (
	"cmp"
	"math"
	"slices"
	"sort"
	"strings"
)

// Deterministic session generation — Go half of the dual-runtime algorithm
// (TS reference: web/src/domain/learn/sessionGenerator.ts). Pure: no
// clock, no RNG beyond the seeded jitter stream below. Bit-level parity rules:
// stable sorts only, plain code-point string order, float64 ops in the exact
// TS association order, and floor(x + 0.5) as the only rounding op —
// math.Round is FORBIDDEN (halfway semantics differ across runtimes).

// GenerateSession builds a session draft per the dual-runtime spec. Same
// inputs (and seed) produce a draft deep-equal to the TS implementation's.
func GenerateSession(
	req SessionRequest,
	signals SessionSignals,
	pool []SessionCandidate,
	mlScores map[string]float64,
) SessionDraft {
	warnings := []SessionWarning{}

	// Step 0 — normalize.
	budget := req.BudgetMinutes
	if budget < sessionBudgetMin {
		budget = sessionBudgetMin
	}
	if budget > sessionBudgetMax {
		budget = sessionBudgetMax
	}
	if budget != req.BudgetMinutes {
		warnings = append(warnings, SessionWarningBudgetClamped)
	}
	var focus []string
	if len(req.FocusCategories) > 0 {
		kept := []string{}
		for _, id := range req.FocusCategories {
			if slices.Contains(SessionGroupOrder, id) && !slices.Contains(kept, id) {
				kept = append(kept, id)
			}
		}
		if len(kept) == 0 {
			warnings = append(warnings, SessionWarningFocusUnknown)
		} else {
			focus = kept
		}
	}

	slack := sessionFloor05(float64(budget) / 10)
	if slack > 5 {
		slack = 5
	}
	fillTarget := sessionFloor05(0.9 * float64(budget))
	reviewCap := int(math.Floor(0.4 * float64(budget)))
	halfBudget := int(math.Floor(0.5 * float64(budget)))
	targetK := budget/30 + 1
	if targetK < 1 {
		targetK = 1
	}
	if targetK > 6 {
		targetK = 6
	}

	diffOf := func(c SessionCandidate) string {
		if c.Difficulty == "" {
			return sessionDiffMedium
		}
		return c.Difficulty
	}
	minutesOf := func(c SessionCandidate) int {
		if est := c.EstimatedMinutes; est != nil && !math.IsNaN(*est) && !math.IsInf(*est, 0) && *est >= 1 {
			return sessionFloor05(*est)
		}
		return sessionDefaultMinutes[diffOf(c)]
	}

	// Step 1 — exclusions (pool arrives published + kind=problem; focus
	// filters everything, including reviews).
	progressOf := func(id string) (SessionItemProgress, bool) {
		progress, ok := signals.ProgressByItem[id]
		return progress, ok
	}
	masteredOf := func(id string) bool {
		progress, ok := progressOf(id)
		return ok && progress.Mastered
	}
	recentPassOf := func(id string) bool {
		progress, ok := progressOf(id)
		return ok && progress.LastAttemptAt != nil &&
			req.Now-*progress.LastAttemptAt <= sessionRecentPassWindowMS &&
			progress.LastCorrect != nil && *progress.LastCorrect
	}
	exclusionsOf := func(c SessionCandidate) []string {
		var flags []string
		if recentPassOf(c.ItemID) {
			flags = append(flags, "recent")
		}
		for _, prereq := range c.PrereqItemIDs {
			if !masteredOf(prereq) {
				flags = append(flags, "locked")
				break
			}
		}
		if masteredOf(c.ItemID) {
			flags = append(flags, "mastered")
		}
		return flags
	}
	inFocus := func(c SessionCandidate) bool {
		return focus == nil || slices.Contains(focus, c.CategoryID)
	}
	strictEligible := func(items []SessionCandidate) []SessionCandidate {
		out := []SessionCandidate{}
		for _, c := range items {
			if len(exclusionsOf(c)) == 0 {
				out = append(out, c)
			}
		}
		return out
	}

	scope := []SessionCandidate{}
	for _, c := range pool {
		if inFocus(c) {
			scope = append(scope, c)
		}
	}
	masteryBaseline := strictEligible(scope)

	// Step 2 — jitter pre-assignment: the ONLY RNG consumption, itemId asc.
	jitter, assignJitter := newSessionJitterAssigner(req.Seed)
	assignJitter(scope)

	// Step 3 — signals.
	itemMasteryOf := func(c SessionCandidate) float64 {
		return sessionItemMastery(c, signals.MasteryBySkill)
	}
	catMasteryOf := newCategoryMasteryLookup(&masteryBaseline, signals.MasteryBySkill)

	coldStart := len(signals.DueReviewItemIDs) == 0
	if coldStart {
		for _, progress := range signals.ProgressByItem {
			if progress.Attempts > 0 {
				coldStart = false
				break
			}
		}
	}

	buildAttemptedCats := func(items []SessionCandidate) map[string]bool {
		m := make(map[string]bool)
		for _, c := range items {
			if m[c.CategoryID] {
				continue
			}
			if progress, ok := progressOf(c.ItemID); ok && progress.Attempts > 0 {
				m[c.CategoryID] = true
			}
		}
		return m
	}
	attemptedCats := buildAttemptedCats(scope)
	attemptedCategory := func(categoryID string) bool {
		return attemptedCats[categoryID]
	}

	type catEntry struct {
		id      string
		mastery int
	}
	cmpCatEntry := func(a, b catEntry) int {
		if a.mastery != b.mastery {
			return cmp.Compare(a.mastery, b.mastery)
		}
		return strings.Compare(a.id, b.id)
	}

	computeCats := func(eligibleNow []SessionCandidate) []string {
		if focus != nil {
			return focus
		}
		present := map[string]bool{}
		presentOrder := []string{}
		for _, c := range eligibleNow {
			if !present[c.CategoryID] {
				present[c.CategoryID] = true
				presentOrder = append(presentOrder, c.CategoryID)
			}
		}
		if coldStart {
			roots := []string{}
			for _, id := range SessionRootCategories {
				if present[id] {
					roots = append(roots, id)
				}
			}
			if len(roots) > targetK {
				roots = roots[:targetK]
			}
			return roots
		}
		weak := []catEntry{}
		inProgress := []catEntry{}
		for _, id := range presentOrder {
			mastery, defined := catMasteryOf(id)
			if !defined {
				continue
			}
			if mastery < weakSkillMasteryCeiling {
				weak = append(weak, catEntry{id, mastery})
			} else if attemptedCategory(id) {
				inProgress = append(inProgress, catEntry{id, mastery})
			}
		}
		slices.SortStableFunc(weak, cmpCatEntry)
		slices.SortStableFunc(inProgress, cmpCatEntry)
		seen := make(map[string]bool, len(weak)+len(inProgress)+len(SessionGroupOrder))
		ordered := make([]string, 0, targetK)
		appendUnique := func(id string) {
			if !seen[id] {
				seen[id] = true
				ordered = append(ordered, id)
			}
		}
		for _, entry := range weak {
			appendUnique(entry.id)
		}
		for _, entry := range inProgress {
			appendUnique(entry.id)
		}
		for _, id := range SessionGroupOrder {
			if present[id] && !attemptedCategory(id) {
				appendUnique(id)
			}
		}
		if len(ordered) > targetK {
			ordered = ordered[:targetK]
		}
		return ordered
	}

	targetDiffOf := func(categoryID string) string {
		if coldStart {
			return sessionDiffEasy
		}
		mastery, defined := catMasteryOf(categoryID)
		if !defined || mastery < 40 {
			return sessionDiffEasy
		}
		return sessionDiffMedium
	}

	freshnessOf := func(id string) float64 {
		progress, ok := progressOf(id)
		if !ok || progress.Attempts == 0 {
			return 1.0
		}
		if progress.LastAttemptAt == nil || req.Now-*progress.LastAttemptAt > sessionFreshnessWindowMS {
			return 0.6
		}
		return 0.2
	}

	scoreOf := func(c SessionCandidate, target string) float64 {
		need := 1.0 - itemMasteryOf(c)/100.0
		delta := sessionDiffRank[diffOf(c)] - sessionDiffRank[target]
		if delta < 0 {
			delta = -delta
		}
		diffFit := 0.0
		switch delta {
		case 0:
			diffFit = 1.0
		case 1:
			diffFit = 0.5
		}
		// Spec-mandated association order — identical in TS for float64 parity.
		needAndFit := 0.45*need + 0.25*diffFit
		withFreshness := needAndFit + 0.2*freshnessOf(c.ItemID)
		return withFreshness + 0.1*jitter[c.ItemID]
	}

	// 'learned' must mean a score was actually applicable: at least one
	// "coverage:"+itemId key matches a pool candidate. A nonempty-but-inapplicable
	// map leaves ordering (and therefore the policy) deterministic. Computed once
	// over the constructed pool; TS mirrors this exactly.
	mlUsed := false
	if len(mlScores) > 0 {
		for _, c := range pool {
			if _, ok := mlScores["coverage:"+c.ItemID]; ok {
				mlUsed = true
				break
			}
		}
	}

	rankCoverage := func(items []SessionCandidate, target string) []SessionCandidate {
		return rankSessionCandidates(items, target, coldStart, mlScores, diffOf, scoreOf)
	}

	// Step 4 — greedy fill.
	picked := []sessionPick{}
	pickedIDs := map[string]bool{}
	perCategory := map[string]int{}
	total := 0
	fits := func(minutes int) bool { return total+minutes <= budget+slack }
	admit := func(c SessionCandidate, reason SessionReasonCode) {
		minutes := minutesOf(c)
		picked = append(picked, sessionPick{c, reason, minutes})
		pickedIDs[c.ItemID] = true
		perCategory[c.CategoryID]++
		total += minutes
	}

	working := slices.Clone(masteryBaseline)
	cats := computeCats(working)

	// Phase A — warmup.
	if budget >= sessionWarmupMinBudget {
		dueIDs := map[string]bool{}
		for _, id := range signals.DueReviewItemIDs {
			dueIDs[id] = true
		}
		warmups := []SessionCandidate{}
		for _, c := range working {
			if diffOf(c) == sessionDiffEasy && minutesOf(c) <= sessionWarmupMaxMinutes &&
				!dueIDs[c.ItemID] && fits(minutesOf(c)) {
				warmups = append(warmups, c)
			}
		}
		candidates := warmups
		if len(cats) > 0 {
			primary := []SessionCandidate{}
			for _, c := range warmups {
				if c.CategoryID == cats[0] {
					primary = append(primary, c)
				}
			}
			if len(primary) > 0 {
				candidates = primary
			}
		}
		if len(candidates) > 0 {
			best := append([]SessionCandidate(nil), candidates...)
			if coldStart {
				sort.SliceStable(best, func(i, j int) bool {
					if best[i].SortOrder != best[j].SortOrder {
						return best[i].SortOrder < best[j].SortOrder
					}
					return best[i].ItemID < best[j].ItemID
				})
			} else {
				sort.SliceStable(best, func(i, j int) bool {
					scoreI := scoreOf(best[i], targetDiffOf(best[i].CategoryID))
					scoreJ := scoreOf(best[j], targetDiffOf(best[j].CategoryID))
					if scoreI != scoreJ {
						return scoreI > scoreJ
					}
					return best[i].ItemID < best[j].ItemID
				})
			}
			admit(best[0], SessionReasonWarmup)
		}
	}

	// Phase B — due reviews (ignore mastered/recentPass/locked; first pick is
	// budget-only, later picks also respect the review cap).
	scopeByID := map[string]SessionCandidate{}
	for _, c := range scope {
		scopeByID[c.ItemID] = c
	}
	reviewMinutes := 0
	for _, itemID := range signals.DueReviewItemIDs {
		if total >= fillTarget || len(picked) >= sessionMaxItems {
			break
		}
		candidate, ok := scopeByID[itemID]
		if !ok || pickedIDs[itemID] {
			continue
		}
		minutes := minutesOf(candidate)
		if !fits(minutes) {
			continue
		}
		if reviewMinutes > 0 && reviewMinutes+minutes > reviewCap {
			continue
		}
		admit(candidate, SessionReasonOverdueReview)
		reviewMinutes += minutes
	}

	// Phase C — coverage rounds.
	coverageFill := func() {
		for round := 0; round < sessionCoverageRounds; round++ {
			for _, categoryID := range cats {
				if total >= fillTarget || len(picked) >= sessionMaxItems {
					return
				}
				if perCategory[categoryID] >= sessionMaxPerCategory {
					continue
				}
				unpicked := []SessionCandidate{}
				for _, c := range working {
					if c.CategoryID == categoryID && !pickedIDs[c.ItemID] {
						unpicked = append(unpicked, c)
					}
				}
				var choice *SessionCandidate
				for _, c := range rankCoverage(unpicked, targetDiffOf(categoryID)) {
					if fits(minutesOf(c)) {
						chosen := c
						choice = &chosen
						break
					}
				}
				if choice == nil {
					continue
				}
				// Cold start has zero evidence: catMastery is the all-defaults
				// mean (50, <80), which would mislabel fresh coverage as
				// 'weak_skill'. Force 'coverage' so first-session badges stay
				// warmup/coverage only.
				reason := SessionReasonCoverage
				if mastery, defined := catMasteryOf(categoryID); !coldStart && defined && mastery < weakSkillMasteryCeiling {
					reason = SessionReasonWeakSkill
				}
				admit(*choice, reason)
			}
		}
	}
	coverageFill()

	// Relaxation ladder — cumulative; an item re-enters only once ALL of its
	// exclusion flags are relaxed. A stage warns (and re-runs C over recomputed
	// active cats) only when it actually admits new candidates.
	if total < halfBudget {
		relaxed := map[string]bool{}
		relaxedOnly := func(c SessionCandidate) bool {
			for _, flag := range exclusionsOf(c) {
				if !relaxed[flag] {
					return false
				}
			}
			return true
		}
		ladder := []struct {
			flag    string
			warning SessionWarning
		}{
			{"recent", SessionWarningRelaxedRecent},
			{"locked", SessionWarningRelaxedLocked},
			{"mastered", SessionWarningRelaxedMastered},
		}
		for _, stage := range ladder {
			if total >= halfBudget {
				break
			}
			relaxed[stage.flag] = true
			expanded := []SessionCandidate{}
			for _, c := range scope {
				if relaxedOnly(c) {
					expanded = append(expanded, c)
				}
			}
			if len(expanded) == len(working) {
				continue
			}
			warnings = append(warnings, stage.warning)
			working = expanded
			cats = computeCats(working)
			coverageFill()
		}
		if total < halfBudget && focus != nil {
			added := []SessionCandidate{}
			for _, c := range pool {
				if !inFocus(c) {
					added = append(added, c)
				}
			}
			if len(added) > 0 {
				warnings = append(warnings, SessionWarningFocusRelaxed)
				// Continue the same RNG stream for newly visible items, itemId asc.
				assignJitter(added)
				focus = nil
				scope = append([]SessionCandidate(nil), pool...)
				attemptedCats = buildAttemptedCats(scope)
				masteryBaseline = strictEligible(scope)
				working = []SessionCandidate{}
				for _, c := range scope {
					if relaxedOnly(c) {
						working = append(working, c)
					}
				}
				cats = computeCats(working)
				coverageFill()
			}
		}
	}

	// Phase D — at most one stretch.
	if budget >= sessionStretchMinBudget && total < fillTarget &&
		len(picked) < sessionMaxItems && !coldStart {
		maxPickedRank := -1
		for _, pick := range picked {
			if rank := sessionDiffRank[diffOf(pick.candidate)]; rank > maxPickedRank {
				maxPickedRank = rank
			}
		}
		stretchRank := maxPickedRank + 1
		if stretchRank > 2 {
			stretchRank = 2
		}
		if stretchRank == 2 && budget < 60 {
			maxCatMastery, maxDefined := 0, false
			for _, categoryID := range cats {
				if mastery, defined := catMasteryOf(categoryID); defined && (!maxDefined || mastery > maxCatMastery) {
					maxCatMastery, maxDefined = mastery, true
				}
			}
			if !maxDefined || maxCatMastery < 70 {
				stretchRank = 1
			}
		}
		orderedCats := []catEntry{}
		for _, id := range cats {
			if mastery, defined := catMasteryOf(id); defined {
				orderedCats = append(orderedCats, catEntry{id, mastery})
			}
		}
		sort.SliceStable(orderedCats, func(i, j int) bool {
			if orderedCats[i].mastery != orderedCats[j].mastery {
				return orderedCats[i].mastery > orderedCats[j].mastery
			}
			return orderedCats[i].id < orderedCats[j].id
		})
		for _, entry := range orderedCats {
			// Stretch is coverage-driven, so it honours the per-category cap
			// (unlike Phase B reviews, which are review-driven and intentionally
			// exempt).
			if perCategory[entry.id] >= sessionMaxPerCategory {
				continue
			}
			unpicked := []SessionCandidate{}
			for _, c := range working {
				if c.CategoryID == entry.id && !pickedIDs[c.ItemID] {
					unpicked = append(unpicked, c)
				}
			}
			var choice *SessionCandidate
			for _, c := range rankCoverage(unpicked, targetDiffOf(entry.id)) {
				if sessionDiffRank[diffOf(c)] == stretchRank && fits(minutesOf(c)) {
					chosen := c
					choice = &chosen
					break
				}
			}
			if choice != nil {
				admit(*choice, SessionReasonStretch)
				break
			}
		}
	}

	// Step 5 — degenerate fallback, warnings, ordering, output.
	if len(picked) == 0 && len(scope) > 0 {
		cheapest := append([]SessionCandidate(nil), scope...)
		sort.SliceStable(cheapest, func(i, j int) bool {
			if mi, mj := minutesOf(cheapest[i]), minutesOf(cheapest[j]); mi != mj {
				return mi < mj
			}
			return cheapest[i].ItemID < cheapest[j].ItemID
		})
		admit(cheapest[0], SessionReasonCoverage)
		if total > budget+slack {
			warnings = append(warnings, SessionWarningOverflow)
		}
	}
	if len(picked) == 0 {
		warnings = append(warnings, SessionWarningPoolExhausted)
	} else if total < fillTarget {
		warnings = append(warnings, SessionWarningUnderfilled)
	}

	return buildSessionDraft(req, budget, mlUsed, picked, total, warnings, diffOf)
}
