// Package learncontract defines the transport-agnostic interfaces and wire DTOs
// shared between Core Platform and an isolated Linear Learn backend/worker.
package learncontract

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/mcp"
)

// SessionIdentity describes the signed-in LinearBits member resolved from Core
// Platform `/api/internal/v1/auth/resolve-session`.
type SessionIdentity struct {
	ProfileID       string            `json:"profile_id"`
	Email           string            `json:"email"`
	DisplayName     string            `json:"display_name"`
	AdminRole       string            `json:"admin_role,omitempty"`
	AdminModules    map[string]string `json:"admin_modules,omitempty"`
	IsAdmin         bool              `json:"is_admin"`
	IsPlatformOwner bool              `json:"is_platform_owner"`
	IsTest          bool              `json:"is_test,omitempty"`
	EmailVerified   bool              `json:"email_verified"`
	IsAnonymous     bool              `json:"is_anonymous"`
	IsSuspended     bool              `json:"is_suspended"`
	IsImpersonating bool              `json:"is_impersonating"`
	PlanID          string            `json:"plan_id,omitempty"`
	SignedInAt      time.Time         `json:"signed_in_at"`
	SignInMethod    string            `json:"sign_in_method,omitempty"`
}

// CoachingProfile is a narrow profile projection used by Learn coaching flows.
type CoachingProfile struct {
	ID          string `json:"id"`
	DisplayName string `json:"display_name"`
	IsAnonymous bool   `json:"is_anonymous"`
}

// MLProfile is the profile snapshot consumed by Learn ML scoring pipelines.
type MLProfile struct {
	ID          string    `json:"id"`
	DisplayName string    `json:"display_name"`
	Email       string    `json:"email,omitempty"`
	CreatedAt   time.Time `json:"created_at"`
	IsAnonymous bool      `json:"is_anonymous"`
	IsTest      bool      `json:"is_test"`
	IsAdmin     bool      `json:"is_admin"`
	AdminRole   string    `json:"admin_role,omitempty"`
}

// WalletProfile holds profile email eligibility for wallet notifications.
type WalletProfile struct {
	Email           string     `json:"email,omitempty"`
	EmailVerifiedAt *time.Time `json:"email_verified_at,omitempty"`
	IsAnonymous     bool       `json:"is_anonymous"`
	AccountStatus   string     `json:"account_status"`
}

// DripProfile describes a learner eligible for lifecycle/digest notifications.
type DripProfile struct {
	ID              string     `json:"id"`
	Email           string     `json:"email,omitempty"`
	DisplayName     string     `json:"display_name,omitempty"`
	EmailVerifiedAt *time.Time `json:"email_verified_at,omitempty"`
	IsAnonymous     bool       `json:"is_anonymous"`
	IsTest          bool       `json:"is_test,omitempty"`
	AccountStatus   string     `json:"account_status"`
	CreatedAt       time.Time  `json:"created_at"`
}

// HolderProfile holds public credential holder identity fields.
type HolderProfile struct {
	ID          string `json:"id"`
	DisplayName string `json:"display_name"`
	Email       string `json:"email,omitempty"`
	Username    string `json:"username,omitempty"`
}

// OrbitProfile holds profile display fields hydrated on Orbit comments.
type OrbitProfile struct {
	DisplayName string `json:"display_name"`
	AvatarSeed  string `json:"avatar_seed"`
}

// DigestViewer describes full-library access and signup time for review digests.
type DigestViewer struct {
	FullLibrary bool      `json:"full_library"`
	CreatedAt   time.Time `json:"created_at"`
	Found       bool      `json:"found"`
}

// BillingMLSignal carries billing features consumed by Learn ML scoring.
type BillingMLSignal struct {
	IsYearly          int    `json:"is_yearly"`
	CancelAtPeriodEnd int    `json:"cancel_at_period_end"`
	SubscriptionState string `json:"subscription_state"`
}

// InterviewEvidence carries ended interview session evidence verified by Learn credentials.
type InterviewEvidence struct {
	OwnerProfileID string          `json:"owner_profile_id"`
	Title          string          `json:"title"`
	Status         string          `json:"status"`
	CanvasLocked   bool            `json:"canvas_locked"`
	Recommendation string          `json:"recommendation"`
	Rubric         json.RawMessage `json:"rubric"`
	Timeline       json.RawMessage `json:"timeline"`
	CreatedAt      time.Time       `json:"created_at"`
	EndedAt        *time.Time      `json:"ended_at,omitempty"`
}

// AIProviderCredential holds resolved BYOK AI provider credentials for Learn AI features.
type AIProviderCredential struct {
	Provider  string `json:"provider"`
	APIKey    string `json:"api_key,omitempty"`
	Model     string `json:"model,omitempty"`
	BaseURL   string `json:"base_url,omitempty"`
	Label     string `json:"label,omitempty"`
	HasAPIKey bool   `json:"has_api_key"`
}

// NotificationInput asks Core Platform to persist and fan out one user notification.
type NotificationInput struct {
	RecipientProfileID string         `json:"recipient_profile_id"`
	ActorProfileID     string         `json:"actor_profile_id,omitempty"`
	Kind               string         `json:"kind"`
	Title              string         `json:"title"`
	Body               string         `json:"body,omitempty"`
	LinkURL            string         `json:"link_url,omitempty"`
	DedupeKey          string         `json:"dedupe_key,omitempty"`
	Metadata           map[string]any `json:"metadata,omitempty"`
}

// AuditEntry records a privileged or notable Learn mutation in Core audit logs.
type AuditEntry struct {
	ActorProfileID string         `json:"actor_profile_id"`
	ActorRole      string         `json:"actor_role,omitempty"`
	Action         string         `json:"action"`
	ResourceType   string         `json:"resource_type,omitempty"`
	ResourceID     string         `json:"resource_id,omitempty"`
	Summary        string         `json:"summary,omitempty"`
	IPAddress      string         `json:"ip_address,omitempty"`
	UserAgent      string         `json:"user_agent,omitempty"`
	Metadata       map[string]any `json:"metadata,omitempty"`
}

// LearnPresence summarizes a member's Learn activity for People and dashboards.
type LearnPresence struct {
	ProfileID           string `json:"profile_id"`
	AttemptedProblems   int    `json:"attempted_problems"`
	SolvedProblems      int    `json:"solved_problems"`
	MasteredProblems    int    `json:"mastered_problems"`
	BestStreakDays      int    `json:"best_streak_days"`
	EnrolledCourses     int    `json:"enrolled_courses"`
	CompletedCourses    int    `json:"completed_courses"`
	IssuedCredentials   int    `json:"issued_credentials"`
	DueReviewCount      int    `json:"due_review_count"`
	ScheduledReviewCount int   `json:"scheduled_review_count"`
}

// LearnSearchHit represents a Learn entity returned to federated global search.
type LearnSearchHit struct {
	Kind     string  `json:"kind"`
	ID       string  `json:"id"`
	Title    string  `json:"title"`
	Subtitle string  `json:"subtitle,omitempty"`
	URL      string  `json:"url"`
	Score    float64 `json:"score"`
}

// LearnValueSummary summarizes learner progress for Core Billing value prompts.
type LearnValueSummary struct {
	SolvedCount   int `json:"solved_count"`
	ReviewCount   int `json:"review_count"`
	RoomsExplored int `json:"rooms_explored"`
	CoursesDone   int `json:"courses_done"`
}

// EnrollmentProgress mirrors learn.course_enrollments across service boundaries.
type EnrollmentProgress struct {
	ProfileID   string     `json:"profile_id"`
	CourseID    string     `json:"course_id"`
	EnrolledAt  time.Time  `json:"enrolled_at"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

// EnrollmentPair names one (profile, course) tuple for batch ERP/Learn progress sync.
type EnrollmentPair struct {
	ProfileID string `json:"profile_id"`
	CourseID  string `json:"course_id"`
}

// CatalogCourse describes a published Learn course imported by ERP training or search.
type CatalogCourse struct {
	ID             string  `json:"id"`
	Title          string  `json:"title"`
	Summary        string  `json:"summary"`
	TopicCount     int     `json:"topic_count"`
	ItemCount      int     `json:"item_count"`
	EstimatedHours float64 `json:"estimated_hours"`
}

// AdminSummary aggregates Learn metrics surfaced in Core Admin (H2Ports over HTTP).
type AdminSummary struct {
	Courses             int              `json:"courses"`
	Problems            int              `json:"problems"`
	Items               int              `json:"items"`
	Achievements        int              `json:"achievements"`
	ActiveLearners      int              `json:"active_learners"`
	Submissions         int              `json:"submissions"`
	VerifiedSubmissions int              `json:"verified_submissions"`
	LifecycleMail7d     map[string]int64 `json:"lifecycle_mail_7d,omitempty"`
	Metrics             map[string]any   `json:"metrics,omitempty"`
}

// MCPContribution carries Discover metadata returned by an isolated Learn MCP server.
type MCPContribution struct {
	Tools             []mcp.RemoteTool       `json:"tools"`
	Resources         []mcp.Resource         `json:"resources"`
	ResourceTemplates []mcp.ResourceTemplate `json:"resource_templates"`
	Prompts           []mcp.Prompt           `json:"prompts"`
}

// PrivacyExportBundle carries exported member records owned by Learn for GDPR Art. 20.
type PrivacyExportBundle struct {
	Product   string         `json:"product"`
	ProfileID string         `json:"profile_id"`
	Tables    map[string]any `json:"tables"`
	Exempt    map[string]string `json:"exempt,omitempty"`
}

// PrivacyEraseResult reports tables scrubbed or deleted for GDPR Art. 17.
type PrivacyEraseResult struct {
	Product       string           `json:"product"`
	ProfileID     string           `json:"profile_id"`
	DeletedTables map[string]int64 `json:"deleted_tables"`
}

// StatusError carries a non-transport HTTP status and message returned over HTTP.
type StatusError struct {
	Status  int
	Code    string
	Message string
}

func (e *StatusError) Error() string { return e.Message }

// AccessDenied reports why an identity cannot access Learn when suspended.
func (s *SessionIdentity) AccessDenied() (int, string) {
	if s == nil {
		return http.StatusUnauthorized, "authentication required"
	}
	if strings.TrimSpace(s.ProfileID) == "" {
		return http.StatusUnauthorized, "authentication required"
	}
	if s.IsSuspended {
		return http.StatusForbidden, "account suspended"
	}
	return 0, ""
}
