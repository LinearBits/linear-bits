//go:build no_learn

// Package privacyplan composes Core account erasure and export plans without
// local Learn domain tables when built with `-tags no_learn`.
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
	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents/outboxpg"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
)

// Registry registers Core Platform privacy plans when Learn runs out-of-process.
func Registry(identity, jobs privacy.Plan, extensions ...privacy.Plan) (*privacy.Registry, error) {
	boardGuards := []string{
		interview.SessionRoomClaimGuardSQL("cb.room_code"),
		collab.PersonalRoomClaimGuardSQL("cb.room_code"),
	}
	sessionGuards := []string{
		collab.BoardRoomClaimGuardSQL("s.room_code"),
		collab.PersonalRoomClaimGuardSQL("s.room_code"),
	}
	yjsParts := []string{
		collab.BoardOwnedRoomDocsSQL(boardGuards...),
		interview.SessionOwnedRoomDocsSQL(sessionGuards...),
		collab.PersonalRoomOwnedSQL(
			collab.BoardRoomClaimGuardSQL("cp.personal_room_code"),
			interview.SessionRoomClaimGuardSQL("cp.personal_room_code"),
		),
	}
	yjsDeleteSQL := collab.ComposeYjsDeleteSQL(yjsParts...)
	plans := []privacy.Plan{
		auth.PrivacyPlan(),
		mcp.PrivacyPlan(),
		youtubestudio.PrivacyPlan(),
		voiceclone.PrivacyPlan(),
		jobs,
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
		database.PrivacyPlan(),
		featureflags.PrivacyPlan(),
		notificationemail.PrivacyPlan(),
		outboxpg.PrivacyPlan(),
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
