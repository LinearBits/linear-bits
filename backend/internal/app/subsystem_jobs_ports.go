package app

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

type jobsProfileLookupAdapter struct {
	repo *profile.Repository
}

func newJobsProfileLookupAdapter(repo *profile.Repository) jobcontract.ProfileLookup {
	if repo == nil {
		return nil
	}
	return jobsProfileLookupAdapter{repo: repo}
}

// jobsProfileLookupPortAdapter wraps jobsProfileLookupAdapter without exposing
// LockProfileSummaryTx so separate-DB Jobs never receives a cross-pool tx port.
type jobsProfileLookupPortAdapter struct {
	inner jobsProfileLookupAdapter
}

func newJobsProfileLookupPortAdapter(repo *profile.Repository) jobcontract.ProfileLookupPort {
	if repo == nil {
		return nil
	}
	return jobsProfileLookupPortAdapter{inner: jobsProfileLookupAdapter{repo: repo}}
}

func (a jobsProfileLookupPortAdapter) ProfileSummaryByID(ctx context.Context, id string) (*jobcontract.ProfileSummary, error) {
	return a.inner.ProfileSummaryByID(ctx, id)
}

func (a jobsProfileLookupPortAdapter) ProfileSummariesByIDs(ctx context.Context, ids []string) (map[string]jobcontract.ProfileSummary, error) {
	return a.inner.ProfileSummariesByIDs(ctx, ids)
}

func (a jobsProfileLookupPortAdapter) ProfileSummaryByVerifiedEmail(ctx context.Context, email string) (*jobcontract.ProfileSummary, error) {
	return a.inner.ProfileSummaryByVerifiedEmail(ctx, email)
}

func (a jobsProfileLookupPortAdapter) ListProfileSummariesWithEmail(ctx context.Context, afterID string, limit int) ([]jobcontract.ProfileSummary, error) {
	return a.inner.ListProfileSummariesWithEmail(ctx, afterID, limit)
}

func (a jobsProfileLookupPortAdapter) ListProfileIDsMatchingNameOrEmail(ctx context.Context, query string, limit int) ([]string, error) {
	return a.inner.ListProfileIDsMatchingNameOrEmail(ctx, query, limit)
}

func (a jobsProfileLookupPortAdapter) ListProfileIDsMatchingEmail(ctx context.Context, query string, limit int) ([]string, error) {
	return a.inner.ListProfileIDsMatchingEmail(ctx, query, limit)
}

func profileSummaryToContract(p *profile.ProfileSummary) *jobcontract.ProfileSummary {
	if p == nil {
		return nil
	}
	out := profileSummaryValueToContract(*p)
	return &out
}

func profileSummaryValueToContract(p profile.ProfileSummary) jobcontract.ProfileSummary {
	return jobcontract.ProfileSummary{
		ID:              p.ID,
		DisplayName:     p.DisplayName,
		AvatarSeed:      p.AvatarSeed,
		Email:           p.Email,
		EmailVerifiedAt: p.EmailVerifiedAt,
		IsAnonymous:     p.IsAnonymous,
		AccountStatus:   p.AccountStatus,
		CreatedAt:       p.CreatedAt,
	}
}

func (a jobsProfileLookupAdapter) ProfileSummaryByID(ctx context.Context, id string) (*jobcontract.ProfileSummary, error) {
	p, err := a.repo.ProfileSummaryByID(ctx, id)
	return profileSummaryToContract(p), err
}

func (a jobsProfileLookupAdapter) ProfileSummariesByIDs(ctx context.Context, ids []string) (map[string]jobcontract.ProfileSummary, error) {
	rows, err := a.repo.ProfileSummariesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]jobcontract.ProfileSummary, len(rows))
	for k, v := range rows {
		out[k] = profileSummaryValueToContract(v)
	}
	return out, nil
}

func (a jobsProfileLookupAdapter) ProfileSummaryByVerifiedEmail(ctx context.Context, email string) (*jobcontract.ProfileSummary, error) {
	p, err := a.repo.ProfileSummaryByVerifiedEmail(ctx, email)
	return profileSummaryToContract(p), err
}

func (a jobsProfileLookupAdapter) LockProfileSummaryTx(ctx context.Context, tx pgx.Tx, id string) (*jobcontract.ProfileSummary, error) {
	p, err := a.repo.LockProfileSummaryTx(ctx, tx, id)
	return profileSummaryToContract(p), err
}

func (a jobsProfileLookupAdapter) ListProfileSummariesWithEmail(ctx context.Context, afterID string, limit int) ([]jobcontract.ProfileSummary, error) {
	rows, err := a.repo.ListProfileSummariesWithEmail(ctx, afterID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]jobcontract.ProfileSummary, len(rows))
	for i, v := range rows {
		out[i] = profileSummaryValueToContract(v)
	}
	return out, nil
}

func (a jobsProfileLookupAdapter) ListProfileIDsMatchingNameOrEmail(ctx context.Context, query string, limit int) ([]string, error) {
	return a.repo.ListProfileIDsMatchingNameOrEmail(ctx, query, limit)
}

func (a jobsProfileLookupAdapter) ListProfileIDsMatchingEmail(ctx context.Context, query string, limit int) ([]string, error) {
	return a.repo.ListProfileIDsMatchingEmail(ctx, query, limit)
}

type jobsUserFileStoreAdapter struct {
	repo *profile.Repository
}

func newJobsUserFileStoreAdapter(repo *profile.Repository) jobcontract.UserFileStore {
	if repo == nil {
		return nil
	}
	return jobsUserFileStoreAdapter{repo: repo}
}

// jobsUserFileStorePortAdapter exposes only the transport-agnostic
// UserFileStorePort methods (no *Tx methods) for separate-DB Jobs deployments.
type jobsUserFileStorePortAdapter struct {
	repo *profile.Repository
}

func newJobsUserFileStorePortAdapter(repo *profile.Repository) jobcontract.UserFileStorePort {
	if repo == nil {
		return nil
	}
	return jobsUserFileStorePortAdapter{repo: repo}
}

func (a jobsUserFileStorePortAdapter) UpsertResumeOriginalFile(ctx context.Context, file jobcontract.UserFile) (string, error) {
	id, err := a.repo.UpsertResumeOriginalFile(ctx, userFileFromContract(file))
	if errors.Is(err, profile.ErrUserFileKeyOwnedElsewhere) {
		return "", jobcontract.ErrUserFileKeyOwnedElsewhere
	}
	return id, err
}

func (a jobsUserFileStorePortAdapter) GetUserFileByIDAndOwner(ctx context.Context, fileID, ownerID string) (*jobcontract.UserFile, error) {
	f, err := a.repo.GetUserFileByIDAndOwner(ctx, fileID, ownerID)
	return userFileToContract(f), err
}

func (a jobsUserFileStorePortAdapter) DeleteUserFile(ctx context.Context, fileID, ownerID string) error {
	return a.repo.DeleteUserFile(ctx, fileID, ownerID)
}

func (a jobsUserFileStorePortAdapter) DeleteUserFileReturningKey(ctx context.Context, fileID, ownerID string) (string, bool, error) {
	return a.repo.DeleteUserFileReturningKey(ctx, fileID, ownerID)
}

func (a jobsUserFileStorePortAdapter) ListUserFileKeysByOwner(ctx context.Context, ownerID string) ([]string, error) {
	return a.repo.ListUserFileKeysByOwner(ctx, ownerID)
}

func (a jobsUserFileStorePortAdapter) ListUserFilesByPurposeBefore(ctx context.Context, purpose string, before time.Time, afterID string, limit int) ([]jobcontract.UserFile, error) {
	rows, err := a.repo.ListUserFilesByPurposeBefore(ctx, purpose, before, afterID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]jobcontract.UserFile, len(rows))
	for i, v := range rows {
		out[i] = userFileValueToContract(v)
	}
	return out, nil
}

func (a jobsUserFileStorePortAdapter) PurgeExpiredUserFile(ctx context.Context, fileID, purpose string, before time.Time) (bool, error) {
	return a.repo.PurgeExpiredUserFile(ctx, fileID, purpose, before)
}

func userFileToContract(f *profile.UserFile) *jobcontract.UserFile {
	if f == nil {
		return nil
	}
	out := userFileValueToContract(*f)
	return &out
}

func userFileValueToContract(f profile.UserFile) jobcontract.UserFile {
	return jobcontract.UserFile{
		ID:             f.ID,
		OwnerProfileID: f.OwnerProfileID,
		Purpose:        f.Purpose,
		StorageKey:     f.StorageKey,
		FileName:       f.FileName,
		ContentType:    f.ContentType,
		SizeBytes:      f.SizeBytes,
		SHA256:         f.SHA256,
		CreatedAt:      f.CreatedAt,
	}
}

func userFileFromContract(f jobcontract.UserFile) profile.UserFile {
	return profile.UserFile{
		ID:             f.ID,
		OwnerProfileID: f.OwnerProfileID,
		Purpose:        f.Purpose,
		StorageKey:     f.StorageKey,
		FileName:       f.FileName,
		ContentType:    f.ContentType,
		SizeBytes:      f.SizeBytes,
		SHA256:         f.SHA256,
		CreatedAt:      f.CreatedAt,
	}
}

func (a jobsUserFileStoreAdapter) UpsertResumeOriginalFileTx(ctx context.Context, tx pgx.Tx, file jobcontract.UserFile) (string, error) {
	id, err := a.repo.UpsertResumeOriginalFileTx(ctx, tx, userFileFromContract(file))
	if errors.Is(err, profile.ErrUserFileKeyOwnedElsewhere) {
		return "", jobcontract.ErrUserFileKeyOwnedElsewhere
	}
	return id, err
}

func (a jobsUserFileStoreAdapter) GetUserFileByIDAndOwner(ctx context.Context, fileID, ownerID string) (*jobcontract.UserFile, error) {
	f, err := a.repo.GetUserFileByIDAndOwner(ctx, fileID, ownerID)
	return userFileToContract(f), err
}

func (a jobsUserFileStoreAdapter) GetUserFileByIDAndOwnerTx(ctx context.Context, tx pgx.Tx, fileID, ownerID string) (*jobcontract.UserFile, error) {
	f, err := a.repo.GetUserFileByIDAndOwnerTx(ctx, tx, fileID, ownerID)
	return userFileToContract(f), err
}

func (a jobsUserFileStoreAdapter) DeleteUserFile(ctx context.Context, fileID, ownerID string) error {
	return a.repo.DeleteUserFile(ctx, fileID, ownerID)
}

func (a jobsUserFileStoreAdapter) DeleteUserFileTx(ctx context.Context, tx pgx.Tx, fileID, ownerID string) (string, bool, error) {
	return a.repo.DeleteUserFileTx(ctx, tx, fileID, ownerID)
}

func (a jobsUserFileStoreAdapter) ListUserFileKeysByOwner(ctx context.Context, ownerID string) ([]string, error) {
	return a.repo.ListUserFileKeysByOwner(ctx, ownerID)
}

func (a jobsUserFileStoreAdapter) ListUserFilesByPurposeBefore(ctx context.Context, purpose string, before time.Time, afterID string, limit int) ([]jobcontract.UserFile, error) {
	rows, err := a.repo.ListUserFilesByPurposeBefore(ctx, purpose, before, afterID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]jobcontract.UserFile, len(rows))
	for i, v := range rows {
		out[i] = userFileValueToContract(v)
	}
	return out, nil
}

func (a jobsUserFileStoreAdapter) LockAndPurgeUserFile(
	ctx context.Context,
	fileID, purpose string,
	before time.Time,
	checkAndRemove func(ctx context.Context, tx pgx.Tx, file jobcontract.UserFile) (bool, error),
) (bool, error) {
	return a.repo.LockAndPurgeUserFile(ctx, fileID, purpose, before, func(ctx context.Context, tx pgx.Tx, file profile.UserFile) (bool, error) {
		return checkAndRemove(ctx, tx, userFileValueToContract(file))
	})
}

type studyEventCounter interface {
	CountStudyEventsInWindow(ctx context.Context, profileID string, since, until time.Time) (eventsCount, activeUTCDays int, err error)
}

type jobsLearningEvidenceAdapter struct {
	studyEvents studyEventCounter
	learning    *learning.Repository
	credentials *credential.Repository
}

func newJobsLearningEvidenceAdapter(studyEvents studyEventCounter, learningRepo *learning.Repository, credentialRepo *credential.Repository) jobcontract.LearningEvidenceReader {
	if studyEvents == nil && learningRepo == nil && credentialRepo == nil {
		return nil
	}
	return jobsLearningEvidenceAdapter{
		studyEvents: studyEvents,
		learning:    learningRepo,
		credentials: credentialRepo,
	}
}

func (a jobsLearningEvidenceAdapter) ListIssuedPublicCredentials(ctx context.Context, profileID string, limit int) ([]jobcontract.IssuedCredentialSummary, error) {
	if a.credentials == nil {
		return nil, nil
	}
	rows, err := a.credentials.ListIssuedPublicSummaries(ctx, profileID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]jobcontract.IssuedCredentialSummary, len(rows))
	for i, v := range rows {
		out[i] = jobcontract.IssuedCredentialSummary{
			ID:             v.ID,
			SubjectKind:    v.SubjectKind,
			SubjectID:      v.SubjectID,
			ContentVersion: v.ContentVersion,
			Evidence:       v.Evidence,
			PublicSlug:     v.PublicSlug,
			IssuedAt:       v.IssuedAt,
		}
	}
	return out, nil
}

func (a jobsLearningEvidenceAdapter) ResumePortfolioProgress(ctx context.Context, profileID string) (jobcontract.ResumePortfolioProgress, error) {
	if a.learning == nil {
		return jobcontract.ResumePortfolioProgress{}, nil
	}
	solved, mastered, streak, err := a.learning.ResumePortfolioProgress(ctx, profileID)
	if err != nil {
		return jobcontract.ResumePortfolioProgress{}, err
	}
	return jobcontract.ResumePortfolioProgress{
		SolvedCount:    solved,
		MasteredCount:  mastered,
		BestStreakDays: streak,
	}, nil
}

func (a jobsLearningEvidenceAdapter) WeeklyLearningProgress(ctx context.Context, profileID string, since, until time.Time) (jobcontract.WeeklyLearningProgress, error) {
	var out jobcontract.WeeklyLearningProgress
	if a.studyEvents != nil {
		events, activeDays, err := a.studyEvents.CountStudyEventsInWindow(ctx, profileID, since, until)
		if err != nil {
			return out, err
		}
		out.StudyEventsCount = events
		out.ActiveUTCDays = activeDays
	}
	if a.learning != nil {
		totalSolved, solvedInWindow, openMistakes, err := a.learning.WeeklyLearningProgress(ctx, profileID, since, until)
		if err != nil {
			return out, err
		}
		out.TotalSolved = totalSolved
		out.SolvedInWindow = solvedInWindow
		out.OpenMistakes = openMistakes
	}
	return out, nil
}
