package youtubestudio

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "admin/youtubestudio",
		ErasureRules: []privacy.ErasureRule{
			{Table: "public.youtube_studio_preferences", Column: "profile_id", Action: privacy.ErasureDelete,
				SQL: `delete from public.youtube_studio_preferences where profile_id = $1::uuid::text`},
			{Table: "public.member_youtube_scripts", Column: "owner_profile_id", Action: privacy.ErasureDelete},
			{Table: "public.member_video_creatives_documents", Column: "owner_profile_id", Action: privacy.ErasureDelete},
			{Table: "crm_ops.documents", Column: "author_profile_id", Action: privacy.ErasureScrub,
				Reason: "Published knowledge and studio articles outlive their author; only the profile attribution is removed."},
			{Table: "crm_ops.document_versions", Column: "author_profile_id", Action: privacy.ErasureScrub,
				Reason: "Document revision history stays for operational continuity; only the profile attribution is removed."},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				// The provider key is a credential, so export only the portable settings.
				Key: "youtube_studio_preferences", Table: "public.youtube_studio_preferences",
				SQL: `select ai_provider, ai_model, teleprompter_settings_json, updated_at
		                from public.youtube_studio_preferences where profile_id = $1::uuid::text`,
			},
			{
				Key: "member_youtube_scripts", Table: "public.member_youtube_scripts",
				SQL: `select script_id, document, revision, updated_at
		                from public.member_youtube_scripts where owner_profile_id = $1
		                order by updated_at desc`,
			},
			{
				Key: "member_video_creatives_documents", Table: "public.member_video_creatives_documents",
				SQL: `select kind, document_id, document, revision, updated_at
		                from public.member_video_creatives_documents where owner_profile_id = $1
		                order by updated_at desc`,
			},
		},
	}
}
