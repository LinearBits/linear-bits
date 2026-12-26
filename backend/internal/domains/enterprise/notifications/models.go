// Package notifications serves the unified cross-module Notification & Activity
// Center backed by platform.notifications and platform.notification_preferences.
package notifications

import (
	"regexp"
	"strings"
	"time"
)

// ValidSourceModules enumerates the built-in module sources stored in
// platform.notifications.source_module. Dynamic extension modules matching
// SourceModulePattern are also accepted.
var ValidSourceModules = map[string]bool{
	"erp":      true,
	"learn":    true,
	"jobs":     true,
	"bookings": true,
	"support":  true,
	"billing":  true,
	"collab":   true,
	"system":   true,
}

// SourceModulePattern matches valid lowercase kebab/snake module identifiers.
var SourceModulePattern = regexp.MustCompile(`^[a-z][a-z0-9_-]{0,48}$`)

// IsValidSourceModule reports whether raw is a built-in or valid dynamic module ID.
func IsValidSourceModule(raw string) bool {
	s := strings.ToLower(strings.TrimSpace(raw))
	if s == "" {
		return false
	}
	return ValidSourceModules[s] || SourceModulePattern.MatchString(s)
}

// Notification is one activity or alert item in the unified inbox.
type Notification struct {
	ID           string         `json:"id"`
	TenantID     string         `json:"tenantId"`
	CompanyID    string         `json:"companyId,omitempty"`
	ProfileID    string         `json:"profileId"`
	SourceModule string         `json:"sourceModule"`
	EventType    string         `json:"eventType"`
	Title        string         `json:"title"`
	Message      string         `json:"message"`
	Type         string         `json:"type,omitempty"`
	Priority     string         `json:"priority,omitempty"`
	IsRead       bool           `json:"isRead"`
	ReadAt       *time.Time     `json:"readAt,omitempty"`
	ActionURL    string         `json:"actionUrl,omitempty"`
	EntityType   string         `json:"entityType,omitempty"`
	EntityID     string         `json:"entityId,omitempty"`
	EntityName   string         `json:"entityName,omitempty"`
	Metadata     map[string]any `json:"metadata,omitempty"`
	CreatedAt    time.Time      `json:"createdAt"`
}

// CreateInput describes a new unified notification to record.
type CreateInput struct {
	TenantID     string
	CompanyID    string
	ProfileID    string
	SourceModule string
	EventType    string
	DedupeKey    string
	Title        string
	Message      string
	Type         string
	Priority     string
	ActionURL    string
	EntityType   string
	EntityID     string
	EntityName   string
	Metadata     map[string]any
}

// ListFilter scopes GET /api/notifications.
type ListFilter struct {
	SourceModule string
	Scope        string
	UnreadOnly   bool
	Limit        int
	Offset       int
}

// NotificationMatchesScope reports whether a notification source module belongs
// to the requested product mode scope ('erp', 'jobs', 'learn', or '' / 'all').
func NotificationMatchesScope(sourceModule, scope string) bool {
	s := strings.ToLower(strings.TrimSpace(sourceModule))
	switch strings.ToLower(strings.TrimSpace(scope)) {
	case "", "all":
		return true
	case "erp":
		return s == "erp" || s == "billing" || s == "support" || s == "system"
	case "jobs":
		return s == "jobs" || s == "system"
	case "learn":
		return s != "erp" && s != "jobs"
	default:
		return true
	}
}

// ListResult bundles a page of notifications with totals.
type ListResult struct {
	Notifications []Notification `json:"notifications"`
	UnreadCount   int            `json:"unreadCount"`
	Total         int            `json:"total"`
}

// unreadCountResponse is GET /api/notifications?count_only=true.
type unreadCountResponse struct {
	UnreadCount int `json:"unreadCount"`
}

// Preference describes one user notification preference rule.
type Preference struct {
	ID        string    `json:"id,omitempty"`
	Workspace string    `json:"workspace"`
	Event     string    `json:"event"`
	Channel   string    `json:"channel"`
	Cadence   string    `json:"cadence"`
	Enabled   bool      `json:"enabled"`
	Timezone  string    `json:"timezone,omitempty"`
	UpdatedAt time.Time `json:"updatedAt,omitempty"`
}
