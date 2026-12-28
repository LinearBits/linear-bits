package jobcontract

import (
	"context"
	"time"
)

// ProfileLookupPort is the transport-agnostic Identity read contract (no pgx.Tx).
// It works identically over in-process adapters (embedded mode) and HTTP
// service-to-service adapters (standalone Jobs server).
type ProfileLookupPort interface {
	ProfileSummaryByID(ctx context.Context, id string) (*ProfileSummary, error)
	ProfileSummariesByIDs(ctx context.Context, ids []string) (map[string]ProfileSummary, error)
	ProfileSummaryByVerifiedEmail(ctx context.Context, email string) (*ProfileSummary, error)
	ListProfileSummariesWithEmail(ctx context.Context, afterID string, limit int) ([]ProfileSummary, error)
	ListProfileIDsMatchingNameOrEmail(ctx context.Context, query string, limit int) ([]string, error)
	ListProfileIDsMatchingEmail(ctx context.Context, query string, limit int) ([]string, error)
}

// UserFileStorePort is the transport-agnostic file metadata contract (no pgx.Tx).
// Embedded adapters and HTTP clients implement the same idempotent operations.
type UserFileStorePort interface {
	UpsertResumeOriginalFile(ctx context.Context, file UserFile) (string, error)
	GetUserFileByIDAndOwner(ctx context.Context, fileID, ownerID string) (*UserFile, error)
	DeleteUserFile(ctx context.Context, fileID, ownerID string) error
	DeleteUserFileReturningKey(ctx context.Context, fileID, ownerID string) (storageKey string, deleted bool, err error)
	ListUserFileKeysByOwner(ctx context.Context, ownerID string) ([]string, error)
	ListUserFilesByPurposeBefore(ctx context.Context, purpose string, before time.Time, afterID string, limit int) ([]UserFile, error)
	PurgeExpiredUserFile(ctx context.Context, fileID, purpose string, before time.Time) (bool, error)
}

// CreditAdjustmentRequest describes an audited credit ledger mutation without
// passing a live database transaction across service boundaries.
type CreditAdjustmentRequest struct {
	ProfileID    string `json:"profile_id"`
	Delta        int    `json:"delta"`
	Reason       string `json:"reason"`
	RefID        string `json:"ref_id"`
	InitialGrant int    `json:"initial_grant"`
	ActorID      string `json:"actor_id,omitempty"`
	AuditAction  string `json:"audit_action,omitempty"`
	AuditSummary string `json:"audit_summary,omitempty"`
}

// CreditAdjustmentResult reports the outcome of an audited credit mutation.
type CreditAdjustmentResult struct {
	Balance  int  `json:"balance"`
	Adjusted bool `json:"adjusted"`
}

// LearningEvidencePort is the transport-agnostic read-only Learn evidence port.
type LearningEvidencePort = LearningEvidenceReader

// CreditsLedgerPort is the transport-agnostic apply-credit ledger interface.
type CreditsLedgerPort interface {
	GetCreditBalance(ctx context.Context, profileID string, initialGrant int) (int, error)
	AdjustCredits(ctx context.Context, profileID string, delta int, reason, refID string, initialGrant int) (balance int, ok bool, err error)
	GrantMonthlyCredits(ctx context.Context, profileID string, allotment int, periodRef string) (bool, error)
	AdjustCreditsAudited(ctx context.Context, req CreditAdjustmentRequest) (CreditAdjustmentResult, error)
}
