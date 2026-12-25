package feedback

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// feedbackScreenshotDeleteSQL and feedbackContactScrubSQL scrub the personal
// data a support report carries. Each takes the profile id as $1.
const (
	// The report itself is kept: the bug it describes is still real and the
	// thread may be mid-conversation. Everything identifying on it is not.
	//
	// The attached screenshot goes first. It is a picture of their screen — the
	// most sensitive thing this account ever gave us — and there is no
	// operational reason to hold one for somebody who has left.
	feedbackScreenshotDeleteSQL = `delete from platform.product_feedback_screenshots
       where feedback_id in (select id from platform.feedback_tickets where reporter_profile_id = $1)`

	// contact_email is the address they typed: unreachable now and PII either
	// way. Clearing reporter_profile_id detaches the report from the erased
	// account, and clearing allow_contact stops an operator reply being posted
	// to an erased account. client_ip and user_agent were captured with the
	// report and are personal data exactly as they are on a crash report; both
	// columns are NOT NULL, so they are blanked, not nulled.
	feedbackContactScrubSQL = `update platform.feedback_tickets
        set contact_email = '', allow_contact = false, client_ip = '', user_agent = '',
            reporter_profile_id = null, updated_at = now()
      where reporter_profile_id = $1
        and (reporter_profile_id is not null or contact_email <> '' or allow_contact or client_ip <> '' or user_agent <> '')`
)

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "enterprise/feedback",
		ErasureRules: []privacy.ErasureRule{
			{Table: "platform.feedback_saved_replies", Column: "created_by", Action: privacy.ErasureScrub,
				Reason: "The shared reply remains available after its author leaves; only the operator attribution is removed."},
			{
				Table: "platform.feedback_tickets", Column: "reporter_profile_id", Action: privacy.ErasureScrub,
				SQL:    feedbackScreenshotDeleteSQL,
				Reason: "The report stays because the bug it describes is still real and the\n\t\t\tthread may be mid-conversation. The attached screenshot is a picture\n\t\t\tof somebody's own screen and does not.",
			},
			{
				Table: "platform.feedback_tickets", Column: "reporter_profile_id", Action: privacy.ErasureScrub,
				SQL:    feedbackContactScrubSQL,
				Reason: "contact_email is the address they typed, and allow_contact would let an\n\t\t\toperator reply into an erased account. client_ip and user_agent were\n\t\t\tcaptured with the report and are personal data.",
			},
			{Table: "platform.feedback_tickets", Column: "assignee_profile_id", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on somebody else's report."},
			{Table: "platform.feedback_tickets", Column: "resolved_by_profile_id", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on somebody else's report."},
			{
				Table: "platform.feedback_ticket_comments", Column: "author_profile_id", Action: privacy.ErasureScrub,
				SQL: `update platform.feedback_ticket_comments
   set author_profile_id = null, author_name = ''
 where author_profile_id = $1`,
				Reason: "The reply is part of a thread another person is reading, so it stays. The " +
					"link goes, and so does author_name: it is the display name they wrote " +
					"under, often a real name. A blank name already renders as Reporter or " +
					"Support in the thread.",
			},
		},
	}
}
