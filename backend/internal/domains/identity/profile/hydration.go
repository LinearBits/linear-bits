package profile

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// RewardBalance holds XP and level from learn.learner_profiles.
type RewardBalance struct {
	XP    int
	Level int
}

// AccountBillingView carries billing fields hydrated onto identitykit.Profile
// from commerce/billing (billing.accounts).
type AccountBillingView struct {
	PlanID             string
	SubscriptionStatus string
	CurrentPeriodEnd   *time.Time
	CompanyAccessUntil *time.Time
}

// AccountHydrators optionally enrich loaded profiles with cross-domain fields
// owned by billing, learning, and collab.
type AccountHydrators struct {
	LoadBilling    func(ctx context.Context, userIDs []string) (map[string]AccountBillingView, error)
	LoadLearning   func(ctx context.Context, userIDs []string) (map[string]RewardBalance, error)
	LoadRoomCodes  func(ctx context.Context, userIDs []string) (map[string]string, error)
	EnsureRoomCode func(ctx context.Context, userID string) (string, error)
}

// WithAccountHydrators wires optional cross-domain profile hydrators.
func WithAccountHydrators(hydrators AccountHydrators) RepositoryOption {
	return func(r *Repository) {
		r.hydrators = hydrators
	}
}

func (r *Repository) ensureRoomCode(ctx context.Context, p *identitykit.Profile) error {
	if r == nil || p == nil || p.ID == "" || p.PersonalRoomCode != "" || r.hydrators.EnsureRoomCode == nil {
		return nil
	}
	code, err := r.hydrators.EnsureRoomCode(ctx, p.ID)
	if err != nil {
		return err
	}
	p.PersonalRoomCode = code
	return nil
}

func (r *Repository) hydrateProfile(ctx context.Context, p *identitykit.Profile) error {
	if p == nil {
		return nil
	}
	if err := r.hydrateProfiles(ctx, []*identitykit.Profile{p}); err != nil {
		return err
	}
	if p.PersonalRoomCode == "" {
		return r.ensureRoomCode(ctx, p)
	}
	return nil
}

func (r *Repository) hydrateProfiles(ctx context.Context, profiles []*identitykit.Profile) error {
	if r == nil || len(profiles) == 0 {
		return nil
	}
	ids := make([]string, 0, len(profiles))
	seen := make(map[string]struct{}, len(profiles))
	for _, p := range profiles {
		if p == nil || p.ID == "" {
			continue
		}
		if _, ok := seen[p.ID]; ok {
			continue
		}
		seen[p.ID] = struct{}{}
		ids = append(ids, p.ID)
	}
	if len(ids) == 0 {
		return nil
	}
	if r.hydrators.LoadBilling != nil {
		views, err := r.hydrators.LoadBilling(ctx, ids)
		if err != nil {
			return err
		}
		now := time.Now().UTC()
		for _, p := range profiles {
			if p == nil {
				continue
			}
			v, ok := views[p.ID]
			if !ok {
				continue
			}
			p.PlanID = normalizePlanID(v.PlanID)
			p.SubscriptionStatus = normalizeSubscriptionStatus(v.SubscriptionStatus)
			if v.CurrentPeriodEnd != nil {
				t := *v.CurrentPeriodEnd
				p.CurrentPeriodEnd = &t
			}
			if v.CompanyAccessUntil != nil {
				applyCompanySeat(p, *v.CompanyAccessUntil, now)
			}
		}
	}
	if r.hydrators.LoadLearning != nil {
		balances, err := r.hydrators.LoadLearning(ctx, ids)
		if err != nil {
			return err
		}
		for _, p := range profiles {
			if p == nil {
				continue
			}
			if b, ok := balances[p.ID]; ok {
				p.XP = b.XP
				p.Level = b.Level
			}
		}
	}
	if r.hydrators.LoadRoomCodes != nil {
		codes, err := r.hydrators.LoadRoomCodes(ctx, ids)
		if err != nil {
			return err
		}
		for _, p := range profiles {
			if p == nil {
				continue
			}
			if code, ok := codes[p.ID]; ok {
				p.PersonalRoomCode = code
			}
		}
	}
	return nil
}
