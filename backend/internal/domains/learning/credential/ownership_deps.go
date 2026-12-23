package credential

import (
	"context"
	"encoding/json"
	"time"
)

// InterviewSessionEvidence holds ended-session fields loaded from domains/career/interview.
type InterviewSessionEvidence struct {
	OwnerProfileID string
	Title          string
	Status         string
	CanvasLocked   bool
	Recommendation string
	Rubric         json.RawMessage
	Timeline       json.RawMessage
	CreatedAt      time.Time
	EndedAt        *time.Time
}

// InterviewEvidencePort reads session and participant evidence from domains/career/interview.
type InterviewEvidencePort interface {
	GetSessionForAttest(ctx context.Context, id string) (*InterviewSessionEvidence, error)
	ListApprovedParticipantIDs(ctx context.Context, sessionID string) ([]string, error)
}

// CatalogAliasPort resolves dual-id problem/item aliases from domains/learning/content.
type CatalogAliasPort interface {
	ProblemAliasIDs(ctx context.Context, ref string) ([]string, error)
}

// ProblemProgressEvidence holds issuance-gate evidence loaded from domains/learning/learning.
type ProblemProgressEvidence struct {
	RunPassed         bool
	RunPassedAssisted bool
	RunPassedVersion  string
	RunPassedAt       *time.Time
	SourceSHA256      string
	JudgeBundleSHA256 string
}

// ProgressEvidencePort reads problem progress evidence from domains/learning/learning.
type ProgressEvidencePort interface {
	ProblemEvidenceByIDs(ctx context.Context, profileID string, candidateIDs []string, preferredID string) (*ProblemProgressEvidence, bool, error)
}

// HolderProfileSummary holds holder identity fields from domains/identity/profile.
type HolderProfileSummary struct {
	ID          string
	DisplayName string
	Email       string
	Username    string
}

// ProfilePort reads holder identity projections from domains/identity/profile.
type ProfilePort interface {
	PublicHolderByID(ctx context.Context, id string) (*HolderProfileSummary, error)
	SummariesByIDs(ctx context.Context, ids []string) (map[string]HolderProfileSummary, error)
	MatchingNameOrEmailIDs(ctx context.Context, query string, limit int) ([]string, error)
}

// RepositoryOption configures cross-domain ownership ports on Repository.
type RepositoryOption func(*Repository)

// WithInterviewEvidence wires interview evidence lookups from domains/career/interview.
func WithInterviewEvidence(port InterviewEvidencePort) RepositoryOption {
	return func(r *Repository) { r.interviews = port }
}

// WithCatalogAliasPort wires problem alias lookups from domains/learning/content.
func WithCatalogAliasPort(port CatalogAliasPort) RepositoryOption {
	return func(r *Repository) { r.catalog = port }
}

// WithProgressEvidencePort wires problem progress reads from domains/learning/learning.
func WithProgressEvidencePort(port ProgressEvidencePort) RepositoryOption {
	return func(r *Repository) { r.progress = port }
}

// WithProfilePort wires profile projections from domains/identity/profile.
func WithProfilePort(port ProfilePort) RepositoryOption {
	return func(r *Repository) { r.profiles = port }
}
