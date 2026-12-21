package profile

var exportIdentityExempt = map[string]string{
	// Credentials and one-shot tokens. Exporting a live session or reset token
	// would hand a copy of the account to whoever reads the file.
	"public.auth_oauth_states":            "Single-use OAuth state, seconds long.",
	"public.auth_native_exchange_codes":   "Single-use native sign-in capability; never include credentials in exports.",
	"public.auth_otp_challenges":          "Single-use sign-in challenge.",
	"public.profile_ai_integrations":      "Holds the person's encrypted third-party API key; the plaintext is theirs to re-read from the provider, not ours to re-emit.",
	"public.profile_ai_feature_routes":    "Feature route preferences for external AI providers.",
	"public.profile_ai_usage_events":      "Metadata-only audit telemetry for external AI executions.",
	"public.profile_storage_integrations": "Encrypted third-party storage credential.",
	"public.profile_storage_oauth_states": "Single-use OAuth state.",
	"public.profile_storage_operations":   "Transient job rows for a storage sync already reflected in the files themselves.",
	"public.ai_account_spend_days":        "Internal provider cost tally for the account's daily spend ceiling.",
	"public.ai_account_reservations":      "Internal idempotency ledger for in-flight AI daily spend reservations.",
	"public.guest_purge_failures":         "The retention sweeper's retry ledger for a guest it could not purge; an internal error message, nothing the person provided.",
}
