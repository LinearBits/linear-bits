package privacy

import (
	"context"
	"errors"
	"strings"
	"testing"
)

type stubRemoteParticipant struct {
	name      string
	checkErr  error
	eraseErr  error
	exportErr error
	exportVal map[string]any
	calls     []string
}

func (s *stubRemoteParticipant) Name() string { return s.name }
func (s *stubRemoteParticipant) CheckErasure(_ context.Context, profileID, email string) error {
	s.calls = append(s.calls, "check:"+profileID+":"+email)
	return s.checkErr
}
func (s *stubRemoteParticipant) Erase(_ context.Context, profileID, email string) error {
	s.calls = append(s.calls, "erase:"+profileID+":"+email)
	return s.eraseErr
}
func (s *stubRemoteParticipant) Export(_ context.Context, profileID, email string) (map[string]any, error) {
	s.calls = append(s.calls, "export:"+profileID+":"+email)
	return s.exportVal, s.exportErr
}

func TestRemoteCoordinatorFailClosedAndMerge(t *testing.T) {
	p1 := &stubRemoteParticipant{name: "erp", exportVal: map[string]any{"erp_workspaces": []string{"ws-1"}}}
	p2 := &stubRemoteParticipant{name: "jobs", exportVal: map[string]any{"job_applications": []string{"app-1"}}}
	coord := NewRemoteCoordinator(p1, p2)
	if !coord.Active() {
		t.Fatal("expected coordinator to be active")
	}

	if err := coord.CheckErasure(t.Context(), "p1", "u@example.com"); err != nil {
		t.Fatalf("CheckErasure error = %v", err)
	}
	if err := coord.Erase(t.Context(), "p1", "u@example.com"); err != nil {
		t.Fatalf("Erase error = %v", err)
	}
	exported, err := coord.Export(t.Context(), "p1", "u@example.com")
	if err != nil {
		t.Fatalf("Export error = %v", err)
	}
	if len(exported) != 2 {
		t.Fatalf("Export keys = %d, want 2", len(exported))
	}

	p2.exportErr = errors.New("jobs unreachable")
	if _, err := coord.Export(t.Context(), "p1", "u@example.com"); err == nil || !strings.Contains(err.Error(), "jobs unreachable") {
		t.Fatalf("expected fail-closed export error, got %v", err)
	}

	p2.exportErr = nil
	p2.exportVal = map[string]any{"erp_workspaces": []string{"clash"}}
	if _, err := coord.Export(t.Context(), "p1", "u@example.com"); err == nil || !strings.Contains(err.Error(), "duplicate key") {
		t.Fatalf("expected duplicate key error, got %v", err)
	}
}
