package internalapi

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/learncontract"
)

type learnBillingAdapter struct {
	database    *database.DB
	engine      *entitlement.Engine
	profileRepo *profile.Repository
}

func (a learnBillingAdapter) LoadCatalog(ctx context.Context, includeInactive bool) (*learncontract.EntitlementCatalogSnapshot, error) {
	snap, err := billing.NewCatalogStore(a.database).LoadCatalog(ctx, includeInactive)
	if err != nil || snap == nil {
		return nil, err
	}
	// JSON tags match identically across entitlementkit and learncontract.
	raw, err := json.Marshal(struct {
		Version             string                              `json:"version"`
		LoadedAt            time.Time                           `json:"loaded_at"`
		Services            []entitlementkit.Service            `json:"services"`
		Entitlements        map[string]entitlementkit.EntitlementDef `json:"entitlements"`
		Plans               map[string]entitlementkit.Plan      `json:"plans"`
		PlanPriceAliases    map[string]string                   `json:"plan_price_aliases,omitempty"`
		PlanPriceAliasBooks map[string]string                   `json:"plan_price_alias_books,omitempty"`
		PriceBookCountries  map[string]map[string]bool          `json:"price_book_countries,omitempty"`
		PlanOrder           []string                            `json:"plan_order"`
		Offers              map[string]entitlementkit.Offer     `json:"offers"`
		GrantRules          []entitlementkit.GrantRule          `json:"grant_rules"`
		Paywalls            map[string]entitlementkit.Paywall   `json:"paywalls"`
		TokenPrices         map[string]entitlementkit.TokenPrice `json:"token_prices"`
	}{
		Version:             snap.Version,
		LoadedAt:            snap.LoadedAt,
		Services:            snap.Services,
		Entitlements:        snap.Entitlements,
		Plans:               snap.Plans,
		PlanPriceAliases:    snap.PlanPriceAliases,
		PlanPriceAliasBooks: snap.PlanPriceAliasBooks,
		PriceBookCountries:  snap.PriceBookCountries,
		PlanOrder:           snap.PlanOrder,
		Offers:              snap.Offers,
		GrantRules:          snap.GrantRules,
		Paywalls:            snap.Paywalls,
		TokenPrices:         snap.TokenPrices,
	})
	if err != nil {
		return nil, err
	}
	var out learncontract.EntitlementCatalogSnapshot
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (a learnBillingAdapter) LoadTokenPricesAll(ctx context.Context) ([]learncontract.EntitlementTokenPriceDTO, error) {
	rows, err := billing.NewCatalogStore(a.database).LoadTokenPricesAll(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]learncontract.EntitlementTokenPriceDTO, len(rows))
	for i, r := range rows {
		out[i] = learncontract.EntitlementTokenPriceDTO{
			ActionKey: r.ActionKey, TargetKind: r.TargetKind, Cost: r.Cost,
			DisplayName: r.DisplayName, Description: r.Description, Active: r.Active,
		}
	}
	return out, nil
}

func (a learnBillingAdapter) AllTokenPriceActionKeys(ctx context.Context) ([]string, error) {
	return billing.NewCatalogStore(a.database).AllTokenPriceActionKeys(ctx, a.database.Pool())
}

func toEntOpts(opts learncontract.EntitlementResolveOptions) entitlementkit.ResolveOptions {
	return entitlementkit.ResolveOptions{
		ProfileID:          opts.ProfileID,
		PlanID:             opts.PlanID,
		SubscriptionStatus: opts.SubscriptionStatus,
		CurrentPeriodEnd:   opts.CurrentPeriodEnd,
		IsAdmin:            opts.IsAdmin,
	}
}

func (a learnBillingAdapter) hydrateEntOpts(ctx context.Context, opts learncontract.EntitlementResolveOptions) (entitlementkit.ResolveOptions, error) {
	resolved := toEntOpts(opts)
	if a.profileRepo == nil || resolved.ProfileID == "" || resolved.PlanID != "" || resolved.SubscriptionStatus != "" || resolved.IsAdmin {
		return resolved, nil
	}
	prof, err := a.profileRepo.ProfileByID(ctx, resolved.ProfileID)
	if err != nil {
		return entitlementkit.ResolveOptions{}, err
	}
	if prof == nil {
		return resolved, nil
	}
	resolved.PlanID = prof.PlanID
	resolved.SubscriptionStatus = prof.SubscriptionStatus
	resolved.CurrentPeriodEnd = prof.CurrentPeriodEnd
	resolved.IsAdmin = prof.HasStaffEntitlements()
	return resolved, nil
}

func (a learnBillingAdapter) ResolveEntitlement(ctx context.Context, opts learncontract.EntitlementResolveOptions) (*learncontract.EntitlementResolved, error) {
	entOpts, err := a.hydrateEntOpts(ctx, opts)
	if err != nil {
		return nil, err
	}
	res, err := a.engine.Resolve(ctx, entOpts)
	if err != nil || res == nil {
		return nil, err
	}
	return &learncontract.EntitlementResolved{
		EffectivePlan:  res.EffectivePlan,
		Flags:          res.Flags,
		Limits:         res.Limits,
		Content:        res.Content,
		EarliestExpiry: res.EarliestExpiry,
	}, nil
}

func (a learnBillingAdapter) HasOfferAccess(ctx context.Context, profileID, offerID string) (bool, error) {
	return a.engine.HasOfferAccess(ctx, profileID, offerID), nil
}

func toAllowanceDTO(in entitlementkit.Allowance) learncontract.EntitlementAllowanceDTO {
	return learncontract.EntitlementAllowanceDTO{
		Key:       in.Key,
		Unlimited: in.Unlimited,
		Limit:     in.Limit,
		Remaining: in.Remaining,
		Period:    in.Period,
		ResetsAt:  in.ResetsAt,
		ChargedAt: in.ChargedAt,
		Replayed:  in.Replayed,
	}
}

func (a learnBillingAdapter) AllowanceFor(ctx context.Context, opts learncontract.EntitlementResolveOptions, meterKey string, now time.Time) (learncontract.EntitlementAllowanceDTO, bool, error) {
	al, known, err := a.engine.AllowanceFor(ctx, toEntOpts(opts), meterKey, now)
	return toAllowanceDTO(al), known, err
}

func (a learnBillingAdapter) AllowanceOffered(ctx context.Context, opts learncontract.EntitlementResolveOptions, meterKey string) (bool, error) {
	return a.engine.AllowanceOffered(ctx, toEntOpts(opts), meterKey)
}

func (a learnBillingAdapter) SpendAllowance(ctx context.Context, opts learncontract.EntitlementResolveOptions, meterKey string, amount int, reason, spendRef string, now time.Time) (learncontract.EntitlementAllowanceDTO, bool, bool, error) {
	al, allowed, known, err := a.engine.SpendAllowance(ctx, toEntOpts(opts), meterKey, amount, reason, spendRef, now)
	return toAllowanceDTO(al), allowed, known, err
}

func (a learnBillingAdapter) MeteredBalance(ctx context.Context, ownerID, key string, limit int, now time.Time) (int, error) {
	return a.engine.MeteredBalance(ctx, ownerID, key, limit, now)
}

func (a learnBillingAdapter) MeteredSpendWithReceipt(ctx context.Context, ownerID, key string, limit int, reason, ref string, now time.Time) (learncontract.EntitlementSpendReceiptDTO, error) {
	r, err := a.engine.MeteredSpendWithReceipt(ctx, ownerID, key, limit, reason, ref, now)
	return learncontract.EntitlementSpendReceiptDTO{
		OK: r.OK, Balance: r.Balance, ChargedAt: r.ChargedAt, Replayed: r.Replayed,
	}, err
}

func (a learnBillingAdapter) MeterChargedAt(ctx context.Context, profileID, meterKey, reason, refID string) (time.Time, bool, error) {
	return a.engine.MeterChargedAt(ctx, profileID, meterKey, reason, refID)
}

func (a learnBillingAdapter) RefundMeter(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (int, error) {
	return a.engine.Refund(ctx, profileID, meterKey, amount, reason, refID)
}

func toTokenStateDTO(s entitlementkit.TokenState) learncontract.TokenStateDTO {
	return learncontract.TokenStateDTO{
		Balance: s.Balance, Allowance: s.Allowance, Cap: s.Cap,
		PeriodRef: s.PeriodRef, PeriodEnd: s.PeriodEnd, Unlimited: s.Unlimited,
	}
}

func toTokenSpendResultDTO(r entitlementkit.TokenSpendResult) learncontract.TokenSpendResultDTO {
	return learncontract.TokenSpendResultDTO{
		Unlimited: r.Unlimited, AlreadyUnlocked: r.AlreadyUnlocked, Balance: r.Balance,
		Cost: r.Cost, Allowance: r.Allowance, PeriodEnd: r.PeriodEnd,
		ChargedAt: r.ChargedAt, ExpiresAt: r.ExpiresAt,
	}
}

func (a learnBillingAdapter) TokenStateFor(ctx context.Context, opts learncontract.EntitlementResolveOptions) (learncontract.TokenStateDTO, error) {
	s, err := a.engine.TokenStateFor(ctx, toEntOpts(opts))
	return toTokenStateDTO(s), err
}

func (a learnBillingAdapter) TokenWalletFor(ctx context.Context, opts learncontract.EntitlementResolveOptions) (learncontract.TokenWalletDTO, error) {
	w, err := a.engine.TokenWalletFor(ctx, toEntOpts(opts))
	if err != nil {
		return learncontract.TokenWalletDTO{}, err
	}
	out := learncontract.TokenWalletDTO{
		State:   toTokenStateDTO(w.State),
		Unlocks: make([]learncontract.TokenUnlockDTO, len(w.Unlocks)),
	}
	for i, u := range w.Unlocks {
		out.Unlocks[i] = learncontract.TokenUnlockDTO{
			ActionKey: u.ActionKey, TargetKind: u.TargetKind, TargetID: u.TargetID, ExpiresAt: u.ExpiresAt,
		}
	}
	if w.Usage != nil {
		actions := make([]learncontract.TokenUsageActionDTO, len(w.Usage.Actions))
		for i, ac := range w.Usage.Actions {
			actions[i] = learncontract.TokenUsageActionDTO{ActionKey: ac.ActionKey, Count: ac.Count, Tokens: ac.Tokens}
		}
		out.Usage = &learncontract.TokenUsageDTO{
			Spent: w.Usage.Spent, FirstSpendAt: w.Usage.FirstSpendAt, Actions: actions,
		}
	}
	return out, nil
}

func (a learnBillingAdapter) TokenUsageFor(ctx context.Context, profileID, periodRef string) (learncontract.TokenUsageDTO, error) {
	u, err := a.engine.TokenUsageFor(ctx, profileID, periodRef)
	if err != nil {
		return learncontract.TokenUsageDTO{}, err
	}
	actions := make([]learncontract.TokenUsageActionDTO, len(u.Actions))
	for i, ac := range u.Actions {
		actions[i] = learncontract.TokenUsageActionDTO{ActionKey: ac.ActionKey, Count: ac.Count, Tokens: ac.Tokens}
	}
	return learncontract.TokenUsageDTO{Spent: u.Spent, FirstSpendAt: u.FirstSpendAt, Actions: actions}, nil
}

func (a learnBillingAdapter) SpendForUnlock(ctx context.Context, opts learncontract.EntitlementResolveOptions, actionKey, targetID string, expectedCost *int) (learncontract.TokenSpendResultDTO, error) {
	var args []int
	if expectedCost != nil {
		args = append(args, *expectedCost)
	}
	r, err := a.engine.SpendForUnlock(ctx, toEntOpts(opts), actionKey, targetID, args...)
	return toTokenSpendResultDTO(r), err
}

func (a learnBillingAdapter) SpendForAction(ctx context.Context, opts learncontract.EntitlementResolveOptions, actionKey, usageRef string) (learncontract.TokenSpendResultDTO, error) {
	r, err := a.engine.SpendForAction(ctx, toEntOpts(opts), actionKey, usageRef)
	return toTokenSpendResultDTO(r), err
}

func (a learnBillingAdapter) HasTokenUnlock(ctx context.Context, profileID, targetKind, targetID string) (bool, time.Time, error) {
	rows, err := a.engine.ListTokenUnlocks(ctx, profileID)
	if err != nil {
		return false, time.Time{}, err
	}
	var (
		found bool
		best  time.Time
	)
	for _, u := range rows {
		if u.TargetKind != targetKind || u.TargetID != targetID {
			continue
		}
		if u.ExpiresAt.IsZero() {
			return true, time.Time{}, nil
		}
		if !found || u.ExpiresAt.After(best) {
			found = true
			best = u.ExpiresAt
		}
	}
	return found, best, nil
}

func (a learnBillingAdapter) ListTokenUnlocks(ctx context.Context, profileID string) ([]learncontract.TokenUnlockDTO, error) {
	rows, err := a.engine.ListTokenUnlocks(ctx, profileID)
	if err != nil {
		return nil, err
	}
	out := make([]learncontract.TokenUnlockDTO, len(rows))
	for i, u := range rows {
		out[i] = learncontract.TokenUnlockDTO{
			ActionKey: u.ActionKey, TargetKind: u.TargetKind, TargetID: u.TargetID, ExpiresAt: u.ExpiresAt,
		}
	}
	return out, nil
}

func (a learnBillingAdapter) EnsureProblemPlanPaywall(ctx context.Context, problemID string) error {
	tx, err := a.database.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := billing.EnsureProblemPlanPaywallTx(ctx, tx, problemID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (a learnBillingAdapter) DeleteProblemPlanPaywall(ctx context.Context, problemID string) error {
	tx, err := a.database.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := billing.DeleteProblemPlanPaywallTx(ctx, tx, problemID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (a learnBillingAdapter) ListCanceledProProfiles(ctx context.Context, before time.Time, heldIDs []string, limit int) ([]string, error) {
	return billing.ListCanceledProProfiles(ctx, a.database.Pool(), before, heldIDs, limit)
}

func (a learnBillingAdapter) ListQuotaExhaustedProfiles(ctx context.Context, now time.Time, heldIDs []string, limit int) ([]string, error) {
	return entitlement.ListQuotaExhaustedProfiles(ctx, a.database.Pool(), now, heldIDs, limit)
}

func (a learnBillingAdapter) ListYearOfferProfileCandidates(ctx context.Context, now time.Time, held []string, limit int) ([]learncontract.DripProfile, error) {
	ids, err := billing.ListWeeklyProRenewalUserIDs(ctx, a.database.Pool(), now, held, limit)
	if err != nil || len(ids) == 0 {
		return []learncontract.DripProfile{}, err
	}
	rows, err := a.profileRepo.FilterDripEligibleCandidatesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make([]learncontract.DripProfile, len(rows))
	for i, r := range rows {
		out[i] = learncontract.DripProfile{
			ID: r.ID, Email: r.Email, DisplayName: r.DisplayName,
			EmailVerifiedAt: r.EmailVerifiedAt, IsAnonymous: r.IsAnonymous, AccountStatus: r.AccountStatus,
		}
	}
	return out, nil
}

func (a learnBillingAdapter) GetSiteConfigValue(ctx context.Context, key string) ([]byte, bool, error) {
	return auth.LoadSiteConfigValue(ctx, a.database.Pool(), key)
}

func (a learnBillingAdapter) IdentitySummariesByIDs(ctx context.Context, ids []string) (map[string]learncontract.IdentitySummaryDTO, error) {
	rows, err := a.profileRepo.ProfileSummariesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learncontract.IdentitySummaryDTO, len(rows))
	for id, r := range rows {
		out[id] = learncontract.IdentitySummaryDTO{
			ID:          r.ID,
			DisplayName: r.DisplayName,
			AvatarSeed:  r.AvatarSeed,
			IsAnonymous: r.IsAnonymous,
		}
	}
	return out, nil
}

func (a learnBillingAdapter) ProfileAnonymousStatus(ctx context.Context, id string) (bool, bool, error) {
	p, err := a.profileRepo.ProfileSummaryByID(ctx, id)
	if err != nil || p == nil {
		return false, false, err
	}
	return true, p.IsAnonymous, nil
}

func (a learnBillingAdapter) MLProfileRowsByIDs(ctx context.Context, ids []string) (map[string]learncontract.MLProfile, error) {
	rows, err := a.profileRepo.MLProfileRowsByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]learncontract.MLProfile, len(rows))
	for k, r := range rows {
		out[k] = learncontract.MLProfile{
			ID: r.ID, DisplayName: r.DisplayName, Email: r.Email, CreatedAt: r.CreatedAt,
			IsAnonymous: r.IsAnonymous, IsTest: r.IsTest, IsAdmin: r.IsAdmin, AdminRole: r.AdminRole,
		}
	}
	return out, nil
}

func (a learnBillingAdapter) MLRecentCreatedProfiles(ctx context.Context, since, asOf time.Time) (map[string]time.Time, error) {
	return a.profileRepo.MLRecentCreatedProfiles(ctx, since, asOf)
}

func (a learnBillingAdapter) MLDailySignupCounts(ctx context.Context, from, to time.Time) (map[string]float64, error) {
	return a.profileRepo.MLDailySignupCounts(ctx, from, to)
}

func classifyLearnTokenErr(err error) (string, string) {
	switch {
	case err == nil:
		return "", ""
	case errors.Is(err, entitlement.ErrTokenActionUnknown):
		return "token_action_unknown", err.Error()
	case errors.Is(err, entitlement.ErrInsufficientTokens):
		return "insufficient_tokens", err.Error()
	case errors.Is(err, entitlement.ErrTokenActionNotUnlock):
		return "token_action_not_unlock", err.Error()
	case errors.Is(err, entitlement.ErrTokenActionNotUsage):
		return "token_action_not_usage", err.Error()
	case errors.Is(err, entitlement.ErrTokenPriceChanged):
		return "token_price_changed", err.Error()
	case errors.Is(err, entitlement.ErrTokenExpectedCostInvalid):
		return "token_expected_cost_invalid", err.Error()
	case errors.Is(err, entitlement.ErrTokenUnlockRevoked):
		return "token_unlock_revoked", err.Error()
	default:
		return "", ""
	}
}
