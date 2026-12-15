// Package aikit is the AI-provider contract every domain that calls a model
// shares: the provider catalog, a member's stored credential and per-feature
// routes, the platform AI settings and usage stats, and
// ResolveAIFeatureClient, which picks the client for a feature from those.
// It holds no storage; domains/identity/profile keeps the integration rows
// and satisfies the lookup interfaces here.
package aikit
