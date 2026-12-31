package learncontract

import (
	"context"
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/shared/mcp"
)

// CorePort declares the transport-agnostic operations an isolated Linear Learn
// service invokes on Core Platform over `shared/serviceauth`-signed HTTP.
type CorePort interface {
	ResolveSession(ctx context.Context, cookieHeader string) (*SessionIdentity, int, string, error)
	NonAnonymousProfileExists(ctx context.Context, id string) (bool, error)
	EligibleEducator(ctx context.Context, educatorID string) (CoachingProfile, bool, error)
	ListEligibleEducators(ctx context.Context, learnerID string, limit int) ([]CoachingProfile, error)
	CoachingProfilesByIDs(ctx context.Context, ids []string) (map[string]CoachingProfile, error)
	WalletProfileByID(ctx context.Context, id string) (*WalletProfile, error)
	OrbitProfilesByIDs(ctx context.Context, ids []string) (map[string]OrbitProfile, error)
	PublicHolderByID(ctx context.Context, id string) (*HolderProfile, error)
	HolderSummariesByIDs(ctx context.Context, ids []string) (map[string]HolderProfile, error)
	MatchingProfileIDs(ctx context.Context, query string, limit int) ([]string, error)
	DripProfilesByIDs(ctx context.Context, ids []string) (map[string]DripProfile, error)
	ActiveProfilePaidStatus(ctx context.Context, ids []string, now time.Time) (map[string]bool, error)
	ActiveRecipientEmailsByIDs(ctx context.Context, ids []string) (map[string]string, error)
	ReviewDigestViewerByID(ctx context.Context, profileID string, now time.Time) (DigestViewer, error)
	HasVerifiedEmailIdentity(ctx context.Context, profileID, email string) (bool, error)
	VerifiedEmailIdentityProfileIDs(ctx context.Context, emailsByProfile map[string]string) (map[string]bool, error)
	FreeAccessConfigMatches(ctx context.Context, guestTasteCount int) (bool, error)
	PaywalledRefs(ctx context.Context, itemIDs, topicIDs, courseIDs, problemIDs []string) (map[string]bool, error)
	MLAccountBillingSignals(ctx context.Context, profileIDs []string, asOf time.Time) (map[string]BillingMLSignal, error)
	MLPayingCohortCandidateIDs(ctx context.Context, asOf time.Time, limit int) ([]string, error)
	DailyProductFeedbackCounts(ctx context.Context, from, to time.Time) (map[string]float64, error)
	ProductFeedbackCountsByProfiles(ctx context.Context, profileIDs []string, since, asOf time.Time) (map[string]int, error)
	DailyClientErrorCounts(ctx context.Context, from, to time.Time) (map[string]float64, error)
	GetSessionForAttest(ctx context.Context, id string) (*InterviewEvidence, error)
	ListApprovedParticipantIDs(ctx context.Context, sessionID string) ([]string, error)
	ResolveBYOKProvider(ctx context.Context, profileID, feature, preferredProvider string) (AIProviderCredential, bool, error)
	SendNotification(ctx context.Context, in NotificationInput) error
	RecordAudit(ctx context.Context, entry AuditEntry) error
}

// BridgePort declares the transport-agnostic HTTP endpoints exposed by an
// isolated Linear Learn backend to Core Platform and Linear ERP.
type BridgePort interface {
	Presence(ctx context.Context, profileID string) (LearnPresence, error)
	Search(ctx context.Context, profileID, query string, limit int) ([]LearnSearchHit, error)
	ValueSummary(ctx context.Context, profileID string) (LearnValueSummary, error)
	ProgressOf(ctx context.Context, profileID, courseID string) (*EnrollmentProgress, error)
	ProgressChangedAfter(ctx context.Context, profileIDs []string, afterUpdatedAt time.Time, afterProfileID, afterCourseID string, limit int) ([]EnrollmentProgress, error)
	ProgressFor(ctx context.Context, pairs []EnrollmentPair) ([]EnrollmentProgress, error)
	CatalogCourses(ctx context.Context, courseIDs []string) ([]CatalogCourse, error)
	AdminSummary(ctx context.Context) (AdminSummary, error)
	MCPDiscover(ctx context.Context, profileID string, scopes []string) (MCPContribution, error)
	MCPCallTool(ctx context.Context, profileID string, scopes []string, name string, args map[string]any) (mcp.CallResult, error)
	MCPReadResource(ctx context.Context, profileID string, scopes []string, uri string) (*mcp.ResourceContents, error)
	MCPGetPrompt(ctx context.Context, profileID string, scopes []string, name string, args map[string]string) (string, error)
	PrivacyExport(ctx context.Context, profileID string) (PrivacyExportBundle, error)
	PrivacyErase(ctx context.Context, profileID string) (PrivacyEraseResult, error)
}

// CourseCompletedPayload mirrors the Learn completion domain event across HTTP outbox relays.
type CourseCompletedPayload struct {
	ProfileID  string    `json:"profile_id"`
	CourseID   string    `json:"course_id"`
	OccurredAt time.Time `json:"occurred_at"`
}

// CredentialIssuedPayload mirrors credential issuance events across HTTP outbox relays.
type CredentialIssuedPayload struct {
	ProfileID         string          `json:"profile_id"`
	CredentialID      string          `json:"credential_id"`
	CertificationSlug string          `json:"certification_slug"`
	Title             string          `json:"title"`
	Issuer            string          `json:"issuer"`
	VerificationCode  string          `json:"verification_code,omitempty"`
	IssuedAt          time.Time       `json:"issued_at"`
	ExpiresAt         *time.Time      `json:"expires_at,omitempty"`
	Status            string          `json:"status"`
	Metadata          json.RawMessage `json:"metadata,omitempty"`
}
