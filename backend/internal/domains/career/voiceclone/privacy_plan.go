package voiceclone

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "career/voiceclone",
		ErasureRules: []privacy.ErasureRule{
			{Table: "public.voice_profiles", Column: "owner_key", Action: privacy.ErasureDelete},
		},
		ExportExempt: map[string]string{
			"public.voice_profiles": "Points at an audio file on disk. The sample is downloadable from the voice page; a path in a JSON file is not portable data.",
		},
	}
}
