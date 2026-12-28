// Package extcontract defines stable, host-internal-free interfaces for
// out-of-tree Go extension modules so extension repositories never import
// github.com/LinearBits/linear-bits/internal/*.
package extcontract

import (
	"context"
	"io/fs"
	"net/http"

	"github.com/LinearBits/linear-bits/shared/mcp"
)

// Viewer identifies the authenticated caller resolved by the host session layer.
type Viewer struct {
	ID          string
	IsAnonymous bool
}

// SessionAuth resolves the request viewer from host HTTP session state.
type SessionAuth interface {
	ViewerFromRequest(ctx context.Context, r *http.Request) (Viewer, int, string)
}

// FeatureGateFn checks whether a runtime feature flag is enabled for ctx.
type FeatureGateFn func(ctx context.Context, key string) bool

// ProblemVerifiedEvent is delivered when a learner passes verification on a problem.
type ProblemVerifiedEvent struct {
	ProfileID string
	ProblemID string
	Language  string
}

// LessonCompletedEvent is delivered when a learner completes a course lesson.
type LessonCompletedEvent struct {
	ProfileID string
	LessonID  string
}

// LearningEventSubscriber allows extracted learning extensions to subscribe to
// core domain activity without depending on internal/platform/domainevents.
type LearningEventSubscriber interface {
	SubscribeProblemVerified(subscriber string, fn func(context.Context, ProblemVerifiedEvent))
	SubscribeLessonCompleted(subscriber string, fn func(context.Context, LessonCompletedEvent))
}

// EventEnvelope carries a generic topic-based domain event to extensions.
type EventEnvelope struct {
	Topic     string
	ActorID   string
	EntityID  string
	Payload   map[string]any
}

// EventSubscriber is an optional interface for extensions subscribing to
// arbitrary platform topics beyond learning events.
type EventSubscriber interface {
	Topics() []string
	HandleEvent(ctx context.Context, ev EventEnvelope)
}

// MigrationProvider is an optional interface allowing extensions to ship and
// own their own SQL migrations directory (`<module>/*.sql`).
type MigrationProvider interface {
	MigrationModule() string
	Migrations() fs.FS
}

// PrivacyTableRule describes how GDPR erasure/export handles one table owned by
// an extension module.
type PrivacyTableRule struct {
	Table       string
	OwnerColumn string
	Action      string // "delete", "anonymize", "ignore"
	ExportKey   string
	ExportSQL   string
}

// PrivacyProvider is an optional interface allowing extensions to declare their
// own GDPR erasure and portability rules without editing core domain packages.
type PrivacyProvider interface {
	PrivacyTables() []PrivacyTableRule
}

// FlagSpec describes a feature flag owned by an extension module.
type FlagSpec struct {
	Key            string
	Label          string
	Description    string
	DefaultEnabled bool
}

// FlagProvider is an optional interface allowing extensions to declare flags.
type FlagProvider interface {
	FeatureFlags() []FlagSpec
}

// EntitlementChecker allows extensions to check plan entitlements without
// importing core billing/entitlement packages.
type EntitlementChecker interface {
	HasEntitlement(ctx context.Context, profileID, flag string) bool
}

// MCPProvider is an optional interface allowing extensions to contribute tools
// to the platform MCP server.
type MCPProvider interface {
	MCPTools(ctx context.Context, actor *mcp.Actor) []mcp.Tool
}

// SearchHit is one ranked search result contributed by a module implementing app.SearchableModule.
type SearchHit struct {
	Kind     string
	Category string
	ID       string
	Title    string
	Subtitle string
	URL      string
	Score    float64
}

// NotificationInput is a cross-module notification payload published into platform.notifications.
type NotificationInput struct {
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

// NotificationEventSpec declares one toggleable preference event exposed in NotificationCenter.
type NotificationEventSpec struct {
	Event          string `json:"event"`
	Label          string `json:"label"`
	Description    string `json:"description,omitempty"`
	DefaultEnabled bool   `json:"defaultEnabled"`
}

// NotificationSourceSpec declares a module's notification source metadata and events.
type NotificationSourceSpec struct {
	Module string                  `json:"module"`
	Label  string                  `json:"label"`
	Events []NotificationEventSpec `json:"events,omitempty"`
}

// Notifier publishes cross-module notifications into the unified Notification Center.
type Notifier interface {
	Notify(ctx context.Context, input NotificationInput) error
}
