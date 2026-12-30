// Package contentmodel defines pure catalog item and problem wire DTOs shared
// across content, learning, and cross-domain adapters without domain coupling.
package contentmodel

import (
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// ContentItem is a catalog spine entry (problem / reading / quiz placement).
type ContentItem struct {
	Locked                bool                      `json:"locked,omitempty"`
	Unlock                entitlementkit.UnlockHint `json:"unlock,omitempty"`
	AccessTier            string                    `json:"accessTier,omitempty"`
	ID                    string                    `json:"id"`
	CourseID              string                    `json:"courseId,omitempty"`
	TopicID               string                    `json:"topicId,omitempty"`
	Kind                  string                    `json:"kind"`
	ProblemID             *string                   `json:"problemId,omitempty"`
	Title                 string                    `json:"title"`
	Summary               string                    `json:"summary,omitempty"`
	Difficulty            *string                   `json:"difficulty,omitempty"`
	EstimatedMinutes      *int                      `json:"estimatedMinutes,omitempty"`
	Prereqs               []string                  `json:"prereqs,omitempty"`
	CurriculumRole        string                    `json:"curriculumRole"`
	RequiredForCompletion bool                      `json:"requiredForCompletion"`
	SkillIDs              []string                  `json:"skillIds"`
	LearningObjectives    []string                  `json:"learningObjectives"`
	ContentVersion        string                    `json:"contentVersion"`
	PassPct               *int                      `json:"passPct,omitempty"`
	Published             bool                      `json:"published"`
	PublishedAt           *time.Time                `json:"publishedAt,omitempty"`
	SortOrder             int                       `json:"sortOrder"`
	Svg                   string                    `json:"svg,omitempty"`
	Icon                  string                    `json:"icon,omitempty"`
	Gist                  string                    `json:"gist,omitempty"`
	PluginID              string                    `json:"pluginId,omitempty"`
	LessonBody            json.RawMessage           `json:"lessonBody,omitempty"`
	Archived              bool                      `json:"archived,omitempty"`
	UpdatedAt             *time.Time                `json:"updatedAt,omitempty"`
}

// ContentSolution is a per-language solution blob.
type ContentSolution struct {
	ID                    string `json:"id,omitempty"`
	Language              string `json:"language"`
	File                  string `json:"file"`
	Code                  string `json:"code"`
	IsPrimary             bool   `json:"isPrimary"`
	SortOrder             int    `json:"sortOrder,omitempty"`
	MethodSummary         string `json:"methodSummary,omitempty"`
	MethodTimeComplexity  string `json:"methodTimeComplexity,omitempty"`
	MethodSpaceComplexity string `json:"methodSpaceComplexity,omitempty"`
	ApproachID            string `json:"approachId,omitempty"`
	ApproachLabel         string `json:"approachLabel,omitempty"`
}

// ContentSolutionMeta carries the non-secret descriptor and starter stub for a
// solution without exposing reference implementation code on public problem
// reads.
type ContentSolutionMeta struct {
	ID                    string `json:"id,omitempty"`
	Language              string `json:"language"`
	File                  string `json:"file"`
	StarterCode           string `json:"starterCode,omitempty"`
	IsPrimary             bool   `json:"isPrimary"`
	SortOrder             int    `json:"sortOrder,omitempty"`
	MethodSummary         string `json:"methodSummary,omitempty"`
	MethodTimeComplexity  string `json:"methodTimeComplexity,omitempty"`
	MethodSpaceComplexity string `json:"methodSpaceComplexity,omitempty"`
	ApproachID            string `json:"approachId,omitempty"`
	ApproachLabel         string `json:"approachLabel,omitempty"`
}

// ContentChoice is one MCQ option.
type ContentChoice struct {
	ID        string `json:"id,omitempty"`
	Label     string `json:"label"`
	IsCorrect bool   `json:"isCorrect,omitempty"`
	SortOrder int    `json:"sortOrder"`
	Icon      string `json:"icon,omitempty"`
}

// ContentQuestion is a conceptual MCQ attached to a problem.
type ContentQuestion struct {
	ID         string          `json:"id"`
	Prompt     string          `json:"prompt"`
	Explain    string          `json:"explain,omitempty"`
	SortOrder  int             `json:"sortOrder"`
	Archived   bool            `json:"archived,omitempty"`
	Difficulty string          `json:"difficulty,omitempty"`
	Choices    []ContentChoice `json:"choices"`
	Highlights []string        `json:"highlights,omitempty"`
}

// ProblemAnimation is one visualization a problem owns (its plugin/animation id).
type ProblemAnimation struct {
	AnimationID string `json:"animationId"`
	Label       string `json:"label,omitempty"`
	IsDefault   bool   `json:"isDefault,omitempty"`
	SortOrder   int    `json:"sortOrder"`
}

// ContentProblem is the full problem detail payload.
type ContentProblem struct {
	Locked               bool                      `json:"locked,omitempty"`
	Unlock               entitlementkit.UnlockHint `json:"unlock,omitempty"`
	ID                   string                    `json:"id"`
	Title                string                    `json:"title"`
	Difficulty           string                    `json:"difficulty"`
	Summary              string                    `json:"summary,omitempty"`
	Pattern              string                    `json:"pattern,omitempty"`
	Visual               string                    `json:"visual,omitempty"`
	TimeComplexity       string                    `json:"timeComplexity,omitempty"`
	SpaceComplexity      string                    `json:"spaceComplexity,omitempty"`
	SourceURL            string                    `json:"sourceUrl,omitempty"`
	Narrative            string                    `json:"narrative,omitempty"`
	RegionID             string                    `json:"regionId,omitempty"`
	RegionTitle          string                    `json:"regionTitle,omitempty"`
	Svg                  string                    `json:"svg,omitempty"`
	Icon                 string                    `json:"icon,omitempty"`
	Gist                 string                    `json:"gist,omitempty"`
	PluginID             string                    `json:"pluginId,omitempty"`
	Extra                json.RawMessage           `json:"extra,omitempty"`
	Archived             bool                      `json:"archived,omitempty"`
	Tags                 []string                  `json:"tags"`
	Solutions            []ContentSolution         `json:"solutions"`
	SolutionMeta         []ContentSolutionMeta     `json:"solutionMeta,omitempty"`
	ProSolutionLanguages []string                  `json:"proSolutionLanguages,omitempty"`
	Quiz                 []ContentQuestion         `json:"quiz"`
	Animations           []ProblemAnimation        `json:"animations"`
	UpdatedAt            *time.Time                `json:"updatedAt,omitempty"`
}

var publicLessonBodyFn func(*ContentItem) json.RawMessage

// RegisterPublicLessonBody registers the canonical quiz-redaction implementation
// provided by domains/learning/content so other packages (such as learning AI
// grounding) can redact lesson bodies without a domain-to-domain import.
func RegisterPublicLessonBody(fn func(*ContentItem) json.RawMessage) {
	publicLessonBodyFn = fn
}

// PublicLessonBody returns the learner-safe lesson body for item.
func PublicLessonBody(item *ContentItem) json.RawMessage {
	if item == nil {
		return nil
	}
	if publicLessonBodyFn != nil {
		return publicLessonBodyFn(item)
	}
	return item.LessonBody
}
