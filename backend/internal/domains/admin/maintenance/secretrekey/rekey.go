package secretrekey

import (
	"context"
	"fmt"

	sharedcrypto "github.com/LinearBits/linear-bits/shared/crypto"
)

type Target string

const (
	TargetProfiles Target = "profiles.openai_api_key_enc"
	TargetAI       Target = "profile_ai_integrations.api_key_enc"
	TargetStorage  Target = "profile_storage_integrations.credentials_enc"
	// AI Apply's per-candidate default site password and the per-site account
	// passwords it signs up with (migration 382, linear_job schema).
	//nolint:gosec // G101: table.column identifier, not a credential.
	TargetAIApplyDefaultPassword Target = "jobtrace_ai_apply_settings.site_password_enc"
	TargetAIApplySiteAccounts    Target = "jobtrace_site_accounts.password_enc"
	// Scheduling's calendar grants, one per profile and calendar provider.
	TargetCalendarConnections Target = "calendly_calendar_connections.credentials_enc"
	// External MCP server bearer/header secrets encrypted per profile.
	TargetMCPExternalServers Target = "mcp_external_servers.secret_enc"
)

var targets = []Target{
	TargetProfiles,
	TargetAI,
	TargetStorage,
	TargetAIApplyDefaultPassword,
	TargetAIApplySiteAccounts,
	TargetCalendarConnections,
	TargetMCPExternalServers,
}

// Cursor and Record key every target by (profile id, Provider). Provider is
// the integration provider, the AI Apply site key, or empty for one-per-profile
// columns.
type Cursor struct {
	ProfileID string
	Provider  string
	Valid     bool
}

type Record struct {
	ProfileID string
	Provider  string
	Encrypted []byte
}

type BatchResult struct {
	Scanned     int64
	Reencrypted int64
	Unchanged   int64
	Next        Cursor
	Done        bool
}

type Summary struct {
	Target      Target
	Batches     int64
	Scanned     int64
	Reencrypted int64
	Unchanged   int64
}

type RewriteFunc func(Record) ([]byte, bool, error)

type BatchStore interface {
	RewriteBatch(context.Context, Target, Cursor, int, RewriteFunc) (BatchResult, error)
}

type Runner struct {
	store           BatchStore
	batchSize       int
	reencryptScoped func([]byte, string) ([]byte, bool, error)
}

func NewRunner(store BatchStore, batchSize int) (*Runner, error) {
	if store == nil {
		return nil, fmt.Errorf("secret re-encryption store is required")
	}
	if batchSize < 1 || batchSize > 1000 {
		return nil, fmt.Errorf("batch size must be between 1 and 1000")
	}
	return &Runner{
		store:           store,
		batchSize:       batchSize,
		reencryptScoped: sharedcrypto.ReencryptSecretScoped,
	}, nil
}

func (r *Runner) Run(ctx context.Context) ([]Summary, error) {
	summaries := make([]Summary, 0, len(targets))
	for _, target := range targets {
		summary, err := r.runTarget(ctx, target)
		if err != nil {
			return nil, fmt.Errorf("rewrite %s: %w", target, err)
		}
		summaries = append(summaries, summary)
	}
	return summaries, nil
}

func (r *Runner) runTarget(ctx context.Context, target Target) (Summary, error) {
	summary := Summary{Target: target}
	var cursor Cursor
	for {
		result, err := r.store.RewriteBatch(ctx, target, cursor, r.batchSize, r.rewriteFor(target))
		if err != nil {
			return Summary{}, err
		}
		if result.Scanned > 0 {
			summary.Batches++
		}
		summary.Scanned += result.Scanned
		summary.Reencrypted += result.Reencrypted
		summary.Unchanged += result.Unchanged
		if result.Done {
			return summary, nil
		}
		if !result.Next.Valid {
			return Summary{}, fmt.Errorf("batch did not advance")
		}
		cursor = result.Next
	}
}

func (r *Runner) rewriteFor(target Target) RewriteFunc {
	scope := scopeFor(target)
	if scope == nil {
		return func(Record) ([]byte, bool, error) {
			return nil, false, fmt.Errorf("missing secret scope for target %s", target)
		}
	}
	return func(record Record) ([]byte, bool, error) {
		return r.reencryptScoped(record.Encrypted, scope(record))
	}
}

// scopeFor returns the additional-data scope a target is encrypted under.
// Each scope must match its writer byte for byte.
func scopeFor(target Target) func(Record) string {
	switch target {
	case TargetProfiles:
		return func(record Record) string { return aiCredentialScope(record.ProfileID, "openai") }
	case TargetAI:
		return func(record Record) string { return aiCredentialScope(record.ProfileID, record.Provider) }
	case TargetStorage:
		return func(record Record) string { return storageCredentialScope(record.ProfileID, record.Provider) }
	case TargetAIApplyDefaultPassword:
		return func(record Record) string { return aiApplyDefaultPasswordScope(record.ProfileID) }
	case TargetAIApplySiteAccounts:
		return func(record Record) string { return aiApplySiteAccountScope(record.ProfileID, record.Provider) }
	case TargetCalendarConnections:
		return func(record Record) string { return calendarCredentialScope(record.ProfileID, record.Provider) }
	case TargetMCPExternalServers:
		return func(record Record) string { return mcpExternalServerSecretScope(record.ProfileID) }
	default:
		return nil
	}
}

// aiCredentialScope mirrors profile.aiCredentialScope.
func aiCredentialScope(profileID, provider string) string {
	return "profile/" + profileID + "/ai/" + provider
}

// storageCredentialScope mirrors profile.storageCredentialScope.
func storageCredentialScope(profileID, provider string) string {
	return "profile/" + profileID + "/storage/" + provider
}

// aiApplyDefaultPasswordScope mirrors jobs.AIApplySitePasswordScope.
func aiApplyDefaultPasswordScope(profileID string) string {
	return "jobs/ai-apply/" + profileID + "/default-password"
}

// aiApplySiteAccountScope mirrors jobs.AIApplySiteAccountScope.
func aiApplySiteAccountScope(profileID, siteKey string) string {
	return "jobs/ai-apply/" + profileID + "/site/" + siteKey
}

// calendarCredentialScope mirrors calendly.calendarCredentialScope.
func calendarCredentialScope(profileID, provider string) string {
	return "calendly/" + profileID + "/" + provider + "-calendar"
}

// mcpExternalServerSecretScope mirrors mcp.externalServerSecretScope.
func mcpExternalServerSecretScope(profileID string) string {
	return profileID + "/mcp_external_server"
}
