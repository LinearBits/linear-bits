package server

import (
	"testing"

	"github.com/LinearBits/linear-bits/realtime/hub"
)

// A collaboration board is for signed-in accounts. A caller with no session
// can neither open one (?members=1) nor get into one a member opened, whether
// it asks for a seat, asks only to watch, or leaves the flag off.
func TestCollaborationBoardRefusesCallersWithoutAnAccount(t *testing.T) {
	room := hub.NormalizeRoomCode("BOARDCODE234")
	h := hub.New()
	ts := wsTestServer(h)
	defer ts.Close()

	opener := dialWS(t, ts.URL, "/ws?room="+room+"&name=Ada&pid=ada&members=1")
	defer opener.close()
	if msg := opener.readMessage(t); msg["t"] != "error" || msg["msg"] != "sign-in-required" {
		t.Fatalf("a caller without an account opening a board got %v, want sign-in-required", msg)
	}

	host := &seatHolder{id: "host-conn", name: "Host"}
	if role, ok := h.JoinWith(room, host, "6f1c2a84-0000-4000-8000-000000000001", hub.JoinOptions{
		Capacity: 8, MembersOnly: true, Member: true,
	}); !ok || role != hub.RoleHost {
		t.Fatalf("seeding the signed-in host: role=%q ok=%v", role, ok)
	}
	for _, query := range []string{
		"&pid=bo",
		"&pid=bo&role=spectator",
		"&pid=bo&members=1",
	} {
		c := dialWS(t, ts.URL, "/ws?room="+room+"&name=Bo"+query)
		msg := c.readMessage(t)
		c.close()
		if msg["t"] != "error" || msg["msg"] != "sign-in-required" {
			t.Fatalf("%s: got %v, want sign-in-required", query, msg)
		}
	}
	if host.isClosed() {
		t.Fatal("a refused caller disturbed the board's host")
	}
}
