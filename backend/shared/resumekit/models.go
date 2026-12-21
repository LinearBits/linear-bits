package resumekit

import (
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/shared/resumeread"
)

// ContactInfo holds contact details extracted from the resume.
type ContactInfo struct {
	Name     string   `json:"name"`
	Email    string   `json:"email"`
	Phone    string   `json:"phone"`
	Location string   `json:"location"`
	Links    []string `json:"links"`
}

// ExperienceBullet represents a single bullet point in an experience entry.
type ExperienceBullet struct {
	Text string   `json:"text"`
	Tags []string `json:"tags,omitempty"`
}

// ExperienceEntry represents a work experience position.
type ExperienceEntry struct {
	Company    string             `json:"company"`
	Role       string             `json:"role"`
	Location   string             `json:"location,omitempty"`
	Start      string             `json:"start"`
	End        string             `json:"end"`
	Current    bool               `json:"current,omitempty"`
	Highlights []string           `json:"highlights,omitempty"`
	Bullets    []ExperienceBullet `json:"bullets"`
}

// EducationEntry represents an academic credential.
type EducationEntry struct {
	School   string `json:"school"`
	Degree   string `json:"degree"`
	Field    string `json:"field,omitempty"`
	Location string `json:"location,omitempty"`
	Start    string `json:"start,omitempty"`
	End      string `json:"end,omitempty"`
	Details  string `json:"details,omitempty"`
}

// ProjectEntry represents a portfolio or notable project.
type ProjectEntry struct {
	Name         string             `json:"name"`
	Description  string             `json:"description,omitempty"`
	Technologies []string           `json:"technologies,omitempty"`
	Link         string             `json:"link,omitempty"`
	Bullets      []ExperienceBullet `json:"bullets,omitempty"`
}

// SkillCategory groups skills by type.
type SkillCategory struct {
	Category string   `json:"category"`
	Skills   []string `json:"skills"`
}

// ResumeMapping is the canonical parsed resume representation.
type ResumeMapping struct {
	Contact         ContactInfo       `json:"contact"`
	Headline        string            `json:"headline,omitempty"`
	Summary         string            `json:"summary"`
	Skills          []string          `json:"skills"`
	SkillCategories []SkillCategory   `json:"skillCategories,omitempty"`
	Experience      []ExperienceEntry `json:"experience"`
	Education       []EducationEntry  `json:"education"`
	Projects        []ProjectEntry    `json:"projects"`
	Certifications  []string          `json:"certifications,omitempty"`
	Awards          []string          `json:"awards,omitempty"`
	Publications    []string          `json:"publications,omitempty"`
	Languages       []string          `json:"languages,omitempty"`
}

// ResumeInsightCheck represents one scored ATS readiness dimension.
type ResumeInsightCheck struct {
	ID       string `json:"id"`
	Label    string `json:"label"`
	Score    int    `json:"score"`
	MaxScore int    `json:"maxScore"`
	Status   string `json:"status"` // "complete" | "partial" | "missing"
	Detail   string `json:"detail"`
}

// ResumeInsightStrength represents a high-scoring resume dimension.
type ResumeInsightStrength struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Detail string `json:"detail"`
}

// ResumeInsightSuggestion represents a prioritized ATS improvement with point impact.
type ResumeInsightSuggestion struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Detail string `json:"detail"`
	Impact int    `json:"impact"`
}

// AtsScoreBreakdown provides component scores, 6-dimension checks, and feedback.
type AtsScoreBreakdown struct {
	OverallScore     int                       `json:"overallScore"`
	Label            string                    `json:"label"` // "Excellent" | "Strong" | "Building" | "Needs attention"
	ContactScore     int                       `json:"contactScore"`
	SummaryScore     int                       `json:"summaryScore"`
	ExperienceScore  int                       `json:"experienceScore"`
	SkillsScore      int                       `json:"skillsScore"`
	EducationScore   int                       `json:"educationScore"`
	WritingScore     int                       `json:"writingScore"`
	Checks           []ResumeInsightCheck      `json:"checks"`
	InsightStrengths []ResumeInsightStrength   `json:"insightStrengths"`
	Suggestions      []ResumeInsightSuggestion `json:"suggestions"`
	Strengths        []string                  `json:"strengths"`
	Gaps             []string                  `json:"gaps"`
	ActionableTips   []string                  `json:"actionableTips"`
}

// ParserDescriptor describes a registered resume parser engine.
type ParserDescriptor struct {
	ID           string   `json:"id"`
	Name         string   `json:"name"`
	Version      string   `json:"version"`
	Kind         string   `json:"kind"` // "hybrid" | "nlp" | "heuristic"
	Description  string   `json:"description"`
	Capabilities []string `json:"capabilities"`
}

// FileFormatDescriptor describes a supported upload file format.
type FileFormatDescriptor struct {
	ID          string   `json:"id"`
	Label       string   `json:"label"`
	Extensions  []string `json:"extensions"`
	MimeTypes   []string `json:"mimeTypes"`
	MaxBytes    int      `json:"maxBytes"`
	Description string   `json:"description"`
	Limitations string   `json:"limitations,omitempty"`
}

// InterviewQuestion represents a generated question tailored to candidate experience.
type InterviewQuestion struct {
	ID             string   `json:"id"`
	Category       string   `json:"category"` // behavioral, technical, leadership, system_design
	Question       string   `json:"question"`
	Rationale      string   `json:"rationale"` // Why this was asked based on their resume
	TargetRole     string   `json:"targetRole,omitempty"`
	ExperienceHook string   `json:"experienceHook,omitempty"` // Specific bullet/role from their resume
	StarGuidance   string   `json:"starGuidance,omitempty"`   // Coaching tip for answering
	SampleAnswer   string   `json:"sampleAnswer,omitempty"`   // Model STAR answer grounded in candidate experience
	Tags           []string `json:"tags,omitempty"`
}

// AnswerEvaluation represents STAR-based evaluation feedback for a practice response.
type AnswerEvaluation struct {
	Score          int      `json:"score"` // 0-100
	RelevanceScore int      `json:"relevanceScore"`
	ClarityScore   int      `json:"clarityScore"`
	StarPresent    StarItem `json:"starPresent"`
	Strengths      []string `json:"strengths"`
	Gaps           []string `json:"gaps"`
	ImprovedAnswer string   `json:"improvedAnswer"`
	SampleAnswer   string   `json:"sampleAnswer"`
	CoachingTip    string   `json:"coachingTip"`
}

// StarItem flags presence of STAR components.
type StarItem struct {
	Situation bool `json:"situation"`
	Task      bool `json:"task"`
	Action    bool `json:"action"`
	Result    bool `json:"result"`
}

// ParseResumeRequest is the JSON payload for text parsing.
type ParseResumeRequest struct {
	Text     string `json:"text"`
	ParserID string `json:"parserId,omitempty"`
}

// ParseResumeResponse is the parsed response returned to the frontend.
type ParseResumeResponse struct {
	Resume ResumeMapping `json:"resume"`
	// Mapping is the same reading as the résumé record Jobs stores, with the
	// glossary the hover cards use.
	Mapping resumeread.Resume `json:"mapping"`
	// Unplaced holds lines of the file that ended up in no field.
	Unplaced    []string          `json:"unplaced,omitempty"`
	RawText     string            `json:"rawText,omitempty"`
	AtsScore    AtsScoreBreakdown `json:"atsScore"`
	EngineUsed  string            `json:"engineUsed"`
	DurationMs  float64           `json:"durationMs"`
	Diagnostics map[string]any    `json:"diagnostics,omitempty"`
}

// SkillBrief provides Tech Encyclopedia context for a matched resume skill.
type SkillBrief struct {
	ID              string `json:"id"`
	Name            string `json:"name"`
	Summary         string `json:"summary,omitempty"`
	InterviewPrompt string `json:"interviewPrompt,omitempty"`
	InterviewNotes  string `json:"interviewNotes,omitempty"`
	PitfallTitle    string `json:"pitfallTitle,omitempty"`
	PitfallDetail   string `json:"pitfallDetail,omitempty"`
	ReviewPoint     string `json:"reviewPoint,omitempty"`
}

// GenerateQuestionsRequest requests interview questions.
type GenerateQuestionsRequest struct {
	Resume         *ResumeMapping  `json:"resume,omitempty"`
	ResumeRaw      json.RawMessage `json:"resumeRaw,omitempty"`
	TargetRole     string          `json:"targetRole,omitempty"`
	TargetCompany  string          `json:"targetCompany,omitempty"`
	JobTitle       string          `json:"jobTitle,omitempty"`
	JobCompany     string          `json:"jobCompany,omitempty"`
	JobDescription string          `json:"jobDescription,omitempty"`
	Count          int             `json:"count,omitempty"`
	SkillBriefs    []SkillBrief    `json:"skillBriefs,omitempty"`
}

// GenerateQuestionsResponse returns generated questions.
type GenerateQuestionsResponse struct {
	Questions []InterviewQuestion `json:"questions"`
	Source    string              `json:"source"` // "ai" or "template"
}

// EvaluateAnswerRequest evaluates an interview response.
type EvaluateAnswerRequest struct {
	Question      string `json:"question"`
	Answer        string `json:"answer"`
	JobTitle      string `json:"jobTitle,omitempty"`
	ResumeContext string `json:"resumeContext,omitempty"`
}

// ServiceHealth reports availability of backend components.
type ServiceHealth struct {
	Status        string    `json:"status"` // "ready" | "degraded"
	PythonMLReady bool      `json:"pythonMlReady"`
	Timestamp     time.Time `json:"timestamp"`
}
