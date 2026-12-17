package content

import (
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/contentmodel"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// ContentItem aliases contentmodel.ContentItem so learning and content share
// one DTO definition without a domain-to-domain import.
type ContentItem = contentmodel.ContentItem

type ContentItemRevision struct {
	ID             int64           `json:"id"`
	ItemID         string          `json:"itemId"`
	ContentVersion string          `json:"contentVersion"`
	Action         string          `json:"action"`
	Snapshot       json.RawMessage `json:"snapshot"`
	CreatedAt      time.Time       `json:"createdAt"`
}

// ContentCheckpoint is the stable public read shape for a published checkpoint.
// Its authoring payload is stored in the owning quiz item's lesson_body column.
type ContentCheckpoint struct {
	ID             string            `json:"id"`
	CourseID       string            `json:"courseId"`
	Title          string            `json:"title"`
	Summary        string            `json:"summary,omitempty"`
	PassPct        int               `json:"passPct"`
	DrawCount      *int              `json:"drawCount,omitempty"`
	ContentVersion string            `json:"contentVersion"`
	Questions      []ContentQuestion `json:"questions"`
	// QuestKind is "pattern" for Pattern Quests; empty for ordinary checkpoints.
	QuestKind string `json:"questKind,omitempty"`
}

// ContentTopic is a section within a course.
type ContentTopic struct {
	Locked bool                      `json:"locked,omitempty"`
	Unlock entitlementkit.UnlockHint `json:"unlock,omitempty"`

	ID        string        `json:"id"`
	Title     string        `json:"title"`
	Summary   string        `json:"summary,omitempty"`
	SortOrder int           `json:"sortOrder"`
	Archived  bool          `json:"archived,omitempty"`
	Items     []ContentItem `json:"items"`
}

// ContentCourse is a top-level learning path.
type ContentCourse struct {
	Locked bool                      `json:"locked,omitempty"`
	Unlock entitlementkit.UnlockHint `json:"unlock,omitempty"`

	ID            string         `json:"id"`
	Title         string         `json:"title"`
	Summary       string         `json:"summary,omitempty"`
	Icon          string         `json:"icon,omitempty"`
	Group         string         `json:"group"`
	Family        string         `json:"family"`
	SortOrder     int            `json:"sortOrder"`
	ProblemCount  int            `json:"problemCount"`
	Archived      bool           `json:"archived,omitempty"`
	Topics        []ContentTopic `json:"topics"`
	UnplacedItems []ContentItem  `json:"unplacedItems,omitempty"`
	// UpdatedAt is the admin revision token (see ContentItem.UpdatedAt).
	UpdatedAt *time.Time `json:"updatedAt,omitempty"`
}

// ContentCatalogSummary is the count-only payload used by admin teaser surfaces.
type ContentCatalogSummary struct {
	Courses  int `json:"courses"`
	Problems int `json:"problems"`
}

// Type aliases into platform/contentmodel keep existing call sites unchanged.
type (
	ContentSolution     = contentmodel.ContentSolution
	ContentSolutionMeta = contentmodel.ContentSolutionMeta
	ContentChoice       = contentmodel.ContentChoice
	ContentQuestion     = contentmodel.ContentQuestion
	ContentProblem      = contentmodel.ContentProblem
	ProblemAnimation    = contentmodel.ProblemAnimation
)

// ContentPatternQuest is a published pattern-recognition quiz summary.
type ContentPatternQuest struct {
	ID             string `json:"id"`
	CourseID       string `json:"courseId"`
	TopicID        string `json:"topicId,omitempty"`
	Title          string `json:"title"`
	Summary        string `json:"summary,omitempty"`
	PassPct        int    `json:"passPct"`
	DrawCount      *int   `json:"drawCount,omitempty"`
	QuestionCount  int    `json:"questionCount"`
	ContentVersion string `json:"contentVersion"`
	QuestKind      string `json:"questKind"`
}

// ---- Write payloads ----

type CourseInput struct {
	ID        string  `json:"id"`
	Title     string  `json:"title"`
	Summary   *string `json:"summary"`
	Icon      *string `json:"icon"`
	Group     *string `json:"group"`
	Family    *string `json:"family"`
	SortOrder *int    `json:"sortOrder"`
	// ExpectedUpdatedAt is the updatedAt of the copy the editor loaded. An
	// update refuses (409) when the stored row has moved on; omitted, the
	// update is accepted and logged so older clients keep working.
	ExpectedUpdatedAt *time.Time `json:"expectedUpdatedAt,omitempty"`
}

type TopicInput struct {
	ID        string  `json:"id"`
	CourseID  string  `json:"courseId"`
	Title     string  `json:"title"`
	Summary   *string `json:"summary"`
	SortOrder *int    `json:"sortOrder"`
}

type ItemInput struct {
	ID                    string          `json:"id"`
	CourseID              string          `json:"courseId"`
	TopicID               *string         `json:"topicId"`
	ProblemID             *string         `json:"problemId"`
	CreateProblem         bool            `json:"createProblem,omitempty"`
	Kind                  *string         `json:"kind"`
	Title                 *string         `json:"title"`
	Summary               *string         `json:"summary"`
	Difficulty            *string         `json:"difficulty"`
	EstimatedMinutes      *int            `json:"estimatedMinutes"`
	Prereqs               []string        `json:"prereqs"`
	CurriculumRole        *string         `json:"curriculumRole"`
	RequiredForCompletion *bool           `json:"requiredForCompletion"`
	SkillIDs              []string        `json:"skillIds"`
	LearningObjectives    []string        `json:"learningObjectives"`
	ContentVersion        *string         `json:"contentVersion"`
	PassPct               *int            `json:"passPct"`
	SortOrder             *int            `json:"sortOrder"`
	Svg                   *string         `json:"svg"`
	Icon                  *string         `json:"icon"`
	LessonBody            json.RawMessage `json:"lessonBody"`
	// Access is the new problem's tier when CreateProblem is set: "free" or "pro"
	// (omitted defaults to "free" for Easy and "pro" for non-Easy). Content access edits it after that.
	Access string `json:"access,omitempty"`
	// ExpectedUpdatedAt: see CourseInput.ExpectedUpdatedAt.
	ExpectedUpdatedAt *time.Time `json:"expectedUpdatedAt,omitempty"`
}

type ProblemInput struct {
	ID              string            `json:"id"`
	Title           string            `json:"title"`
	Difficulty      *string           `json:"difficulty"`
	Summary         *string           `json:"summary"`
	Pattern         *string           `json:"pattern"`
	Visual          *string           `json:"visual"`
	TimeComplexity  *string           `json:"timeComplexity"`
	SpaceComplexity *string           `json:"spaceComplexity"`
	SourceURL       *string           `json:"sourceUrl"`
	RegionID        *string           `json:"regionId"`
	Narrative       *string           `json:"narrative"`
	Svg             *string           `json:"svg"`
	Icon            *string           `json:"icon"`
	Gist            *string           `json:"gist"`
	PluginID        *string           `json:"pluginId"`
	Extra           json.RawMessage   `json:"extra"`
	Tags            []string          `json:"tags"`
	Solutions       []ContentSolution `json:"solutions"`
	// Animations is nil-safe: omit the field to leave existing variants untouched,
	// send an empty slice to clear them, or a full ordered list to replace them.
	Animations []ProblemAnimation `json:"animations"`
	// Access is the tier a created problem opens with: "free" or "pro"
	// (omitted defaults to "free" for Easy and "pro" for non-Easy). Updating difficulty syncs the default paywall when changed; other updates leave the tier to Content access.
	Access string `json:"access,omitempty"`
	// ExpectedUpdatedAt: see CourseInput.ExpectedUpdatedAt.
	ExpectedUpdatedAt *time.Time `json:"expectedUpdatedAt,omitempty"`
}

// ReorderItemInput moves an item within its topic by delta (-1 = up, +1 = down).
type ReorderItemInput struct {
	Delta int `json:"delta"`
}

type QuestionInput struct {
	ID         string          `json:"id"`
	ProblemID  *string         `json:"problemId"`
	Prompt     string          `json:"prompt"`
	Explain    *string         `json:"explain"`
	SortOrder  *int            `json:"sortOrder"`
	Difficulty *string         `json:"difficulty"`
	Choices    []ContentChoice `json:"choices"`
}

// PatternCard is a reusable algorithm pattern write-up keyed by tag id.
type PatternCard struct {
	ID           string `json:"id"`
	Title        string `json:"title"`
	Idea         string `json:"idea"`
	WhenToUse    string `json:"whenToUse"`
	Complexity   string `json:"complexity"`
	RealWorld    string `json:"realWorld"`
	InterviewTip string `json:"interviewTip"`
	Pitfall      string `json:"pitfall,omitempty"`
	Tradeoff     string `json:"tradeoff,omitempty"`
	SortOrder    int    `json:"sortOrder"`
	Archived     bool   `json:"archived,omitempty"`
}

// PatternCardInput is the admin write payload for a pattern card.
type PatternCardInput struct {
	ID           string  `json:"id"`
	Title        string  `json:"title"`
	Idea         string  `json:"idea"`
	WhenToUse    *string `json:"whenToUse"`
	Complexity   *string `json:"complexity"`
	RealWorld    *string `json:"realWorld"`
	InterviewTip *string `json:"interviewTip"`
	Pitfall      *string `json:"pitfall"`
	Tradeoff     *string `json:"tradeoff"`
	SortOrder    *int    `json:"sortOrder"`
}
