package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/realtime/hub"
	"github.com/LinearBits/linear-bits/shared/clientip"
)

// stalledAdmission answers like a database whose pool is exhausted: every
// read waits until its context ends.
type stalledAdmission struct{}

func (stalledAdmission) ProfileFromRequest(ctx context.Context, _ *http.Request) (*identitykit.Profile, int, string) {
	<-ctx.Done()
	return nil, http.StatusInternalServerError, "database error"
}

func (stalledAdmission) InterviewRoomAdmission(ctx context.Context, _, _ string) (bool, bool, string, error) {
	<-ctx.Done()
	return false, false, "", ctx.Err()
}

func (stalledAdmission) CollabRoomAdmission(ctx context.Context, _, _ string, _ bool) (string, string, error) {
	<-ctx.Done()
	return "", "", ctx.Err()
}

// /ws is outside the /api route deadline, so a handshake waited on a stalled
// database for as long as its client stayed connected. Its admission reads are
// bounded and answered 503 instead.
func TestWSAdmissionLookupsAreBounded(t *testing.T) {
	previous := wsAdmissionTimeout
	wsAdmissionTimeout = 50 * time.Millisecond
	t.Cleanup(func() { wsAdmissionTimeout = previous })

	handler := wsHandler(hub.New(), nil, stalledAdmission{})
	rec := httptest.NewRecorder()
	done := make(chan struct{})
	go func() {
		defer close(done)
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/ws?room=ABCDEFGHJK23", nil))
	}()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("the handshake is still waiting on a stalled admission read")
	}
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503 admission unavailable", rec.Code)
	}
}

type deadlineRoomAdmission struct {
	interviewErr error
	collabErr    error
}

func (deadlineRoomAdmission) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: "u1"}, 0, ""
}

func (a deadlineRoomAdmission) InterviewRoomAdmission(context.Context, string, string) (bool, bool, string, error) {
	return true, false, "", a.interviewErr
}

func (a deadlineRoomAdmission) CollabRoomAdmission(context.Context, string, string, bool) (string, string, error) {
	return "", "", a.collabErr
}

func TestWSAdmissionDeadlineExceededReturns504(t *testing.T) {
	for _, tc := range []struct {
		name string
		api  wsAdmission
	}{
		{name: "interview_deadline", api: deadlineRoomAdmission{interviewErr: context.DeadlineExceeded}},
		{name: "collab_deadline", api: deadlineRoomAdmission{collabErr: context.DeadlineExceeded}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			handler := wsHandler(hub.New(), nil, tc.api)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/ws?room=ABCDEFGHJK23", nil))
			if rec.Code != http.StatusGatewayTimeout {
				t.Fatalf("status = %d, want 504 (body=%s)", rec.Code, rec.Body.String())
			}
		})
	}
}

type forbiddenProfileAdmission struct {
	status int
	msg    string
}

func (a forbiddenProfileAdmission) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return nil, a.status, a.msg
}

func (forbiddenProfileAdmission) InterviewRoomAdmission(context.Context, string, string) (bool, bool, string, error) {
	return true, false, "", nil
}

func (forbiddenProfileAdmission) CollabRoomAdmission(context.Context, string, string, bool) (string, string, error) {
	return "", "", nil
}

func TestWSHandlerRefusesForbiddenAndServerErrorProfiles(t *testing.T) {
	for _, tc := range []struct {
		name       string
		status     int
		msg        string
		wantStatus int
	}{
		{name: "suspended_403", status: http.StatusForbidden, msg: "account suspended", wantStatus: http.StatusForbidden},
		{name: "db_error_500", status: http.StatusInternalServerError, msg: "db failure", wantStatus: http.StatusServiceUnavailable},
	} {
		t.Run(tc.name, func(t *testing.T) {
			handler := wsHandler(hub.New(), nil, forbiddenProfileAdmission{status: tc.status, msg: tc.msg})
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/ws?room=ABCDEFGHJK23", nil))
			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d (body=%s)", rec.Code, tc.wantStatus, rec.Body.String())
			}
		})
	}
}

func TestWSHandlerValidatesMethodAndMultiOriginBeforeSessionLookup(t *testing.T) {
	sessionCalled := false
	withSession := func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			sessionCalled = true
			next.ServeHTTP(w, r)
		})
	}
	handler := wsHandlerWithSession(hub.New(), []string{"https://app.example"}, nil, true, clientip.Resolver{}, withSession)

	req := httptest.NewRequest(http.MethodPost, "/ws?room=ABCDEFGHJK23", nil)
	req.Header.Set("Origin", "https://app.example")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusMethodNotAllowed || sessionCalled {
		t.Fatalf("POST /ws: code=%d sessionCalled=%v, want 405,false", rec.Code, sessionCalled)
	}

	req2 := httptest.NewRequest(http.MethodGet, "/ws?room=ABCDEFGHJK23", nil)
	req2.Header.Add("Origin", "https://app.example")
	req2.Header.Add("Origin", "https://evil.example")
	rec2 := httptest.NewRecorder()
	handler.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusForbidden || sessionCalled {
		t.Fatalf("multi-Origin /ws: code=%d sessionCalled=%v, want 403,false", rec2.Code, sessionCalled)
	}
}

type sessionKey struct{}

// sessionContextAdmission resolves the profile the way the app does: from the
// context the session middleware filled in.
type sessionContextAdmission struct {
	forbiddenProfileAdmission
	admitted *string
}

func (sessionContextAdmission) ProfileFromRequest(ctx context.Context, _ *http.Request) (*identitykit.Profile, int, string) {
	id, ok := ctx.Value(sessionKey{}).(string)
	if !ok {
		return nil, http.StatusUnauthorized, "missing session"
	}
	return &identitykit.Profile{ID: id}, 0, ""
}

func (a sessionContextAdmission) InterviewRoomAdmission(_ context.Context, _, profileID string) (bool, bool, string, error) {
	*a.admitted = profileID
	return false, true, "", nil
}

func TestWSHandlerAdmitsTheSignedInProfile(t *testing.T) {
	withSession := func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), sessionKey{}, "host-profile")))
		})
	}
	admitted := ""
	api := sessionContextAdmission{admitted: &admitted}
	handler := wsHandlerWithSession(hub.New(), nil, api, false, clientip.Resolver{}, withSession)
	handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/ws?room=ABCDEFGHJK23", nil))
	if admitted != "host-profile" {
		t.Fatalf("admission saw profile %q, want the signed-in host", admitted)
	}
}

type claimRecordingAdmission struct {
	claims []bool
}

func (a *claimRecordingAdmission) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: "member-1", IsAnonymous: false}, 0, ""
}

func (a *claimRecordingAdmission) InterviewRoomAdmission(context.Context, string, string) (bool, bool, string, error) {
	return false, false, "", nil
}

func (a *claimRecordingAdmission) CollabRoomAdmission(_ context.Context, _, _ string, claim bool) (string, string, error) {
	a.claims = append(a.claims, claim)
	return "", "", nil
}

func TestWSHandlerRefusesBoardClaimWithoutWebSocketUpgrade(t *testing.T) {
	api := &claimRecordingAdmission{}
	handler := wsHandler(hub.New(), nil, api)

	plain := httptest.NewRequest(http.MethodGet, "/ws?room=ABCDEFGHJK23&members=1", nil)
	handler.ServeHTTP(httptest.NewRecorder(), plain)
	if len(api.claims) != 1 || api.claims[0] {
		t.Fatalf("plain GET /ws claim = %v, want [false]", api.claims)
	}

	upgrade := httptest.NewRequest(http.MethodGet, "/ws?room=ABCDEFGHJK23&members=1", nil)
	upgrade.Header.Set("Connection", "keep-alive, Upgrade")
	upgrade.Header.Set("Upgrade", "websocket")
	upgrade.Header.Set("Sec-WebSocket-Key", "dGhlIHNhbXBsZSBub25jZQ==")
	handler.ServeHTTP(httptest.NewRecorder(), upgrade)
	if len(api.claims) != 2 || !api.claims[1] {
		t.Fatalf("upgrade GET /ws claim = %v, want [false, true]", api.claims)
	}
}
