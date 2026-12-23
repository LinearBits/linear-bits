package admin

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type roomsListAuth struct{}

func (roomsListAuth) ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: "00000000-0000-4000-8000-000000000001", Email: identitykit.PlatformAdminEmail,
		IsAdmin: true, AdminRole: identitykit.RoleOwner}, 0, ""
}

func (roomsListAuth) StartImpersonation(ctx context.Context, targetID string) error { return nil }

// Opt-in: DATABASE_URL=... go test ./internal/domains/admin/admin -run TestRoomsResourceListAgainstDB -count=1
func TestRoomsResourceListAgainstDB(t *testing.T) {
	if os.Getenv("DATABASE_URL") == "" {
		t.Skip("DATABASE_URL not set")
	}
	db, err := database.Open(context.Background(), config.Load().Database)
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(db.Close)

	h := NewHandler(db, nil, nil, nil, roomsListAuth{}, TestOwnership(db))
	mux := http.NewServeMux()
	h.Register(mux)

	for _, path := range []string{
		"/api/admin/resources/rooms?_start=0&_end=50&_sort=last_active_at&_order=desc",
		// Stale sort from a previous resource must be ignored, not 500.
		"/api/admin/resources/rooms?_start=0&_end=50&_sort=challenge_date&_order=desc",
	} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		rr := httptest.NewRecorder()
		mux.ServeHTTP(rr, req)
		if rr.Code != http.StatusOK {
			t.Fatalf("%s => %d %s", path, rr.Code, rr.Body.String())
		}
	}
}
