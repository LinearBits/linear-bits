package credential

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "learning/credential",
		ErasureRules: []privacy.ErasureRule{
			{Table: "public.credential_evidence", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.credentials", Column: "profile_id", Action: privacy.ErasureDelete},
			{
				Table: "public.credentials", Column: "attested_by_profile_id", Action: privacy.ErasureScrub,
				Reason: "Somebody else's credential that this person attested. The credential " +
					"stays valid; the attestation loses its name.",
			},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				// public_slug is the shareable identifier. jws is deliberately left out:
				// it is the signed credential blob, it is large, and it is re-issuable
				// from the credential page for as long as the credential is valid.
				Key: "credentials", Table: "public.credentials",
				SQL: `select public_slug, subject_kind, format, status, issued_at,
		                     revoked_at, revocation_reason
		                from public.credentials where profile_id = $1
		                order by issued_at desc`,
			},
		},
		ExportExempt: map[string]string{
			"public.credential_evidence": "Backing evidence for credentials, which is exported.",
		},
	}
}
