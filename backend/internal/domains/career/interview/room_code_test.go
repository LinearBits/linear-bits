package interview

import "testing"

// TestRoomCodeArgClearsToNull guards the 500 on clearing a room code: migration
// 128's unique index is partial (where room_code is not null), so an empty
// string is a real value that collides as soon as a second session clears its
// code. Only SQL NULL means "no code".
func TestRoomCodeArgClearsToNull(t *testing.T) {
	for _, in := range []string{"", "   "} {
		if got := roomCodeArg(in); got != nil {
			t.Errorf("roomCodeArg(%q) = %#v, want nil so the column is set to NULL", in, got)
		}
	}
	if got := roomCodeArg("ABC123"); got != "ABC123" {
		t.Errorf("roomCodeArg(\"ABC123\") = %#v, want the code unchanged", got)
	}
}
