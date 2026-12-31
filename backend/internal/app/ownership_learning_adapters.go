//go:build !no_learn

package app

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/domains/admin/clienterror"
	"github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio"
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learndrip"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/orbit"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// --- learning/learning adapters ---

type learningCatalogAdapter struct{ repo *content.Repository }

func (a learningCatalogAdapter) ProblemAliasIDsByItems(ctx context.Context, itemIDs []string) (map[string][]string, error) {
	return a.repo.ProblemAliasIDsByItems(ctx, itemIDs)
}
func (a learningCatalogAdapter) ProblemActiveAliasIDs(ctx context.Context, ref string) ([]string, error) {
	return a.repo.ProblemActiveAliasIDs(ctx, ref)
}
func (a learningCatalogAdapter) ProblemItemIDsByRef(ctx context.Context, problemID, itemID string) ([]string, error) {
	return a.repo.ProblemItemIDsByRef(ctx, problemID, itemID)
}
func (a learningCatalogAdapter) ItemVersionsAndCourses(ctx context.Context, itemIDs []string) (map[string]learning.ItemVersionCourseInfo, error) {
	rows, err := a.repo.ItemVersionsAndCourses(ctx, itemIDs)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learning.ItemVersionCourseInfo, len(rows))
	for k, v := range rows {
		out[k] = learning.ItemVersionCourseInfo{ContentVersion: v.ContentVersion, CourseID: v.CourseID}
	}
	return out, nil
}
func (a learningCatalogAdapter) PublishedReadingIDs(ctx context.Context, itemIDs []string) (map[string]struct{}, error) {
	return a.repo.PublishedReadingIDs(ctx, itemIDs)
}
func (a learningCatalogAdapter) PublishedReadingIDsAll(ctx context.Context, q database.DBTX) ([]string, error) {
	return a.repo.PublishedReadingIDsAll(ctx, q)
}
func (a learningCatalogAdapter) PublishedCatalogItemIDs(ctx context.Context, itemIDs []string) (map[string]struct{}, error) {
	return a.repo.PublishedCatalogItemIDs(ctx, itemIDs)
}
func (a learningCatalogAdapter) ReviewGradeEligibleProblem(ctx context.Context, problemID string) (bool, error) {
	return a.repo.ReviewGradeEligibleProblem(ctx, problemID)
}
func (a learningCatalogAdapter) ProblemRevision(ctx context.Context, problemID string) (string, error) {
	return a.repo.ProblemRevision(ctx, problemID)
}
func (a learningCatalogAdapter) MemoryRoomSpecMetadata(ctx context.Context, itemID string) (*learning.MemoryRoomSpecInfo, error) {
	m, err := a.repo.MemoryRoomSpecMetadata(ctx, itemID)
	if err != nil || m == nil {
		return nil, err
	}
	return &learning.MemoryRoomSpecInfo{CreatedAt: m.CreatedAt, UpdatedAt: m.UpdatedAt, SourceDigest: m.SourceDigest}, nil
}
func (a learningCatalogAdapter) KnownProblemPlugins(ctx context.Context, ids []string) (map[string]bool, error) {
	return a.repo.KnownProblemPlugins(ctx, ids)
}
func (a learningCatalogAdapter) PrimaryTagsByProblemIDs(ctx context.Context, problemIDs []string) (map[string]string, error) {
	return a.repo.PrimaryTagsByProblemIDs(ctx, problemIDs)
}
func (a learningCatalogAdapter) PrereqEdges(ctx context.Context) ([]learning.PrereqEdge, error) {
	rows, err := a.repo.PrereqEdges(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]learning.PrereqEdge, len(rows))
	for i, e := range rows {
		out[i] = learning.PrereqEdge{ItemID: e.ItemID, PrereqID: e.PrereqID}
	}
	return out, nil
}
func (a learningCatalogAdapter) PublishedProblemItemMap(ctx context.Context) (map[string]string, error) {
	return a.repo.PublishedProblemItemMap(ctx)
}
func (a learningCatalogAdapter) TypeAlongItemRequirements(ctx context.Context, itemIDs []string) (map[string]bool, error) {
	return a.repo.TypeAlongItemRequirements(ctx, itemIDs)
}
func (a learningCatalogAdapter) CourseEvidenceCatalogItems(ctx context.Context, q database.DBTX, courseID string) ([]learning.CourseEvidenceItemMeta, error) {
	rows, err := a.repo.CourseEvidenceCatalogItems(ctx, q, courseID)
	if err != nil {
		return nil, err
	}
	out := make([]learning.CourseEvidenceItemMeta, len(rows))
	for i, r := range rows {
		out[i] = learning.CourseEvidenceItemMeta{
			CourseID: r.CourseID, ItemID: r.ItemID, Kind: r.Kind,
			ContentVersion: r.ContentVersion, PassPct: r.PassPct,
			ProblemKey: r.ProblemKey, PluginKey: r.PluginKey,
		}
	}
	return out, nil
}
func (a learningCatalogAdapter) ItemToProblemMap(ctx context.Context, q database.DBTX) (map[string]string, error) {
	return a.repo.ItemToProblemMap(ctx, q)
}
func (a learningCatalogAdapter) RewardTopicProblemsList(ctx context.Context, q database.DBTX) ([]learning.RewardTopicProblemsMeta, error) {
	rows, err := a.repo.RewardTopicProblemsList(ctx, q)
	if err != nil {
		return nil, err
	}
	out := make([]learning.RewardTopicProblemsMeta, len(rows))
	for i, t := range rows {
		items := make([]learning.RewardTopicProblemMeta, len(t.Items))
		for j, it := range t.Items {
			items[j] = learning.RewardTopicProblemMeta{
				ItemID: it.ItemID, ProblemKey: it.ProblemKey, ContentVersion: it.ContentVersion,
			}
		}
		out[i] = learning.RewardTopicProblemsMeta{TopicID: t.TopicID, Items: items}
	}
	return out, nil
}
func (a learningCatalogAdapter) DailyCandidatePool(ctx context.Context, useCurated bool, curated []string, perTopic int) ([]learning.DailyPoolCandidate, error) {
	rows, err := a.repo.DailyCandidatePool(ctx, useCurated, curated, perTopic)
	if err != nil {
		return nil, err
	}
	out := make([]learning.DailyPoolCandidate, len(rows))
	for i, r := range rows {
		out[i] = learning.DailyPoolCandidate{
			ItemID: r.ItemID, ProblemID: r.ProblemID, TopicID: r.TopicID, CourseID: r.CourseID,
		}
	}
	return out, nil
}
func (a learningCatalogAdapter) LiveProblemPlacements(ctx context.Context, problemIDs []string) (map[string][]string, error) {
	return a.repo.LiveProblemPlacements(ctx, problemIDs)
}
func (a learningCatalogAdapter) ListEmbeddingSourceRows(ctx context.Context, limit int, activeModel string) ([]learning.CatalogEmbeddingSource, error) {
	rows, err := a.repo.ListEmbeddingSourceRows(ctx, limit, activeModel)
	if err != nil {
		return nil, err
	}
	out := make([]learning.CatalogEmbeddingSource, len(rows))
	for i, r := range rows {
		out[i] = learning.CatalogEmbeddingSource{
			ID: r.ID, Title: r.Title, Summary: r.Summary,
			Objectives: r.Objectives, Skills: r.Skills, Version: r.Version,
		}
	}
	return out, nil
}
func (a learningCatalogAdapter) MarkEmbeddingSkipped(ctx context.Context, ids, versions []string) (int64, error) {
	return a.repo.MarkEmbeddingSkipped(ctx, ids, versions)
}
func (a learningCatalogAdapter) ListEmbeddedItemRows(ctx context.Context, limit int, retiredPattern string) ([]learning.ItemEmbedded, error) {
	rows, err := a.repo.ListEmbeddedItemRows(ctx, limit, retiredPattern)
	if err != nil {
		return nil, err
	}
	out := make([]learning.ItemEmbedded, len(rows))
	for i, r := range rows {
		out[i] = learning.ItemEmbedded{
			ID: r.ID, Title: r.Title, TopicID: r.TopicID,
			SkillIDs: r.SkillIDs, Embedding: r.Embedding, Model: r.Model,
		}
	}
	return out, nil
}
func (a learningCatalogAdapter) ListSimilarItemsByVector(
	ctx context.Context, queryVec []float64, excludeID string, limit int, retiredPattern string,
) ([]learning.VectorSimilarHit, error) {
	rows, err := a.repo.ListSimilarItemsByVector(ctx, queryVec, excludeID, limit, retiredPattern)
	if err != nil {
		return nil, err
	}
	out := make([]learning.VectorSimilarHit, len(rows))
	for i, r := range rows {
		out[i] = learning.VectorSimilarHit{
			ID: r.ID, Title: r.Title, TopicID: r.TopicID, Model: r.Model, Score: r.Score,
		}
	}
	return out, nil
}
func (a learningCatalogAdapter) PublishedEmbeddingItemIDs(ctx context.Context, itemIDs []string) (map[string]struct{}, error) {
	return a.repo.PublishedEmbeddingItemIDs(ctx, itemIDs)
}
func (a learningCatalogAdapter) SaveItemEmbedding(ctx context.Context, w learning.CatalogEmbeddingWrite, model string) (bool, error) {
	return a.repo.SaveItemEmbedding(ctx, content.EmbeddingWrite{ItemID: w.ItemID, Version: w.Version, Embedding: w.Embedding}, model)
}
func (a learningCatalogAdapter) SaveItemEmbeddingsBatch(ctx context.Context, ws []learning.CatalogEmbeddingWrite, model string) ([]bool, bool, error) {
	in := make([]content.EmbeddingWrite, len(ws))
	for i, w := range ws {
		in[i] = content.EmbeddingWrite{ItemID: w.ItemID, Version: w.Version, Embedding: w.Embedding}
	}
	return a.repo.SaveItemEmbeddingsBatch(ctx, in, model)
}

type learningProfileAdapter struct{ repo *profile.Repository }

func (a learningProfileAdapter) LockProfileIDTx(ctx context.Context, tx pgx.Tx, id string) (bool, error) {
	return profile.LockProfileIDTx(ctx, tx, id)
}
func (a learningProfileAdapter) RewardBalance(ctx context.Context, q database.DBTX, id string) (int, int, error) {
	return learning.LearnerRewardBalance(ctx, q, id)
}
func (a learningProfileAdapter) AddProfileXPTx(ctx context.Context, tx pgx.Tx, id string, delta int) error {
	return learning.AddLearnerXPTx(ctx, tx, id, delta)
}
func (a learningProfileAdapter) ListEligibleEducators(ctx context.Context, learnerID string, limit int) ([]learning.CoachingProfileInfo, error) {
	rows, err := a.repo.ListEligibleEducatorProfiles(ctx, learnerID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]learning.CoachingProfileInfo, len(rows))
	for i, r := range rows {
		out[i] = learning.CoachingProfileInfo{ID: r.ID, DisplayName: r.DisplayName, IsAnonymous: r.IsAnonymous}
	}
	return out, nil
}
func (a learningProfileAdapter) EligibleEducator(ctx context.Context, educatorID string) (learning.CoachingProfileInfo, bool, error) {
	p, ok, err := a.repo.EligibleEducatorProfile(ctx, educatorID)
	return learning.CoachingProfileInfo{ID: p.ID, DisplayName: p.DisplayName, IsAnonymous: p.IsAnonymous}, ok, err
}
func (a learningProfileAdapter) NonAnonymousProfileExists(ctx context.Context, id string) (bool, error) {
	return a.repo.NonAnonymousProfileExists(ctx, id)
}
func (a learningProfileAdapter) CoachingProfilesByIDs(ctx context.Context, ids []string) (map[string]learning.CoachingProfileInfo, error) {
	rows, err := a.repo.CoachingProfilesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learning.CoachingProfileInfo, len(rows))
	for k, r := range rows {
		out[k] = learning.CoachingProfileInfo{ID: r.ID, DisplayName: r.DisplayName, IsAnonymous: r.IsAnonymous}
	}
	return out, nil
}
func (a learningProfileAdapter) MLProfileRowsByIDs(ctx context.Context, ids []string) (map[string]learning.MLProfileInfo, error) {
	rows, err := a.repo.MLProfileRowsByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learning.MLProfileInfo, len(rows))
	for k, r := range rows {
		out[k] = learning.MLProfileInfo{
			ID: r.ID, DisplayName: r.DisplayName, Email: r.Email, CreatedAt: r.CreatedAt,
			IsAnonymous: r.IsAnonymous, IsTest: r.IsTest, IsAdmin: r.IsAdmin, AdminRole: r.AdminRole,
		}
	}
	return out, nil
}
func (a learningProfileAdapter) MLRecentCreatedProfiles(ctx context.Context, since, asOf time.Time) (map[string]time.Time, error) {
	return a.repo.MLRecentCreatedProfiles(ctx, since, asOf)
}
func (a learningProfileAdapter) MLDailySignupCounts(ctx context.Context, from, to time.Time) (map[string]float64, error) {
	return a.repo.MLDailySignupCounts(ctx, from, to)
}
func (a learningProfileAdapter) WalletProfileByID(ctx context.Context, id string) (*learning.WalletProfileInfo, error) {
	p, err := a.repo.ProfileSummaryByID(ctx, id)
	if err != nil || p == nil {
		return nil, err
	}
	return &learning.WalletProfileInfo{
		Email: p.Email, EmailVerifiedAt: p.EmailVerifiedAt,
		IsAnonymous: p.IsAnonymous, AccountStatus: p.AccountStatus,
	}, nil
}

type learningAuthIdentityAdapter struct{ db *database.DB }

func (a learningAuthIdentityAdapter) HasVerifiedEmailIdentity(ctx context.Context, profileID, email string) (bool, error) {
	return auth.HasVerifiedEmailIdentity(ctx, a.db.Pool(), profileID, email)
}

type learningDripPrefAdapter struct{ db *database.DB }

func (a learningDripPrefAdapter) EnsureUnsubscribeToken(ctx context.Context, profileID, proposedToken string) (string, bool, error) {
	return learndrip.EnsureUnsubscribeToken(ctx, a.db.Pool(), profileID, proposedToken)
}

// --- credential adapters ---

type credentialInterviewAdapter struct{ repo *interview.Repository }

func (a credentialInterviewAdapter) GetSessionForAttest(ctx context.Context, id string) (*credential.InterviewSessionEvidence, error) {
	sess, err := a.repo.GetInterviewSession(ctx, id)
	if err != nil || sess == nil {
		return nil, err
	}
	owner := ""
	if sess.OwnerProfileID != nil {
		owner = *sess.OwnerProfileID
	}
	return &credential.InterviewSessionEvidence{
		OwnerProfileID: owner, Title: sess.Title, Status: sess.Status,
		CanvasLocked: sess.CanvasLocked, Recommendation: sess.Recommendation,
		Rubric: sess.Rubric, Timeline: sess.Timeline,
		CreatedAt: sess.CreatedAt, EndedAt: sess.EndedAt,
	}, nil
}
func (a credentialInterviewAdapter) ListApprovedParticipantIDs(ctx context.Context, sessionID string) ([]string, error) {
	rows, err := a.repo.ListParticipants(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	out := make([]string, 0, len(rows))
	for _, r := range rows {
		if r.AdmissionStatus == interview.AdmissionApproved {
			out = append(out, r.ProfileID)
		}
	}
	return out, nil
}

type credentialProgressAdapter struct{ repo *learning.Repository }

func (a credentialProgressAdapter) ProblemEvidenceByIDs(ctx context.Context, profileID string, candidateIDs []string, preferredID string) (*credential.ProblemProgressEvidence, bool, error) {
	row, ok, err := a.repo.ProblemEvidenceByIDs(ctx, profileID, candidateIDs, preferredID)
	if err != nil || !ok || row == nil {
		return nil, ok, err
	}
	return &credential.ProblemProgressEvidence{
		RunPassed: row.RunPassed, RunPassedAssisted: row.RunPassedAssisted,
		RunPassedVersion: row.RunPassedVersion, RunPassedAt: row.RunPassedAt,
		SourceSHA256: row.SourceSHA256, JudgeBundleSHA256: row.JudgeBundleSHA256,
	}, true, nil
}

type credentialProfileAdapter struct{ repo *profile.Repository }

func (a credentialProfileAdapter) PublicHolderByID(ctx context.Context, id string) (*credential.HolderProfileSummary, error) {
	p, err := a.repo.ProfilePublicHolderByID(ctx, id)
	if err != nil || p == nil {
		return nil, err
	}
	return &credential.HolderProfileSummary{ID: p.ID, DisplayName: p.DisplayName, Username: p.Username}, nil
}
func (a credentialProfileAdapter) SummariesByIDs(ctx context.Context, ids []string) (map[string]credential.HolderProfileSummary, error) {
	rows, err := a.repo.ProfileSummariesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]credential.HolderProfileSummary, len(rows))
	for k, r := range rows {
		out[k] = credential.HolderProfileSummary{ID: r.ID, DisplayName: r.DisplayName, Email: r.Email}
	}
	return out, nil
}
func (a credentialProfileAdapter) MatchingNameOrEmailIDs(ctx context.Context, query string, limit int) ([]string, error) {
	return a.repo.ListProfileIDsMatchingNameOrEmail(ctx, query, limit)
}

// --- orbit adapters ---

type orbitProfileAdapter struct{ repo *profile.Repository }

func (a orbitProfileAdapter) SummariesByIDs(ctx context.Context, ids []string) (map[string]orbit.ProfileSummary, error) {
	rows, err := a.repo.ProfileSummariesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]orbit.ProfileSummary, len(rows))
	for k, r := range rows {
		out[k] = orbit.ProfileSummary{DisplayName: r.DisplayName, AvatarSeed: r.AvatarSeed}
	}
	return out, nil
}

// OrbitOwnership gives orbit its access to the tables other domains own.
func OrbitOwnership(db *database.DB, contentRepo *content.Repository, profileRepo *profile.Repository) []orbit.RepositoryOption {
	return []orbit.RepositoryOption{
		orbit.WithBundledArticleChecker(youtubestudio.IsStudioBundledArticle),
		orbit.WithCatalogVisibilityChecker(contentRepo.CatalogEntityVisible),
		orbit.WithArticleStatusChecker(func(ctx context.Context, slug string) (string, bool, error) {
			return youtubestudio.StudioArticleStatus(ctx, db.Pool(), slug)
		}),
		orbit.WithProfilePort(orbitProfileAdapter{repo: profileRepo}),
	}
}

// --- reminders & learndrip adapters ---

type remindersProfileAdapter struct {
	repo *profile.Repository
	db   *database.DB
}

func (a remindersProfileAdapter) LockProfileIDTx(ctx context.Context, tx pgx.Tx, id string) (bool, error) {
	return profile.LockProfileIDTx(ctx, tx, id)
}
func (a remindersProfileAdapter) DripProfilesByIDs(ctx context.Context, ids []string) (map[string]reminders.ProfileCandidate, error) {
	rows, err := a.repo.DripProfilesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]reminders.ProfileCandidate, len(rows))
	for k, r := range rows {
		out[k] = reminders.ProfileCandidate{
			ID: r.ID, Email: r.Email, EmailVerifiedAt: r.EmailVerifiedAt,
			IsAnonymous: r.IsAnonymous, IsTest: r.IsTest,
			AccountStatus: r.AccountStatus, CreatedAt: r.CreatedAt,
		}
	}
	return out, nil
}
func (a remindersProfileAdapter) ActiveRecipientEmailsByIDs(ctx context.Context, ids []string) (map[string]string, error) {
	return a.repo.ActiveRecipientEmailsByIDs(ctx, ids)
}
func (a remindersProfileAdapter) ReviewDigestViewerByID(ctx context.Context, profileID string, now time.Time) (reminders.DigestViewer, error) {
	idInfo, err := a.repo.DigestViewerIdentityByID(ctx, profileID)
	if err != nil || !idInfo.Found {
		return reminders.DigestViewer{}, err
	}
	if idInfo.IsStaff {
		return reminders.DigestViewer{FullLibrary: true, CreatedAt: idInfo.CreatedAt, Found: true}, nil
	}
	fullLibrary, err := billing.HasProDigestAccess(ctx, a.db.Pool(), profileID, now)
	if err != nil {
		return reminders.DigestViewer{}, err
	}
	return reminders.DigestViewer{FullLibrary: fullLibrary, CreatedAt: idInfo.CreatedAt, Found: true}, nil
}

type remindersAuthAdapter struct{ db *database.DB }

func (a remindersAuthAdapter) VerifiedEmailIdentityProfileIDs(ctx context.Context, emailsByProfile map[string]string) (map[string]bool, error) {
	return auth.VerifiedEmailIdentityProfileIDs(ctx, a.db.Pool(), emailsByProfile)
}
func (a remindersAuthAdapter) FreeAccessConfigMatches(ctx context.Context, guestTasteCount int) (bool, error) {
	return auth.FreeAccessConfigMatches(ctx, a.db.Pool(), guestTasteCount)
}

type remindersLearningAdapter struct{ db *database.DB }

func (a remindersLearningAdapter) LoadProgressActivityStats(ctx context.Context, profileIDs []string, weekStart, weekEnd time.Time) (map[string]reminders.ProgressActivityStat, error) {
	rows, err := learning.LoadProgressActivityStats(ctx, a.db.Pool(), profileIDs, weekStart, weekEnd)
	if err != nil {
		return nil, err
	}
	out := make(map[string]reminders.ProgressActivityStat, len(rows))
	for k, v := range rows {
		out[k] = reminders.ProgressActivityStat{Runs: v.Runs, Recalls: v.Recalls, Rooms: v.Rooms, ActiveDays: v.ActiveDays}
	}
	return out, nil
}
func (a remindersLearningAdapter) LoadProgressSolveCounts(ctx context.Context, profileIDs []string, weekStart, weekEnd time.Time) (map[string]int, error) {
	return learning.LoadProgressSolveCounts(ctx, a.db.Pool(), profileIDs, weekStart, weekEnd)
}
func (a remindersLearningAdapter) LoadDigestLearnerSignals(ctx context.Context, profileID string, now time.Time) (reminders.LearnerSignals, error) {
	s, err := learning.LoadDigestLearnerSignals(ctx, a.db.Pool(), profileID, now)
	if err != nil {
		return reminders.LearnerSignals{}, err
	}
	reviews := make([]reminders.ReviewScheduleItem, len(s.Reviews))
	for i, r := range s.Reviews {
		reviews[i] = reminders.ReviewScheduleItem{ProblemID: r.ProblemID, Due: r.Due}
	}
	return reminders.LearnerSignals{
		Reviews: reviews, LastAttemptAt: s.LastAttemptAt, LastProgressAt: s.LastProgressAt,
		HasJudgedSubmission: s.HasJudgedSubmission, ActivityStamps: s.ActivityStamps,
	}, nil
}

type learndripProfileAdapter struct {
	repo *profile.Repository
	db   *database.DB
}

func (a learndripProfileAdapter) DripProfilesByIDs(ctx context.Context, ids []string) (map[string]learndrip.ProfileCandidate, error) {
	rows, err := a.repo.DripProfilesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learndrip.ProfileCandidate, len(rows))
	for k, r := range rows {
		out[k] = learndrip.ProfileCandidate{
			ID: r.ID, Email: r.Email, DisplayName: r.DisplayName,
			EmailVerifiedAt: r.EmailVerifiedAt, IsAnonymous: r.IsAnonymous, AccountStatus: r.AccountStatus,
		}
	}
	return out, nil
}
func (a learndripProfileAdapter) ActiveProfilePaidStatus(ctx context.Context, ids []string, now time.Time) (map[string]bool, error) {
	return billing.ActiveAccountPaidStatus(ctx, a.db.Pool(), ids, now)
}
func (a learndripProfileAdapter) ListYearOfferProfileCandidates(ctx context.Context, now time.Time, held []string, limit int) ([]learndrip.ProfileCandidate, error) {
	ids, err := billing.ListWeeklyProRenewalUserIDs(ctx, a.db.Pool(), now, held, limit)
	if err != nil || len(ids) == 0 {
		return nil, err
	}
	rows, err := a.repo.FilterDripEligibleCandidatesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make([]learndrip.ProfileCandidate, len(rows))
	for i, r := range rows {
		out[i] = learndrip.ProfileCandidate{
			ID: r.ID, Email: r.Email, DisplayName: r.DisplayName,
			EmailVerifiedAt: r.EmailVerifiedAt, IsAnonymous: r.IsAnonymous, AccountStatus: r.AccountStatus,
		}
	}
	return out, nil
}

type learndripAuthAdapter struct{ db *database.DB }

func (a learndripAuthAdapter) VerifiedEmailIdentityProfileIDs(ctx context.Context, emailsByProfile map[string]string) (map[string]bool, error) {
	return auth.VerifiedEmailIdentityProfileIDs(ctx, a.db.Pool(), emailsByProfile)
}

type learndripLearningAdapter struct{ db *database.DB }

func (a learndripLearningAdapter) RanCodeProfileIDs(ctx context.Context, profileIDs []string) (map[string]bool, error) {
	return learning.RanCodeProfileIDs(ctx, a.db.Pool(), profileIDs)
}
func (a learndripLearningAdapter) ListQuietActivityProfiles(ctx context.Context, cutoff time.Time) ([]learndrip.QuietActivity, error) {
	rows, err := learning.ListQuietActivityProfiles(ctx, a.db.Pool(), cutoff)
	if err != nil {
		return nil, err
	}
	out := make([]learndrip.QuietActivity, len(rows))
	for i, r := range rows {
		out[i] = learndrip.QuietActivity{ProfileID: r.ProfileID, LastDay: r.LastDay, LastActiveAt: r.LastActiveAt}
	}
	return out, nil
}

func learningOwnershipOptions(db *database.DB, contentRepo *content.Repository, profileRepo *profile.Repository) []learning.RepositoryOption {
	return []learning.RepositoryOption{
		learning.WithCatalogPort(learningCatalogAdapter{repo: contentRepo}),
		learning.WithProfilePort(learningProfileAdapter{repo: profileRepo}),
		learning.WithAuthIdentityPort(learningAuthIdentityAdapter{db: db}),
		learning.WithDripPreferencePort(learningDripPrefAdapter{db: db}),
		learning.WithFeedbackMetricsPort(feedback.NewRepository(db)),
		learning.WithClientErrorMetricsPort(clienterror.NewRepository(db)),
		learning.WithBillingPort(learningBillingAdapter{db: db}),
	}
}

// NewLearningRepository opens a learning repository on the server's owner ports
// for callers that do not share openLearningAndContent's.
func NewLearningRepository(db *database.DB) *learning.Repository {
	return learning.NewRepository(db, learningOwnershipOptions(db, content.NewRepository(db), profile.NewRepository(db, nil))...)
}

// CredentialOwnership gives credential its access to the tables other domains own.
func CredentialOwnership(
	db *database.DB,
	contentRepo *content.Repository,
	learningRepo *learning.Repository,
	profileRepo *profile.Repository,
) []credential.RepositoryOption {
	return []credential.RepositoryOption{
		credential.WithInterviewEvidence(credentialInterviewAdapter{repo: interview.NewRepository(db)}),
		credential.WithCatalogAliasPort(contentRepo),
		credential.WithProgressEvidencePort(credentialProgressAdapter{repo: learningRepo}),
		credential.WithProfilePort(credentialProfileAdapter{repo: profileRepo}),
	}
}
