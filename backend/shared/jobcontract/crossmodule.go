package jobcontract

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/shared/hiringcontract"
)

// CandidateApplicationSummary is one first-party application a member sent.
type CandidateApplicationSummary struct {
	ID               string    `json:"id"`
	OrganizationName string    `json:"organizationName"`
	JobTitle         string    `json:"jobTitle"`
	Stage            string    `json:"stage"`
	SubmittedAt      time.Time `json:"submittedAt"`
}

// MembershipSummary is a member's place on an employer's hiring team.
type MembershipSummary struct {
	OrganizationID   string `json:"organizationId"`
	OrganizationName string `json:"organizationName"`
	Role             string `json:"role"`
	Status           string `json:"status"`
	ERPLinked        bool   `json:"erpLinked"`
}

// CareerPresence is a member's footprint in Jobs for the People view.
type CareerPresence struct {
	Resumes          int                           `json:"resumes"`
	ApplicationCount int                           `json:"applicationCount"`
	Applications     []CandidateApplicationSummary `json:"applications"`
	Memberships      []MembershipSummary           `json:"memberships"`
}

// CareerSearchHit is one ranked search match from Jobs & Resumes.
type CareerSearchHit struct {
	Kind     string
	ID       string
	Title    string
	Subtitle string
	URL      string
	Score    float64
}

// ERPCompanyChoice is an ERP company a member administers, offered as a link target.
type ERPCompanyChoice struct {
	TenantID           string `json:"tenantId"`
	TenantName         string `json:"tenantName"`
	CompanyID          string `json:"companyId"`
	CompanyName        string `json:"companyName"`
	Role               string `json:"role"`
	RecruitmentEnabled bool   `json:"recruitmentEnabled"`
}

// ERPPostingMirror is a Jobs posting mirrored into an ERP company.
type ERPPostingMirror = hiringcontract.PostingMirror

// ERPApplicationMirror is a Jobs applicant mirrored into an ERP company.
type ERPApplicationMirror = hiringcontract.ApplicationMirror

// ERPApplicationState is the mirrored application as stored in the ERP.
type ERPApplicationState = hiringcontract.ApplicationState

// ERPHiring is the embedded ERP port Jobs hiring uses to mirror postings/applicants.
type ERPHiring interface {
	Available(ctx context.Context) bool
	AdministeredCompanies(ctx context.Context, verifiedEmail string) ([]ERPCompanyChoice, error)
	UpsertPosting(ctx context.Context, p ERPPostingMirror) error
	UpsertApplication(ctx context.Context, a ERPApplicationMirror) (ERPApplicationState, error)
	HiredApplications(ctx context.Context, tenantID string, submissionIDs []string) ([]string, error)
	ApplicationForEvent(ctx context.Context, tenantID, entityID string) (submissionID string, hired bool, err error)
}

// ErrTooManyPrepSkills is returned when more than the maximum allowed skills
// are requested for interview prep.
var ErrTooManyPrepSkills = errors.New("too many skills requested for interview prep")

// SkillPrepRequest is the input for building an Encyclopedia-backed skill prep plan.
type SkillPrepRequest struct {
	Resume         json.RawMessage `json:"resume,omitempty"`
	Skills         []string        `json:"skills,omitempty"`
	TargetRole     string          `json:"targetRole,omitempty"`
	TargetCompany  string          `json:"targetCompany,omitempty"`
	JobDescription string          `json:"jobDescription,omitempty"`
}

// SkillPitfall is a common mistake associated with a skill.
type SkillPitfall struct {
	Title  string `json:"title"`
	Detail string `json:"detail"`
}

// SkillInterviewAngle is an interview talking point for a skill.
type SkillInterviewAngle struct {
	Prompt string `json:"prompt"`
	Notes  string `json:"notes"`
}

// SkillCheatSheetEntry is a quick-reference term/meaning row.
type SkillCheatSheetEntry struct {
	Term    string `json:"term"`
	Meaning string `json:"meaning"`
}

// SkillUsageExample is a concrete usage snippet for a skill.
type SkillUsageExample struct {
	Title string `json:"title"`
	Lang  string `json:"lang"`
	Code  string `json:"code"`
	Note  string `json:"note"`
}

// SkillReviewPoint is an interview point to remember for a skill.
type SkillReviewPoint struct {
	Point  string `json:"point"`
	Detail string `json:"detail"`
}

// SkillRelation is a directed edge in the related-tech graph.
type SkillRelation struct {
	ToID string `json:"toId"`
	Kind string `json:"kind"`
}

// SkillScaleProfile summarizes a technology's operational envelope.
type SkillScaleProfile struct {
	LatencyTier     string `json:"latencyTier"`
	OpsComplexity   string `json:"opsComplexity"`
	LearningCurve   string `json:"learningCurve"`
	Maturity        string `json:"maturity"`
	BestForWorkload string `json:"bestForWorkload"`
}

// SkillIncidentPlaybook documents a production symptom, root cause, and mitigation.
type SkillIncidentPlaybook struct {
	Symptom    string `json:"symptom"`
	RootCause  string `json:"rootCause"`
	Mitigation string `json:"mitigation"`
}

// SkillCourseBridge links a skill to a hands-on LinearBits course map.
type SkillCourseBridge struct {
	CourseSlug string `json:"courseSlug"`
	Title      string `json:"title"`
	Path       string `json:"path"`
	Focus      string `json:"focus"`
}

// SkillCuratedQuestion is a structured multi-tier interview question stored on a skill.
type SkillCuratedQuestion struct {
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

// SkillExpertiseLevel groups resume/interview expertise signals by seniority tier.
type SkillExpertiseLevel struct {
	Level   string   `json:"level"`
	Signals []string `json:"signals"`
}

// SkillResumeSignals backs resume hover cards and Resume Signals tabs.
type SkillResumeSignals struct {
	CanonicalCategory    string                `json:"canonicalCategory"`
	TypicalRoles         []string              `json:"typicalRoles"`
	ExpertiseLevels      []SkillExpertiseLevel `json:"expertiseLevels"`
	StrongBulletPatterns []string              `json:"strongBulletPatterns"`
	WeakBulletFlags      []string              `json:"weakBulletFlags"`
	VerificationHints    []string              `json:"verificationHints"`
	ATSAliases           []string              `json:"atsAliases"`
}

// Skill is a Tech Encyclopedia knowledge-base entry mirrored across the Jobs boundary.
type Skill struct {
	ID                  string                  `json:"id"`
	Name                string                  `json:"name"`
	LexiconName         string                  `json:"lexiconName"`
	Kind                string                  `json:"kind"`
	CategoryIDs         []string                `json:"categoryIds"`
	Aliases             []string                `json:"aliases"`
	Summary             string                  `json:"summary"`
	Description         string                  `json:"description"`
	WhenToUse           []string                `json:"whenToUse"`
	WhenNot             []string                `json:"whenNot"`
	Pitfalls            []SkillPitfall          `json:"pitfalls"`
	InterviewAngles     []SkillInterviewAngle   `json:"interviewAngles"`
	InterviewQuestions  []SkillCuratedQuestion  `json:"interviewQuestions,omitempty"`
	ResumeSignals       *SkillResumeSignals     `json:"resumeSignals,omitempty"`
	CheatSheet          []SkillCheatSheetEntry  `json:"cheatSheet"`
	DocsURL             string                  `json:"docsUrl"`
	UsageExamples       []SkillUsageExample     `json:"usageExamples"`
	ReviewPoints        []SkillReviewPoint      `json:"reviewPoints"`
	ProductionChecklist []string                `json:"productionChecklist"`
	ScaleProfile        *SkillScaleProfile      `json:"scaleProfile,omitempty"`
	IncidentPlaybooks   []SkillIncidentPlaybook `json:"incidentPlaybooks,omitempty"`
	CourseLinks         []SkillCourseBridge     `json:"courseLinks,omitempty"`
	Related             []SkillRelation         `json:"related"`
	Icon                string                  `json:"icon"`
	SortOrder           int                     `json:"sortOrder"`
	Metadata            json.RawMessage         `json:"metadata"`
	Archived            bool                    `json:"archived,omitempty"`
}

// ResumeSkillEvidence records where on a candidate's resume a matched skill appears.
type ResumeSkillEvidence struct {
	Source      string `json:"source"`
	Role        string `json:"role,omitempty"`
	Company     string `json:"company,omitempty"`
	ProjectName string `json:"projectName,omitempty"`
	Snippet     string `json:"snippet,omitempty"`
}

// SkillInterviewQuestion is a structured interview prep question grounded in the
// Tech Encyclopedia and resume evidence.
type SkillInterviewQuestion struct {
	ID            string   `json:"id"`
	SkillID       string   `json:"skillId"`
	SkillName     string   `json:"skillName"`
	Kind          string   `json:"kind"`
	Difficulty    string   `json:"difficulty"`
	Question      string   `json:"question"`
	WhyAsked      string   `json:"whyAsked"`
	ResumeHook    string   `json:"resumeHook,omitempty"`
	KeyPoints     []string `json:"keyPoints"`
	ModelAnswer   string   `json:"modelAnswer"`
	ConciseAnswer string   `json:"conciseAnswer,omitempty"`
	DeepAnswer    string   `json:"deepAnswer,omitempty"`
	RedFlags      []string `json:"redFlags,omitempty"`
	FollowUps     []string `json:"followUps"`
	Roles         []string `json:"roles,omitempty"`
	Source        string   `json:"source,omitempty"`
}

// ResumeSkillPrepItem pairs a matched Encyclopedia skill with resume provenance
// and tailored multi-angle interview questions.
type ResumeSkillPrepItem struct {
	Skill            Skill                    `json:"skill"`
	MatchedFrom      []string                 `json:"matchedFrom"`
	DeclaredInSkills bool                     `json:"declaredInSkills"`
	InJobDescription bool                     `json:"inJobDescription,omitempty"`
	ResumeCategory   string                   `json:"resumeCategory,omitempty"`
	Evidence         []ResumeSkillEvidence    `json:"evidence"`
	Questions        []SkillInterviewQuestion `json:"questions"`
}

// SkillPrepPlan is the response payload for skill interview prep.
type SkillPrepPlan struct {
	TargetRole        string                `json:"targetRole,omitempty"`
	TargetCompany     string                `json:"targetCompany,omitempty"`
	TotalResumeSkills int                   `json:"totalResumeSkills"`
	MatchedCount      int                   `json:"matchedCount"`
	UnmatchedSkills   []string              `json:"unmatchedSkills"`
	MissingJobSkills  []string              `json:"missingJobSkills"`
	Items             []ResumeSkillPrepItem `json:"items"`
	Source            string                `json:"source"`
}

// SkillPrepProvider builds Tech Encyclopedia skill prep plans for Jobs/Resumes.
type SkillPrepProvider interface {
	BuildSkillPrep(ctx context.Context, req SkillPrepRequest) (*SkillPrepPlan, error)
}
