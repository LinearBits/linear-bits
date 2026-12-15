package learning

import (
	"context"
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestContentManagerCanReadPaidMemoryRoomWithoutChangingLearnerGate(t *testing.T) {
	h := &Handler{}
	denial := http.StatusPaymentRequired
	manager := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", Email: "staff@linearbits.com", AdminRole: identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantManage}}
	if code, _ := h.memoryRoomDenial(context.Background(), manager, denial, "upgrade required"); code != 0 {
		t.Fatalf("content manager room code=%d", code)
	}
	viewOnly := &identitykit.Profile{ID: manager.ID, Email: manager.Email, AdminRole: identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantView}}
	for name, viewer := range map[string]*identitykit.Profile{
		"view-only admin": viewOnly,
		"free learner":    {ID: "22222222-2222-4222-8222-222222222222", Email: "learner@example.com"},
		"guest":           nil,
	} {
		if code, _ := h.memoryRoomDenial(context.Background(), viewer, denial, "upgrade required"); code != denial {
			t.Fatalf("%s room code=%d, want %d", name, code, denial)
		}
	}
}
