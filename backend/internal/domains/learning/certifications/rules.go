// Package certifications defines the canonical certification rule catalog and
// the evaluation that decides whether a learner's evidence satisfies it.
//
// The catalog is mirrored in the learner client at
// linear-bits/web/src/store/persistence/certifications.ts, which uses
// it only to paint the learner's standing. This package is the award
// authority: any endpoint that mints a certification must evaluate these rules
// against server-owned evidence, never trust a client claim of eligibility.
//
// Every rule carries a Version. The two catalogs must agree per version, and a
// rule change is a new version — never an in-place edit — so an already earned
// certification keeps naming the rules it was earned under.
package certifications

import "strings"

// RequirementKind enumerates the evidence dimensions a rule may threshold.
type RequirementKind string

const (
	// ProblemsSolved counts distinct problems with every canonical test passing
	// (or marked mastered).
	ProblemsSolved RequirementKind = "problems_solved"
	// CoursesCompleted counts courses with every required item finished.
	CoursesCompleted RequirementKind = "courses_completed"
	// DayStreak is the learner's best consecutive-study-day run, not the current one.
	DayStreak RequirementKind = "day_streak"
	// DailyChallenges counts completed daily challenges.
	DailyChallenges RequirementKind = "daily_challenges"
	// ReviewReps counts spaced-review repetitions summed across all problems.
	ReviewReps RequirementKind = "review_reps"
)

// Requirement is one threshold over the learner's evidence. Count carries the
// threshold for every kind except DayStreak, which uses Days — matching the
// client's discriminated union field for field.
type Requirement struct {
	Kind  RequirementKind `json:"kind"`
	Count int             `json:"count,omitempty"`
	Days  int             `json:"days,omitempty"`
}

// Certification is a rule-defined credential. All requirements must be met
// (AND) — there are no optional tracks.
type Certification struct {
	ID           string        `json:"id"`
	Title        string        `json:"title"`
	Description  string        `json:"description"`
	Version      string        `json:"version"`
	Requirements []Requirement `json:"requirements"`
}

// Catalog is the wire shape of the published rule catalog.
type Catalog struct {
	Version        string          `json:"version"`
	Certifications []Certification `json:"certifications"`
}

// RulesVersion names the current rule catalog. Bump on ANY rule change.
const RulesVersion = "2026.08"

var rules = []Certification{
	{
		ID:          "dsa-foundations",
		Title:       "DSA Foundations",
		Description: "Core data structures and algorithms: consistent solves and a first completed course.",
		Version:     RulesVersion,
		Requirements: []Requirement{
			{Kind: ProblemsSolved, Count: 25},
			{Kind: CoursesCompleted, Count: 1},
		},
	},
	{
		ID:          "dsa-practitioner",
		Title:       "DSA Practitioner",
		Description: "Sustained practice across the catalog: broad solving, several courses, and a weekly habit.",
		Version:     RulesVersion,
		Requirements: []Requirement{
			{Kind: ProblemsSolved, Count: 100},
			{Kind: CoursesCompleted, Count: 3},
			{Kind: DayStreak, Days: 7},
			{Kind: DailyChallenges, Count: 10},
		},
	},
	{
		ID:          "dsa-master",
		Title:       "DSA Master",
		Description: "Interview-ready mastery: deep catalog coverage, long-term retention, and a durable streak.",
		Version:     RulesVersion,
		Requirements: []Requirement{
			{Kind: ProblemsSolved, Count: 250},
			{Kind: CoursesCompleted, Count: 6},
			{Kind: DayStreak, Days: 30},
			{Kind: ReviewReps, Count: 100},
		},
	},
}

// Rules returns the published catalog. Certifications and their requirement
// slices are copies so callers cannot mutate the canonical definitions.
func Rules() []Certification {
	out := make([]Certification, len(rules))
	for i, cert := range rules {
		out[i] = cert.clone()
	}
	return out
}

func (c Certification) clone() Certification {
	c.Requirements = append([]Requirement(nil), c.Requirements...)
	return c
}

// RuleByID returns a copy of the named certification rule.
func RuleByID(id string) (Certification, bool) {
	id = strings.TrimSpace(id)
	if id == "" {
		return Certification{}, false
	}
	for _, cert := range rules {
		if cert.ID == id {
			return cert.clone(), true
		}
	}
	return Certification{}, false
}

// Evidence is a learner's countable practice record, as the server derives it
// from rows it owns. Field semantics match RequirementKind.
type Evidence struct {
	ProblemsSolved   int `json:"problems_solved"`
	CoursesCompleted int `json:"courses_completed"`
	BestDayStreak    int `json:"day_streak"`
	DailyChallenges  int `json:"daily_challenges"`
	ReviewReps       int `json:"review_reps"`
}

// Target returns the threshold a requirement asks for.
func (r Requirement) Target() int {
	if r.Kind == DayStreak {
		return r.Days
	}
	return r.Count
}

// Progress returns the qualifying evidence for a requirement, uncapped.
func (r Requirement) Progress(e Evidence) int {
	switch r.Kind {
	case ProblemsSolved:
		return e.ProblemsSolved
	case CoursesCompleted:
		return e.CoursesCompleted
	case DayStreak:
		return e.BestDayStreak
	case DailyChallenges:
		return e.DailyChallenges
	case ReviewReps:
		return e.ReviewReps
	default:
		return 0
	}
}

// Met reports whether the evidence satisfies this requirement. An unknown kind
// is never met: a rule this build cannot evaluate must fail closed rather than
// award on it.
func (r Requirement) Met(e Evidence) bool {
	switch r.Kind {
	case ProblemsSolved, CoursesCompleted, DayStreak, DailyChallenges, ReviewReps:
		return r.Progress(e) >= r.Target()
	default:
		return false
	}
}

// Eligible reports whether the evidence satisfies every requirement of c.
func (c Certification) Eligible(e Evidence) bool {
	for _, r := range c.Requirements {
		if !r.Met(e) {
			return false
		}
	}
	return len(c.Requirements) > 0
}
