package admin

import (
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type usersListResponse struct {
	Rows  []identitykit.Profile `json:"rows"`
	Total int                   `json:"total"`
}

type userBillingFallbackResponse struct {
	PlanID             string     `json:"plan_id"`
	SubscriptionStatus string     `json:"subscription_status"`
	CurrentPeriodEnd   *time.Time `json:"current_period_end"`
}

type anonymizeUserResponse struct {
	OK                bool `json:"ok"`
	SubscriptionEnded bool `json:"subscription_ended"`
}

type userActivityListResponse struct {
	Rows []auditRow `json:"rows"`
}

type forceLogoutResponse struct {
	OK                        bool  `json:"ok"`
	ConnectedAppTokensRevoked int64 `json:"connected_app_tokens_revoked"`
}

type xpAdjustResponse struct {
	XP       int  `json:"xp"`
	Replayed bool `json:"replayed"`
}

type userSessionsListResponse struct {
	Rows []userSession `json:"rows"`
}

type revokeUserSessionResponse struct {
	OK      bool `json:"ok"`
	Current bool `json:"current"`
}

type compActiveResponse struct {
	OK           bool   `json:"ok"`
	ID           string `json:"id"`
	Status       string `json:"status"`
	Applied      bool   `json:"applied"`
	GrantedUntil string `json:"granted_until"`
	Message      string `json:"message"`
}

type compPendingResponse struct {
	OK      bool   `json:"ok"`
	ID      string `json:"id"`
	Status  string `json:"status"`
	Applied bool   `json:"applied"`
	Message string `json:"message"`
}

type compResendResponse struct {
	OK        bool   `json:"ok"`
	ID        string `json:"id"`
	Status    string `json:"status"`
	ExpiresAt string `json:"expires_at"`
	Message   string `json:"message"`
}

type compsListResponse struct {
	Comps []compRow `json:"comps"`
	Total int       `json:"total"`
	Live  int       `json:"live"`
}

type compWithdrawResponse struct {
	OK           bool   `json:"ok"`
	Message      string `json:"message"`
	RevokedCount int    `json:"revoked_count"`
}

type compPreviewResponse struct {
	PlanID        string `json:"plan_id"`
	PlanName      string `json:"plan_name"`
	Duration      string `json:"duration"`
	DurationLabel string `json:"duration_label"`
	Note          string `json:"note"`
}

type compRedeemResponse struct {
	OK            bool   `json:"ok"`
	PlanID        string `json:"plan_id"`
	PlanName      string `json:"plan_name"`
	DurationLabel string `json:"duration_label"`
	GrantedUntil  string `json:"granted_until"`
}

type promoCodesListResponse struct {
	Items []promoCodeRow `json:"items"`
	Total int            `json:"total"`
}

type promoRedemptionsListResponse struct {
	Items []promoRedemptionRow `json:"items"`
	Total int                  `json:"total"`
}

type promoOverviewResponse struct {
	Days   int                `json:"days"`
	Stats  promoStats         `json:"stats"`
	Series []promoSeriesPoint `json:"series"`
}

type referralClaimsListResponse struct {
	Items []referralClaimRow `json:"items"`
	Total int                `json:"total"`
}
