package collab

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// fakeRoomStore is collab.collab_boards (kind='room') for one code.
type fakeRoomStore struct {
	mu      sync.Mutex
	code    string
	room    *Room
	banned  map[string]bool
	claimed []string
	bans    chan string
}

func (f *fakeRoomStore) Admission(_ context.Context, code, profileID string, claim bool) (*Room, bool, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if code != f.code {
		return nil, false, nil
	}
	if f.room == nil && claim {
		f.room = &Room{Owner: profileID}
		f.claimed = append(f.claimed, profileID)
	}
	if f.room == nil {
		return nil, false, nil
	}
	snapshot := *f.room
	return &snapshot, f.banned[profileID], nil
}

func (f *fakeRoomStore) Ban(_ context.Context, code, profileID string) error {
	f.mu.Lock()
	if f.banned == nil {
		f.banned = map[string]bool{}
	}
	f.banned[profileID] = true
	f.mu.Unlock()
	if f.bans != nil {
		f.bans <- code + "/" + profileID
	}
	return nil
}

func (f *fakeRoomStore) UpdateLocked(_ context.Context, code, owner string, locked bool) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.room != nil && code == f.code && f.room.Owner == owner {
		f.room.Locked = locked
	}
	return nil
}

func (f *fakeRoomStore) UpdateClosed(_ context.Context, code, owner string, closed bool) (bool, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.room == nil || code != f.code || f.room.Owner != owner {
		return false, nil
	}
	f.room.Closed = closed
	return true, nil
}

func boardHandler(caller string, rooms *fakeRooms, store *fakeRoomStore) *Handler {
	h := freeformHandler(caller, rooms)
	WithRoomStore(store)(h)
	return h
}

func ownedBoard() *fakeRoomStore {
	return &fakeRoomStore{code: freeformRoom, room: &Room{Owner: ownerID}}
}

const movableEnvelope = `{"v":1,"session":{"kind":"collab","interview":{"guestCanMoveNodes":true},"interviewRuntime":{"locked":false}}}`

// Comment-only access was enforced only in the browser: a guest that rewrote
// the canvas graph straight into the document wiped the board. A guest the
// host has not let move panels now gets a token that denies the graph's root
// types, which the relay enforces.
func TestMintToken_GuestMayNotWriteTheGraphUnlessTheHostLetsThem(t *testing.T) {
	body := `{"documentName":"` + freeformRoom + `"}`
	rooms := &fakeRooms{code: freeformRoom, host: ownerID, state: envelope("collab", false)}
	c := mintClaims(t, freeformHandler(strangerID, rooms), body)
	if c.RO || strings.Join(c.Deny, ",") != "edges,meta,nodes" {
		t.Fatalf("guest claims ro=%v deny=%v, want the graph denied", c.RO, c.Deny)
	}
	rooms.state = movableEnvelope
	if c := mintClaims(t, freeformHandler(strangerID, rooms), body); c.RO || len(c.Deny) != 0 {
		t.Fatalf("guest allowed to move panels: ro=%v deny=%v", c.RO, c.Deny)
	}
	if c := mintClaims(t, freeformHandler(ownerID, rooms), body); c.RO || len(c.Deny) != 0 {
		t.Fatalf("host: ro=%v deny=%v", c.RO, c.Deny)
	}
}

// The interview's guests get the same graph rule, from the interview's own
// envelope, and keep it when the room is not live.
func TestMintToken_InterviewGuestMayNotWriteTheGraph(t *testing.T) {
	const code = "INTERVIEWROOM"
	interviews := activeSession()
	interviews.docs["sess-1"].RoomCode = code
	guest := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews)
	guestBody := `{"documentName":"` + ownedDoc + `","guestToken":"` + inviteToken + `"}`
	if c := mintClaims(t, guest, guestBody); strings.Join(c.Deny, ",") != "edges,meta,nodes" {
		t.Fatalf("interview guest with no live room: deny=%v", c.Deny)
	}
	WithRoomAccess(&fakeRooms{code: code, host: ownerID, state: movableEnvelope})(guest)
	if c := mintClaims(t, guest, guestBody); len(c.Deny) != 0 {
		t.Fatalf("interview guest allowed to move panels: deny=%v", c.Deny)
	}
}

// The first member back after the room emptied took the host seat and could
// lock the creator out of their own board. The owner of a recorded board
// writes whoever holds the seat and whatever that host locked.
func TestBoardOwnerAlwaysWrites(t *testing.T) {
	body := `{"documentName":"` + freeformRoom + `"}`
	rooms := &fakeRooms{code: freeformRoom, host: strangerID, state: lockedEnvelope}
	if c := mintClaims(t, boardHandler(ownerID, rooms, ownedBoard()), body); c.RO || len(c.Deny) != 0 {
		t.Fatalf("owner under a non-owner host's lock: ro=%v deny=%v", c.RO, c.Deny)
	}
}

// A locked board used to become writable to everyone once its room emptied:
// the lock was read only from the live room's envelope.
func TestBoardLockOutlivesTheRoom(t *testing.T) {
	body := `{"documentName":"` + freeformRoom + `"}`
	store := ownedBoard()
	store.room.Locked = true
	notLive := &fakeRooms{code: "SOMEOTHERROOM"}
	if c := mintClaims(t, boardHandler(strangerID, notLive, store), body); !c.RO {
		t.Fatal("a locked board was writable with its room not live")
	}
	// A fresh room with no envelope yet reads the stored lock too.
	fresh := &fakeRooms{code: freeformRoom}
	if c := mintClaims(t, boardHandler(strangerID, fresh, store), body); !c.RO {
		t.Fatal("a locked board was writable in a room whose host had not published yet")
	}
	// What the host publishes now wins over what was stored.
	fresh.host, fresh.state = ownerID, envelope("collab", false)
	if c := mintClaims(t, boardHandler(strangerID, fresh, store), body); c.RO {
		t.Fatal("the owner's unlock did not reach a guest")
	}
	store.room.Locked = false
	if c := mintClaims(t, boardHandler(strangerID, notLive, store), body); c.RO || len(c.Deny) == 0 {
		t.Fatalf("unlocked board with no live room: ro=%v deny=%v, want graph denied", c.RO, c.Deny)
	}
	if c := mintClaims(t, boardHandler(ownerID, notLive, store), body); c.RO || len(c.Deny) != 0 {
		t.Fatalf("owner with no live room: ro=%v deny=%v", c.RO, c.Deny)
	}
}

func TestRemovedMemberAndClosedBoardAreRefused(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	body := `{"documentName":"` + freeformRoom + `"}`
	store := ownedBoard()
	store.banned = map[string]bool{strangerID: true}
	rec := mint(t, boardHandler(strangerID, nil, store), body)
	if rec.Code != http.StatusForbidden || !strings.Contains(rec.Body.String(), "removed") {
		t.Fatalf("removed member mint: %d %s", rec.Code, rec.Body.String())
	}
	verdict := authz(t, boardHandler(ownerID, nil, store), "relay-secret",
		`{"document":"`+freeformRoom+`","sub":"`+strangerID+`"}`)
	if got := strings.TrimSpace(verdict.Body.String()); !strings.Contains(got, `"allowed":false`) {
		t.Fatalf("removed member re-check = %s", got)
	}

	store.banned = nil
	store.room.Closed = true
	if rec := mint(t, boardHandler(strangerID, nil, store), body); rec.Code != http.StatusNotFound {
		t.Fatalf("closed board mint = %d, want 404", rec.Code)
	}
	if rec := mint(t, boardHandler(ownerID, nil, store), body); rec.Code != http.StatusOK {
		t.Fatalf("owner of a closed board = %d", rec.Code)
	}
}

func TestRoomAdmissionNamesTheOwnerAndRefusesWhomItMust(t *testing.T) {
	ctx := context.Background()
	store := &fakeRoomStore{code: freeformRoom}
	h := boardHandler(ownerID, nil, store)
	// A member opening a brand-new board records it as theirs.
	if owner, refusal, err := h.RoomAdmission(ctx, freeformRoom, ownerID, true); err != nil || owner != ownerID || refusal != "" {
		t.Fatalf("creator: owner=%q refusal=%q err=%v", owner, refusal, err)
	}
	if owner, _, _ := h.RoomAdmission(ctx, freeformRoom, strangerID, true); owner != ownerID {
		t.Fatalf("second member took the board: owner=%q", owner)
	}
	store.banned = map[string]bool{strangerID: true}
	if _, refusal, _ := h.RoomAdmission(ctx, freeformRoom, strangerID, true); refusal != RefusalRemoved {
		t.Fatalf("removed member refusal = %q", refusal)
	}
	store.banned = nil
	store.room.Closed = true
	if _, refusal, _ := h.RoomAdmission(ctx, freeformRoom, strangerID, true); refusal != RefusalClosed {
		t.Fatalf("closed board refusal = %q", refusal)
	}
	if _, refusal, _ := h.RoomAdmission(ctx, freeformRoom, ownerID, true); refusal != "" {
		t.Fatalf("owner refused their own closed board: %q", refusal)
	}
	if owner, refusal, _ := h.RoomAdmission(ctx, "UNRECORDEDROOM", strangerID, false); owner != "" || refusal != "" {
		t.Fatal("an unrecorded room was refused or owned")
	}
	short := &fakeRoomStore{code: "ABCD"}
	if owner, _, _ := boardHandler(ownerID, nil, short).RoomAdmission(ctx, "ABCD", ownerID, true); owner != "" || len(short.claimed) != 0 {
		t.Fatal("a code too short to be a board was recorded as one")
	}
}

type recordingCloser struct{ code, keep string }

func (c *recordingCloser) EjectOthers(code, keep string) int {
	c.code, c.keep = code, keep
	return 1
}

func TestOwnerClosesAndReopensTheBoard(t *testing.T) {
	relayHits := make(chan string, 4)
	relay := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		relayHits <- r.Header.Get("X-Collab-Secret") + " " + string(body)
		w.WriteHeader(http.StatusAccepted)
	}))
	t.Cleanup(relay.Close)
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	t.Setenv("HOCUSPOCUS_REVOKE_URL", "")

	store := ownedBoard()
	call := func(caller, action string) *httptest.ResponseRecorder {
		h := boardHandler(caller, nil, store)
		closer := &recordingCloser{}
		WithRoomCloser(closer)(h)
		WithRelayRevokeURL(func() string { return relay.URL + "/revoke" })(h)
		mux := http.NewServeMux()
		h.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/collab/rooms/"+freeformRoom+"/"+action, nil))
		if action == "close" && rec.Code == http.StatusOK && (closer.code != freeformRoom || closer.keep != caller) {
			t.Fatalf("live room not emptied: %+v", closer)
		}
		return rec
	}
	if rec := call(strangerID, "close"); rec.Code != http.StatusNotFound || store.room.Closed {
		t.Fatalf("a stranger closed the board: %d", rec.Code)
	}
	if rec := call(ownerID, "close"); rec.Code != http.StatusOK || !store.room.Closed {
		t.Fatalf("owner close = %d", rec.Code)
	}
	select {
	case hit := <-relayHits:
		if hit != `relay-secret {"document":"`+freeformRoom+`"}` {
			t.Fatalf("relay revoke = %q", hit)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("closing the board did not have the relay re-check it")
	}
	if rec := call(ownerID, "reopen"); rec.Code != http.StatusOK || store.room.Closed {
		t.Fatalf("owner reopen = %d", rec.Code)
	}
}

// A hub kick by a board's host is kept as a ban (for an account; a guest's
// token is no one to keep out) and reaches the removed member's relay
// connection now.
func TestRoomKickedRecordsTheBanForAnAccount(t *testing.T) {
	store := ownedBoard()
	store.bans = make(chan string, 2)
	h := boardHandler(ownerID, nil, store)
	h.RoomKicked(freeformRoom, "guest:token")
	h.RoomKicked(freeformRoom, strangerID)
	select {
	case got := <-store.bans:
		if got != freeformRoom+"/"+strangerID {
			t.Fatalf("ban = %q", got)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("the removal was not recorded")
	}
	select {
	case got := <-store.bans:
		t.Fatalf("a guest token was banned: %q", got)
	case <-time.After(50 * time.Millisecond):
	}
}

func TestRoomPolicyChangedStoresTheOwnersLock(t *testing.T) {
	store := ownedBoard()
	h := boardHandler(ownerID, nil, store)
	h.RoomPolicyChanged(freeformRoom, strangerID, true)
	h.RoomPolicyChanged(freeformRoom, ownerID, true)
	deadline := time.Now().Add(2 * time.Second)
	for {
		store.mu.Lock()
		locked := store.room.Locked
		store.mu.Unlock()
		if locked {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the owner's lock was not stored")
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func TestRelayAuthzCarriesTheDenyList(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	rooms := &fakeRooms{code: freeformRoom, host: ownerID, state: envelope("collab", false)}
	rec := authz(t, freeformHandler(ownerID, rooms), "relay-secret",
		`{"document":"`+freeformRoom+`","sub":"`+strangerID+`"}`)
	var verdict struct {
		Allowed bool     `json:"allowed"`
		Deny    []string `json:"deny"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &verdict); err != nil || !verdict.Allowed ||
		strings.Join(verdict.Deny, ",") != "edges,meta,nodes" {
		t.Fatalf("verdict = %s", rec.Body.String())
	}
}

func TestFreeformAccessRejectsLowercaseAndHyphenatedRoomAliases(t *testing.T) {
	const canon = "ABCDEFGHJK23"
	store := &fakeRoomStore{
		code:   canon,
		room:   &Room{Owner: ownerID},
		banned: map[string]bool{strangerID: true},
	}
	for _, alias := range []string{"abcdefghjk23", "ABCD-EFGH-JK23", "abcd-efgh-jk23"} {
		rec := mint(t, boardHandler(strangerID, nil, store), `{"documentName":"`+alias+`"}`)
		if rec.Code != http.StatusForbidden {
			t.Fatalf("banned member minting alias %q: status = %d, want 403; body = %s", alias, rec.Code, rec.Body.String())
		}
	}

	store.banned = nil
	store.room.Closed = true
	for _, alias := range []string{"abcdefghjk23", "ABCD-EFGH-JK23"} {
		rec := mint(t, boardHandler(strangerID, nil, store), `{"documentName":"`+alias+`"}`)
		if rec.Code != http.StatusNotFound {
			t.Fatalf("closed board minting alias %q: status = %d, want 404; body = %s", alias, rec.Code, rec.Body.String())
		}
	}

	// Even on an open board, non-canonical aliases must not mint a split-brain writable Yjs document.
	store.room.Closed = false
	for _, alias := range []string{"abcdefghjk23", "ABCD-EFGH-JK23"} {
		rec := mint(t, boardHandler(strangerID, nil, store), `{"documentName":"`+alias+`"}`)
		if rec.Code != http.StatusNotFound {
			t.Fatalf("open board minting non-canonical alias %q: status = %d, want 404", alias, rec.Code)
		}
	}
}

func TestRoomLifecycleNormalizesRoomCode(t *testing.T) {
	const canon = "ABCDEFGHJK23"
	store := &fakeRoomStore{code: canon, room: &Room{Owner: ownerID}}
	closer := &recordingCloser{}
	h := boardHandler(ownerID, nil, store)
	WithRoomCloser(closer)(h)
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/collab/rooms/abcd-efgh-jk23/close", nil))
	if rec.Code != http.StatusOK || !store.room.Closed {
		t.Fatalf("close hyphenatedlowercase room = %d closed=%v", rec.Code, store.room.Closed)
	}
	if closer.code != canon {
		t.Fatalf("EjectOthers called with %q, want canonical %q", closer.code, canon)
	}
}

// Regression test (F006): concurrent RevokeDocument and Close must never race
// WaitGroup.Add(1) against WaitGroup.Wait().
func TestRevokeDocumentConcurrentWithCloseHasNoWaitGroupRace(t *testing.T) {
	t.Setenv("COLLAB_TOKEN_SECRET", "0123456789abcdef0123456789abcdef")
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	defer srv.Close()
	t.Setenv("HOCUSPOCUS_REVOKE_URL", srv.URL)

	prevSpacing := revokeSpacing
	revokeSpacing = time.Millisecond
	t.Cleanup(func() { revokeSpacing = prevSpacing })

	for iter := 0; iter < 50; iter++ {
		h := NewHandler(nil, nil)
		h.revokeClient = srv.Client()

		start := make(chan struct{})
		var wg sync.WaitGroup
		for g := 0; g < 8; g++ {
			wg.Add(1)
			doc := "ABCDEFGHJK2" + string(rune('0'+g))
			go func(doc string) {
				defer wg.Done()
				<-start
				h.RevokeDocument(doc)
			}(doc)
		}
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			h.Close(context.Background())
		}()
		close(start)
		wg.Wait()
		h.Close(context.Background())
	}
}
