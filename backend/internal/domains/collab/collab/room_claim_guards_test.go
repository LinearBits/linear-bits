//go:build integration

package collab

import (
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
)

// testRoomClaimGuards are the guards internal/app gives the server's room store.
func testRoomClaimGuards() RoomClaimGuards {
	return RoomClaimGuards{
		InterviewRoomClaimed:         interview.RoomCodeClaimed,
		FilterProtectedInterviewDocs: interview.FilterProtectedYjsDocs,
	}
}
