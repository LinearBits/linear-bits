package auth

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "identity/auth",
		ErasureRules: []privacy.ErasureRule{
			// Credentials and secrets first. If erasure fails halfway, the half that
			// already ran should be the half that stops them being signed in.
			{Table: "public.auth_identities", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.auth_oauth_states", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.auth_native_exchange_codes", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.auth_otp_challenges", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.auth_siwe_challenges", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.password_reset_tokens", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.email_activation_tokens", Column: "profile_id", Action: privacy.ErasureDelete},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				// The sign-in methods linked to the account and the address, number or
				// wallet each vouches for. The table holds no token; the provider's
				// opaque user id and raw claims stay out, a wallet's address is its
				// sign-in name.
				Key: "sign_in_identities", Table: "public.auth_identities",
				SQL: `select provider, email, phone_e164, email_verified, phone_verified,
		                     (case when provider = 'wallet' then provider_subject end) as wallet_address,
		                     created_at
		                from public.auth_identities where profile_id = $1
		                order by created_at`,
			},
		},
		ExportExempt: map[string]string{
			"public.auth_oauth_states":          "Single-use OAuth state, seconds long.",
			"public.auth_native_exchange_codes": "Single-use native sign-in capability; never include credentials in exports.",
			"public.auth_otp_challenges":        "Single-use sign-in challenge.",
			"public.auth_siwe_challenges":       "Single-use sign-in challenge.",
			"public.password_reset_tokens":      "Live reset token. Exporting it is handing over the account.",
			"public.email_activation_tokens":    "Live activation token.",
		},
	}
}
