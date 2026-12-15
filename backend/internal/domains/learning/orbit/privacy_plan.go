package orbit

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// erasedCommentBody replaces the words of a comment whose author was erased;
// the body CHECK needs at least one character.
const erasedCommentBody = "[erased]"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "learning/orbit",
		ErasureRules: []privacy.ErasureRule{
			{Table: "public.orbit_reactions", Column: "profile_id", Action: privacy.ErasureDelete},
			{
				Table: "public.orbit_comments", Column: "profile_id", Action: privacy.ErasureScrub,
				SQL: `update public.orbit_comments
		   set profile_id = null, body = '` + erasedCommentBody + `',
		       deleted_at = coalesce(deleted_at, now())
		 where profile_id = $1`,
				Reason: "A remark is the person's own words, often naming them, and with the " +
					"account gone nobody is left to remove it, so it comes down from every " +
					"thread (exported first as orbit_comments) and its words are overwritten. " +
					"The row stays as a deleted comment so other learners' counts and the " +
					"moderation trail still add up; identity/profile scrubs the author fields " +
					"the moderation audit rows copied.",
			},
			{Table: "public.orbit_comments", Column: "deleted_by_profile_id", Action: privacy.ErasureScrub,
				Reason: "Moderator attribution on somebody else's comment."},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				// How each problem landed for them, in the grader's own words.
				Key: "orbit_reactions", Table: "public.orbit_reactions",
				SQL: `select entity_type, entity_id, reaction, created_at, updated_at
		                from public.orbit_reactions where profile_id = $1
		                order by updated_at desc`,
			},
			{
				// Their own remarks beneath the atom. Erasure overwrites the words
				// after this export has read them.
				Key: "orbit_comments", Table: "public.orbit_comments",
				SQL: `select entity_type, entity_id, reaction, body, created_at, edited_at
		                from public.orbit_comments where profile_id = $1 and deleted_at is null
		                order by created_at desc`,
			},
		},
	}
}
