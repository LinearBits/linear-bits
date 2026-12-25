package interview

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "career/interview",
		ErasureRules: []privacy.ErasureRule{
			{Table: "collab.interview_participants", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "collab.interview_sessions", Column: "owner_profile_id", Action: privacy.ErasureDelete,
				Reason: "Their own session: canvas, questions, notes and hiring recommendation."},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				Key: "interview_sessions", Table: "collab.interview_sessions",
				SQL: `select title, purpose, status, room_code, brief, canvas, questions, notes, rubric,
		                       recommendation, timeline, settings, created_at, archived_at, ended_at
		                from collab.interview_sessions where owner_profile_id = $1
		                order by created_at desc`,
			},
		},
		ExportExempt: map[string]string{
			"collab.interview_participants": "Membership rows for sessions exported under interview_sessions.",
		},
	}
}
