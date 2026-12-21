package jobcontract

import "context"

// FeatureFlagKey identifies a Jobs release or module feature flag in Pad.
type FeatureFlagKey string

const (
	FlagJobs           FeatureFlagKey = "jobs"
	FlagJobsCustomers  FeatureFlagKey = "jobs_customers"
	FlagJobsResumes    FeatureFlagKey = "jobs_resumes"
	FlagJobsAiApply    FeatureFlagKey = "jobs_ai_apply"
	FlagJobsInbox      FeatureFlagKey = "jobs_inbox"
	FlagJobsInterviews FeatureFlagKey = "jobs_interviews"
	FlagJobsMarket     FeatureFlagKey = "jobs_market"
	FlagJobsWritingKit FeatureFlagKey = "jobs_writing_kit"
	FlagJobsHiring     FeatureFlagKey = "jobs_hiring"
	FlagJobsExtension  FeatureFlagKey = "jobs_extension"
	FlagJobsConnectors FeatureFlagKey = "jobs_connectors"

	// FlagTech is the Tech Encyclopedia, which explains skills on Jobs pages.
	FlagTech FeatureFlagKey = "tech"
)

// FeatureGate evaluates Pad release flags for Jobs routes and background loops.
type FeatureGate interface {
	Enabled(ctx context.Context, key FeatureFlagKey) bool
}

// FlagEnabled checks key against gate; a nil gate defaults to enabled for
// standalone unit tests, matching featureflags.Enabled.
func FlagEnabled(ctx context.Context, gate FeatureGate, key FeatureFlagKey) bool {
	if gate == nil {
		return true
	}
	return gate.Enabled(ctx, key)
}

// StaticGate is a focused-test FeatureGate where missing keys default to enabled.
type StaticGate map[FeatureFlagKey]bool

func (g StaticGate) Enabled(_ context.Context, key FeatureFlagKey) bool {
	if value, ok := g[key]; ok {
		return value
	}
	return true
}
