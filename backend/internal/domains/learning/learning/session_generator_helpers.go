package learning

import (
	"math"
	"sort"
)

const (
	sessionBudgetMin        = 15
	sessionBudgetMax        = 120
	sessionWarmupMinBudget  = 25
	sessionWarmupMaxMinutes = 12
	sessionStretchMinBudget = 45
	sessionCoverageRounds   = 2
	sessionMaxPerCategory   = 3
	sessionMaxItems         = 10

	sessionRecentPassWindowMS = int64(259_200_000)
	sessionFreshnessWindowMS  = int64(1_209_600_000)

	// SessionPolicyDeterministic mirrors SESSION_POLICY_DETERMINISTIC.
	SessionPolicyDeterministic = "session-deterministic-v1"
	// SessionPolicyLearned is used only when at least one padML coverage score
	// was applicable — its "coverage:"+itemId key matched a pool candidate. A
	// nonempty-but-inapplicable score map keeps the deterministic policy.
	SessionPolicyLearned = "session-learned-rank-v1"
)

const (
	sessionDiffEasy   = "Easy"
	sessionDiffMedium = "Medium"
	sessionDiffHard   = "Hard"
)

var sessionDefaultMinutes = map[string]int{
	sessionDiffEasy:   12,
	sessionDiffMedium: 18,
	sessionDiffHard:   25,
}

var sessionDiffRank = map[string]int{
	sessionDiffEasy:   0,
	sessionDiffMedium: 1,
	sessionDiffHard:   2,
}

// sessionFloor05 is the one sanctioned rounding op — TS mirrors with
// Math.floor(x + 0.5).
func sessionFloor05(x float64) int {
	return int(math.Floor(x + 0.5))
}

// fnv1a32 hashes the UTF-8 bytes of input with 32-bit FNV-1a.
func fnv1a32(input string) uint32 {
	hash := uint32(0x811c9dc5)
	for i := 0; i < len(input); i++ {
		hash ^= uint32(input[i])
		hash *= 0x01000193
	}
	return hash
}

// mulberry32 mirrors the TS PRNG bit-for-bit via wrapping uint32 arithmetic.
func mulberry32(seed uint32) func() float64 {
	state := seed
	return func() float64 {
		state += 0x6d2b79f5
		t := state
		t = (t ^ (t >> 15)) * (t | 1)
		t ^= t + (t^(t>>7))*(t|61)
		return float64(t^(t>>14)) / 4294967296
	}
}

func newSessionJitterAssigner(seed string) (map[string]float64, func([]SessionCandidate)) {
	rng := mulberry32(fnv1a32(seed))
	jitter := make(map[string]float64)
	assign := func(items []SessionCandidate) {
		ids := make([]string, 0, len(items))
		for _, c := range items {
			ids = append(ids, c.ItemID)
		}
		sort.Strings(ids)
		for _, id := range ids {
			if _, ok := jitter[id]; !ok {
				jitter[id] = rng()
			}
		}
	}
	return jitter, assign
}

func sessionItemMastery(c SessionCandidate, masteryBySkill map[string]int) float64 {
	if len(c.SkillIDs) == 0 {
		return 50
	}
	var sum float64
	for _, skillID := range c.SkillIDs {
		value, ok := masteryBySkill[skillID]
		if !ok {
			value = 50
		}
		sum += float64(value)
	}
	return sum / float64(len(c.SkillIDs))
}

type sessionPick struct {
	candidate SessionCandidate
	reason    SessionReasonCode
	minutes   int
}

func rankSessionCandidates(
	items []SessionCandidate,
	target string,
	coldStart bool,
	mlScores map[string]float64,
	diffOf func(SessionCandidate) string,
	scoreOf func(SessionCandidate, string) float64,
) []SessionCandidate {
	out := append([]SessionCandidate(nil), items...)
	if coldStart {
		sort.SliceStable(out, func(i, j int) bool {
			a, b := out[i], out[j]
			if ra, rb := sessionDiffRank[diffOf(a)], sessionDiffRank[diffOf(b)]; ra != rb {
				return ra < rb
			}
			if a.SortOrder != b.SortOrder {
				return a.SortOrder < b.SortOrder
			}
			return a.ItemID < b.ItemID
		})
		return out
	}
	type scoredCandidate struct {
		candidate SessionCandidate
		score     float64
		ml        float64
		mlOK      bool
	}
	scored := make([]scoredCandidate, 0, len(out))
	for _, c := range out {
		ml, mlOK := mlScores["coverage:"+c.ItemID]
		scored = append(scored, scoredCandidate{c, scoreOf(c, target), ml, mlOK})
	}
	sort.SliceStable(scored, func(i, j int) bool {
		a, b := scored[i], scored[j]
		if a.mlOK || b.mlOK {
			mlA, mlB := math.Inf(-1), math.Inf(-1)
			if a.mlOK {
				mlA = a.ml
			}
			if b.mlOK {
				mlB = b.ml
			}
			if mlA != mlB {
				return mlA > mlB
			}
		}
		if a.score != b.score {
			return a.score > b.score
		}
		return a.candidate.ItemID < b.candidate.ItemID
	})
	for i, entry := range scored {
		out[i] = entry.candidate
	}
	return out
}

func buildSessionDraft(
	req SessionRequest,
	budget int,
	mlUsed bool,
	picked []sessionPick,
	total int,
	warnings []SessionWarning,
	diffOf func(SessionCandidate) string,
) SessionDraft {
	warmupPicks := []sessionPick{}
	reviewPicks := []sessionPick{}
	coveragePicks := []sessionPick{}
	stretchPicks := []sessionPick{}
	for _, pick := range picked {
		switch pick.reason {
		case SessionReasonWarmup:
			warmupPicks = append(warmupPicks, pick)
		case SessionReasonOverdueReview:
			reviewPicks = append(reviewPicks, pick)
		case SessionReasonStretch:
			stretchPicks = append(stretchPicks, pick)
		default:
			coveragePicks = append(coveragePicks, pick)
		}
	}
	// Stable by difficulty rank keeps the round-robin interleave within a rank.
	sort.SliceStable(coveragePicks, func(i, j int) bool {
		return sessionDiffRank[diffOf(coveragePicks[i].candidate)] <
			sessionDiffRank[diffOf(coveragePicks[j].candidate)]
	})

	ordered := make([]sessionPick, 0, len(picked))
	ordered = append(ordered, warmupPicks...)
	ordered = append(ordered, reviewPicks...)
	ordered = append(ordered, coveragePicks...)
	ordered = append(ordered, stretchPicks...)

	items := make([]SessionDraftItem, 0, len(ordered))
	for _, pick := range ordered {
		items = append(items, SessionDraftItem{
			ItemID:           pick.candidate.ItemID,
			CategoryID:       pick.candidate.CategoryID,
			Difficulty:       diffOf(pick.candidate),
			EstimatedMinutes: pick.minutes,
			Reason:           pick.reason,
		})
	}

	categoryCoverage := []SessionCategoryCoverage{}
	for _, item := range items {
		found := false
		for i := range categoryCoverage {
			if categoryCoverage[i].CategoryID == item.CategoryID {
				categoryCoverage[i].Count++
				found = true
				break
			}
		}
		if !found {
			categoryCoverage = append(categoryCoverage, SessionCategoryCoverage{CategoryID: item.CategoryID, Count: 1})
		}
	}

	policy := SessionPolicyDeterministic
	if mlUsed {
		policy = SessionPolicyLearned
	}
	return SessionDraft{
		PolicyVersion:    policy,
		Seed:             req.Seed,
		BudgetMinutes:    budget,
		TotalMinutes:     total,
		Items:            items,
		CategoryCoverage: categoryCoverage,
		Warnings:         warnings,
	}
}

// newCategoryMasteryLookup reads the baseline through a pointer: dropping the
// focus re-points it at the whole pool, and a category first asked about after
// that must average over the new baseline, as the TS generator's closure does.
func newCategoryMasteryLookup(
	masteryBaseline *[]SessionCandidate,
	masteryBySkill map[string]int,
) func(string) (int, bool) {
	type catMasteryEntry struct {
		value   int
		defined bool
	}
	memo := make(map[string]catMasteryEntry)
	return func(categoryID string) (int, bool) {
		if entry, ok := memo[categoryID]; ok {
			return entry.value, entry.defined
		}
		value, defined := masteryBySkill[categoryID]
		if !defined {
			var sum float64
			count := 0
			for _, c := range *masteryBaseline {
				if c.CategoryID == categoryID {
					sum += sessionItemMastery(c, masteryBySkill)
					count++
				}
			}
			if count > 0 {
				value = sessionFloor05(sum / float64(count))
				defined = true
			}
		}
		memo[categoryID] = catMasteryEntry{value, defined}
		return value, defined
	}
}
