package clienterror

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// --- test doubles ---

type stubStore struct {
	calls     int
	ctxErr    error
	report    Report
	profileID *string
	userAgent string
	ip        string
	err       error
}

func (s *stubStore) Create(
	ctx context.Context, report Report, profileID *string, ua, ip string,
) error {
	s.calls++
	s.ctxErr = ctx.Err()
	s.report, s.profileID, s.userAgent, s.ip = report, profileID, ua, ip
	return s.err
}

type stubAuth struct{ p *identitykit.Profile }

func (s stubAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if s.p == nil {
		return nil, http.StatusUnauthorized, "missing session"
	}
	return s.p, 0, ""
}

func serve(t *testing.T, h *Handler, req *http.Request) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)
	return rr
}

func postReport(t *testing.T, body any) *http.Request {
	t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/client-errors", bytes.NewReader(raw))
	req.Header.Set("User-Agent", "TestAgent/1.0")
	req.RemoteAddr = "203.0.113.7:5555"
	return req
}

// --- capture ---

func TestReportAcceptsAnonymousVisitor(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{})

	rr := serve(t, h, postReport(t, ReportInput{
		V:       1,
		Name:    "TypeError",
		Message: "Cannot read properties of undefined (reading 'id')",
		Stack:   "TypeError: boom\n    at Panel (/assets/index-a1b2.js:12:9)",
		Where:   "panel-body",
		Tags:    map[string]string{"panel": "problem-run-studio"},
		Extra:   map[string]string{"componentStack": "at Panel"},
		URL:     "https://linearbits.com/learn/two-sum",
		Release: "2026.08.05",
		At:      time.Now().UnixMilli(),
	}))

	if rr.Code != http.StatusAccepted {
		t.Fatalf("status=%d want 202 body=%s", rr.Code, rr.Body.String())
	}
	if store.calls != 1 {
		t.Fatalf("store calls=%d want 1", store.calls)
	}
	if store.profileID != nil {
		t.Fatalf("profileID=%v want nil for an anonymous reporter", *store.profileID)
	}
	if store.report.Where != "panel-body" || store.report.App != "learn" {
		t.Fatalf("report=%+v want where=panel-body app=learn", store.report)
	}
	if store.report.Fingerprint == "" {
		t.Fatal("fingerprint must be server-computed, got empty")
	}
	if store.ip != "203.0.113.7" {
		t.Fatalf("ip=%q want the socket peer", store.ip)
	}
}

func TestReportPersistsAfterRequestCancellation(t *testing.T) {
	store := &stubStore{}
	ctx, cancel := context.WithCancel(context.Background())
	req := postReport(t, ReportInput{Name: "Error", Message: "boom"}).WithContext(ctx)
	cancel()

	rr := serve(t, NewHandler(store, nil), req)
	if rr.Code != http.StatusAccepted || store.calls != 1 || store.ctxErr != nil {
		t.Fatalf("canceled beacon was dropped: status=%d calls=%d store context error=%v", rr.Code, store.calls, store.ctxErr)
	}
}

func TestReportAttachesSignedInProfile(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "11111111-1111-1111-1111-111111111111"}})

	rr := serve(t, h, postReport(t, ReportInput{Name: "Error", Message: "boom"}))

	if rr.Code != http.StatusAccepted {
		t.Fatalf("status=%d want 202", rr.Code)
	}
	if store.profileID == nil || *store.profileID != "11111111-1111-1111-1111-111111111111" {
		t.Fatalf("profileID=%v want the signed-in profile", store.profileID)
	}
}

func TestReportIgnoresAnonymousProfileRow(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "guest", IsAnonymous: true}})

	serve(t, h, postReport(t, ReportInput{Name: "Error", Message: "boom"}))

	if store.profileID != nil {
		t.Fatalf("profileID=%v want nil for a guest row", *store.profileID)
	}
}

// --- never 5xx ---

func TestReportNeverFivehundredsOnBadInput(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{})

	cases := []struct {
		name string
		body string
		want int
	}{
		{"not json", "{", http.StatusBadRequest},
		{"wrong types", `{"name":42}`, http.StatusBadRequest},
		{"empty report", `{"v":1,"name":"  ","message":""}`, http.StatusBadRequest},
		{"oversized", `{"message":"` + strings.Repeat("x", maxRequestBytes) + `"}`, http.StatusRequestEntityTooLarge},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(
				http.MethodPost, "/api/client-errors", strings.NewReader(tc.body),
			)
			rr := serve(t, h, req)
			if rr.Code != tc.want {
				t.Fatalf("status=%d want %d body=%s", rr.Code, tc.want, rr.Body.String())
			}
			if rr.Code >= 500 {
				t.Fatalf("bad input produced a 5xx (%d)", rr.Code)
			}
		})
	}
}

func TestReportSwallowsStoreFailure(t *testing.T) {
	store := &stubStore{err: errors.New("pool closed")}
	h := NewHandler(store, stubAuth{})

	rr := serve(t, h, postReport(t, ReportInput{Name: "Error", Message: "boom"}))

	// A reporting outage must not become a second source of 5xx traffic.
	if rr.Code != http.StatusAccepted {
		t.Fatalf("status=%d want 202", rr.Code)
	}
	var out struct {
		OK bool `json:"ok"`
	}
	if err := json.NewDecoder(rr.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if out.OK {
		t.Fatal("ok=true although the store failed")
	}
}

func TestReportSurvivesMissingStore(t *testing.T) {
	h := NewHandler(nil, stubAuth{})

	rr := serve(t, h, postReport(t, ReportInput{Name: "Error", Message: "boom"}))

	if rr.Code != http.StatusAccepted {
		t.Fatalf("status=%d want 202", rr.Code)
	}
}
