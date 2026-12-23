package profile

var exportIdentityExempt = map[string]string{
	// Credentials and one-shot tokens. Exporting a live session or reset token
	// would hand a copy of the account to whoever reads the file.
	"public.profile_ai_integrations":      "Holds the person's encrypted third-party API key; the plaintext is theirs to re-read from the provider, not ours to re-emit.",
	"public.profile_ai_feature_routes":    "Feature route preferences for external AI providers.",
	"public.profile_ai_usage_events":      "Metadata-only audit telemetry for external AI executions.",
	"public.profile_storage_integrations": "Encrypted third-party storage credential.",
	"public.profile_storage_oauth_states": "Single-use OAuth state.",
	"public.profile_storage_operations":   "Transient job rows for a storage sync already reflected in the files themselves.",
}
