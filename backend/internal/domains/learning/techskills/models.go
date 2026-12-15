// Package techskills serves the Tech Skills Knowledge Base — a catalog of
// technologies/skills/tools/concepts with aliases, categories, usage examples,
// interview review points, encyclopedia sections, and a related-tech graph.
// Public reads back the linear-learn encyclopedia and linear-job resume/interview
// surfaces.
//
// Authored in web/src/content/techSkills.data.ts, exported to the
// embedded tech_skills.json bootstrap fallback. Migrations 112 and 127 create
// the schema; the first admin edit seeds it and records that transition. Later
// reads use Postgres even when the edited catalog is empty.
package techskills

import "encoding/json"

// UsageExample is a concrete usage snippet for a skill.
type UsageExample struct {
	Title string `json:"title"`
	Lang  string `json:"lang"`
	Code  string `json:"code"`
	Note  string `json:"note"`
}

// ReviewPoint is an interview "point to remember" for a skill.
type ReviewPoint struct {
	Point  string `json:"point"`
	Detail string `json:"detail"`
}

// Pitfall is a common mistake associated with a skill.
type Pitfall struct {
	Title  string `json:"title"`
	Detail string `json:"detail"`
}

// InterviewAngle is an interview talking point for a skill.
type InterviewAngle struct {
	Prompt string `json:"prompt"`
	Notes  string `json:"notes"`
}

// CheatSheetEntry is a quick-reference term/meaning row.
type CheatSheetEntry struct {
	Term    string `json:"term"`
	Meaning string `json:"meaning"`
}

// Relation is a directed edge in the related-tech graph.
type Relation struct {
	ToID string `json:"toId"`
	Kind string `json:"kind"`
}

// Category is an extensible grouping for skills (backend, frontend, …).
type Category struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Summary   string `json:"summary"`
	Icon      string `json:"icon"`
	SortOrder int    `json:"sortOrder"`
	Archived  bool   `json:"archived,omitempty"`
}

// Skill is a single knowledge-base entry.
type Skill struct {
	ID                  string            `json:"id"`
	Name                string            `json:"name"`
	LexiconName         string            `json:"lexiconName"`
	Kind                string            `json:"kind"`
	CategoryIDs         []string          `json:"categoryIds"`
	Aliases             []string          `json:"aliases"`
	Summary             string            `json:"summary"`
	Description         string            `json:"description"`
	WhenToUse           []string          `json:"whenToUse"`
	WhenNot             []string          `json:"whenNot"`
	Pitfalls            []Pitfall         `json:"pitfalls"`
	InterviewAngles     []InterviewAngle  `json:"interviewAngles"`
	CheatSheet          []CheatSheetEntry `json:"cheatSheet"`
	DocsURL             string            `json:"docsUrl"`
	UsageExamples       []UsageExample    `json:"usageExamples"`
	ReviewPoints        []ReviewPoint     `json:"reviewPoints"`
	ProductionChecklist []string          `json:"productionChecklist"`
	Related             []Relation        `json:"related"`
	Icon                string            `json:"icon"`
	SortOrder           int               `json:"sortOrder"`
	Metadata            json.RawMessage   `json:"metadata"`
	Archived            bool              `json:"archived,omitempty"`
}

// Catalog is the GET /api/tech-skills payload.
type Catalog struct {
	Categories []Category `json:"categories"`
	Skills     []Skill    `json:"skills"`
}

// LookupResult maps each requested raw name to its matched skill (or null).
type LookupResult struct {
	Results map[string]*Skill `json:"results"`
}

// normalize guarantees non-nil slices/metadata so DB and embedded-JSON responses
// serialize to an identical shape.
func (s *Skill) normalize() {
	if s.CategoryIDs == nil {
		s.CategoryIDs = []string{}
	}
	if s.Aliases == nil {
		s.Aliases = []string{}
	}
	if s.WhenToUse == nil {
		s.WhenToUse = []string{}
	}
	if s.WhenNot == nil {
		s.WhenNot = []string{}
	}
	if s.Pitfalls == nil {
		s.Pitfalls = []Pitfall{}
	}
	if s.InterviewAngles == nil {
		s.InterviewAngles = []InterviewAngle{}
	}
	if s.CheatSheet == nil {
		s.CheatSheet = []CheatSheetEntry{}
	}
	if s.UsageExamples == nil {
		s.UsageExamples = []UsageExample{}
	}
	if s.ReviewPoints == nil {
		s.ReviewPoints = []ReviewPoint{}
	}
	if s.ProductionChecklist == nil {
		s.ProductionChecklist = []string{}
	}
	if s.Related == nil {
		s.Related = []Relation{}
	}
	if len(s.Metadata) == 0 {
		s.Metadata = json.RawMessage("{}")
	}
}
