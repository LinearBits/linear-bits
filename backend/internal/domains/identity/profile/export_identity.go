package profile

var exportIdentityExempt = map[string]string{
	// Credentials and one-shot tokens. Exporting a live session or reset token
	// would hand a copy of the account to whoever reads the file.
	"identity.user_roles":                   "Internal operator access-control assignment; not personal portable data.",
	"identity.profile_ai_integrations":      "Holds the person's encrypted third-party API key; the plaintext is theirs to re-read from the provider, not ours to re-emit.",
	"identity.profile_ai_feature_routes":    "Feature route preferences for external AI providers.",
	"identity.profile_ai_usage_events":      "Metadata-only audit telemetry for external AI executions.",
	"identity.profile_storage_integrations": "Encrypted third-party storage credential.",
	"identity.profile_storage_oauth_states": "Single-use OAuth state.",
	"identity.profile_storage_operations":        "Transient job rows for a storage sync already reflected in the files themselves.",
	"platform.linearml_news_impression_features": "Derived ranking telemetry features, not user-authored portable content.",
}
