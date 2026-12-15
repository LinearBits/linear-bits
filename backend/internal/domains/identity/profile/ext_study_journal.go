package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// StudyJournalPrivacyPlan declares GDPR Art. 17 erasure and Art. 20
// portability coverage for public.ext_study_journal_entries.
func StudyJournalPrivacyPlan() privacy.Plan {
	scope, err := privacy.ExtensionScope("study-journal")
	if err != nil {
		panic(err)
	}
	return privacy.Plan{
		Owner: privacy.ExtensionOwner("study-journal"),
		Scope: scope,
		ErasureRules: []privacy.ErasureRule{
			{
				Table:    "public.ext_study_journal_entries",
				Column:   "profile_id",
				Action:   privacy.ErasureDelete,
				Optional: true,
			},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				Key:      "ext_study_journal_entries",
				Table:    "public.ext_study_journal_entries",
				Optional: true,
				SQL: `select item_id, language, takeaway, invariant_note, verified_solves, created_at, updated_at
                from public.ext_study_journal_entries where profile_id = $1
                order by updated_at desc`,
			},
		},
	}
}
