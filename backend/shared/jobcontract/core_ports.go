package jobcontract

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

// ErrUserFileKeyOwnedElsewhere is returned when upserting a user file whose
// storage_key already belongs to a different owner profile.
var ErrUserFileKeyOwnedElsewhere = errors.New("user file: storage key belongs to another owner")

// ProfileSummary is a narrow projection of public.profiles for cross-schema
// consumers in linear-job that must not query public.profiles directly.
type ProfileSummary struct {
	ID              string
	DisplayName     string
	AvatarSeed      string
	Email           string
	EmailVerifiedAt *time.Time
	IsAnonymous     bool
	AccountStatus   string
	CreatedAt       time.Time
}

// IsErased reports whether the profile has been scrubbed by account erasure.
func (p ProfileSummary) IsErased() bool {
	return p.IsAnonymous && p.Email == "" && p.DisplayName == "Deleted user"
}

// ProfileLookup exposes narrow read and lock operations over public.profiles.
type ProfileLookup interface {
	ProfileSummaryByID(ctx context.Context, id string) (*ProfileSummary, error)
	ProfileSummariesByIDs(ctx context.Context, ids []string) (map[string]ProfileSummary, error)
	ProfileSummaryByVerifiedEmail(ctx context.Context, email string) (*ProfileSummary, error)
	LockProfileSummaryTx(ctx context.Context, tx pgx.Tx, id string) (*ProfileSummary, error)
	ListProfileSummariesWithEmail(ctx context.Context, afterID string, limit int) ([]ProfileSummary, error)
	ListProfileIDsMatchingNameOrEmail(ctx context.Context, query string, limit int) ([]string, error)
	ListProfileIDsMatchingEmail(ctx context.Context, query string, limit int) ([]string, error)
}

// UserFile is a narrow projection of public.user_files.
type UserFile struct {
	ID             string
	OwnerProfileID string
	Purpose        string
	StorageKey     string
	FileName       string
	ContentType    string
	SizeBytes      int64
	SHA256         string
	CreatedAt      time.Time
}

// UserFileStore exposes owning-domain operations over public.user_files.
type UserFileStore interface {
	UpsertResumeOriginalFileTx(ctx context.Context, tx pgx.Tx, file UserFile) (string, error)
	GetUserFileByIDAndOwner(ctx context.Context, fileID, ownerID string) (*UserFile, error)
	GetUserFileByIDAndOwnerTx(ctx context.Context, tx pgx.Tx, fileID, ownerID string) (*UserFile, error)
	DeleteUserFile(ctx context.Context, fileID, ownerID string) error
	DeleteUserFileTx(ctx context.Context, tx pgx.Tx, fileID, ownerID string) (storageKey string, deleted bool, err error)
	ListUserFileKeysByOwner(ctx context.Context, ownerID string) ([]string, error)
	ListUserFilesByPurposeBefore(ctx context.Context, purpose string, before time.Time, afterID string, limit int) ([]UserFile, error)
	LockAndPurgeUserFile(ctx context.Context, fileID, purpose string, before time.Time, checkAndRemove func(ctx context.Context, tx pgx.Tx, file UserFile) (bool, error)) (bool, error)
}

// IssuedCredentialSummary is a narrow projection of an active issued credential
// joined with its evidence row.
type IssuedCredentialSummary struct {
	ID             string
	SubjectKind    string
	SubjectID      string
	ContentVersion string
	Evidence       []byte
	PublicSlug     string
	IssuedAt       time.Time
}

// ResumePortfolioProgress summarizes learner progress for public resume shares.
type ResumePortfolioProgress struct {
	SolvedCount    int
	MasteredCount  int
	BestStreakDays int
}

// WeeklyLearningProgress summarizes learner progress for the weekly career report.
type WeeklyLearningProgress struct {
	StudyEventsCount int
	ActiveUTCDays    int
	TotalSolved      int
	SolvedInWindow   int
	OpenMistakes     int
}

// LearningEvidenceReader exposes read-only learning and credential aggregates
// owned by Linear Learn.
type LearningEvidenceReader interface {
	ListIssuedPublicCredentials(ctx context.Context, profileID string, limit int) ([]IssuedCredentialSummary, error)
	ResumePortfolioProgress(ctx context.Context, profileID string) (ResumePortfolioProgress, error)
	WeeklyLearningProgress(ctx context.Context, profileID string, since, until time.Time) (WeeklyLearningProgress, error)
}
