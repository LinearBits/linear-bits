package app

import (
	"context"
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/admin/clienterror"
	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func newAdminH1Ports(db *database.DB) admin.H1Ports {
	return admin.H1Ports{
		ResourceTables: map[string]string{
			"profiles":                    profile.AdminTableProfiles,
			"interview_sessions":          interview.AdminTableSessions,
			"interview_participants":      interview.AdminTableParticipants,
			"canvases":                    collab.AdminTableCollabBoards,
			"calendly_event_types":        calendly.AdminTableEventTypes,
			"calendly_bookings":           calendly.AdminTableAppointments,
			"calendly_availability_rules": calendly.AdminTableAvailabilityRules,
			"product_feedback":            feedback.AdminTableTickets,
			"site_config":                 auth.AdminTableSiteConfig,
			"stripe_webhook_events":       billing.AdminTableStripeWebhookEvents,
			"plan_catalog":                billing.AdminTablePlanCatalog,
			"admin_audit_log":             audit.TableAuditLogs,
		},
		Engagement:   adminEngagementAdapter{db: db},
		ClientErrors: adminClientErrorAdapter{db: db},
		Interviews:   adminInterviewAdapter{},
		Calendly:     adminCalendlyAdapter{db: db},
		Feedback:     adminFeedbackAdapter{db: db},
		Auth:         adminAuthAdapter{db: db},
		Profiles:     adminProfileAdapter{db: db},
		Entitlements: adminEntitlementAdapter{db: db},
		Billing:      adminBillingAdapter{db: db},
	}
}

type adminEngagementAdapter struct{ db *database.DB }

func (a adminEngagementAdapter) QueryEventMetrics(ctx context.Context, queries []admin.H1EventMetricQuery, maxWindowHours int) ([]float64, bool) {
	in := make([]engagement.EventMetricQuery, len(queries))
	for i, q := range queries {
		in[i] = engagement.EventMetricQuery{MetricKey: q.MetricKey, WindowHours: q.WindowHours}
	}
	return engagement.QueryEventMetrics(ctx, a.db.Pool(), in, maxWindowHours)
}

type adminClientErrorAdapter struct{ db *database.DB }

func (a adminClientErrorAdapter) ListGroupedReports(ctx context.Context, window string) ([]admin.H1GroupedErrorRow, error) {
	rows, err := clienterror.ListGroupedReports(ctx, a.db.Pool(), window)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1GroupedErrorRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1GroupedErrorRow{
			Fingerprint: r.Fingerprint, Count: r.Count, AffectedUsers: r.AffectedUsers,
			FirstSeen: r.FirstSeen, LastSeen: r.LastSeen, Name: r.Name, Message: r.Message,
			Where: r.Where, App: r.App, Release: r.Release,
		}
	}
	return out, nil
}

func (a adminClientErrorAdapter) ListReportsByFingerprint(ctx context.Context, fingerprint, window string, offset, limit int) ([]admin.H1ClientErrorReport, error) {
	rows, err := clienterror.ListReportsByFingerprint(ctx, a.db.Pool(), fingerprint, window, offset, limit)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1ClientErrorReport, len(rows))
	for i, r := range rows {
		out[i] = admin.H1ClientErrorReport{
			ID: r.ID, ProfileID: r.ProfileID, Name: r.Name, Message: r.Message, Stack: r.Stack,
			Where: r.Where, URL: r.URL, Release: r.Release, App: r.App, Tags: r.Tags,
			Extra: r.Extra, UserAgent: r.UserAgent, OccurredAt: r.OccurredAt, ReceivedAt: r.ReceivedAt,
		}
	}
	return out, nil
}

func (a adminClientErrorAdapter) HasReportByFingerprint(ctx context.Context, tx pgx.Tx, fingerprint string) (bool, error) {
	return clienterror.HasReportByFingerprint(ctx, tx, fingerprint)
}

func (a adminClientErrorAdapter) InsertSourceMapTx(ctx context.Context, tx pgx.Tx, release, asset string, raw []byte) (admin.H1SourceMapResult, error) {
	res, err := clienterror.InsertSourceMapTx(ctx, tx, release, asset, raw)
	return admin.H1SourceMapResult(res), err
}

func (a adminClientErrorAdapter) LoadSourceMap(ctx context.Context, release, asset string) ([]byte, error) {
	return clienterror.LoadSourceMap(ctx, a.db.Pool(), release, asset)
}

func (a adminClientErrorAdapter) RecentErrorCounts(ctx context.Context, start, end time.Time, testIDs, realIDs []string) (int, int, error) {
	return clienterror.RecentErrorCounts(ctx, a.db.Pool(), start, end, testIDs, realIDs)
}

type adminInterviewAdapter struct{}

func (adminInterviewAdapter) LockSessionForUpdate(ctx context.Context, tx pgx.Tx, id string) (string, string, bool, error) {
	return interview.LockSessionForAdminUpdate(ctx, tx, id)
}

func (adminInterviewAdapter) UpdateSessionTx(ctx context.Context, tx pgx.Tx, id string, sets []string, args []any) (bool, error) {
	return interview.UpdateSessionForAdminTx(ctx, tx, id, sets, args)
}

func (adminInterviewAdapter) ResetGuestAdmissionsTx(ctx context.Context, tx pgx.Tx, sessionID string) error {
	return interview.ResetGuestAdmissionsTx(ctx, tx, sessionID)
}

type adminCalendlyAdapter struct{ db *database.DB }

func (a adminCalendlyAdapter) OutboxBacklog(ctx context.Context) (admin.H1OutboxBacklog, error) {
	b, err := calendly.QueryOutboxBacklog(ctx, a.db.Pool())
	return admin.H1OutboxBacklog{
		Available: b.Available, Pending: b.Pending, Retrying: b.Retrying,
		DeadLettered7d: b.DeadLettered7d, Delivered24h: b.Delivered24h,
		OldestPendingAt: b.OldestPendingAt, LastError: b.LastError,
	}, err
}

type adminFeedbackAdapter struct{ db *database.DB }

func (a adminFeedbackAdapter) ProductFeedbackStats(ctx context.Context, testProfileIDs []string) (admin.H1FeedbackStats, error) {
	s, err := feedback.QueryProductFeedbackStats(ctx, a.db.Pool(), testProfileIDs)
	return admin.H1FeedbackStats{
		OpenCount: s.OpenCount, WaitingOnUs: s.WaitingOnUs, Unanswered: s.Unanswered,
		OldestUnansweredDays: s.OldestUnansweredDays, MedianFirstRespHours: s.MedianFirstRespHours,
		New24h: s.New24h, UrgentWaiting: s.UrgentWaiting,
	}, err
}

func (a adminFeedbackAdapter) CountProductFeedbackBetween(ctx context.Context, start, end time.Time, testProfileIDs []string) (int, error) {
	return feedback.CountProductFeedbackBetween(ctx, a.db.Pool(), start, end, testProfileIDs)
}

type adminAuthAdapter struct{ db *database.DB }

func (a adminAuthAdapter) HasAuthIdentitiesTable(ctx context.Context) (bool, error) {
	return auth.HasAuthIdentitiesTable(ctx, a.db.Pool())
}

func (a adminAuthAdapter) ListAuthIdentitiesForProfile(ctx context.Context, uid pgtype.UUID) ([]admin.H1AuthIdentityRow, error) {
	rows, err := auth.ListAuthIdentitiesForProfile(ctx, a.db.Pool(), uid)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1AuthIdentityRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1AuthIdentityRow{
			Provider: r.Provider, EmailVerified: r.EmailVerified, PhoneVerified: r.PhoneVerified,
			CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
		}
	}
	return out, nil
}

func (a adminAuthAdapter) HasVerifiedAuthIdentityEmail(ctx context.Context, q interface{ QueryRow(context.Context, string, ...any) pgx.Row }, profileID, email string) (bool, error) {
	return auth.HasVerifiedAuthIdentityEmail(ctx, q, profileID, email)
}

func (a adminAuthAdapter) EarliestIdentityCreatedAtMap(ctx context.Context) (map[string]time.Time, error) {
	return auth.EarliestIdentityCreatedAtMap(ctx, a.db.Pool())
}

func (a adminAuthAdapter) BurnPasswordResetTokensTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) error {
	return auth.BurnPasswordResetTokensTx(ctx, tx, uid)
}

func (a adminAuthAdapter) HasSessionsTable(ctx context.Context) (bool, error) {
	return auth.HasSessionsTable(ctx, a.db.Pool())
}

func (a adminAuthAdapter) ListSessionBlobsForProfile(ctx context.Context, profileID string, now time.Time) ([]admin.H1SessionBlobRow, error) {
	rows, err := auth.ListSessionBlobsForProfile(ctx, a.db.Pool(), profileID, now)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1SessionBlobRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1SessionBlobRow{Token: r.Token, Data: r.Data, Expiry: r.Expiry}
	}
	return out, nil
}

func (a adminAuthAdapter) LockSessionForUpdate(ctx context.Context, tx pgx.Tx, token string) ([]byte, time.Time, bool, error) {
	return auth.LockSessionForUpdate(ctx, tx, token)
}

func (a adminAuthAdapter) DeleteSessionTx(ctx context.Context, tx pgx.Tx, token string) error {
	return auth.DeleteSessionTx(ctx, tx, token)
}

func (a adminAuthAdapter) GetSiteConfigValue(ctx context.Context, key string) ([]byte, bool, error) {
	return auth.GetSiteConfigValue(ctx, a.db.Pool(), key)
}

func (a adminAuthAdapter) EnsureAndLockSiteConfigTx(ctx context.Context, tx pgx.Tx, key string, defaultRaw json.RawMessage) ([]byte, error) {
	return auth.EnsureAndLockSiteConfigTx(ctx, tx, key, defaultRaw)
}

func (a adminAuthAdapter) UpdateSiteConfigValueTx(ctx context.Context, tx pgx.Tx, key string, value json.RawMessage) error {
	return auth.UpdateSiteConfigValueTx(ctx, tx, key, value)
}

type adminProfileAdapter struct{ db *database.DB }

func toH1AccountTarget(r profile.AccountTargetRow) admin.H1AccountTarget {
	return admin.H1AccountTarget{
		Status: r.Status, DisplayName: r.DisplayName, Email: r.Email, EmailVerified: r.EmailVerified,
		IsAdmin: r.IsAdmin, IsAnonymous: r.IsAnonymous, AdminRole: r.AdminRole,
		HadEmail: r.HadEmail, HadUsername: r.HadUsername, ModulesRaw: r.ModulesRaw, HasPassword: r.HasPassword,
	}
}

func toH1ProfileSummary(s profile.AdminProfileSummary) admin.H1ProfileSummary {
	return admin.H1ProfileSummary{
		ID: s.ID, Email: s.Email, DisplayName: s.DisplayName, IsAnonymous: s.IsAnonymous, IsTest: s.IsTest,
		IsAdmin: s.IsAdmin, AdminRole: s.AdminRole, EmailVerified: s.EmailVerified, AccountStatus: s.AccountStatus,
		PlanID: s.PlanID, SubStatus: s.SubStatus, BillingInterval: s.BillingInterval, BillingPriceBook: s.BillingPriceBook,
		StripeCustomerID: s.StripeCustomerID, StripeSubID: s.StripeSubID,
		CurrentPeriodEnd: s.CurrentPeriodEnd, PastDueSince: s.PastDueSince, RegisteredAt: s.RegisteredAt, CreatedAt: s.CreatedAt,
	}
}

func (a adminProfileAdapter) ListAdminUsers(ctx context.Context, whereSQL, orderBySQL string, args []any, offset, limit int) ([]identitykit.Profile, int, error) {
	return profile.ListAdminUsers(ctx, a.db.Pool(), whereSQL, orderBySQL, args, offset, limit)
}

func (a adminProfileAdapter) ListAdminAccessRows(ctx context.Context) ([]admin.H1AdminAccessRow, error) {
	rows, err := profile.ListAdminAccessRows(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1AdminAccessRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1AdminAccessRow{
			ID: r.ID, Email: r.Email, DisplayName: r.DisplayName, AdminRole: r.AdminRole,
			IsAdmin: r.IsAdmin, ModulesRaw: r.ModulesRaw, AccountReady: r.AccountReady, CreatedAt: r.CreatedAt,
		}
	}
	return out, nil
}

func (a adminProfileAdapter) AdminAccessForProfile(ctx context.Context, id string) (string, []byte, error) {
	return profile.AdminAccessForProfile(ctx, a.db.Pool(), id)
}

func (a adminProfileAdapter) LockProfileForPatch(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (admin.H1AccountTarget, bool, error) {
	r, ok, err := profile.LockProfileForPatch(ctx, tx, uid)
	return toH1AccountTarget(r), ok, err
}

func (a adminProfileAdapter) UpdateProfilePatchTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, displayName string, isAdmin bool, adminRole string, grantsRaw json.RawMessage, bumpEpoch bool) error {
	return profile.UpdateProfilePatchTx(ctx, tx, uid, displayName, isAdmin, adminRole, grantsRaw, bumpEpoch)
}

func (a adminProfileAdapter) ProfileExists(ctx context.Context, uid pgtype.UUID) (bool, error) {
	return profile.ProfileExists(ctx, a.db.Pool(), uid)
}

func (a adminProfileAdapter) CountActiveFullAdmins(ctx context.Context, q interface{ QueryRow(context.Context, string, ...any) pgx.Row }) (int, error) {
	return profile.CountActiveFullAdmins(ctx, q.(profile.AdminQueryer))
}

func (a adminProfileAdapter) CountOtherActiveFullAdmins(ctx context.Context, tx pgx.Tx, excludeID any) (int, error) {
	return profile.CountOtherActiveFullAdmins(ctx, tx, excludeID)
}

func (a adminProfileAdapter) CountOtherActivePlatformOwners(ctx context.Context, tx pgx.Tx, excludeID any) (int, error) {
	return profile.CountOtherActivePlatformOwners(ctx, tx, excludeID)
}

func (a adminProfileAdapter) GetAccountStatusTarget(ctx context.Context, uid pgtype.UUID) (admin.H1AccountTarget, bool, error) {
	r, ok, err := profile.GetAccountStatusTarget(ctx, a.db.Pool(), uid)
	return toH1AccountTarget(r), ok, err
}

func (a adminProfileAdapter) LockAccountStatusTarget(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (admin.H1AccountTarget, bool, error) {
	r, ok, err := profile.LockAccountStatusTarget(ctx, tx, uid)
	return toH1AccountTarget(r), ok, err
}

func (a adminProfileAdapter) MarkAccountSuspendedTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, reason, actorID string) (time.Time, error) {
	return profile.SetAccountSuspendedTx(ctx, tx, uid, reason, actorID)
}

func (a adminProfileAdapter) MarkAccountActiveTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) error {
	return profile.SetAccountActiveTx(ctx, tx, uid)
}

func (a adminProfileAdapter) GetAnonymizePrecheck(ctx context.Context, uid any) (admin.H1AccountTarget, bool, error) {
	r, ok, err := profile.GetAnonymizePrecheck(ctx, a.db.Pool(), uid)
	return toH1AccountTarget(r), ok, err
}

func (a adminProfileAdapter) LockAnonymizeTarget(ctx context.Context, tx pgx.Tx, uid any) (admin.H1AccountTarget, bool, error) {
	r, ok, err := profile.LockAnonymizeTarget(ctx, tx, uid)
	return toH1AccountTarget(r), ok, err
}

func (a adminProfileAdapter) AnonymizeProfileRowTx(ctx context.Context, tx pgx.Tx, uid any, actorID string) error {
	return profile.AnonymizeProfileRowTx(ctx, tx, uid, actorID)
}

func (a adminProfileAdapter) GetPasswordResetTarget(ctx context.Context, uid any) (admin.H1AccountTarget, bool, error) {
	r, ok, err := profile.GetPasswordResetTarget(ctx, a.db.Pool(), uid)
	return toH1AccountTarget(r), ok, err
}

func (a adminProfileAdapter) GetProfileSessionAuth(ctx context.Context, uid any) (int, bool, string, bool, error) {
	return profile.GetProfileSessionAuth(ctx, a.db.Pool(), uid)
}

func (a adminProfileAdapter) LockProfileSessionAuth(ctx context.Context, tx pgx.Tx, uid any) (int, bool, string, bool, error) {
	return profile.LockProfileSessionAuth(ctx, tx, uid)
}

func (a adminProfileAdapter) BumpSessionEpochTx(ctx context.Context, tx pgx.Tx, id string) (int, int, bool, error) {
	return profile.BumpSessionEpochTx(ctx, tx, id)
}

func (a adminProfileAdapter) LockProfileForXP(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (int, bool, string, bool, error) {
	return profile.LockProfileForXP(ctx, tx, uid)
}

func (a adminProfileAdapter) AdjustProfileXPTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, delta int) (int, error) {
	return profile.AdjustProfileXPTx(ctx, tx, uid, delta)
}

func (a adminProfileAdapter) GetProfileXPAndTerms(ctx context.Context, uid pgtype.UUID) (int, *string, bool, error) {
	return profile.GetProfileXPAndTerms(ctx, a.db.Pool(), uid)
}

func (a adminProfileAdapter) HasTermsAcceptancesTable(ctx context.Context) (bool, error) {
	return profile.HasTermsAcceptancesTable(ctx, a.db.Pool())
}

func (a adminProfileAdapter) LatestTermsAcceptance(ctx context.Context, uid pgtype.UUID) (admin.H1LatestTermsRow, error) {
	r, err := profile.LatestTermsAcceptance(ctx, a.db.Pool(), uid)
	return admin.H1LatestTermsRow{Version: r.Version, AcceptedAt: r.AcceptedAt, Surface: r.Surface}, err
}

func (a adminProfileAdapter) ProfileSummariesByIDs(ctx context.Context, q interface{ Query(context.Context, string, ...any) (pgx.Rows, error) }, ids []string) (map[string]admin.H1ProfileSummary, error) {
	rows, err := profile.ProfileSummariesByIDs(ctx, q.(profile.AdminQueryer), ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]admin.H1ProfileSummary, len(rows))
	for id, s := range rows {
		out[id] = toH1ProfileSummary(s)
	}
	return out, nil
}

func (a adminProfileAdapter) FindNonAnonProfileByEmail(ctx context.Context, email string) (string, string, bool, bool, error) {
	return profile.FindNonAnonProfileByEmail(ctx, a.db.Pool(), email)
}

func (a adminProfileAdapter) GetProfileEmailLower(ctx context.Context, tx pgx.Tx, profileID string) (string, bool, error) {
	return profile.GetProfileEmailLower(ctx, tx, profileID)
}

func (a adminProfileAdapter) GetProfileBillingState(ctx context.Context, tx pgx.Tx, profileID string) (string, string, string, *time.Time, error) {
	return profile.GetProfileBillingState(ctx, tx, profileID)
}

func (a adminProfileAdapter) ApplyCompBillingTx(ctx context.Context, tx pgx.Tx, profileID, planID string, until time.Time) error {
	return profile.ApplyCompBillingTx(ctx, tx, profileID, planID, until)
}

func (a adminProfileAdapter) UpdateCompPeriodEndTx(ctx context.Context, tx pgx.Tx, profileID string, newEnd time.Time) error {
	return profile.UpdateCompPeriodEndTx(ctx, tx, profileID, newEnd)
}

func (a adminProfileAdapter) EndCompBillingTx(ctx context.Context, tx pgx.Tx, profileID string) error {
	return profile.EndCompBillingTx(ctx, tx, profileID)
}

func (a adminProfileAdapter) BillingProfileAuditSnapshot(ctx context.Context, tx pgx.Tx, profileID string, lock bool) (json.RawMessage, bool, error) {
	return profile.BillingProfileAuditSnapshot(ctx, tx, profileID, lock)
}

func (a adminProfileAdapter) GetProfileStripeBilling(ctx context.Context, tx pgx.Tx, profileID string) (string, string, error) {
	return profile.GetProfileStripeBilling(ctx, tx, profileID)
}

func (a adminProfileAdapter) UpdateProfileBillingOverrideTx(ctx context.Context, tx pgx.Tx, profileID, planID, status string, clearPeriodEnd bool, periodEnd *time.Time) error {
	return profile.UpdateProfileBillingOverrideTx(ctx, tx, profileID, planID, status, clearPeriodEnd, periodEnd)
}

func (a adminProfileAdapter) ClearProfileBillingTx(ctx context.Context, tx pgx.Tx, profileID string) error {
	return profile.ClearProfileBillingTx(ctx, tx, profileID)
}

func (a adminProfileAdapter) LockReferrerForRewardTx(ctx context.Context, tx pgx.Tx, referrerID string) (string, string, bool, bool, error) {
	return profile.LockReferrerForRewardTx(ctx, tx, referrerID)
}

func (a adminProfileAdapter) ListPastDueProfiles(ctx context.Context) ([]admin.H1ProfileSummary, error) {
	rows, err := profile.ListPastDueProfiles(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1ProfileSummary, len(rows))
	for i, s := range rows {
		out[i] = toH1ProfileSummary(s)
	}
	return out, nil
}

func (a adminProfileAdapter) ListProfilesForMetrics(ctx context.Context) ([]admin.H1ProfileSummary, error) {
	rows, err := profile.ListProfilesForMetrics(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1ProfileSummary, len(rows))
	for i, s := range rows {
		out[i] = toH1ProfileSummary(s)
	}
	return out, nil
}

func (a adminProfileAdapter) QueryDashboardProfileCounts(ctx context.Context) (admin.H1DashboardProfileCounts, error) {
	c, err := profile.QueryDashboardProfileCounts(ctx, a.db.Pool())
	return admin.H1DashboardProfileCounts{
		UsersTotal: c.UsersTotal, UsersNew7d: c.UsersNew7d, UsersPrev7d: c.UsersPrev7d,
		Admins: c.Admins, ReportAdmins: c.ReportAdmins, Starter: c.Starter, Pro: c.Pro, ActivePaying: c.ActivePaying,
	}, err
}

func (a adminProfileAdapter) SearchProfileIDs(ctx context.Context, likePattern string) ([]string, error) {
	return profile.SearchProfileIDs(ctx, a.db.Pool(), likePattern)
}

func (a adminProfileAdapter) SuspendedProfileIDs(ctx context.Context, ids []string) (map[string]bool, error) {
	return profile.SuspendedProfileIDs(ctx, a.db.Pool(), ids)
}

type adminEntitlementAdapter struct{ db *database.DB }

func (a adminEntitlementAdapter) ListAdminGrants(ctx context.Context, whereSQL string, args []any, offset, limit int) ([]admin.H1GrantRow, int, error) {
	rows, total, err := entitlement.ListAdminGrants(ctx, a.db.Pool(), whereSQL, args, offset, limit)
	if err != nil {
		return nil, 0, err
	}
	out := make([]admin.H1GrantRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1GrantRow{
			ID: r.ID, ProfileID: r.ProfileID, SourceKind: r.SourceKind, Reason: r.Reason,
			EntitlementKey: r.EntitlementKey, ContentRefType: r.ContentRefType, ContentRefID: r.ContentRefID,
			GrantAmount: r.GrantAmount, MeterAmount: r.MeterAmount, StartsAt: r.StartsAt, ExpiresAt: r.ExpiresAt,
			RevokedAt: r.RevokedAt, RevocationReason: r.RevocationReason, RevokedByProfileID: r.RevokedByProfileID,
			CreatedAt: r.CreatedAt, State: r.State, HasPositiveMeterRef: r.HasPositiveMeterRef,
			ReversedMeterAmount: r.ReversedMeterAmount,
		}
	}
	return out, total, nil
}

func (a adminEntitlementAdapter) ListUserGrants(ctx context.Context, profileID, tsFormat string, limit int) ([]admin.H1UserHistoryGrantRow, error) {
	rows, err := entitlement.ListUserGrants(ctx, a.db.Pool(), profileID, tsFormat, limit)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1UserHistoryGrantRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1UserHistoryGrantRow{
			ID: r.ID, SourceKind: r.SourceKind, Reason: r.Reason, EntitlementKey: r.EntitlementKey,
			ContentRefType: r.ContentRefType, ContentRefID: r.ContentRefID, GrantAmount: r.GrantAmount,
			StartsAt: r.StartsAt, ExpiresAt: r.ExpiresAt, RevokedAt: r.RevokedAt, State: r.State,
		}
	}
	return out, nil
}

func (a adminEntitlementAdapter) ListUserMeterLedger(ctx context.Context, profileID, tsFormat string, limit int) ([]admin.H1UserHistoryLedgerRow, error) {
	rows, err := entitlement.ListUserMeterLedger(ctx, a.db.Pool(), profileID, tsFormat, limit)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1UserHistoryLedgerRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1UserHistoryLedgerRow{
			ID: r.ID, MeterKey: r.MeterKey, Delta: r.Delta, Reason: r.Reason,
			RefID: r.RefID, PeriodRef: r.PeriodRef, CreatedAt: r.CreatedAt,
		}
	}
	return out, nil
}

func (a adminEntitlementAdapter) HasPurchaseForProfile(ctx context.Context, tx pgx.Tx, profileID string) (bool, error) {
	return entitlement.HasPurchaseForProfile(ctx, tx, profileID)
}

func (a adminEntitlementAdapter) HitLimitProfileIDs(ctx context.Context, candidateIDs []string, meterKey, reason string) ([]string, error) {
	return entitlement.HitLimitProfileIDs(ctx, a.db.Pool(), candidateIDs, meterKey, reason)
}

func (a adminEntitlementAdapter) QueryRunQuotaStats(ctx context.Context, memberIDs []string, meterKey, reason string, dayStart, weekStart time.Time) (admin.H1RunQuotaStats, error) {
	s, err := entitlement.QueryRunQuotaStats(ctx, a.db.Pool(), memberIDs, meterKey, reason, dayStart, weekStart)
	return admin.H1RunQuotaStats{RanToday: s.RanToday, RunsToday: s.RunsToday, HitLimit: s.HitLimit, WeekIDs: s.WeekIDs}, err
}

func (a adminEntitlementAdapter) QueryWalletPeriodStats(ctx context.Context, memberIDs []string, periodRef, meterKey string, lowThresh, critThresh int, pricedActions []string) (admin.H1WalletPeriodStats, error) {
	s, err := entitlement.QueryWalletPeriodStats(ctx, a.db.Pool(), memberIDs, periodRef, meterKey, lowThresh, critThresh, pricedActions)
	if err != nil {
		return admin.H1WalletPeriodStats{}, err
	}
	byAction := make([]admin.H1WalletActionSpend, len(s.ByAction))
	for i, b := range s.ByAction {
		byAction[i] = admin.H1WalletActionSpend{ActionKey: b.ActionKey, Calls: b.Calls, Tokens: b.Tokens, Users: b.Users}
	}
	return admin.H1WalletPeriodStats{
		Wallets: s.Wallets, Spenders: s.Spenders, Low: s.Low, Critical: s.Critical, Empty: s.Empty,
		SpendTotal: s.SpendTotal, SpendMedian: s.SpendMedian, SpendP90: s.SpendP90, SpendMax: s.SpendMax,
		SpenderIDs: s.SpenderIDs, ByAction: byAction,
	}, nil
}
