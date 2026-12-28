package mcp

import "time"

// Actor is the scope-neutral authenticated caller identity passed to MCP tool,
// resource, and prompt builders across Learn, Workspace, ERP, and Jobs.
type Actor struct {
	ID                 string            `json:"id"`
	DisplayName        string            `json:"display_name"`
	Email              string            `json:"email,omitempty"`
	Username           string            `json:"username,omitempty"`
	IsAdmin            bool              `json:"is_admin"`
	IsTest             bool              `json:"is_test,omitempty"`
	AdminRole          string            `json:"admin_role,omitempty"`
	AdminModules       map[string]string `json:"admin_modules,omitempty"`
	EmailVerifiedAt    *time.Time        `json:"email_verified_at,omitempty"`
	IsAnonymous        bool              `json:"is_anonymous"`
	PlanID             string            `json:"plan_id"`
	SubscriptionStatus string            `json:"subscription_status"`
	CurrentPeriodEnd   *time.Time        `json:"current_period_end,omitempty"`
	AccountStatus      string            `json:"account_status"`
	CreatedAt          time.Time         `json:"created_at"`
	UpdatedAt          time.Time         `json:"updated_at"`
}
