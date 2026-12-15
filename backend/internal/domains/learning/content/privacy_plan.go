package content

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "learning/content",
		ErasureRules: []privacy.ErasureRule{
			{Table: "public.learning_notes", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.course_enrollments", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.lesson_reads", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.learning_sync_tombstones", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.assessment_results", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.code_drafts", Column: "profile_id", Action: privacy.ErasureDelete},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				Key: "code_drafts", Table: "public.code_drafts",
				SQL: `select item_id, language, code, updated_at from public.code_drafts
		                where profile_id = $1 order by updated_at desc`,
			},
			{
				Key: "learning_notes", Table: "public.learning_notes",
				SQL: `select item_id, kind, body, updated_at from public.learning_notes
		                where profile_id = $1 order by updated_at desc`,
			},
			{
				Key: "course_enrollments", Table: "public.course_enrollments",
				SQL: `select course_id, enrolled_at, last_item_id, progress, completed_at, updated_at
		                from public.course_enrollments where profile_id = $1
		                order by enrolled_at`,
			},
			{
				Key: "lesson_reads", Table: "public.lesson_reads",
				SQL: `select item_id, read_at from public.lesson_reads
		                where profile_id = $1 order by read_at desc`,
			},
			{
				Key: "assessment_results", Table: "public.assessment_results",
				SQL: `select checkpoint_id, best_pct, attempts, passed_at, updated_at
		                from public.assessment_results where profile_id = $1
		                order by updated_at desc`,
			},
		},
		ExportExempt: map[string]string{
			"public.learning_sync_tombstones": "Sync bookkeeping: when a note, draft, read or memory cue was deleted, so devices drop their copy; nothing authored remains.",
		},
	}
}
