// Package privacyplan composes the account-data plan: every domain's
// privacy.Plan, registered in the order erasure runs them.
package privacyplan

import (
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/admin/clienterror"
	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
	"github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio"
	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/career/voiceclone"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/mcp"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/notifications"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/games"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learndrip"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/orbit"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/domains/learning/problemcanvas"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
)

// Registry registers every plan. identity and jobs are
// internal/domains/identity/profile's PrivacyPlan and JobsPrivacyPlan, passed
// in because profile's plan tests import this package; extensions are the
// plans core declares for extension modules.
//
// Most statements are independent: every reference between two erased tables
// of one schema cascades, so removing either row first ends the same way. The
// order keeps the few that are not:
//   - voice, then Jobs, then identity: Jobs' résumés point at the stored-file
//     index identity erases, and Jobs' rows go before it.
//   - collab before interview and identity: a room body is found through the
//     board, the interview session and the profile's room code that name it.
//   - calendly before identity: booking notices are found through the
//     appointments whose booker identity then unlinks.
//   - orbit before audit: community moderation audit rows reference the
//     comment's author inside JSON, cleared independently of orbit_comments.
func Registry(identity, jobs privacy.Plan, extensions ...privacy.Plan) (*privacy.Registry, error) {
	boardGuards := []string{interview.SessionRoomClaimGuardSQL("cb.room_code")}
	sessionGuards := []string{collab.BoardRoomClaimGuardSQL("s.room_code")}
	yjsParts := make([]string, 0, 3)
	if identity.RoomDocClaimGuard != nil {
		boardGuards = append(boardGuards, identity.RoomDocClaimGuard("cb.room_code"))
		sessionGuards = append(sessionGuards, identity.RoomDocClaimGuard("s.room_code"))
	}
	yjsParts = append(yjsParts, collab.BoardOwnedRoomDocsSQL(boardGuards...))
	yjsParts = append(yjsParts, interview.SessionOwnedRoomDocsSQL(sessionGuards...))
	if identity.RoomDocOwnedSQL != nil {
		yjsParts = append(yjsParts, identity.RoomDocOwnedSQL(
			collab.BoardRoomClaimGuardSQL("p.personal_room_code"),
			interview.SessionRoomClaimGuardSQL("p.personal_room_code"),
		))
	}
	yjsDeleteSQL := collab.ComposeYjsDeleteSQL(yjsParts...)
	plans := []privacy.Plan{
		auth.PrivacyPlan(),
		mcp.PrivacyPlan(),
		youtubestudio.PrivacyPlan(),
		voiceclone.PrivacyPlan(),
		jobs,
		learning.PrivacyPlan(),
		prep.PrivacyPlan(),
		problemcanvas.PrivacyPlan(),
		orbit.PrivacyPlan(),
		reminders.PrivacyPlan(),
		learndrip.PrivacyPlan(),
		credential.PrivacyPlan(),
		games.PrivacyPlan(),
		collab.PrivacyPlanWithYjsSQL(yjsDeleteSQL),
		interview.PrivacyPlan(),
		calendly.PrivacyPlan(),
		entitlement.PrivacyPlan(),
		billing.PrivacyPlan(),
		admin.PrivacyPlan(),
		clienterror.PrivacyPlan(),
		engagement.PrivacyPlan(),
		feedback.PrivacyPlan(),
		notifications.PrivacyPlan(),
		audit.PrivacyPlan(),
		featureflags.PrivacyPlan(),
		notificationemail.PrivacyPlan(),
		opsalert.PrivacyPlan(),
		aispendPrivacyPlan(),
		extkitPrivacyPlan(),
		erpPrivacyPlan(),
		identity,
	}
	registry := privacy.NewRegistry()
	for _, plan := range append(plans, extensions...) {
		if err := registry.Register(plan); err != nil {
			return nil, err
		}
	}
	return registry, nil
}
