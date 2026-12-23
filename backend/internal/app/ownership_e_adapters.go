package app

import (
	"context"
	"database/sql"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/admin/clienterror"
	"github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio"
	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/people"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// --- notificationemail RecipientPort ---

type notificationRecipientAdapter struct{}

func (notificationRecipientAdapter) ResolveEmail(ctx context.Context, db notificationemail.DBTX, profileID string) (string, bool, error) {
	return profile.ResolveNotificationRecipientEmail(ctx, db, profileID)
}

func (notificationRecipientAdapter) FilterEligibleIDs(ctx context.Context, db notificationemail.DBTX, profileIDs []string) (map[string]bool, error) {
	return profile.FilterEligibleNotificationRecipients(ctx, db, profileIDs)
}

func (notificationRecipientAdapter) CheckEligibility(ctx context.Context, db notificationemail.DBTX, profileID, expectedEmail string) (notificationemail.RecipientStatus, error) {
	st, err := profile.CheckNotificationRecipientEligibility(ctx, db, profileID, expectedEmail)
	return notificationemail.RecipientStatus{
		Email:         st.Email,
		EmailVerified: st.EmailVerified,
		Eligible:      st.Eligible,
	}, err
}

func (notificationRecipientAdapter) HasVerifiedEmailIdentity(ctx context.Context, db notificationemail.DBTX, profileID, email string) (bool, error) {
	return auth.HasVerifiedEmailIdentity(ctx, db, profileID, email)
}

// --- opsalert ports ---

type opsAlertWebhookBacklogAdapter struct{ db *database.DB }

func (a opsAlertWebhookBacklogAdapter) StuckWebhooks(ctx context.Context, olderThan time.Duration, limit int) (int, []opsalert.StuckWebhook, error) {
	total, rows, err := billing.ListStuckWebhooks(ctx, a.db.Pool(), olderThan, limit)
	if err != nil {
		return 0, nil, err
	}
	out := make([]opsalert.StuckWebhook, len(rows))
	for i, r := range rows {
		out[i] = opsalert.StuckWebhook{ID: r.ID, Type: r.Type, Status: r.Status}
	}
	return total, out, nil
}

func opsAlertErrorReportSource(db *database.DB) opsalert.ErrorReportSource {
	repo := clienterror.NewRepository(db)
	return func(ctx context.Context, since time.Time) ([]opsalert.ErrorReportSample, error) {
		rows, err := repo.RecentErrorReportSamples(ctx, since)
		if err != nil {
			return nil, err
		}
		out := make([]opsalert.ErrorReportSample, len(rows))
		for i, r := range rows {
			out[i] = opsalert.ErrorReportSample{Fingerprint: r.Fingerprint, App: r.App}
		}
		return out, nil
	}
}

// --- content ProblemPaywallWriter ---

type contentPaywallWriterAdapter struct{}

func (contentPaywallWriterAdapter) DeleteProblemPlanPaywallTx(ctx context.Context, tx pgx.Tx, problemID string) error {
	return billing.DeleteProblemPlanPaywallTx(ctx, tx, problemID)
}

func (contentPaywallWriterAdapter) EnsureProblemPlanPaywallTx(ctx context.Context, tx pgx.Tx, problemID string) error {
	return billing.EnsureProblemPlanPaywallTx(ctx, tx, problemID)
}

// --- learning BillingPort ---

type learningBillingAdapter struct{ db *database.DB }

func (a learningBillingAdapter) PaywalledRefs(ctx context.Context, itemIDs, topicIDs, courseIDs, problemIDs []string) (map[string]bool, error) {
	return billing.PaywalledRefs(ctx, a.db.Pool(), itemIDs, topicIDs, courseIDs, problemIDs)
}

func (a learningBillingAdapter) MLAccountBillingSignals(ctx context.Context, profileIDs []string, asOf time.Time) (map[string]learning.BillingMLSignal, error) {
	rows, err := billing.MLAccountBillingSignals(ctx, a.db.Pool(), profileIDs, asOf)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learning.BillingMLSignal, len(rows))
	for id, r := range rows {
		out[id] = learning.BillingMLSignal{
			IsYearly:          r.IsYearly,
			CancelAtPeriodEnd: r.CancelAtPeriodEnd,
			SubscriptionState: r.SubscriptionState,
		}
	}
	return out, nil
}

func (a learningBillingAdapter) MLPayingCohortCandidateIDs(ctx context.Context, asOf time.Time, limit int) ([]string, error) {
	return billing.MLPayingCohortCandidateIDs(ctx, a.db.Pool(), asOf, limit)
}

// --- learndrip BillingPort & EntitlementPort ---

type learndripBillingAdapter struct{ db *database.DB }

func (a learndripBillingAdapter) ListCanceledProProfiles(ctx context.Context, before time.Time, heldIDs []string, limit int) ([]string, error) {
	return billing.ListCanceledProProfiles(ctx, a.db.Pool(), before, heldIDs, limit)
}

type learndripEntitlementAdapter struct{ db *database.DB }

func (a learndripEntitlementAdapter) ListQuotaExhaustedProfiles(ctx context.Context, now time.Time, heldIDs []string, limit int) ([]string, error) {
	return entitlement.ListQuotaExhaustedProfiles(ctx, a.db.Pool(), now, heldIDs, limit)
}

// --- identity/auth ProfileAuthPort ---

type profileAuthAdapter struct{}

func (profileAuthAdapter) MarkEmailVerifiedSQLTx(ctx context.Context, tx *sql.Tx, profileID, email string) (int64, error) {
	return profile.MarkProfileEmailVerifiedSQLTx(ctx, tx, profileID, email)
}

func (profileAuthAdapter) AccountFlagsByIDSQL(ctx context.Context, db *sql.DB, profileID string) ([]byte, sql.NullTime, sql.NullString, bool, error) {
	return profile.AccountFlagsByIDSQL(ctx, db, profileID)
}

func (profileAuthAdapter) EpochAndAccountFlagsByIDSQL(ctx context.Context, db *sql.DB, profileID string) (int, []byte, sql.NullTime, sql.NullString, bool, error) {
	return profile.EpochAndAccountFlagsByIDSQL(ctx, db, profileID)
}

func (profileAuthAdapter) CreateExternalProfileTx(ctx context.Context, tx pgx.Tx, email, displayName string, emailVerified bool) (string, bool, error) {
	return profile.CreateExternalProfileTx(ctx, tx, email, displayName, emailVerified)
}

func (profileAuthAdapter) ProfileAuthStatusTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (bool, string, bool, error) {
	return profile.ProfileAuthStatusTx(ctx, tx, uid)
}

func (profileAuthAdapter) ProfileIDByEmailTx(ctx context.Context, tx pgx.Tx, email string) (string, bool, error) {
	return profile.ProfileIDByEmailTx(ctx, tx, email)
}

func (profileAuthAdapter) MarkEmailVerifiedByIDTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) error {
	return profile.MarkEmailVerifiedByIDTx(ctx, tx, uid)
}

func (profileAuthAdapter) ProfileEmailUnconfirmedTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (bool, error) {
	return profile.ProfileEmailUnconfirmedTx(ctx, tx, uid)
}

func (profileAuthAdapter) PromoteOrFillProfileEmailTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, email string, emailVerified bool) error {
	return profile.PromoteOrFillProfileEmailTx(ctx, tx, uid, email, emailVerified)
}

func (profileAuthAdapter) LockProfileForResetTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (auth.ResetProfileState, bool, error) {
	st, found, err := profile.LockProfileForResetTx(ctx, tx, uid)
	return auth.ResetProfileState{
		AccountStatus: st.AccountStatus,
		IsAnonymous:   st.IsAnonymous,
		Email:         st.Email,
		EmailVerified: st.EmailVerified,
	}, found, err
}

func (profileAuthAdapter) UpdateResetPasswordTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, passwordHash string) (int64, error) {
	return profile.UpdateResetPasswordTx(ctx, tx, uid, passwordHash)
}

// --- identity/people ProfileDirectoryPort ---

type peopleProfileDirectoryAdapter struct{ repo *profile.Repository }

func (a peopleProfileDirectoryAdapter) ListProfiles(ctx context.Context, q string, afterAt *time.Time, afterID *string, limit int) ([]people.ProfileDirectoryRow, bool, error) {
	rows, more, err := a.repo.ListDirectoryProfiles(ctx, q, afterAt, afterID, limit)
	if err != nil {
		return nil, false, err
	}
	out := make([]people.ProfileDirectoryRow, len(rows))
	for i, r := range rows {
		out[i] = people.ProfileDirectoryRow{
			ProfileID:     r.ProfileID,
			DisplayName:   r.DisplayName,
			Email:         r.Email,
			EmailVerified: r.EmailVerified,
			AccountStatus: r.AccountStatus,
			CreatedAt:     r.CreatedAt,
		}
	}
	return out, more, nil
}

func (a peopleProfileDirectoryAdapter) ProfileByID(ctx context.Context, profileID string) (people.ProfileDirectoryRow, bool, error) {
	r, found, err := a.repo.DirectoryProfileByID(ctx, profileID)
	if err != nil || !found {
		return people.ProfileDirectoryRow{}, found, err
	}
	return people.ProfileDirectoryRow{
		ProfileID:     r.ProfileID,
		DisplayName:   r.DisplayName,
		Email:         r.Email,
		EmailVerified: r.EmailVerified,
		AccountStatus: r.AccountStatus,
		CreatedAt:     r.CreatedAt,
	}, true, nil
}

func (a peopleProfileDirectoryAdapter) PersonalTenantID(ctx context.Context, profileID string) string {
	return a.repo.DirectoryPersonalTenantID(ctx, profileID)
}

// --- enterprise/feedback ProfilePort ---

type feedbackProfileAdapter struct {
	repo *profile.Repository
	db   *database.DB
}

func (a feedbackProfileAdapter) ReporterSummariesByIDs(ctx context.Context, ids []string) (map[string]feedback.ReporterProfileSummary, error) {
	rows, err := a.repo.FeedbackReporterSummariesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]feedback.ReporterProfileSummary, len(rows))
	for id, r := range rows {
		out[id] = feedback.ReporterProfileSummary{
			Email:              r.Email,
			DisplayName:        r.DisplayName,
			PlanID:             r.PlanID,
			SubscriptionStatus: r.SubscriptionStatus,
		}
	}
	return out, nil
}

func (a feedbackProfileAdapter) DisplayLabelsByIDs(ctx context.Context, ids []string) (map[string]string, error) {
	return a.repo.ProfileDisplayLabelsByIDs(ctx, ids)
}

func (a feedbackProfileAdapter) SearchProfileIDs(ctx context.Context, escapedQuery string) ([]string, error) {
	return profile.NewBillingProfileStore().SearchProfileIDs(ctx, a.db.Pool(), escapedQuery)
}

func (a feedbackProfileAdapter) ListAdminCandidates(ctx context.Context, limit int) ([]identitykit.Profile, error) {
	return a.repo.ListFeedbackAdminCandidates(ctx, limit)
}

// --- enterprise/erpbridge OwnershipPorts ---

type erpProfileAdapter struct{ repo *profile.Repository }

func (a erpProfileAdapter) EmailStatus(ctx context.Context, profileID string) (string, bool, bool, error) {
	return a.repo.ProfileEmailStatus(ctx, profileID)
}

func (a erpProfileAdapter) ContactsByIDs(ctx context.Context, ids []string) (map[string]erpbridge.ProfileContact, error) {
	rows, err := a.repo.ProfileContactsByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]erpbridge.ProfileContact, len(rows))
	for id, c := range rows {
		out[id] = erpbridge.ProfileContact{Email: c.Email, DisplayName: c.DisplayName}
	}
	return out, nil
}

type erpOfferAdapter struct{ db *database.DB }

func (a erpOfferAdapter) OffersMetadataByIDs(ctx context.Context, offerIDs []string) (map[string]erpbridge.OfferMeta, error) {
	pool, err := a.db.BypassPool(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := billing.OffersMetadataByIDs(ctx, pool, offerIDs)
	if err != nil {
		return nil, err
	}
	out := make(map[string]erpbridge.OfferMeta, len(rows))
	for id, m := range rows {
		out[id] = erpbridge.OfferMeta{Currency: m.Currency, Title: m.Title}
	}
	return out, nil
}

type erpPurchaseAdapter struct{ db *database.DB }

func (a erpPurchaseAdapter) ListPurchasesSince(ctx context.Context, since time.Time) ([]erpbridge.PurchaseRevenueRow, error) {
	pool, err := a.db.BypassPool(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := entitlement.ListPurchasesSince(ctx, pool, since)
	if err != nil {
		return nil, err
	}
	out := make([]erpbridge.PurchaseRevenueRow, len(rows))
	for i, r := range rows {
		out[i] = erpbridge.PurchaseRevenueRow{
			StripeSessionID: r.StripeSessionID,
			OfferID:         r.OfferID,
			ProfileID:       r.ProfileID,
			AmountCents:     r.AmountCents,
			Status:          r.Status,
			CreatedAt:       r.CreatedAt,
		}
	}
	return out, nil
}

func (a erpPurchaseAdapter) ListPurchasesBySessions(ctx context.Context, sessions []string) (map[string]erpbridge.PurchaseRevenueRow, error) {
	pool, err := a.db.BypassPool(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := entitlement.ListPurchasesBySessions(ctx, pool, sessions)
	if err != nil {
		return nil, err
	}
	out := make(map[string]erpbridge.PurchaseRevenueRow, len(rows))
	for k, r := range rows {
		out[k] = erpbridge.PurchaseRevenueRow{
			StripeSessionID: r.StripeSessionID,
			OfferID:         r.OfferID,
			ProfileID:       r.ProfileID,
			AmountCents:     r.AmountCents,
			Status:          r.Status,
			CreatedAt:       r.CreatedAt,
		}
	}
	return out, nil
}

type erpEnrollmentAdapter struct{ repo *learning.Repository }

func (a erpEnrollmentAdapter) ProgressOf(ctx context.Context, profileID, courseID string) (*erpbridge.LearnProgress, error) {
	p, err := a.repo.EnrollmentProgressOf(ctx, profileID, courseID)
	if err != nil || p == nil {
		return nil, err
	}
	return &erpbridge.LearnProgress{
		ProfileID: p.ProfileID, CourseID: p.CourseID,
		EnrolledAt: p.EnrolledAt, CompletedAt: p.CompletedAt, UpdatedAt: p.UpdatedAt,
	}, nil
}

func (a erpEnrollmentAdapter) ProgressChangedAfter(ctx context.Context, profileIDs []string, afterUpdatedAt time.Time, afterProfileID, afterCourseID string, limit int) ([]erpbridge.LearnProgress, error) {
	rows, err := a.repo.EnrollmentProgressChangedAfter(ctx, profileIDs, afterUpdatedAt, afterProfileID, afterCourseID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]erpbridge.LearnProgress, len(rows))
	for i, p := range rows {
		out[i] = erpbridge.LearnProgress{
			ProfileID: p.ProfileID, CourseID: p.CourseID,
			EnrolledAt: p.EnrolledAt, CompletedAt: p.CompletedAt, UpdatedAt: p.UpdatedAt,
		}
	}
	return out, nil
}

func (a erpEnrollmentAdapter) ProgressFor(ctx context.Context, profileIDs, courseIDs []string) ([]erpbridge.LearnProgress, error) {
	rows, err := a.repo.EnrollmentProgressFor(ctx, profileIDs, courseIDs)
	if err != nil {
		return nil, err
	}
	out := make([]erpbridge.LearnProgress, len(rows))
	for i, p := range rows {
		out[i] = erpbridge.LearnProgress{
			ProfileID: p.ProfileID, CourseID: p.CourseID,
			EnrolledAt: p.EnrolledAt, CompletedAt: p.CompletedAt, UpdatedAt: p.UpdatedAt,
		}
	}
	return out, nil
}

type erpCatalogAdapter struct{ repo *content.Repository }

func (a erpCatalogAdapter) LearnCatalogCourses(ctx context.Context, courseIDs []string) ([]erp.LearnCatalogCourse, error) {
	rows, err := a.repo.LearnCatalogCourses(ctx, courseIDs)
	if err != nil {
		return nil, err
	}
	out := make([]erp.LearnCatalogCourse, len(rows))
	for i, c := range rows {
		out[i] = erp.LearnCatalogCourse{
			ID: c.ID, Title: c.Title, Summary: c.Summary,
			TopicCount: c.TopicCount, ItemCount: c.ItemCount, EstimatedHours: c.EstimatedHours,
		}
	}
	return out, nil
}

func (a erpCatalogAdapter) CourseTitlesByIDs(ctx context.Context, ids []string) (map[string]string, error) {
	return a.repo.CourseTitlesByIDs(ctx, ids)
}

type erpCredentialAdapter struct{ repo *credential.Repository }

func (a erpCredentialAdapter) CredentialByID(ctx context.Context, credentialID string) (*erpbridge.CredentialRow, error) {
	c, err := a.repo.ERPCredentialByID(ctx, credentialID)
	if err != nil || c == nil {
		return nil, err
	}
	return &erpbridge.CredentialRow{
		CredentialID: c.CredentialID, ProfileID: c.ProfileID,
		SubjectKind: c.SubjectKind, SubjectID: c.SubjectID,
		EvidenceTitle: c.EvidenceTitle, PublicSlug: c.PublicSlug,
		Status: c.Status, IssuedAt: c.IssuedAt, RevokedAt: c.RevokedAt,
	}, nil
}

func (a erpCredentialAdapter) CredentialsForProfilesPage(ctx context.Context, profileIDs []string, afterIssuedAt time.Time, afterID string, limit int) ([]erpbridge.CredentialRow, error) {
	rows, err := a.repo.ERPCredentialsForProfilesPage(ctx, profileIDs, afterIssuedAt, afterID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]erpbridge.CredentialRow, len(rows))
	for i, c := range rows {
		out[i] = erpbridge.CredentialRow{
			CredentialID: c.CredentialID, ProfileID: c.ProfileID,
			SubjectKind: c.SubjectKind, SubjectID: c.SubjectID,
			EvidenceTitle: c.EvidenceTitle, PublicSlug: c.PublicSlug,
			Status: c.Status, IssuedAt: c.IssuedAt, RevokedAt: c.RevokedAt,
		}
	}
	return out, nil
}

func newERPBridgeOwnershipPorts(db *database.DB) erpbridge.OwnershipPorts {
	return erpbridge.OwnershipPorts{
		Profiles:    erpProfileAdapter{repo: profile.NewRepository(db, nil)},
		Offers:      erpOfferAdapter{db: db},
		Purchases:   erpPurchaseAdapter{db: db},
		Enrollments: erpEnrollmentAdapter{repo: learning.NewRepository(db)},
		Catalog:     erpCatalogAdapter{repo: content.NewRepository(db)},
		Credentials: erpCredentialAdapter{repo: credential.NewRepository(db)},
	}
}

// --- enterprise/search OwnerSearchers ---

func newUnmountedERPHandler(db *database.DB, authSvc *auth.Handler, flags featureflags.Gate) *erpbridge.Handler {
	return erpbridge.NewHandler(nil, db, authSvc,
		erpbridge.WithFeatureGate(flags),
		erpbridge.WithOwnershipPorts(newERPBridgeOwnershipPorts(db)),
	)
}

func newSearchOwnerSearchers(db *database.DB) search.OwnerSearchers {
	return search.OwnerSearchers{
		Interviews: func(ctx context.Context, ownerID, query, pat string, limit int, titlesOnly bool) ([]search.Hit, error) {
			uid, err := database.ParseUUID(ownerID)
			if err != nil {
				return nil, err
			}
			rows, err := interview.SearchSessions(ctx, db.Pool(), uid, query, pat, limit, titlesOnly)
			if err != nil {
				return nil, err
			}
			out := make([]search.Hit, len(rows))
			for i, h := range rows {
				out[i] = search.Hit{Kind: h.Kind, Category: h.Category, ID: h.ID, Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score}
			}
			return out, nil
		},
		Boards: func(ctx context.Context, ownerID, query, pat string, limit int, titlesOnly bool) ([]search.Hit, error) {
			uid, err := database.ParseUUID(ownerID)
			if err != nil {
				return nil, err
			}
			rows, err := collab.SearchBoards(ctx, db.Pool(), uid, query, pat, limit, titlesOnly)
			if err != nil {
				return nil, err
			}
			out := make([]search.Hit, len(rows))
			for i, h := range rows {
				out[i] = search.Hit{Kind: h.Kind, Category: h.Category, ID: h.ID, Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score}
			}
			return out, nil
		},
		Courses: func(ctx context.Context, _, query, pat string, limit int, titlesOnly bool) ([]search.Hit, error) {
			rows, err := content.SearchCatalogCourses(ctx, db.Pool(), query, pat, limit, titlesOnly)
			if err != nil {
				return nil, err
			}
			out := make([]search.Hit, len(rows))
			for i, h := range rows {
				out[i] = search.Hit{Kind: h.Kind, Category: h.Category, ID: h.ID, Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score}
			}
			return out, nil
		},
		Items: func(ctx context.Context, _, query, pat string, limit int, titlesOnly bool) ([]search.Hit, error) {
			rows, err := content.SearchCatalogItems(ctx, db.Pool(), query, pat, limit, titlesOnly)
			if err != nil {
				return nil, err
			}
			out := make([]search.Hit, len(rows))
			for i, h := range rows {
				out[i] = search.Hit{Kind: h.Kind, Category: h.Category, ID: h.ID, Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score}
			}
			return out, nil
		},
		Articles: func(ctx context.Context, _, query, pat string, limit int, titlesOnly bool) ([]search.Hit, error) {
			rows, err := youtubestudio.SearchPublishedArticles(ctx, db.Pool(), query, pat, limit, titlesOnly)
			if err != nil {
				return nil, err
			}
			out := make([]search.Hit, len(rows))
			for i, h := range rows {
				out[i] = search.Hit{Kind: h.Kind, Category: h.Category, ID: h.ID, Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score}
			}
			return out, nil
		},
		Tickets: func(ctx context.Context, ownerID, _, pat string, limit int, titlesOnly bool) ([]search.Hit, error) {
			uid, err := database.ParseUUID(ownerID)
			if err != nil {
				return nil, err
			}
			rows, err := feedback.SearchTickets(ctx, db.Pool(), uid, pat, limit, titlesOnly)
			if err != nil {
				return nil, err
			}
			out := make([]search.Hit, len(rows))
			for i, h := range rows {
				out[i] = search.Hit{Kind: h.Kind, Category: h.Category, ID: h.ID, Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score}
			}
			return out, nil
		},
		Appointments: func(ctx context.Context, ownerID, _, pat string, limit int, titlesOnly bool) ([]search.Hit, error) {
			uid, err := database.ParseUUID(ownerID)
			if err != nil {
				return nil, err
			}
			rows, err := calendly.SearchAppointments(ctx, db.Pool(), uid, pat, limit, titlesOnly)
			if err != nil {
				return nil, err
			}
			out := make([]search.Hit, len(rows))
			for i, h := range rows {
				out[i] = search.Hit{Kind: h.Kind, Category: h.Category, ID: h.ID, Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score}
			}
			return out, nil
		},
	}
}
