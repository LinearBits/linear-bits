package profile

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// A profile edit reaches the ERP, which links accounts by email, only once
// the email is verified.
func TestPatchMeSyncsERPOnlyForVerifiedEmail(t *testing.T) {
	id := "11111111-1111-4111-8111-111111111111"
	verifiedAt := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	for _, tc := range []struct {
		name     string
		verified *time.Time
		want     int
	}{
		{"unverified", nil, 0},
		{"verified", &verifiedAt, 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &nameRecorder{returnProfile: &identitykit.Profile{ID: id, DisplayName: "Ada", Email: "ada@example.com"}}
			h := NewHandler(store, profileUpdateAuth{profile: identitykit.Profile{ID: id, Email: "ada@example.com", EmailVerifiedAt: tc.verified}})
			synced := 0
			WithERPSyncHook(func(context.Context, string, string, string) { synced++ })(h)
			req := httptest.NewRequest(http.MethodPatch, "/api/profiles/me", strings.NewReader(`{"expected_profile_id":"`+id+`","display_name":"Ada"}`))
			rec := httptest.NewRecorder()
			h.handleUpdateMe(rec, req)
			if rec.Code != http.StatusOK || synced != tc.want {
				t.Fatalf("status=%d synced=%d, want 200 and %d", rec.Code, synced, tc.want)
			}
		})
	}
}
