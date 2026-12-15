package server

import (
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/realtime/hub"
)

// seatHolder is a connection already seated in the hub, standing in for a
// signed-in player: the handler seats those under their raw profile id.
type seatHolder struct {
	id, name string
	mu       sync.Mutex
	role     hub.Role
	closed   bool
}

func (s *seatHolder) ID() string         { return s.id }
func (s *seatHolder) Name() string       { return s.name }
func (s *seatHolder) Role() hub.Role     { s.mu.Lock(); defer s.mu.Unlock(); return s.role }
func (s *seatHolder) SetRole(r hub.Role) { s.mu.Lock(); s.role = r; s.mu.Unlock() }
func (s *seatHolder) Send([]byte)        {}
func (s *seatHolder) Close()             { s.mu.Lock(); s.closed = true; s.mu.Unlock() }
func (s *seatHolder) isClosed() bool     { s.mu.Lock(); defer s.mu.Unlock(); return s.closed }

func wsTestServer(h *hub.Hub) *httptest.Server {
	return httptest.NewServer(Handler(h, nil, config.Config{WSRateLimit: 60, APIRateLimit: 120, TokenRateLimit: 30, NewRoomRateLimit: 20}))
}

// Profile ids are public (the leaderboards return them) and a signed-in player
// is seated under theirs. A caller with no session names their own reconnect
// token in ?pid=, so sending somebody's profile id used to take that player's
// seat: the real player's socket was closed and, from seat 0, the caller became
// host and could publish the room's shared state.
func TestCookielessCallerCannotTakeASignedInPlayersSeat(t *testing.T) {
	const profileID = "6f1c2a84-1b7e-4a39-9d2e-0a5b8c7d1e42"
	// The handler normalises the ?room= it is given, so the seeded room has to be
	// named by a code that survives that (O, I, 0 and 1 are not in the alphabet).
	room := hub.NormalizeRoomCode("ABCDEFGH2345")
	h := hub.New()
	victim := &seatHolder{id: "victim-conn", name: "TopPlayer"}
	if role, ok := h.Join(room, victim, profileID); !ok || role != hub.RoleHost {
		t.Fatalf("seeding the signed-in player: role=%q ok=%v", role, ok)
	}
	ts := wsTestServer(h)
	defer ts.Close()

	attacker := dialWS(t, ts.URL, "/ws?room="+room+"&name=Mallory&pid="+profileID)
	defer attacker.close()
	welcome := attacker.readMessage(t)
	// Guard the test itself: the attacker must have landed in the seeded room,
	// not opened a fresh one of its own (which would make it host trivially).
	if n := h.RoomCount(); n != 1 {
		t.Fatalf("the hub holds %d rooms, want only the seeded one: the room code did not survive normalisation", n)
	}
	if got := welcome["self"].(map[string]any)["role"]; got == "host" {
		t.Fatalf("a caller with no session took the host seat by sending a profile id as ?pid=")
	}
	// Give an eviction time to land before asserting there was none.
	time.Sleep(50 * time.Millisecond)
	if victim.isClosed() {
		t.Fatal("the signed-in player's connection was closed by a caller with no session")
	}
	if got := victim.Role(); got != hub.RoleHost {
		t.Fatalf("the signed-in player's role became %q", got)
	}
}

// The namespacing must not cost a guest their reconnect: the same ?pid= still
// brings them back to the same seat, and a kick by that token still lands.
func TestGuestReconnectAndKickStillWorkByTheirOwnToken(t *testing.T) {
	ts := wsTestServer(hub.New())
	defer ts.Close()

	first := dialWS(t, ts.URL, "/ws?room=RECON&name=Ada&pid=ada-token")
	defer first.close()
	if role := first.readMessage(t)["self"].(map[string]any)["role"]; role != "host" {
		t.Fatalf("first guest role = %v, want host", role)
	}
	second := dialWS(t, ts.URL, "/ws?room=RECON&name=Ada&pid=ada-token")
	defer second.close()
	if role := second.readMessage(t)["self"].(map[string]any)["role"]; role != "host" {
		t.Fatalf("reconnecting guest role = %v, want to reclaim host", role)
	}
	if msg := first.readMessage(t); msg["msg"] != "replaced-by-reconnect" {
		t.Fatalf("the superseded connection got %v, want replaced-by-reconnect", msg)
	}

	peer := dialWS(t, ts.URL, "/ws?room=RECON&name=Bo&pid=bo-token")
	defer peer.close()
	peer.readMessage(t)   // welcome
	second.readMessage(t) // peer-join

	second.writeText(t, []byte(`{"t":"kick","d":{"pid":"bo-token"}}`))
	for {
		msg := peer.readMessage(t)
		if msg["t"] == "error" {
			if msg["msg"] != "kicked" {
				t.Fatalf("the kicked guest got %v, want kicked", msg)
			}
			return
		}
	}
}
