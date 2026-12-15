package app

import (
	"context"
	"testing"
)

// A freeform name that is not purely room-code characters never names an
// interview's room, so it must not reach the repository (nil here).
func TestCollabAdapterSkipsNamesThatAreNotRoomCodes(t *testing.T) {
	a := collabInterviewAdapter{}
	for _, doc := range []string{"ROOM-1234ABCD", "study_board_2026", "ABCDEFGHJKMNPQRS", "IOIOIOIOIOIO"} {
		id, _, _, err := a.RoomCodeSession(context.Background(), doc)
		if err != nil || id != "" {
			t.Fatalf("%q = (%q, %v), want no session", doc, id, err)
		}
	}
}
