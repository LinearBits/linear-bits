package calendly

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type denyApplicationLinks struct{}

func (denyApplicationLinks) OwnsJob(context.Context, string, string) (bool, error) {
	return false, nil
}

func (denyApplicationLinks) OwnsApplication(context.Context, string, string) (bool, error) {
	return false, nil
}

func (denyApplicationLinks) OwnsInterviewSession(context.Context, string, string) (bool, error) {
	return true, nil
}

type createEventTypeStore struct {
	Store
	createCalled bool
}

func (s *createEventTypeStore) CreateEventType(_ context.Context, _ string, _ EventTypeInput) (*EventType, error) {
	s.createCalled = true
	return &EventType{ID: "event-new"}, nil
}

func TestCreateEventTypeRejectsForeignApplication(t *testing.T) {
	store := &createEventTypeStore{}
	h := NewHandler(store, bookingContractAuth{ownerID: "owner-1"}, nil, nil)
	h.SetLinkTargetVerifier(denyApplicationLinks{})

	mux := http.NewServeMux()
	h.Register(mux)

	body := `{"title":"Intro","applicationId":"application-foreign"}`
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/calendly/event-types",
		strings.NewReader(body),
	))

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusForbidden, rec.Body.String())
	}
	if store.createCalled {
		t.Fatal("CreateEventType should not run when application ownership fails")
	}
}

func TestCreateEventTypeRejectsForeignJob(t *testing.T) {
	store := &createEventTypeStore{}
	h := NewHandler(store, bookingContractAuth{ownerID: "owner-1"}, nil, nil)
	h.SetLinkTargetVerifier(denyApplicationLinks{})

	mux := http.NewServeMux()
	h.Register(mux)

	body := `{"title":"Intro","jobId":"job-foreign"}`
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/calendly/event-types",
		strings.NewReader(body),
	))

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status=%d want %d body=%s", rec.Code, http.StatusForbidden, rec.Body.String())
	}
	if store.createCalled {
		t.Fatal("CreateEventType should not run when job ownership fails")
	}
}
