package youtubestudio

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "admin/youtubestudio",
		ErasureRules: []privacy.ErasureRule{
			{Table: "video.youtube_studio_preferences", Column: "profile_id", Action: privacy.ErasureDelete,
				SQL: `delete from video.youtube_studio_preferences where profile_id = $1::uuid::text`},
			{Table: "video.member_youtube_scripts", Column: "owner_profile_id", Action: privacy.ErasureDelete},
			{Table: "video.member_video_creatives_documents", Column: "owner_profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.articles", Column: "author_profile_id", Action: privacy.ErasureScrub,
				Reason: "Published knowledge and studio articles outlive their author; only the profile attribution is removed."},
			{Table: "learn.article_versions", Column: "author_profile_id", Action: privacy.ErasureScrub,
				Reason: "Document revision history stays for operational continuity; only the profile attribution is removed."},
			{Table: "video.videos", Column: "user_id", Action: privacy.ErasureScrub, Optional: true,
				Reason: "Studio production assets outlive their operator; only user attribution is removed."},
			{Table: "video.assets", Column: "user_id", Action: privacy.ErasureScrub, Optional: true,
				Reason: "Studio production assets outlive their operator; only user attribution is removed."},
			{Table: "video.asset_collections", Column: "user_id", Action: privacy.ErasureScrub, Optional: true,
				Reason: "Studio production assets outlive their operator; only user attribution is removed."},
			{Table: "video.episode_pieces", Column: "user_id", Action: privacy.ErasureScrub, Optional: true,
				Reason: "Studio production assets outlive their operator; only user attribution is removed."},
			{Table: "video.piece_versions", Column: "user_id", Action: privacy.ErasureScrub, Optional: true,
				Reason: "Studio production assets outlive their operator; only user attribution is removed."},
			{Table: "video.recipes", Column: "user_id", Action: privacy.ErasureScrub, Optional: true,
				Reason: "Studio production assets outlive their operator; only user attribution is removed."},
			{Table: "video.voice_takes", Column: "user_id", Action: privacy.ErasureScrub, Optional: true,
				Reason: "Studio production assets outlive their operator; only user attribution is removed."},
			{Table: "video.release_reviews", Column: "user_id", Action: privacy.ErasureScrub, Optional: true,
				Reason: "Studio production assets outlive their operator; only user attribution is removed."},
			{Table: "video.thumbnail_designs", Column: "user_id", Action: privacy.ErasureScrub, Optional: true,
				Reason: "Studio production assets outlive their operator; only user attribution is removed."},
			{Table: "video.focus_notes_catalog", Column: "user_id", Action: privacy.ErasureScrub, Optional: true,
				Reason: "Studio production assets outlive their operator; only user attribution is removed."},
			{Table: "video.studio_documents", Column: "user_id", Action: privacy.ErasureScrub, Optional: true,
				Reason: "Studio production assets outlive their operator; only user attribution is removed."},
			{Table: "video.studio_prefs", Column: "user_id", Action: privacy.ErasureDelete, Optional: true},
		},
		ExportExempt: map[string]string{
			"video.studio_prefs": "Ephemeral studio workspace preferences; not part of member portability.",
		},
		ExportQueries: []privacy.ExportQuery{
			{
				// The provider key is a credential, so export only the portable settings.
				Key: "youtube_studio_preferences", Table: "video.youtube_studio_preferences",
				SQL: `select ai_provider, ai_model, teleprompter_settings_json, updated_at
		                from video.youtube_studio_preferences where profile_id = $1::uuid::text`,
			},
			{
				Key: "member_youtube_scripts", Table: "video.member_youtube_scripts",
				SQL: `select script_id, document, revision, updated_at
		                from video.member_youtube_scripts where owner_profile_id = $1
		                order by updated_at desc`,
			},
			{
				Key: "member_video_creatives_documents", Table: "video.member_video_creatives_documents",
				SQL: `select kind, document_id, document, revision, updated_at
		                from video.member_video_creatives_documents where owner_profile_id = $1
		                order by updated_at desc`,
			},
		},
	}
}
