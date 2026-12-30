package app

import (
	"context"
	"encoding/json"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func (a adminBillingAdapter) MatchUserIDsByBilling(ctx context.Context, planID, status string) (bool, []string, error) {
	m, err := billing.MatchUserIDsByBilling(ctx, a.db.Pool(), planID, status)
	return m.Exclude, m.UserIDs, err
}

func (a adminProfileAdapter) ListAdminUsers(ctx context.Context, whereSQL, orderBySQL string, args []any, offset, limit int) ([]identitykit.Profile, int, error) {
	profiles, total, err := profile.ListAdminUsers(ctx, a.db.Pool(), whereSQL, orderBySQL, args, offset, limit)
	if err != nil || len(profiles) == 0 {
		return profiles, total, err
	}
	ids := make([]string, len(profiles))
	for i := range profiles {
		ids[i] = profiles[i].ID
	}
	billMap, err := billing.AccountBillingSummariesByIDs(ctx, a.db.Pool(), ids)
	if err != nil {
		return nil, 0, err
	}
	rewardMap, err := learning.RewardBalancesByIDs(ctx, a.db.Pool(), ids)
	if err != nil {
		return nil, 0, err
	}
	for i := range profiles {
		if b, ok := billMap[profiles[i].ID]; ok {
			profiles[i].PlanID = b.PlanID
			profiles[i].SubscriptionStatus = b.SubStatus
			profiles[i].CurrentPeriodEnd = b.CurrentPeriodEnd
		}
		if r, ok := rewardMap[profiles[i].ID]; ok {
			profiles[i].XP = r.XP
			profiles[i].Level = r.Level
		}
	}
	return profiles, total, nil
}

func (a adminProfileAdapter) LockProfileForXP(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (int, bool, string, bool, error) {
	isAdmin, adminRole, found, err := profile.LockAccountAdminMeta(ctx, tx, uid)
	if err != nil || !found {
		return 0, false, "", false, err
	}
	xp, err := learning.LockLearnerForXP(ctx, tx, uid)
	if err != nil {
		return 0, false, "", false, err
	}
	return xp, isAdmin, adminRole, true, nil
}

func (a adminProfileAdapter) AdjustProfileXPTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, delta int) (int, error) {
	return learning.AdjustLearnerXPTx(ctx, tx, uid, delta)
}

func (a adminProfileAdapter) GetProfileXPAndTerms(ctx context.Context, uid pgtype.UUID) (int, *string, bool, error) {
	terms, found, err := profile.GetProfileTermsVersion(ctx, a.db.Pool(), uid)
	if err != nil || !found {
		return 0, nil, false, err
	}
	xp, _, err := learning.LearnerRewardBalance(ctx, a.db.Pool(), database.PgUUIDString(uid))
	if err != nil {
		return 0, nil, false, err
	}
	return xp, terms, true, nil
}

func (a adminProfileAdapter) ProfileSummariesByIDs(ctx context.Context, q interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}, ids []string) (map[string]admin.H1ProfileSummary, error) {
	rows, err := profile.ProfileSummariesByIDs(ctx, q.(profile.AdminQueryer), ids)
	if err != nil {
		return nil, err
	}
	billMap, err := billing.AccountBillingSummariesByIDs(ctx, q.(billing.AdminQueryer), ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]admin.H1ProfileSummary, len(rows))
	for id, s := range rows {
		if b, ok := billMap[id]; ok {
			s.PlanID = b.PlanID
			s.SubStatus = b.SubStatus
			s.BillingInterval = b.BillingInterval
			s.BillingPriceBook = b.BillingPriceBook
			s.StripeCustomerID = b.StripeCustomerID
			s.StripeSubID = b.StripeSubID
			s.CurrentPeriodEnd = b.CurrentPeriodEnd
			s.PastDueSince = b.PastDueSince
		}
		out[id] = toH1ProfileSummary(s)
	}
	return out, nil
}

func (a adminProfileAdapter) GetProfileBillingState(ctx context.Context, tx pgx.Tx, profileID string) (string, string, string, *time.Time, error) {
	email, _, err := profile.GetProfileEmailLower(ctx, tx, profileID)
	if err != nil {
		return "", "", "", nil, err
	}
	planID, status, periodEnd, err := billing.GetAccountBillingState(ctx, tx, profileID)
	if err != nil {
		return "", "", "", nil, err
	}
	return email, planID, status, periodEnd, nil
}

func (a adminProfileAdapter) ApplyCompBillingTx(ctx context.Context, tx pgx.Tx, profileID, planID string, until time.Time) error {
	return billing.ApplyCompBillingTx(ctx, tx, profileID, planID, until)
}

func (a adminProfileAdapter) UpdateCompPeriodEndTx(ctx context.Context, tx pgx.Tx, profileID string, newEnd time.Time) error {
	return billing.UpdateCompPeriodEndTx(ctx, tx, profileID, newEnd)
}

func (a adminProfileAdapter) EndCompBillingTx(ctx context.Context, tx pgx.Tx, profileID string) error {
	return billing.EndCompBillingTx(ctx, tx, profileID)
}

func (a adminProfileAdapter) BillingProfileAuditSnapshot(ctx context.Context, tx pgx.Tx, profileID string, lock bool) (json.RawMessage, bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, false, err
	}
	var exists bool
	if lock {
		_, _, exists, err = profile.LockAccountAdminMeta(ctx, tx, uid)
	} else {
		exists, err = profile.ProfileExists(ctx, tx, uid)
	}
	if err != nil || !exists {
		return nil, false, err
	}
	snap, _, err := billing.BillingAccountAuditSnapshot(ctx, tx, profileID, lock)
	return snap, err == nil, err
}

func (a adminProfileAdapter) GetProfileStripeBilling(ctx context.Context, tx pgx.Tx, profileID string) (string, string, error) {
	return billing.GetAccountStripeBilling(ctx, tx, profileID)
}

func (a adminProfileAdapter) UpdateProfileBillingOverrideTx(ctx context.Context, tx pgx.Tx, profileID, planID, status string, clearPeriodEnd bool, periodEnd *time.Time) error {
	return billing.UpdateAccountBillingOverrideTx(ctx, tx, profileID, planID, status, clearPeriodEnd, periodEnd)
}

func (a adminProfileAdapter) ClearProfileBillingTx(ctx context.Context, tx pgx.Tx, profileID string) error {
	return billing.ClearAccountBillingTx(ctx, tx, profileID)
}

func (a adminProfileAdapter) ListPastDueProfiles(ctx context.Context) ([]admin.H1ProfileSummary, error) {
	accounts, err := billing.ListPastDueAccounts(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	if len(accounts) == 0 {
		return []admin.H1ProfileSummary{}, nil
	}
	ids := make([]string, len(accounts))
	for i, acc := range accounts {
		ids[i] = acc.UserID
	}
	contacts, err := profile.NonAnonProfileContactsByIDs(ctx, a.db.Pool(), ids)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1ProfileSummary, 0, len(accounts))
	for _, acc := range accounts {
		c, ok := contacts[acc.UserID]
		if !ok {
			continue
		}
		out = append(out, admin.H1ProfileSummary{
			ID:               acc.UserID,
			Email:            c.Email,
			DisplayName:      c.DisplayName,
			PlanID:           acc.PlanID,
			SubStatus:        acc.SubStatus,
			BillingInterval:  acc.BillingInterval,
			StripeCustomerID: acc.StripeCustomerID,
			CurrentPeriodEnd: acc.CurrentPeriodEnd,
			PastDueSince:     acc.PastDueSince,
		})
	}
	return out, nil
}

func (a adminProfileAdapter) ListProfilesForMetrics(ctx context.Context) ([]admin.H1ProfileSummary, error) {
	rows, err := profile.ListProfilesForMetrics(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	billMap, err := billing.ListAccountsForMetrics(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1ProfileSummary, len(rows))
	for i, s := range rows {
		if b, ok := billMap[s.ID]; ok {
			s.PlanID = b.PlanID
			s.SubStatus = b.SubStatus
			s.BillingInterval = b.BillingInterval
			s.BillingPriceBook = b.BillingPriceBook
			s.CurrentPeriodEnd = b.CurrentPeriodEnd
		}
		out[i] = toH1ProfileSummary(s)
	}
	return out, nil
}

func (a adminProfileAdapter) QueryDashboardProfileCounts(ctx context.Context) (admin.H1DashboardProfileCounts, error) {
	c, err := profile.QueryDashboardIdentityCounts(ctx, a.db.Pool())
	if err != nil {
		return admin.H1DashboardProfileCounts{}, err
	}
	testIDs, anonIDs, err := profile.TestOrAnonUserIDs(ctx, a.db.Pool())
	if err != nil {
		return admin.H1DashboardProfileCounts{}, err
	}
	bc, err := billing.QueryDashboardBillingCounts(ctx, a.db.Pool(), testIDs, anonIDs)
	if err != nil {
		return admin.H1DashboardProfileCounts{}, err
	}
	return admin.H1DashboardProfileCounts{
		UsersTotal:   c.UsersTotal,
		UsersNew7d:   c.UsersNew7d,
		UsersPrev7d:  c.UsersPrev7d,
		Admins:       c.Admins,
		ReportAdmins: c.ReportAdmins,
		Starter:      bc.StarterPaid,
		Pro:          bc.ProPaid,
		ActivePaying: bc.ActiveSubCount,
	}, nil
}
