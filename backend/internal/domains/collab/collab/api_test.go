package collab

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const (
	ownerID     = "11111111-1111-4111-8111-111111111111"
	strangerID  = "22222222-2222-4222-8222-222222222222"
	ownedDoc    = InterviewDocPrefix + "sess-1"
	missingDoc  = InterviewDocPrefix + "sess-missing"
	inviteToken = "guest-tok-1"
)

type fakeAuth struct{ profile *identitykit.Profile }

func (a fakeAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.profile, 0, ""
}

type joined struct{ sessionID, profileID, role string }

type fakeInterviews struct {
	docs         map[string]*InterviewDoc
	calls        int
	participants []joined
	admission    map[string]string // profileID → pending|approved|kicked
	roomCodes    map[string]string // freeform document name → active session id
	endedCodes   map[string]string // freeform document name → owner of the ended session holding it
	// roomCodeLookups counts RoomCodeSession calls.
	roomCodeLookups int
}

func (f *fakeInterviews) InterviewDoc(_ context.Context, sessionID string) (*InterviewDoc, error) {
	f.calls++
	return f.docs[sessionID], nil
}

func (f *fakeInterviews) RoomCodeSession(_ context.Context, doc string) (string, string, bool, error) {
	f.roomCodeLookups++
	if id := f.roomCodes[doc]; id != "" {
		owner := ""
		if d := f.docs[id]; d != nil {
			owner = d.OwnerProfileID
		}
		return id, owner, true, nil
	}
	if owner, ended := f.endedCodes[doc]; ended {
		return "ended-session", owner, false, nil
	}
	return "", "", false, nil
}

func (f *fakeInterviews) RecordParticipant(_ context.Context, sessionID, profileID, role string) error {
	f.participants = append(f.participants, joined{sessionID, profileID, role})
	return nil
}

func (f *fakeInterviews) ParticipantAdmission(_ context.Context, _, profileID string) (string, error) {
	if f.admission == nil {
		return "approved", nil
	}
	return f.admission[profileID], nil
}

func activeSession() *fakeInterviews {
	return &fakeInterviews{
		docs: map[string]*InterviewDoc{
			"sess-1": {
				OwnerProfileID:   ownerID,
				GuestToken:       inviteToken,
				GuestLinkEnabled: true,
				Status:           "active",
			},
		},
		admission: map[string]string{strangerID: "approved"},
	}
}

func mint(t *testing.T, h *Handler, body string) *httptest.ResponseRecorder {
	t.Helper()
	t.Setenv("HOCUSPOCUS_ALLOW_INSECURE", "true")
	req := httptest.NewRequest("POST", "/api/collab/token", strings.NewReader(body))
	rec := httptest.NewRecorder()
	mux := http.NewServeMux()
	h.Register(mux)
	mux.ServeHTTP(rec, req)
	return rec
}

func TestMintToken_RejectsForeignInterviewDocument(t *testing.T) {
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, activeSession())
	rec := mint(t, h, `{"documentName":"`+ownedDoc+`"}`)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404; body = %s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "token") {
		t.Fatalf("response leaked a token: %s", rec.Body.String())
	}
}

func TestMintToken_AllowsOwner(t *testing.T) {
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, activeSession())
	if rec := mint(t, h, `{"documentName":"`+ownedDoc+`"}`); rec.Code != http.StatusOK {
		t.Fatalf("owner status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
}

func TestMintToken_AllowsGuestWithInviteToken(t *testing.T) {
	interviews := activeSession()
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews)
	body := `{"documentName":"` + ownedDoc + `","guestToken":"` + inviteToken + `"}`
	if rec := mint(t, h, body); rec.Code != http.StatusOK {
		t.Fatalf("guest status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
	// The join is the only evidence an attestation credential may bind to.
	want := joined{"sess-1", strangerID, "guest"}
	if len(interviews.participants) != 1 || interviews.participants[0] != want {
		t.Fatalf("participants = %+v, want %+v", interviews.participants, want)
	}
}

func TestMintToken_RejectsGuestPendingAdmission(t *testing.T) {
	interviews := activeSession()
	interviews.admission[strangerID] = "pending"
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews)
	body := `{"documentName":"` + ownedDoc + `","guestToken":"` + inviteToken + `"}`
	rec := mint(t, h, body)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("pending guest status = %d, want 403; body = %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), "waiting for host approval") {
		t.Fatalf("pending guest body = %s, want the waiting-room message", rec.Body.String())
	}
}

// A kicked guest used to get the waiting-room 403, so the client kept saying
// "you join automatically" and re-minted every 5s for half an hour.
func TestMintToken_RejectsKickedGuestAsRemoved(t *testing.T) {
	interviews := activeSession()
	interviews.admission[strangerID] = "kicked"
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews)
	body := `{"documentName":"` + ownedDoc + `","guestToken":"` + inviteToken + `"}`
	rec := mint(t, h, body)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("kicked guest status = %d, want 403; body = %s", rec.Code, rec.Body.String())
	}
	got := rec.Body.String()
	if !strings.Contains(got, "removed from the interview") {
		t.Fatalf("kicked guest body = %s, want a removal message", got)
	}
	if strings.Contains(got, "approval") {
		t.Fatalf("kicked guest body = %s, must not read as the waiting room", got)
	}
	if len(interviews.participants) != 0 {
		t.Fatalf("a kicked guest must not be recorded as joined: %+v", interviews.participants)
	}
}

func TestMintToken_AllowsAnonymousGuestWhenApproved(t *testing.T) {
	interviews := activeSession()
	anonID := "33333333-3333-4333-8333-333333333333"
	interviews.admission[anonID] = "approved"
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: anonID, IsAnonymous: true}}, interviews)
	body := `{"documentName":"` + ownedDoc + `","guestToken":"` + inviteToken + `"}`
	if rec := mint(t, h, body); rec.Code != http.StatusOK {
		t.Fatalf("anonymous guest status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
}

func TestMintToken_RejectsGuestWhenCanvasLocked(t *testing.T) {
	interviews := activeSession()
	interviews.docs["sess-1"].CanvasLocked = true
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews)

	body := `{"documentName":"` + ownedDoc + `","guestToken":"` + inviteToken + `"}`
	if rec := mint(t, h, body); rec.Code != http.StatusForbidden {
		t.Fatalf("guest status = %d, want 403; body = %s", rec.Code, rec.Body.String())
	}
	if len(interviews.participants) != 0 {
		t.Fatalf("rejected guest was recorded as a participant: %+v", interviews.participants)
	}
	// The host still owns the board while it is frozen to guests.
	host := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, interviews)
	if rec := mint(t, host, `{"documentName":"`+ownedDoc+`"}`); rec.Code != http.StatusOK {
		t.Fatalf("host status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
}

func TestMintToken_RejectsGuestWithStaleInviteToken(t *testing.T) {
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, activeSession())
	body := `{"documentName":"` + ownedDoc + `","guestToken":"rotated-away"}`
	if rec := mint(t, h, body); rec.Code != http.StatusNotFound {
		t.Fatalf("stale token status = %d, want 404", rec.Code)
	}
}

func TestMintToken_RejectsGuestWhenLinkDisabledOrEnded(t *testing.T) {
	for name, mutate := range map[string]func(*InterviewDoc){
		"link disabled": func(d *InterviewDoc) { d.GuestLinkEnabled = false },
		"session ended": func(d *InterviewDoc) { d.Status = "ended" },
	} {
		t.Run(name, func(t *testing.T) {
			interviews := activeSession()
			mutate(interviews.docs["sess-1"])
			h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews)
			body := `{"documentName":"` + ownedDoc + `","guestToken":"` + inviteToken + `"}`
			if rec := mint(t, h, body); rec.Code != http.StatusNotFound {
				t.Fatalf("status = %d, want 404", rec.Code)
			}
		})
	}
}

func TestMintToken_RejectsUnknownInterviewDocument(t *testing.T) {
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, activeSession())
	if rec := mint(t, h, `{"documentName":"`+missingDoc+`"}`); rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", rec.Code)
	}
}

// Freeform room codes carry no server-side record: the opaque code is the share
// capability, so a signed-in caller that knows it may join without an interview
// lookup while no live interview holds the code.
func TestMintToken_AllowsOpaqueRoomCodeWithoutLookup(t *testing.T) {
	interviews := activeSession()
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews)
	if rec := mint(t, h, `{"documentName":"ROOM-1234"}`); rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
	if interviews.calls != 0 {
		t.Fatalf("room code triggered %d interview lookups, want 0", interviews.calls)
	}
}

// A host's personal room code is reused across interviews and known to every
// past guest, and older clients named the interview board after it. While an
// interview holds the code, its freeform document takes the interview's checks.
func TestMintToken_RoomCodeHeldByLiveInterviewNeedsItsInvite(t *testing.T) {
	const code = "PERSONALCODE"
	interviews := activeSession()
	interviews.roomCodes = map[string]string{code: "sess-1"}
	stranger := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews)
	if rec := mint(t, stranger, `{"documentName":"`+code+`"}`); rec.Code != http.StatusNotFound {
		t.Fatalf("past guest without the invite: status = %d, want 404; body = %s", rec.Code, rec.Body.String())
	}
	interviews.admission[strangerID] = "pending"
	body := `{"documentName":"` + code + `","guestToken":"` + inviteToken + `"}`
	if rec := mint(t, stranger, body); rec.Code != http.StatusForbidden {
		t.Fatalf("unapproved guest: status = %d, want 403; body = %s", rec.Code, rec.Body.String())
	}
	interviews.admission[strangerID] = "approved"
	if rec := mint(t, stranger, body); rec.Code != http.StatusOK {
		t.Fatalf("approved guest: status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
	owner := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, interviews)
	if rec := mint(t, owner, `{"documentName":"`+code+`"}`); rec.Code != http.StatusOK {
		t.Fatalf("host: status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
	// Once no interview holds it at all (the code moved on), it is an ordinary
	// freeform room again.
	interviews.roomCodes = nil
	if rec := mint(t, stranger, `{"documentName":"`+code+`"}`); rec.Code != http.StatusOK {
		t.Fatalf("freeform room after the interview: status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
}

// An ended session keeps its room code, and the hub keeps that room the
// interview's: the owner may open it, nobody else gets in. The document named
// by the code fell through to "anyone signed in with the code" the moment the
// session ended, so every past guest of a personal room could open it.
func TestMintToken_RoomCodeHeldByEndedInterviewIsTheOwnersAlone(t *testing.T) {
	const code = "PERSONALCODE"
	interviews := activeSession()
	interviews.endedCodes = map[string]string{code: ownerID}
	stranger := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews)
	body := `{"documentName":"` + code + `","guestToken":"` + inviteToken + `"}`
	if rec := mint(t, stranger, body); rec.Code != http.StatusNotFound {
		t.Fatalf("past guest after the interview ended: status = %d, want 404; body = %s", rec.Code, rec.Body.String())
	}
	owner := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, interviews)
	if rec := mint(t, owner, `{"documentName":"`+code+`"}`); rec.Code != http.StatusOK {
		t.Fatalf("owner reviewing their ended room: status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
	// An ended session with no owner left (erased account) admits nobody.
	interviews.endedCodes = map[string]string{code: ""}
	if rec := mint(t, owner, `{"documentName":"`+code+`"}`); rec.Code != http.StatusNotFound {
		t.Fatalf("ownerless ended room: status = %d, want 404; body = %s", rec.Code, rec.Body.String())
	}
}

// A room code must not be able to smuggle a reserved namespace past the guard.
func TestMintToken_RejectsRoomCodeWithReservedSeparator(t *testing.T) {
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, activeSession())
	for _, doc := range []string{"interview:sess-1 ", "room:sess-1", "a/b", "a b"} {
		if rec := mint(t, h, `{"documentName":"`+doc+`"}`); rec.Code == http.StatusOK {
			t.Fatalf("documentName %q was accepted", doc)
		}
	}
}

// A 4-character room code is ~20 bits and is recycled the moment the room
// empties, but the Yjs document keyed by it outlives the session — so minting a
// relay capability for one hands the caller whatever the last session drew.
func TestMintToken_RejectsGuessableShortRoomCode(t *testing.T) {
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, activeSession())
	for _, doc := range []string{"ABCD", "AB-CD", "1234567"} {
		if rec := mint(t, h, `{"documentName":"`+doc+`"}`); rec.Code != http.StatusNotFound {
			t.Fatalf("documentName %q status = %d, want 404", doc, rec.Code)
		}
	}
}

func authz(t *testing.T, h *Handler, secret, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest("POST", "/api/collab/authz", strings.NewReader(body))
	if secret != "" {
		req.Header.Set("X-Collab-Secret", secret)
	}
	rec := httptest.NewRecorder()
	mux := http.NewServeMux()
	h.Register(mux)
	mux.ServeHTTP(rec, req)
	return rec
}

func TestRelayAuthz_RevokesGuestWhenCanvasLockedButKeepsHost(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	interviews := activeSession()
	interviews.docs["sess-1"].CanvasLocked = true
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, interviews)

	rec := authz(t, h, "relay-secret", `{"document":"`+ownedDoc+`","sub":"`+strangerID+`"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), `"allowed":false`) {
		t.Fatalf("locked canvas kept the guest connected: %s", rec.Body.String())
	}

	rec = authz(t, h, "relay-secret", `{"document":"`+ownedDoc+`","sub":"`+ownerID+`"}`)
	if !strings.Contains(rec.Body.String(), `"allowed":true`) {
		t.Fatalf("host was revoked from their own board: %s", rec.Body.String())
	}
}

func TestRelayAuthz_RevokesFreeformPeerWhenAnInterviewTakesTheRoomCode(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	const code = "PERSONALCODE"
	interviews := activeSession()
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, interviews)
	peer := `{"document":"` + code + `","sub":"` + strangerID + `"}`
	if rec := authz(t, h, "relay-secret", peer); !strings.Contains(rec.Body.String(), `"allowed":true`) {
		t.Fatalf("freeform peer was revoked with no interview on the code: %s", rec.Body.String())
	}
	interviews.roomCodes = map[string]string{code: "sess-1"}
	if rec := authz(t, h, "relay-secret", peer); !strings.Contains(rec.Body.String(), `"allowed":false`) {
		t.Fatalf("peer without the invite kept the interview's room-code board: %s", rec.Body.String())
	}
	host := `{"document":"` + code + `","sub":"` + ownerID + `"}`
	if rec := authz(t, h, "relay-secret", host); !strings.Contains(rec.Body.String(), `"allowed":true`) {
		t.Fatalf("host was revoked from their own room-code board: %s", rec.Body.String())
	}
}

// A guest still connected to a room-code board when the host ends the interview
// was allowed on every later re-check: the code no longer named an active
// session, so it read as an ordinary freeform room.
func TestRelayAuthz_RevokesRoomCodeBoardGuestsWhenTheInterviewEnds(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	const code = "PERSONALCODE"
	interviews := activeSession()
	interviews.roomCodes = map[string]string{code: "sess-1"}
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, interviews)
	guest := `{"document":"` + code + `","sub":"` + strangerID + `","gth":"` + GuestTokenHash(inviteToken) + `"}`
	if rec := authz(t, h, "relay-secret", guest); !strings.Contains(rec.Body.String(), `"allowed":true`) {
		t.Fatalf("approved guest refused during the interview: %s", rec.Body.String())
	}
	interviews.roomCodes = nil
	interviews.endedCodes = map[string]string{code: ownerID}
	if rec := authz(t, h, "relay-secret", guest); !strings.Contains(rec.Body.String(), `"allowed":false`) {
		t.Fatalf("guest kept the board after the interview ended: %s", rec.Body.String())
	}
	host := `{"document":"` + code + `","sub":"` + ownerID + `"}`
	if rec := authz(t, h, "relay-secret", host); !strings.Contains(rec.Body.String(), `"allowed":true`) {
		t.Fatalf("owner lost their own ended room: %s", rec.Body.String())
	}
}

// The relay re-checks every connection each sweep: a freeform document used to
// read the same room-code session row twice per check (active, then ended).
func TestRelayAuthz_FreeformReadsTheRoomCodeSessionOnce(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	const code = "PERSONALCODE"
	interviews := activeSession()
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, interviews)
	rec := authz(t, h, "relay-secret", `{"document":"`+code+`","sub":"`+strangerID+`"}`)
	if !strings.Contains(rec.Body.String(), `"allowed":true`) {
		t.Fatalf("freeform board refused: %s", rec.Body.String())
	}
	if interviews.roomCodeLookups != 1 {
		t.Fatalf("room-code session lookups = %d, want 1", interviews.roomCodeLookups)
	}
}

// Each reconnect re-mints; recording the join every time wrote one row per
// reconnect. A holder's join is recorded once per participantRecordInterval.
func TestMintToken_RecordsARepeatJoinOncePerInterval(t *testing.T) {
	interviews := activeSession()
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews)
	body := `{"documentName":"` + ownedDoc + `","guestToken":"` + inviteToken + `"}`
	for i := 0; i < 3; i++ {
		if rec := mint(t, h, body); rec.Code != http.StatusOK {
			t.Fatalf("mint %d: status = %d; body = %s", i, rec.Code, rec.Body.String())
		}
	}
	if len(interviews.participants) != 1 {
		t.Fatalf("participants recorded %d times, want 1: %+v", len(interviews.participants), interviews.participants)
	}
}

func TestRelayAuthz_RevokesGuestWhenSessionEnded(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	interviews := activeSession()
	interviews.docs["sess-1"].Status = "ended"
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, interviews)

	rec := authz(t, h, "relay-secret", `{"document":"`+ownedDoc+`","sub":"`+strangerID+`"}`)
	if !strings.Contains(rec.Body.String(), `"allowed":false`) {
		t.Fatalf("ended session kept the guest connected: %s", rec.Body.String())
	}
	rec = authz(t, h, "relay-secret", `{"document":"`+ownedDoc+`","sub":"`+ownerID+`"}`)
	if !strings.Contains(rec.Body.String(), `"allowed":false`) {
		t.Fatalf("ended session kept the host connected: %s", rec.Body.String())
	}
}

func TestMintToken_RejectsHostWhenSessionEnded(t *testing.T) {
	interviews := activeSession()
	interviews.docs["sess-1"].Status = "ended"
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, interviews)
	if rec := mint(t, h, `{"documentName":"`+ownedDoc+`"}`); rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404; body = %s", rec.Code, rec.Body.String())
	}
}

func TestRelayAuthz_RevokesGuestWhenInviteRotated(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	interviews := activeSession()
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, interviews)
	oldHash := GuestTokenHash(inviteToken)
	rec := authz(t, h, "relay-secret",
		`{"document":"`+ownedDoc+`","sub":"`+strangerID+`","gth":"`+oldHash+`"}`)
	if !strings.Contains(rec.Body.String(), `"allowed":true`) {
		t.Fatalf("guest with live invite hash should stay connected: %s", rec.Body.String())
	}
	interviews.docs["sess-1"].GuestToken = "rotated-token"
	rec = authz(t, h, "relay-secret",
		`{"document":"`+ownedDoc+`","sub":"`+strangerID+`","gth":"`+oldHash+`"}`)
	if !strings.Contains(rec.Body.String(), `"allowed":false`) {
		t.Fatalf("rotated invite kept the guest connected: %s", rec.Body.String())
	}
}

func TestRelayAuthz_RequiresTheSharedSecret(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, activeSession())
	for name, secret := range map[string]string{"missing": "", "wrong": "nope"} {
		t.Run(name, func(t *testing.T) {
			rec := authz(t, h, secret, `{"document":"`+ownedDoc+`","sub":"`+ownerID+`"}`)
			if rec.Code != http.StatusUnauthorized {
				t.Fatalf("status = %d, want 401", rec.Code)
			}
		})
	}
}

// The relay only re-checks when it has a secret to present; without one the
// endpoint must not become an unauthenticated session probe.
func TestRelayAuthz_HiddenWhenNoSecretConfigured(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "")
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, activeSession())
	rec := authz(t, h, "", `{"document":"`+ownedDoc+`","sub":"`+ownerID+`"}`)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", rec.Code)
	}
}

type failingInterviewDoc struct{ *fakeInterviews }

func (f failingInterviewDoc) InterviewDoc(context.Context, string) (*InterviewDoc, error) {
	return nil, errors.New("db blip")
}

// Infra failures return 503 (unknown). The relay retries once then fails closed;
// only an explicit allowed:false is an immediate revoke.
func TestRelayAuthz_FailsOpenOnInfrastructureError(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	base := activeSession()
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID}}, failingInterviewDoc{base})
	rec := authz(t, h, "relay-secret", `{"document":"`+ownedDoc+`","sub":"`+ownerID+`"}`)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503; body = %s", rec.Code, rec.Body.String())
	}
}

type failingRoomCodeLookup struct{ *fakeInterviews }

func (f failingRoomCodeLookup) RoomCodeSession(context.Context, string) (string, string, bool, error) {
	return "", "", false, errors.New("db blip")
}

// A DB blip while resolving an anonymous candidate's room-code board is not a
// refusal: it answers a retryable 503, not 401 "sign in required".
func TestMintToken_AnonymousRoomCodeLookupErrorIsRetryable(t *testing.T) {
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID, IsAnonymous: true}}, failingRoomCodeLookup{activeSession()})
	rec := mint(t, h, `{"documentName":"PERSONALCODE","guestToken":"`+inviteToken+`"}`)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503; body = %s", rec.Code, rec.Body.String())
	}
}

func TestMintToken_RejectsAnonymous(t *testing.T) {
	h := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: ownerID, IsAnonymous: true}}, activeSession())
	if rec := mint(t, h, `{"documentName":"`+ownedDoc+`"}`); rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

// A collaboration board (a freeform room code) is for signed-in accounts. An
// anonymous profile cannot mint its document capability — not even by sending
// an invite token, which only ever opens an interview document — and neither
// can a caller with no profile at all. Interview candidates keep joining
// anonymously with their invite (TestMintToken_AllowsAnonymousGuestWhenApproved).
func TestMintToken_CollaborationBoardNeedsAnAccount(t *testing.T) {
	anonymous := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID, IsAnonymous: true}}, activeSession())
	for _, body := range []string{
		`{"documentName":"ROOM-1234"}`,
		`{"documentName":"ROOM-1234","guestToken":"` + inviteToken + `"}`,
	} {
		if rec := mint(t, anonymous, body); rec.Code != http.StatusUnauthorized {
			t.Fatalf("anonymous %s: status = %d, want 401", body, rec.Code)
		}
	}
	nobody := NewHandler(fakeAuth{}, activeSession())
	if rec := mint(t, nobody, `{"documentName":"ROOM-1234"}`); rec.Code != http.StatusUnauthorized {
		t.Fatalf("no profile: status = %d, want 401", rec.Code)
	}

	// However, if a live interview holds the room code, an approved anonymous
	// candidate presenting the valid guestToken may mint for that room-code board.
	const interviewRoomCode = "PERSONALCODE"
	interviews := activeSession()
	interviews.roomCodes = map[string]string{interviewRoomCode: "sess-1"}
	interviews.admission[strangerID] = "approved"
	anonCandidate := NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID, IsAnonymous: true}}, interviews)
	if rec := mint(t, anonCandidate, `{"documentName":"`+interviewRoomCode+`","guestToken":"`+inviteToken+`"}`); rec.Code != http.StatusOK {
		t.Fatalf("approved anonymous guest on room-code interview board: status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
}

func TestRelayAuthz_RevokesSuspendedAndErasedAccounts(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "0123456789abcdef0123456789abcdef")

	postAuthz := func(t *testing.T, h *Handler, body string) *httptest.ResponseRecorder {
		t.Helper()
		mux := http.NewServeMux()
		h.Register(mux)
		req := httptest.NewRequest(http.MethodPost, "/api/collab/authz", strings.NewReader(body))
		req.Header.Set("X-Collab-Secret", "0123456789abcdef0123456789abcdef")
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}

	// Suspended owner on an interview doc is revoked immediately.
	h := NewHandler(nil, activeSession(), WithProfileStatusChecker(func(_ context.Context, profileID string) (bool, bool, error) {
		return profileID != ownerID, false, nil
	}))
	rec := postAuthz(t, h, `{"document":"`+ownedDoc+`","sub":"`+ownerID+`"}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"allowed":false`) {
		t.Fatalf("suspended owner authz: status=%d body=%s, want allowed:false", rec.Code, rec.Body.String())
	}

	// Erased/anonymous account on a freeform room is revoked immediately.
	h2 := NewHandler(nil, activeSession(), WithProfileStatusChecker(func(_ context.Context, _ string) (bool, bool, error) {
		return true, true, nil
	}))
	rec = postAuthz(t, h2, `{"document":"ROOM-1234","sub":"`+ownerID+`"}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"allowed":false`) {
		t.Fatalf("anonymous/erased freeform authz: status=%d body=%s, want allowed:false", rec.Code, rec.Body.String())
	}

	// Active anonymous candidate on an approved interview stays allowed.
	interviews := activeSession()
	interviews.admission[strangerID] = "approved"
	h3 := NewHandler(nil, interviews, WithProfileStatusChecker(func(_ context.Context, _ string) (bool, bool, error) {
		return true, true, nil
	}))
	rec = postAuthz(t, h3, `{"document":"`+ownedDoc+`","sub":"`+strangerID+`","gth":"`+GuestTokenHash(inviteToken)+`"}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"allowed":true`) {
		t.Fatalf("active anonymous interview guest authz: status=%d body=%s, want allowed:true", rec.Code, rec.Body.String())
	}
}
