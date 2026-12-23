//go:build integration

package collab

import (
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
)

// testRoomClaimGuards are the guards internal/app gives the server's room store.
func testRoomClaimGuards() RoomClaimGuards {
	profiles := profile.NewBillingProfileStore()
	return RoomClaimGuards{
		PersonalTenantID:             profiles.PersonalTenantID,
		InterviewRoomClaimed:         interview.RoomCodeClaimed,
		PersonalRoomClaimedByOther:   profiles.PersonalRoomCodeClaimedByOther,
		FilterProtectedInterviewDocs: interview.FilterProtectedYjsDocs,
		FilterPersonalRoomCodes:      profiles.FilterPersonalRoomCodes,
	}
}
