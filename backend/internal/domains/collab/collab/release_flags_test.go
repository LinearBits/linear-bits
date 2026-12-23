package collab

import (
	"go/ast"
	"go/parser"
	"go/token"
	"net/http"
	"os"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func interviewOff(h *Handler) *Handler {
	WithFeatureGate(featureflags.StaticGate{featureflags.Interview: false})(h)
	return h
}

// Stopping session creation while the board's write capability keeps renewing
// inverts the kill switch: the REST metadata goes dark and the realtime data
// plane — where a misbehaving relay does its damage — stays up on 30-minute
// renewals. The host is affected too: authorizeDocument short-circuits on
// ownership, so only a release check can refuse them.
func TestInterviewOffRefusesInterviewDocumentMint(t *testing.T) {
	for name, caller := range map[string]*identitykit.Profile{
		"host":  {ID: ownerID},
		"guest": {ID: strangerID},
	} {
		t.Run(name, func(t *testing.T) {
			interviews := activeSession()
			h := interviewOff(NewHandler(fakeAuth{profile: caller}, interviews))
			body := `{"documentName":"` + ownedDoc + `","guestToken":"` + inviteToken + `"}`
			rec := mint(t, h, body)
			if rec.Code != http.StatusServiceUnavailable {
				t.Fatalf("status = %d, want 503; body = %s", rec.Code, rec.Body.String())
			}
			if got := rec.Header().Get("Retry-After"); got != "60" {
				t.Fatalf("Retry-After = %q, want %q", got, "60")
			}
			if strings.Contains(rec.Body.String(), `"token"`) {
				t.Fatalf("refusal still handed out a relay capability: %s", rec.Body.String())
			}
		})
	}
}

// Freeform room codes belong to rooms/games, not to the interview product, so
// the interview kill switch must not take them down with it.
func TestInterviewOffStillMintsFreeformRoomCode(t *testing.T) {
	interviews := activeSession()
	h := interviewOff(NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews))
	if rec := mint(t, h, `{"documentName":"ROOM-1234"}`); rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body = %s", rec.Code, rec.Body.String())
	}
}

// The other half of the split. /api/collab/authz is only ever asked about a
// connection the relay ALREADY holds, so an allowed:false there ejects a live
// peer mid-session — the exact thing internal/interview's drain table forbids
// when it keeps /end and approve/kick open so a host can wind a live room down.
// The release flag therefore produces no verdict here; the mint refusal above is
// what stops new capability from being issued.
func TestInterviewOffDoesNotSeverLiveInterviewSockets(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	for name, tc := range map[string]struct{ sub, gth string }{
		"host":  {sub: ownerID},
		"guest": {sub: strangerID, gth: GuestTokenHash(inviteToken)},
	} {
		t.Run(name, func(t *testing.T) {
			h := interviewOff(NewHandler(fakeAuth{profile: &identitykit.Profile{ID: tc.sub}}, activeSession()))
			rec := authz(t, h, "relay-secret", `{"document":"`+ownedDoc+`","sub":"`+tc.sub+`","gth":"`+tc.gth+`"}`)
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200; body = %s", rec.Code, rec.Body.String())
			}
			if !strings.Contains(rec.Body.String(), `"allowed":true`) {
				t.Fatalf("the kill switch severed a live interview peer before the host could drain the room: %s",
					rec.Body.String())
			}
		})
	}
}

// The drain still has to END. Ending the session (POST /api/interviews/{id}/end,
// open by the interview table) is what closes the board, and it must keep
// closing it while the flag is off — otherwise "reads stay open" would leave
// live boards with no way down at all.
func TestInterviewOffStillRevokesEndedSession(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	interviews := activeSession()
	interviews.docs["sess-1"].Status = "ended"
	h := interviewOff(NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews))
	body := `{"document":"` + ownedDoc + `","sub":"` + strangerID + `","gth":"` + GuestTokenHash(inviteToken) + `"}`
	rec := authz(t, h, "relay-secret", body)
	if !strings.Contains(rec.Body.String(), `"allowed":false`) {
		t.Fatalf("an ended session kept its guest connected: %s", rec.Body.String())
	}
}

// A kicked guest is the host's other de-escalation lever, and internal/interview
// keeps approve/kick open under the flag precisely so it still works.
func TestInterviewOffStillRevokesKickedGuest(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	interviews := activeSession()
	interviews.admission[strangerID] = "kicked"
	h := interviewOff(NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, interviews))
	body := `{"document":"` + ownedDoc + `","sub":"` + strangerID + `","gth":"` + GuestTokenHash(inviteToken) + `"}`
	rec := authz(t, h, "relay-secret", body)
	if !strings.Contains(rec.Body.String(), `"allowed":false`) {
		t.Fatalf("a kicked guest kept writing to the board: %s", rec.Body.String())
	}
}

func TestInterviewOffKeepsFreeformRoomSocketsConnected(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "relay-secret")
	h := interviewOff(NewHandler(fakeAuth{profile: &identitykit.Profile{ID: strangerID}}, activeSession()))
	rec := authz(t, h, "relay-secret", `{"document":"ROOM-1234","sub":"`+strangerID+`"}`)
	if !strings.Contains(rec.Body.String(), `"allowed":true`) {
		t.Fatalf("interview kill switch ejected a rooms peer: %s", rec.Body.String())
	}
}

// --- cross-package drift guard -------------------------------------------
//
// collab and internal/interview enforce the same `interview` kill switch from
// two sides, and they disagreed once already: collab ejected live boards while
// interview's table promised a host could wind one down. Neither package can
// see the other's comment table, so this test reads both.

// interviewDrainRows are the rows of internal/interview's Register table that
// collab's split is derived from. If one of them is edited away, the reasoning
// behind "authz never refuses on the flag" is gone and this file must be
// revisited rather than silently left behind.
var interviewDrainRows = []string{
	"POST /api/interviews/{id}/end",
	"participants approve/kick",
}

func TestInterviewDrainTableStillJustifiesCollabSplit(t *testing.T) {
	src := parseDoc(t, "../../career/interview/api.go", "Register")
	for _, row := range interviewDrainRows {
		if !strings.Contains(src, row) {
			t.Fatalf("internal/domains/career/interview's drain table no longer documents %q.\n"+
				"collab keeps live sockets authorized because that table promises a host "+
				"can still end/kick a live room. Reconcile both tables before removing it.\n"+
				"table was:\n%s", row, src)
		}
	}
	// The rows must still be on the OPEN side: a table that closed /end would
	// leave live boards with no way down, which changes collab's answer.
	for _, row := range interviewDrainRows {
		if strings.Contains(src, "closed: "+row) {
			t.Fatalf("internal/domains/career/interview now CLOSES %q; collab's authz split assumed it stays open", row)
		}
	}
}

// The de-escalation path collab promises a draining host (handleRelayAuthz's
// comment) must be what internal/interview actually leaves open. It once
// claimed "lock the canvas, rotate the invite" while interview refused both
// with the drain 503, so a host reading it reached for a lever that was gone.
func TestCollabDrainLeversMatchInterviewTable(t *testing.T) {
	table := parseDoc(t, "../../career/interview/api.go", "Register")
	if !strings.Contains(table, "closed: POST /api/interviews/{id}/rotate-token") {
		t.Fatalf("internal/domains/career/interview no longer closes rotate-token while draining; "+
			"collab's authz comment says it is closed — reconcile them.\ntable:\n%s", table)
	}
	if !strings.Contains(table, "guestLinkEnabled:false") {
		t.Fatalf("internal/domains/career/interview's drain table no longer keeps guestLinkEnabled:false open; "+
			"collab's authz comment names it as the host's lever.\ntable:\n%s", table)
	}
	src, err := os.ReadFile("api.go")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(src), "kick the guest, lock\n\t// the canvas, rotate the invite) that internal/interview keeps open") {
		t.Fatal("handleRelayAuthz again promises lock/rotate as drain levers")
	}
	if !strings.Contains(string(src), "Locking\n\t// the canvas and rotating the invite are NOT on it") {
		t.Fatal("handleRelayAuthz no longer says lock and rotate are closed while draining")
	}
}

// The collab side of the same contract, asserted structurally rather than by
// comment: the mint must consult the release gate and the relay re-check must
// not. Re-adding the gate to handleRelayAuthz is exactly the regression this
// round removed.
func TestCollabReleaseGateIsOnMintOnly(t *testing.T) {
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, "api.go", nil, parser.ParseComments)
	if err != nil {
		t.Fatalf("parse api.go: %v", err)
	}
	seen := map[string]bool{}
	for _, decl := range file.Decls {
		fn, ok := decl.(*ast.FuncDecl)
		if !ok || fn.Body == nil {
			continue
		}
		if fn.Name.Name != "handleMintToken" && fn.Name.Name != "handleRelayAuthz" {
			continue
		}
		ast.Inspect(fn.Body, func(n ast.Node) bool {
			sel, ok := n.(*ast.SelectorExpr)
			if ok && sel.Sel.Name == "interviewCollabEnabled" {
				seen[fn.Name.Name] = true
			}
			return true
		})
	}
	if !seen["handleMintToken"] {
		t.Fatal("handleMintToken no longer checks interviewCollabEnabled — the kill switch " +
			"would keep issuing fresh relay write capability while the product is off")
	}
	if seen["handleRelayAuthz"] {
		t.Fatal("handleRelayAuthz checks interviewCollabEnabled again: the relay only asks " +
			"about connections it already holds, so a refusal there ejects a live peer and " +
			"contradicts internal/interview's drain table (see TestInterviewDrainTableStillJustifiesCollabSplit)")
	}
}

// parseDoc returns the doc comment of the named func/method in path.
func parseDoc(t *testing.T, path, name string) string {
	t.Helper()
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, path, nil, parser.ParseComments)
	if err != nil {
		t.Fatalf("parse %s: %v", path, err)
	}
	for _, decl := range file.Decls {
		fn, ok := decl.(*ast.FuncDecl)
		if !ok || fn.Name.Name != name {
			continue
		}
		if fn.Doc == nil {
			t.Fatalf("%s in %s has no doc comment — the drain table it carried is gone", name, path)
		}
		return fn.Doc.Text()
	}
	t.Fatalf("no func %s found in %s", name, path)
	return ""
}
