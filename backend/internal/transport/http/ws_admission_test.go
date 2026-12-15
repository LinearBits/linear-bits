package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/realtime/hub"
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
