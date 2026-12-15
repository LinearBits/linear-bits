package learning

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// guestImportContextStore records the context the import transaction ran under.
type guestImportContextStore struct {
	guestImportCaptureStore
	importErr    error
	hasDeadline  bool
	deadline     time.Time
	cancelClient context.CancelFunc
}

func (s *guestImportContextStore) ImportGuestSnapshot(
	ctx context.Context,
	owner string,
	snapshot GuestSnapshot,
) (map[string]int, error) {
	// The browser walks away mid-write.
	if s.cancelClient != nil {
		s.cancelClient()
	}
	s.importErr = ctx.Err()
	s.deadline, s.hasDeadline = ctx.Deadline()
	return s.guestImportCaptureStore.ImportGuestSnapshot(ctx, owner, snapshot)
}

func TestGuestImportSurvivesTheClientGoingAway(t *testing.T) {
	clientCtx, cancelClient := context.WithCancel(context.Background())
	defer cancelClient()
	routeDeadline := time.Now().Add(45 * time.Second)
	reqCtx, cancelRoute := context.WithDeadline(clientCtx, routeDeadline)
	defer cancelRoute()

	store := &guestImportContextStore{cancelClient: cancelClient}
	h := NewHandler(store, guestImportTestAuth{})
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import",
		strings.NewReader(`{"bookmarks":["two-sum"]}`)).WithContext(reqCtx)
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if !store.called {
		t.Fatal("guest snapshot never reached the importer")
	}
	if store.importErr != nil {
		t.Fatalf("import ran under a cancelled context: %v", store.importErr)
	}
	if !store.hasDeadline || !store.deadline.Equal(routeDeadline) {
		t.Fatalf("import deadline=%v (set=%v) want the route deadline %v",
			store.deadline, store.hasDeadline, routeDeadline)
	}
}

func TestGuestImportContextBoundsARequestWithoutADeadline(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", nil)
	ctx, cancel := guestImportContext(req)
	defer cancel()
	deadline, ok := ctx.Deadline()
	if !ok {
		t.Fatal("detached import has no deadline")
	}
	if remaining := time.Until(deadline); remaining <= 0 || remaining > guestImportWriteBudget {
		t.Fatalf("remaining=%v want within (0, %v]", remaining, guestImportWriteBudget)
	}
}
