package internalapi

import (
	"context"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/admin/clienterror"
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/notifications"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/learncontract"
)

// BuildConfig wires concrete Core Platform stores into internalapi.Deps.
type BuildConfig struct {
	Core        config.Config
	Database    *database.DB
	Flags       *featureflags.Service
	ProfileRepo *profile.Repository
	ContentRepo *content.Repository
	BillingRepo *billing.Repository
	ERPPorts    erpbridge.OwnershipPorts
	AIProviders AIProvidersPort
	StoragePort ActiveStoragePort
	RefundFeed  erpbridge.RevenueRefundFeed
}

// BuildDeps constructs the Core federation port bundle from concrete repositories.
func BuildDeps(cfg BuildConfig) Deps {
	pool := cfg.Database.Pool()
	erpRepo := erpbridge.NewRepository(cfg.Database, erpbridge.WithRepoOwnershipPorts(cfg.ERPPorts))
	revCfg := erpbridge.RevenuePosterConfig{
		Enabled:     cfg.Core.ERPPlatformRevenueEnabled,
		TenantCode:  cfg.Core.ERPPlatformRevenueTenantCode,
		CompanyCode: cfg.Core.ERPPlatformRevenueCompanyCode,
		Since:       cfg.Core.ERPPlatformRevenueSince,
		RefundFeed:  cfg.RefundFeed,
	}
	return Deps{
		Flags:              flagsAdapter{flags: cfg.Flags},
		LearnAuth:          authAdapter{database: cfg.Database},
		LearnProfiles:      profileAdapter{repo: cfg.ProfileRepo, database: cfg.Database},
		BillingCore:        billingAdapter{database: cfg.Database},
		FeedbackMetrics:    feedback.NewRepository(cfg.Database),
		ClientErrorMetrics: clienterror.NewRepository(cfg.Database),
		InterviewEvidence:  interviewAdapter{repo: interview.NewRepository(cfg.Database)},
		RevenueLease:       revenueLeaseAdapter{repo: erpRepo, cfg: revCfg},
		CatalogCourses:     catalogAdapter{repo: cfg.ContentRepo},
		Notifications:      notifAdapter{repo: notifications.NewRepository(cfg.Database)},
		Audit:              auditAdapter{database: cfg.Database},
		AIProviders:        cfg.AIProviders,
		AISpend:            aispend.NewPostgresLedger(pool),
		ActiveStorage:      cfg.StoragePort,
	}
}

// RevenuePostingsList reads recent posted revenue ledger entries from Core billing.
func RevenuePostingsList(db *database.DB, erpPorts erpbridge.OwnershipPorts) func(ctx context.Context, limit int) ([]erpcontract.PlatformRevenuePosting, error) {
	repo := erpbridge.NewRepository(db, erpbridge.WithRepoOwnershipPorts(erpPorts))
	return repo.ListPlatformRevenuePostings
}

type flagsAdapter struct{ flags *featureflags.Service }

func (a flagsAdapter) AllFlags(ctx context.Context) map[string]bool {
	snap := a.flags.Snapshot(ctx)
	out := make(map[string]bool, len(snap.Flags)+len(snap.ExtensionFlags()))
	for _, st := range snap.Flags {
		out[string(st.Key)] = st.Effective
	}
	for _, st := range snap.ExtensionFlags() {
		out[string(st.Key)] = st.Effective
	}
	return out
}

type authAdapter struct{ database *database.DB }

func (a authAdapter) HasVerifiedEmailIdentity(ctx context.Context, profileID, email string) (bool, error) {
	return auth.HasVerifiedEmailIdentity(ctx, a.database.Pool(), profileID, email)
}
func (a authAdapter) VerifiedEmailIdentityProfileIDs(ctx context.Context, emailsByProfile map[string]string) (map[string]bool, error) {
	return auth.VerifiedEmailIdentityProfileIDs(ctx, a.database.Pool(), emailsByProfile)
}
func (a authAdapter) FreeAccessConfigMatches(ctx context.Context, guestTasteCount int) (bool, error) {
	return auth.FreeAccessConfigMatches(ctx, a.database.Pool(), guestTasteCount)
}

type billingAdapter struct{ database *database.DB }

func (a billingAdapter) PaywalledRefs(ctx context.Context, itemIDs, topicIDs, courseIDs, problemIDs []string) (map[string]bool, error) {
	return billing.PaywalledRefs(ctx, a.database.Pool(), itemIDs, topicIDs, courseIDs, problemIDs)
}
func (a billingAdapter) MLAccountBillingSignals(ctx context.Context, profileIDs []string, asOf time.Time) (map[string]learncontract.BillingMLSignal, error) {
	rows, err := billing.MLAccountBillingSignals(ctx, a.database.Pool(), profileIDs, asOf)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learncontract.BillingMLSignal, len(rows))
	for k, v := range rows {
		out[k] = learncontract.BillingMLSignal{
			IsYearly: v.IsYearly, CancelAtPeriodEnd: v.CancelAtPeriodEnd, SubscriptionState: v.SubscriptionState,
		}
	}
	return out, nil
}
func (a billingAdapter) ActiveProfilePaidStatus(ctx context.Context, ids []string, now time.Time) (map[string]bool, error) {
	return billing.ActiveAccountPaidStatus(ctx, a.database.Pool(), ids, now)
}
func (a billingAdapter) MLPayingCohortCandidateIDs(ctx context.Context, asOf time.Time, limit int) ([]string, error) {
	return billing.MLPayingCohortCandidateIDs(ctx, a.database.Pool(), asOf, limit)
}

type profileAdapter struct {
	repo     *profile.Repository
	database *database.DB
}

func (a profileAdapter) NonAnonymousProfileExists(ctx context.Context, id string) (bool, error) {
	return a.repo.NonAnonymousProfileExists(ctx, id)
}
func (a profileAdapter) EligibleEducator(ctx context.Context, educatorID string) (learncontract.CoachingProfile, bool, error) {
	p, ok, err := a.repo.EligibleEducatorProfile(ctx, educatorID)
	return learncontract.CoachingProfile{ID: p.ID, DisplayName: p.DisplayName, IsAnonymous: p.IsAnonymous}, ok, err
}
func (a profileAdapter) ListEligibleEducators(ctx context.Context, learnerID string, limit int) ([]learncontract.CoachingProfile, error) {
	rows, err := a.repo.ListEligibleEducatorProfiles(ctx, learnerID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]learncontract.CoachingProfile, len(rows))
	for i, r := range rows {
		out[i] = learncontract.CoachingProfile{ID: r.ID, DisplayName: r.DisplayName, IsAnonymous: r.IsAnonymous}
	}
	return out, nil
}
func (a profileAdapter) CoachingProfilesByIDs(ctx context.Context, ids []string) (map[string]learncontract.CoachingProfile, error) {
	rows, err := a.repo.CoachingProfilesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learncontract.CoachingProfile, len(rows))
	for k, r := range rows {
		out[k] = learncontract.CoachingProfile{ID: r.ID, DisplayName: r.DisplayName, IsAnonymous: r.IsAnonymous}
	}
	return out, nil
}
func (a profileAdapter) WalletProfileByID(ctx context.Context, id string) (*learncontract.WalletProfile, error) {
	p, err := a.repo.ProfileSummaryByID(ctx, id)
	if err != nil || p == nil {
		return nil, err
	}
	return &learncontract.WalletProfile{
		Email: p.Email, EmailVerifiedAt: p.EmailVerifiedAt, IsAnonymous: p.IsAnonymous, AccountStatus: p.AccountStatus,
	}, nil
}
func (a profileAdapter) OrbitProfilesByIDs(ctx context.Context, ids []string) (map[string]learncontract.OrbitProfile, error) {
	rows, err := a.repo.ProfileSummariesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learncontract.OrbitProfile, len(rows))
	for k, r := range rows {
		out[k] = learncontract.OrbitProfile{DisplayName: r.DisplayName, AvatarSeed: r.AvatarSeed}
	}
	return out, nil
}
func (a profileAdapter) PublicHolderByID(ctx context.Context, id string) (*learncontract.HolderProfile, error) {
	p, err := a.repo.ProfilePublicHolderByID(ctx, id)
	if err != nil || p == nil {
		return nil, err
	}
	return &learncontract.HolderProfile{ID: p.ID, DisplayName: p.DisplayName, Username: p.Username}, nil
}
func (a profileAdapter) HolderSummariesByIDs(ctx context.Context, ids []string) (map[string]learncontract.HolderProfile, error) {
	rows, err := a.repo.ProfileSummariesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learncontract.HolderProfile, len(rows))
	for k, r := range rows {
		out[k] = learncontract.HolderProfile{ID: r.ID, DisplayName: r.DisplayName, Email: r.Email}
	}
	return out, nil
}
func (a profileAdapter) DripProfilesByIDs(ctx context.Context, ids []string) (map[string]learncontract.DripProfile, error) {
	rows, err := a.repo.DripProfilesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learncontract.DripProfile, len(rows))
	for k, r := range rows {
		out[k] = learncontract.DripProfile{
			ID: r.ID, Email: r.Email, DisplayName: r.DisplayName, EmailVerifiedAt: r.EmailVerifiedAt,
			IsAnonymous: r.IsAnonymous, IsTest: r.IsTest, AccountStatus: r.AccountStatus, CreatedAt: r.CreatedAt,
		}
	}
	return out, nil
}
func (a profileAdapter) ActiveRecipientEmailsByIDs(ctx context.Context, ids []string) (map[string]string, error) {
	return a.repo.ActiveRecipientEmailsByIDs(ctx, ids)
}
func (a profileAdapter) ReviewDigestViewerByID(ctx context.Context, profileID string, now time.Time) (learncontract.DigestViewer, error) {
	idInfo, err := a.repo.DigestViewerIdentityByID(ctx, profileID)
	if err != nil || !idInfo.Found {
		return learncontract.DigestViewer{}, err
	}
	if idInfo.IsStaff {
		return learncontract.DigestViewer{FullLibrary: true, CreatedAt: idInfo.CreatedAt, Found: true}, nil
	}
	fullLibrary, err := billing.HasProDigestAccess(ctx, a.database.Pool(), profileID, now)
	if err != nil {
		return learncontract.DigestViewer{}, err
	}
	return learncontract.DigestViewer{FullLibrary: fullLibrary, CreatedAt: idInfo.CreatedAt, Found: true}, nil
}

type interviewAdapter struct{ repo *interview.Repository }

func (a interviewAdapter) GetSessionForAttest(ctx context.Context, id string) (*learncontract.InterviewEvidence, error) {
	sess, err := a.repo.GetInterviewSession(ctx, id)
	if err != nil || sess == nil {
		return nil, err
	}
	owner := ""
	if sess.OwnerProfileID != nil {
		owner = *sess.OwnerProfileID
	}
	return &learncontract.InterviewEvidence{
		OwnerProfileID: owner, Title: sess.Title, Status: sess.Status,
		CanvasLocked: sess.CanvasLocked, Recommendation: sess.Recommendation,
		Rubric: sess.Rubric, Timeline: sess.Timeline, CreatedAt: sess.CreatedAt, EndedAt: sess.EndedAt,
	}, nil
}

func (a interviewAdapter) ListApprovedParticipantIDs(ctx context.Context, sessionID string) ([]string, error) {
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

type revenueLeaseAdapter struct {
	repo *erpbridge.Repository
	cfg  erpbridge.RevenuePosterConfig
}

func (a revenueLeaseAdapter) Claim(ctx context.Context, limit int) (erpbridge.RevenuePostingClaimBatch, error) {
	return a.repo.ClaimPlatformRevenuePostings(ctx, a.cfg, limit)
}
func (a revenueLeaseAdapter) Ack(ctx context.Context, results []erpbridge.RevenuePostingAckResult) error {
	return a.repo.AckPlatformRevenuePostings(ctx, results)
}

type catalogAdapter struct{ repo *content.Repository }

func (a catalogAdapter) LearnCatalogCourses(ctx context.Context, courseIDs []string) ([]erpcontract.LearnCatalogCourse, error) {
	rows, err := a.repo.LearnCatalogCourses(ctx, courseIDs)
	if err != nil {
		return nil, err
	}
	out := make([]erpcontract.LearnCatalogCourse, len(rows))
	for i, r := range rows {
		out[i] = erpcontract.LearnCatalogCourse{
			ID: r.ID, Title: r.Title, Summary: r.Summary,
			TopicCount: r.TopicCount, ItemCount: r.ItemCount, EstimatedHours: r.EstimatedHours,
		}
	}
	return out, nil
}

type notifAdapter struct{ repo *notifications.Repository }

func (a notifAdapter) CreateInternal(ctx context.Context, sourceModule string, in learncontract.NotificationInput) error {
	_, _, err := a.repo.Create(ctx, notifications.CreateInput{
		ProfileID: in.RecipientProfileID, SourceModule: sourceModule, EventType: in.Kind,
		DedupeKey: in.DedupeKey, Title: in.Title, Message: in.Body, ActionURL: in.LinkURL, Metadata: in.Metadata,
	})
	return err
}

type auditAdapter struct{ database *database.DB }

func (a auditAdapter) RecordInternal(ctx context.Context, entry learncontract.AuditEntry) error {
	var actor *identitykit.Profile
	if id := strings.TrimSpace(entry.ActorProfileID); id != "" {
		actor = &identitykit.Profile{ID: id, AdminRole: strings.TrimSpace(entry.ActorRole)}
	}
	return audit.InsertEntryWithMeta(ctx, a.database.Pool(), actor, audit.RequestMeta{
		UserAgent: entry.UserAgent,
	}, audit.Entry{
		Action: strings.TrimSpace(entry.Action), Resource: strings.TrimSpace(entry.ResourceType),
		RecordID: strings.TrimSpace(entry.ResourceID), Summary: strings.TrimSpace(entry.Summary),
	})
}
