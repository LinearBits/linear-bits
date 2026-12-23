package app

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

var safeProfileSettingKeys = map[string]bool{
	"bio":               true,
	"headline":          true,
	"location":          true,
	"timezone":          true,
	"locale":            true,
	"website":           true,
	"github":            true,
	"linkedin":          true,
	"preferredLanguage": true,
	"preferred_lang":    true,
	"dailyGoalMinutes":  true,
	"experienceLevel":   true,
	"targetRole":        true,
	"theme":             true,
}

func filterSafeProfileSettings(raw json.RawMessage) map[string]any {
	if len(raw) == 0 {
		return nil
	}
	var all map[string]any
	if json.Unmarshal(raw, &all) != nil || len(all) == 0 {
		return nil
	}
	out := make(map[string]any)
	for k, v := range all {
		if !safeProfileSettingKeys[k] {
			continue
		}
		if s, ok := v.(string); ok {
			s = strings.TrimSpace(s)
			if s == "" {
				continue
			}
			out[k] = s
			continue
		}
		out[k] = v
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

type mcpProfileResponse struct {
	ID                 string         `json:"id"`
	DisplayName        string         `json:"displayName"`
	Username           string         `json:"username,omitempty"`
	Email              string         `json:"email,omitempty"`
	EmailVerified      bool           `json:"emailVerified"`
	IsAdmin            bool           `json:"isAdmin"`
	AdminRole          string         `json:"adminRole,omitempty"`
	AccountStatus      string         `json:"accountStatus"`
	PlanID             string         `json:"planId"`
	EffectivePlan      string         `json:"effectivePlan,omitempty"`
	SubscriptionStatus string         `json:"subscriptionStatus"`
	CurrentPeriodEnd   *time.Time     `json:"currentPeriodEnd,omitempty"`
	CompanyAccessUntil *time.Time     `json:"companyAccessUntil,omitempty"`
	XP                 int            `json:"xp"`
	Level              int            `json:"level"`
	CreatedAt          time.Time      `json:"createdAt"`
	EntitlementFlags   []string       `json:"entitlementFlags,omitempty"`
	Limits             map[string]int `json:"limits,omitempty"`
	Preferences        map[string]any `json:"preferences,omitempty"`
}

func (h platformMCP) profileTools(_ context.Context, p *jobcontract.Profile) []mcp.Tool {
	idProfile := profileFromContract(p)
	return []mcp.Tool{
		{
			Scope:       profileRead,
			Name:        "get_my_profile",
			Title:       "Read my account profile",
			Description: "Read your LinearBits account profile (name, username, email, verification status, account ID, roles, plan, entitlements, and safe preferences). Granting profile:read alongside jobs:read also unlocks contact details on get_resume.",
			InputSchema: mcp.Input(nil),
			Annotations: mcp.ReadOnly(),
			Run: func(rCtx context.Context, _ map[string]any) (any, error) {
				if !mcpSignedInProfile(idProfile) {
					return nil, mcp.UserError("Sign in required.")
				}
				profileData := idProfile
				if loader, ok := h.profileSettings.(interface {
					ProfileByID(context.Context, string) (*identitykit.Profile, error)
				}); ok {
					if full, err := loader.ProfileByID(rCtx, idProfile.ID); err == nil && full != nil {
						if full.IsAnonymous || full.AccountStatus == "suspended" {
							return nil, mcp.UserError("Sign in required.")
						}
						if full.EmailVerifiedAt == nil {
							full.EmailVerifiedAt = idProfile.EmailVerifiedAt
						}
						profileData = full
					}
				}
				resp := mcpProfileResponse{
					ID:                 profileData.ID,
					DisplayName:        profileData.DisplayName,
					Username:           profileData.Username,
					Email:              profileData.Email,
					EmailVerified:      profileData.EmailVerifiedAt != nil && !profileData.EmailVerifiedAt.IsZero(),
					IsAdmin:            profileData.IsAdmin,
					AdminRole:          profileData.AdminRole,
					AccountStatus:      profileData.AccountStatus,
					PlanID:             profileData.PlanID,
					SubscriptionStatus: profileData.SubscriptionStatus,
					CurrentPeriodEnd:   profileData.CurrentPeriodEnd,
					CompanyAccessUntil: profileData.CompanyAccessUntil,
					XP:                 profileData.XP,
					Level:              profileData.Level,
					CreatedAt:          profileData.CreatedAt,
				}
				if h.entitlements != nil {
					if resolved, err := h.entitlements.Resolve(rCtx, entitlementkit.ResolveOptions{
						ProfileID:          idProfile.ID,
						PlanID:             idProfile.PlanID,
						SubscriptionStatus: idProfile.SubscriptionStatus,
						CurrentPeriodEnd:   idProfile.CurrentPeriodEnd,
						IsAdmin:            idProfile.IsAdmin,
					}); err == nil && resolved != nil {
						resp.EffectivePlan = resolved.EffectivePlan
						for k, enabled := range resolved.Flags {
							if enabled {
								resp.EntitlementFlags = append(resp.EntitlementFlags, k)
							}
						}
						slices.Sort(resp.EntitlementFlags)
						if len(resolved.Limits) > 0 {
							resp.Limits = resolved.Limits
						}
					}
				}
				if h.profileSettings != nil {
					if raw, err := h.profileSettings.GetProfileSettings(rCtx, idProfile.ID); err == nil {
						resp.Preferences = filterSafeProfileSettings(raw)
					}
				}
				return resp, nil
			},
		},
	}
}
