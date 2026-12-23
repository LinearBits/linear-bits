package collab

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// fakeRooms stands in for the realtime hub: one live room, its host seat, its
// spectators and the envelope the host last published.
type fakeRooms struct {
	code       string
	host       string
	spectators map[string]bool
	state      string
}

func (f *fakeRooms) RoomAccess(code, pid string) (string, bool, json.RawMessage, bool) {
	if f == nil || code != f.code {
		return "", false, nil, false
	}
	var state json.RawMessage
	if f.state != "" {
		state = json.RawMessage(f.state)
	}
	return f.host, f.spectators[pid], state, true
}

const (
	freeformRoom   = "BOARDROOM123"
	lockedEnvelope = `{"v":1,"session":{"kind":"collab","interviewRuntime":{"locked":true,"boardShare":{"guestAccess":"comment"}}}}`
)

func envelope(kind string, locked bool) string {
	b, _ := json.Marshal(map[string]any{
		"v":       1,
		"session": map[string]any{"kind": kind, "interviewRuntime": map[string]any{"locked": locked}},
	})
	return string(b)
}

// mintClaims mints with a real secret so the response carries a signed token,
// and returns the claims the relay will read from it.
func mintClaims(t *testing.T, h *Handler, body string) *claims {
	t.Helper()
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "mint-secret")
	rec := mint(t, h, body)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
	var resp struct {
		Token    string `json:"token"`
		ReadOnly bool   `json:"readOnly"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	var doc struct {
		DocumentName string `json:"documentName"`
	}
	_ = json.Unmarshal([]byte(body), &doc)
	c, err := Verify("mint-secret", resp.Token, doc.DocumentName)
	if err != nil {
		t.Fatalf("minted token does not verify: %v", err)
	}
	if resp.ReadOnly != c.RO {
		t.Fatalf("response readOnly=%v but token ro=%v", resp.ReadOnly, c.RO)
	}
	return c
}

func freeformHandler(id string, rooms *fakeRooms) *Handler {
	var opts []HandlerOption
	if rooms != nil {
		opts = append(opts, WithRoomAccess(rooms))
	}
	return NewHandler(fakeAuth{profile: &identitykit.Profile{ID: id}}, activeSession(), opts...)
}

// A spectator, or anyone but the host while the board is locked, used to get
// the same write capability as the host; only the client chose not to use it.
func TestMintToken_FreeformRoomReadOnlyForSpectatorsAndLockedGuests(t *testing.T) {
	body := `{"documentName":"` + freeformRoom + `"}`
	cases := []struct {
		name   string
		caller string
		rooms  *fakeRooms
		wantRO bool
	}{
		{"spectator in an unlocked room", strangerID,
			&fakeRooms{code: freeformRoom, host: ownerID, spectators: map[string]bool{strangerID: true}, state: envelope("collab", false)}, true},
		{"guest in a locked room", strangerID,
			&fakeRooms{code: freeformRoom, host: ownerID, state: lockedEnvelope}, true},
		{"guest in a locked room with no one in the host seat", strangerID,
			&fakeRooms{code: freeformRoom, state: lockedEnvelope}, true},
		{"host of a locked room", ownerID,
			&fakeRooms{code: freeformRoom, host: ownerID, state: lockedEnvelope}, false},
		{"host listed among spectators keeps the seat's rights", ownerID,
			&fakeRooms{code: freeformRoom, host: ownerID, spectators: map[string]bool{ownerID: true}}, false},
		{"guest in an unlocked room", strangerID,
			&fakeRooms{code: freeformRoom, host: ownerID, state: envelope("collab", false)}, false},
		// Comment access is still a write at the connection level: commenting
		// guests write their own cards, votes and reactions into the document.
		{"commenting guest", strangerID,
			&fakeRooms{code: freeformRoom, host: ownerID, state: `{"v":1,"session":{"kind":"collab","interviewRuntime":{"locked":false,"boardShare":{"guestAccess":"comment"}}}}`}, false},
		{"a solo session is never locked", strangerID,
			&fakeRooms{code: freeformRoom, host: ownerID, state: envelope("solo", true)}, false},
		{"malformed envelope", strangerID,
			&fakeRooms{code: freeformRoom, host: ownerID, state: `{"v":1,"session":{"kind":"collab","interviewRuntime":{"locked":"yes"}}}`}, false},
		{"not a v1 envelope", strangerID,
			&fakeRooms{code: freeformRoom, host: ownerID, state: `{"session":{"kind":"collab","interviewRuntime":{"locked":true}}}`}, false},
		{"room not live", strangerID, &fakeRooms{code: "SOMEOTHERROOM"}, false},
		{"no hub wired", strangerID, nil, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			c := mintClaims(t, freeformHandler(tc.caller, tc.rooms), body)
			if c.RO != tc.wantRO {
				t.Fatalf("ro = %v, want %v", c.RO, tc.wantRO)
			}
		})
	}
}

func TestRelayAuthz_ReportsReadOnlyForAFreeformRoom(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	rooms := &fakeRooms{code: freeformRoom, host: ownerID, state: envelope("collab", false)}
	h := freeformHandler(ownerID, rooms)
	ask := func(sub string) string {
		t.Helper()
		rec := authz(t, h, "relay-secret", `{"document":"`+freeformRoom+`","sub":"`+sub+`"}`)
		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d; body = %s", rec.Code, rec.Body.String())
		}
		return strings.TrimSpace(rec.Body.String())
	}
	// A guest the host has not let move panels writes all but the graph.
	const guestVerdict = `{"allowed":true,"deny":["edges","meta","nodes"]}`
	if got := ask(strangerID); got != guestVerdict {
		t.Fatalf("unlocked guest verdict = %s", got)
	}
	// The host locks the board: the connected guest is now read-only, not ejected.
	rooms.state = lockedEnvelope
	if got := ask(strangerID); got != `{"allowed":true,"readOnly":true}` {
		t.Fatalf("locked guest verdict = %s", got)
	}
	if got := ask(ownerID); got != `{"allowed":true}` {
		t.Fatalf("host verdict on a locked board = %s", got)
	}
	// ...and unlocking hands the write back on the next re-check.
	rooms.state = envelope("collab", false)
	rooms.spectators = map[string]bool{strangerID: true}
	if got := ask(strangerID); got != `{"allowed":true,"readOnly":true}` {
		t.Fatalf("spectator verdict = %s", got)
	}
	rooms.spectators = nil
	if got := ask(strangerID); got != guestVerdict {
		t.Fatalf("unlocked guest verdict after the lock = %s", got)
	}
}

// An interview keeps its stricter lock (canvas_locked refuses the guest), and
// a guest watching its hub room as a spectator gets a read-only token.
func TestMintToken_InterviewSpectatorIsReadOnly(t *testing.T) {
	const code = "INTERVIEWROOM"
	interviews := activeSession()
	interviews.docs["sess-1"].RoomCode = code
	rooms := &fakeRooms{code: code, host: ownerID, spectators: map[string]bool{strangerID: true}, state: lockedEnvelope}
	guestBody := `{"documentName":"` + ownedDoc + `","guestToken":"` + inviteToken + `"}`

	guest := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews, WithRoomAccess(rooms))
	if c := mintClaims(t, guest, guestBody); !c.RO {
		t.Fatal("interview spectator got a writable token")
	}
	// The envelope lock is not the interview's lock: a seated guest writes until
	// canvas_locked is set, and then is refused outright.
	rooms.spectators = nil
	if c := mintClaims(t, guest, guestBody); c.RO {
		t.Fatal("seated interview guest got a read-only token from the envelope")
	}
	interviews.docs["sess-1"].CanvasLocked = true
	if rec := mint(t, guest, guestBody); rec.Code != http.StatusForbidden {
		t.Fatalf("locked interview guest status = %d, want 403", rec.Code)
	}

	host := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, interviews, WithRoomAccess(rooms))
	if c := mintClaims(t, host, `{"documentName":"`+ownedDoc+`"}`); c.RO {
		t.Fatal("interview host got a read-only token")
	}

	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	interviews.docs["sess-1"].CanvasLocked = false
	rooms.spectators = map[string]bool{strangerID: true}
	rec := authz(t, host, "relay-secret",
		`{"document":"`+ownedDoc+`","sub":"`+strangerID+`","gth":"`+GuestTokenHash(inviteToken)+`"}`)
	if got := strings.TrimSpace(rec.Body.String()); got != `{"allowed":true,"readOnly":true}` {
		t.Fatalf("interview spectator re-check = %s", got)
	}
}
