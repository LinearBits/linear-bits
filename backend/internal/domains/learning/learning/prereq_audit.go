package learning

import (
	"context"
	"net/http"
	"sort"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	// prereqMinGroupSample is the floor of learners in each cohort (with vs
	// without the prerequisite) below which an edge is "insufficient_data".
	prereqMinGroupSample = 8
	// prereqWeakLiftThreshold: below this success-rate lift the ordering doesn't
	// meaningfully help, so the authored edge is flagged as weak.
	prereqWeakLiftThreshold = 0.05
	// prereqSuggestLiftThreshold: a non-authored ordering must lift success at
	// least this much to be suggested as a missing edge.
	prereqSuggestLiftThreshold = 0.15
	maxPrereqSuggestions       = 20
)

// PrereqEdge is one authored prerequisite relationship (PrereqID must be done
// before ItemID, per the catalog).
type PrereqEdge struct {
	ItemID   string
	PrereqID string
}

// AttemptOutcome is a learner's aggregate outcome on one item.
type AttemptOutcome struct {
	ProfileID      string
	ProblemID      string
	FirstAt        time.Time
	EverCorrect    bool
	FirstCorrectAt *time.Time
}

// PrereqEdgeReport is the audit verdict for one authored edge.
type PrereqEdgeReport struct {
	ItemID          string  `json:"itemId"`
	PrereqID        string  `json:"prereqId"`
	LearnersWith    int     `json:"learnersWith"`
	LearnersWithout int     `json:"learnersWithout"`
	SuccessWith     float64 `json:"successWith"`
	SuccessWithout  float64 `json:"successWithout"`
	Lift            float64 `json:"lift"`
	// Verdict: "supported" | "weak" | "insufficient_data".
	Verdict string `json:"verdict"`
}

// PrereqSuggestion is a non-authored ordering that predicts success well enough
// to suggest adding as a prerequisite edge.
type PrereqSuggestion struct {
	ItemID   string  `json:"itemId"`
	PrereqID string  `json:"prereqId"`
	Lift     float64 `json:"lift"`
	Learners int     `json:"learners"`
}

// PrereqAuditReport is the full offline audit result.
type PrereqAuditReport struct {
	Edges       []PrereqEdgeReport `json:"edges"`
	Suggestions []PrereqSuggestion `json:"suggestions"`
	WeakCount   int                `json:"weakCount"`
}

type learnerItemKey struct{ profile, item string }

// completedBefore reports whether the learner finished `prereq` (a successful
// attempt) strictly before their first attempt at `item`.
func completedBefore(prereq, item AttemptOutcome) bool {
	return prereq.FirstCorrectAt != nil && prereq.FirstCorrectAt.Before(item.FirstAt)
}

// learnerCompletion is one (item, when) a learner finished, for
// learnerCompletionIndex below.
type learnerCompletion struct {
	problemID string
	at        time.Time
}

// learnerCompletionIndex maps profile -> that learner's own completions,
// sorted ascending by completion time. Built once per audit so
// itemsCompletedBefore can answer "what did this learner finish before time
// T" by scanning only what THIS learner has done (and stopping at the first
// completion that isn't yet early enough), instead of rescanning every
// distinct item in the whole catalog for every outcome.
func learnerCompletionIndexFromMap(byKey map[learnerItemKey]AttemptOutcome) map[string][]learnerCompletion {
	byLearner := make(map[string][]learnerCompletion)
	for _, o := range byKey {
		if o.FirstCorrectAt == nil {
			continue
		}
		byLearner[o.ProfileID] = append(byLearner[o.ProfileID], learnerCompletion{
			problemID: o.ProblemID, at: *o.FirstCorrectAt,
		})
	}
	for profile := range byLearner {
		completions := byLearner[profile]
		sort.Slice(completions, func(i, j int) bool { return completions[i].at.Before(completions[j].at) })
	}
	return byLearner
}

// auditPrereqGraph is the pure core: given authored edges and per-learner item
// outcomes, it measures whether completing each prerequisite before an item
// predicts success on that item, and proposes strong non-authored orderings.
func auditPrereqGraph(edges []PrereqEdge, outcomes []AttemptOutcome) PrereqAuditReport {
	byKey := make(map[learnerItemKey]AttemptOutcome, len(outcomes))
	byItem := make(map[string][]AttemptOutcome)
	for _, o := range outcomes {
		byKey[learnerItemKey{o.ProfileID, o.ProblemID}] = o
		byItem[o.ProblemID] = append(byItem[o.ProblemID], o)
	}

	authored := make(map[string]bool, len(edges))
	reports := make([]PrereqEdgeReport, 0, len(edges))
	weak := 0
	for _, edge := range edges {
		authored[edge.ItemID+"\x00"+edge.PrereqID] = true
		report := scoreEdge(edge.ItemID, edge.PrereqID, byItem[edge.ItemID], byKey)
		if report.Verdict == "weak" {
			weak++
		}
		reports = append(reports, report)
	}
	sort.Slice(reports, func(i, j int) bool {
		if reports[i].ItemID != reports[j].ItemID {
			return reports[i].ItemID < reports[j].ItemID
		}
		return reports[i].PrereqID < reports[j].PrereqID
	})

	return PrereqAuditReport{
		Edges:       reports,
		Suggestions: suggestEdges(byItem, authored, learnerCompletionIndexFromMap(byKey)),
		WeakCount:   weak,
	}
}

// scoreEdge splits learners of `item` into those who completed `prereq` first
// and those who didn't, and compares their success on `item`.
func scoreEdge(
	item, prereq string,
	learners []AttemptOutcome,
	byKey map[learnerItemKey]AttemptOutcome,
) PrereqEdgeReport {
	var withN, withoutN, withOK, withoutOK int
	for _, l := range learners {
		p, ok := byKey[learnerItemKey{l.ProfileID, prereq}]
		if ok && completedBefore(p, l) {
			withN++
			if l.EverCorrect {
				withOK++
			}
		} else {
			withoutN++
			if l.EverCorrect {
				withoutOK++
			}
		}
	}
	report := PrereqEdgeReport{
		ItemID: item, PrereqID: prereq,
		LearnersWith: withN, LearnersWithout: withoutN,
	}
	if withN < prereqMinGroupSample || withoutN < prereqMinGroupSample {
		report.Verdict = "insufficient_data"
		return report
	}
	report.SuccessWith = float64(withOK) / float64(withN)
	report.SuccessWithout = float64(withoutOK) / float64(withoutN)
	report.Lift = report.SuccessWith - report.SuccessWithout
	if report.Lift < prereqWeakLiftThreshold {
		report.Verdict = "weak"
	} else {
		report.Verdict = "supported"
	}
	return report
}

// suggestEdges scans observed "completed X before Y" orderings that are NOT
// authored prerequisites and proposes the ones with the strongest, best-sampled
// success lift.
func suggestEdges(
	byItem map[string][]AttemptOutcome,
	authored map[string]bool,
	completions map[string][]learnerCompletion,
) []PrereqSuggestion {
	suggestions := make([]PrereqSuggestion, 0)
	for item, learners := range byItem {
		totalN := len(learners)
		if totalN < 2*prereqMinGroupSample {
			continue
		}
		totalOK := 0
		withN := make(map[string]int)
		withOK := make(map[string]int)
		for _, l := range learners {
			if l.EverCorrect {
				totalOK++
			}
			for _, c := range completions[l.ProfileID] {
				if !c.at.Before(l.FirstAt) {
					break
				}
				if c.problemID == item || authored[item+"\x00"+c.problemID] {
					continue
				}
				withN[c.problemID]++
				if l.EverCorrect {
					withOK[c.problemID]++
				}
			}
		}
		for candidate, wn := range withN {
			withoutN := totalN - wn
			if wn < prereqMinGroupSample || withoutN < prereqMinGroupSample {
				continue
			}
			wo := totalOK - withOK[candidate]
			lift := float64(withOK[candidate])/float64(wn) - float64(wo)/float64(withoutN)
			if lift >= prereqWeakLiftThreshold && lift >= prereqSuggestLiftThreshold {
				suggestions = append(suggestions, PrereqSuggestion{
					ItemID: item, PrereqID: candidate,
					Lift: lift, Learners: wn,
				})
			}
		}
	}
	sort.Slice(suggestions, func(i, j int) bool {
		if suggestions[i].Lift != suggestions[j].Lift {
			return suggestions[i].Lift > suggestions[j].Lift
		}
		if suggestions[i].ItemID != suggestions[j].ItemID {
			return suggestions[i].ItemID < suggestions[j].ItemID
		}
		return suggestions[i].PrereqID < suggestions[j].PrereqID
	})
	if len(suggestions) > maxPrereqSuggestions {
		suggestions = suggestions[:maxPrereqSuggestions]
	}
	return suggestions
}

// maxPrereqAuditOutcomes bounds the (learner, item) outcome sample the audit
// loads. The report is a heuristic ranking, so more rows buy precision the UI
// never shows while the request holds all of them in memory.
const maxPrereqAuditOutcomes = 50_000

// PrereqAuditStore is the optional surface providing the catalog edges and
// attempt outcomes the audit needs.
type PrereqAuditStore interface {
	PrereqEdges(ctx context.Context) ([]PrereqEdge, error)
	AttemptOutcomes(ctx context.Context, limit int) ([]AttemptOutcome, error)
}

func (h *Handler) handleGetPrereqAudit(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if !owner.CanEditContent() {
		httputil.WriteErr(w, http.StatusForbidden, "content editor required")
		return
	}
	store, sok := h.repo.(PrereqAuditStore)
	if !sok {
		httputil.WriteJSON(w, http.StatusOK, emptyPrereqAudit())
		return
	}
	edges, err := store.PrereqEdges(r.Context())
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	// Passing 0 here meant "no caller cap", which the repository expands to its
	// 500k ceiling — half a million rows materialised in one request. The audit is
	// a heuristic over aggregate outcomes, so a bounded recent sample answers it.
	outcomes, err := store.AttemptOutcomes(r.Context(), maxPrereqAuditOutcomes+1)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	truncated := len(outcomes) > maxPrereqAuditOutcomes
	if truncated {
		outcomes = outcomes[:maxPrereqAuditOutcomes]
	}
	report := auditPrereqGraph(edges, outcomes)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"contractVersion": LearningContractVersion,
		"policyVersion":   "prereq-audit-v1",
		"edges":           report.Edges,
		"suggestions":     report.Suggestions,
		"weakCount":       report.WeakCount,
		// Tells the caller the sample was capped, so a partial audit is not read as
		// a complete one.
		"sampleSize":      len(outcomes),
		"sampleTruncated": truncated,
	})
}

func emptyPrereqAudit() map[string]any {
	return map[string]any{
		"contractVersion": LearningContractVersion,
		"policyVersion":   "prereq-audit-v1",
		"edges":           []PrereqEdgeReport{},
		"suggestions":     []PrereqSuggestion{},
		"weakCount":       0,
		"sampleSize":      0,
		"sampleTruncated": false,
	}
}
