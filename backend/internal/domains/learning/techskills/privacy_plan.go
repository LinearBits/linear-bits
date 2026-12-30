package techskills

import (
	"context"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/privacy"
)

// EraseQuestionInvitationsByEmail handles invitations created before a
// candidate signs in and has an account ID associated with the assignment.
func EraseQuestionInvitationsByEmail(ctx context.Context, db interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}, email string) error {
	_, err := db.Exec(ctx, `delete from learn.tech_question_sets where candidate_email <> '' and candidate_email = $1`, email)
	return err
}

// PrivacyPlan covers both the interviewer and the invited candidate. Audio
// follows the parent set through the database's cascading foreign key.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "learning/techskills",
		ErasureRules: []privacy.ErasureRule{
			{Table: "learn.tech_question_sets", Column: "owner_profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.tech_question_sets", Column: "candidate_profile_id", Action: privacy.ErasureDelete},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				Key: "tech_question_sets", Table: "learn.tech_question_sets",
				SQL: `select title, mode, questions, created_at, expires_at, revoked_at, submitted_at,
					case when owner_profile_id = $1 then candidate_email end as candidate_email,
					case when candidate_profile_id = $1 then answers end as answers,
					case when candidate_profile_id = $1 then (
						select jsonb_agg(jsonb_build_object('questionId', a.question_id,
							'mediaType', a.media_type, 'base64', encode(a.recording, 'base64')))
						from learn.tech_question_audio a where a.set_id = s.id
					) end as audio
					from learn.tech_question_sets s
					where owner_profile_id = $1 or candidate_profile_id = $1 order by created_at desc`,
			},
		},
	}
}
