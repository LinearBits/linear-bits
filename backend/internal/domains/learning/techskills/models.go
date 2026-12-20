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

// ScaleProfile summarizes a technology's operational envelope.
type ScaleProfile struct {
	LatencyTier     string `json:"latencyTier"`
	OpsComplexity   string `json:"opsComplexity"`
	LearningCurve   string `json:"learningCurve"`
	Maturity        string `json:"maturity"`
	BestForWorkload string `json:"bestForWorkload"`
}

// IncidentPlaybook documents a production failure symptom, root cause, and mitigation.
type IncidentPlaybook struct {
	Symptom    string `json:"symptom"`
	RootCause  string `json:"rootCause"`
	Mitigation string `json:"mitigation"`
	// Locked marks an answer withheld from this viewer. It is never stored.
	Locked bool `json:"locked,omitempty"`
}

// CourseBridge links a skill to a hands-on LinearBits course map.
type CourseBridge struct {
	CourseSlug string `json:"courseSlug"`
	Title      string `json:"title"`
	Path       string `json:"path"`
	Focus      string `json:"focus"`
}

// CuratedInterviewQuestion is a structured, multi-tier interview question stored
// on a skill entry (backing both /learn/tech and Jobs skill-prep).
type CuratedInterviewQuestion struct {
	ID            string   `json:"id"`
	Kind          string   `json:"kind"`
	Difficulty    string   `json:"difficulty"`
	Question      string   `json:"question"`
	WhyAsked      string   `json:"whyAsked"`
	KeyPoints     []string `json:"keyPoints"`
	ConciseAnswer string   `json:"conciseAnswer"`
	DeepAnswer    string   `json:"deepAnswer"`
	RedFlags      []string `json:"redFlags"`
	FollowUps     []string `json:"followUps"`
	Roles         []string `json:"roles,omitempty"`
	Source        string   `json:"source"`
}

// ExpertiseLevel groups observable resume/interview signals by seniority tier.
type ExpertiseLevel struct {
	Level   string   `json:"level"`
	Signals []string `json:"signals"`
}

// ResumeSignals backs resume hover cards and Resume Signals tabs with structured
// expertise tiers, strong/weak bullet cues, verification hints, and ATS aliases.
type ResumeSignals struct {
	CanonicalCategory    string           `json:"canonicalCategory"`
	TypicalRoles         []string         `json:"typicalRoles"`
	ExpertiseLevels      []ExpertiseLevel `json:"expertiseLevels"`
	StrongBulletPatterns []string         `json:"strongBulletPatterns"`
	WeakBulletFlags      []string         `json:"weakBulletFlags"`
	VerificationHints    []string         `json:"verificationHints"`
	ATSAliases           []string         `json:"atsAliases"`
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
	ID                  string                     `json:"id"`
	Name                string                     `json:"name"`
	LexiconName         string                     `json:"lexiconName"`
	Kind                string                     `json:"kind"`
	CategoryIDs         []string                   `json:"categoryIds"`
	Aliases             []string                   `json:"aliases"`
	Summary             string                     `json:"summary"`
	Description         string                     `json:"description"`
	WhenToUse           []string                   `json:"whenToUse"`
	WhenNot             []string                   `json:"whenNot"`
	Pitfalls            []Pitfall                  `json:"pitfalls"`
	InterviewAngles     []InterviewAngle           `json:"interviewAngles"`
	InterviewQuestions  []CuratedInterviewQuestion `json:"interviewQuestions"`
	ResumeSignals       *ResumeSignals             `json:"resumeSignals,omitempty"`
	CheatSheet          []CheatSheetEntry          `json:"cheatSheet"`
	DocsURL             string                     `json:"docsUrl"`
	UsageExamples       []UsageExample             `json:"usageExamples"`
	ReviewPoints        []ReviewPoint              `json:"reviewPoints"`
	ProductionChecklist []string                   `json:"productionChecklist"`
	ScaleProfile        *ScaleProfile              `json:"scaleProfile,omitempty"`
	IncidentPlaybooks   []IncidentPlaybook         `json:"incidentPlaybooks"`
	CourseLinks         []CourseBridge             `json:"courseLinks"`
	Related             []Relation                 `json:"related"`
	Icon                string                     `json:"icon"`
	SortOrder           int                        `json:"sortOrder"`
	Metadata            json.RawMessage            `json:"metadata"`
	Archived            bool                       `json:"archived,omitempty"`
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
	if s.InterviewQuestions == nil {
		s.InterviewQuestions = []CuratedInterviewQuestion{}
	}
	for i := range s.InterviewQuestions {
		q := &s.InterviewQuestions[i]
		if q.KeyPoints == nil {
			q.KeyPoints = []string{}
		}
		if q.RedFlags == nil {
			q.RedFlags = []string{}
		}
		if q.FollowUps == nil {
			q.FollowUps = []string{}
		}
	}
	if s.ResumeSignals != nil {
		if s.ResumeSignals.TypicalRoles == nil {
			s.ResumeSignals.TypicalRoles = []string{}
		}
		if s.ResumeSignals.ExpertiseLevels == nil {
			s.ResumeSignals.ExpertiseLevels = []ExpertiseLevel{}
		}
		for i := range s.ResumeSignals.ExpertiseLevels {
			if s.ResumeSignals.ExpertiseLevels[i].Signals == nil {
				s.ResumeSignals.ExpertiseLevels[i].Signals = []string{}
			}
		}
		if s.ResumeSignals.StrongBulletPatterns == nil {
			s.ResumeSignals.StrongBulletPatterns = []string{}
		}
		if s.ResumeSignals.WeakBulletFlags == nil {
			s.ResumeSignals.WeakBulletFlags = []string{}
		}
		if s.ResumeSignals.VerificationHints == nil {
			s.ResumeSignals.VerificationHints = []string{}
		}
		if s.ResumeSignals.ATSAliases == nil {
			s.ResumeSignals.ATSAliases = []string{}
		}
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
	if s.IncidentPlaybooks == nil {
		s.IncidentPlaybooks = []IncidentPlaybook{}
	}
	if s.CourseLinks == nil {
		s.CourseLinks = []CourseBridge{}
	}
	if s.Related == nil {
		s.Related = []Relation{}
	}
	if len(s.Metadata) == 0 {
		s.Metadata = json.RawMessage("{}")
	}
}
