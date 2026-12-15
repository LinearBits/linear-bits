package app

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// A Free owner holds booking_links' seeded allowance of one active link
// (migration 300): the second create answers the shared usage_limit_reached
// 402, archiving frees the slot, and re-activating the archived link is
// refused while another one is live.
func TestCalendlyBookingLinkLimit(t *testing.T) {
	dbURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if dbURL == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", dbURL)
	t.Setenv("RUN_MIGRATIONS", "true")

	ctx := context.Background()
	svc, err := Open(ctx, config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	defer svc.Close()

	mux := http.NewServeMux()
	svc.Register(mux)
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	owner, ownerID := newSignedInClient(t, ts.URL,
		fmt.Sprintf("calendly-limit-%d@example.com", time.Now().UnixNano()), "Limit Owner")
	defer func() {
		cleanupCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if _, err := svc.db.Pool().Exec(cleanupCtx,
			`delete from crm_ops.calendly_event_types where owner_profile_id = $1::uuid`, ownerID); err != nil {
			t.Errorf("cleanup: %v", err)
		}
	}()

	create := func() jsonResult {
		return doJSON(t, ts.URL, http.MethodPost, "/api/calendly/event-types", owner, `{"title":"Intro"}`)
	}
	first := create()
	if first.status != http.StatusCreated {
		t.Fatalf("first link: %d %v", first.status, first.body)
	}
	firstID, _ := first.body["eventType"].(map[string]any)["id"].(string)

	second := create()
	if second.status != http.StatusPaymentRequired || second.body["reason"] != "usage_limit_reached" ||
		second.body["key"] != "booking_links" || second.body["limit"] != float64(1) {
		t.Fatalf("second link: %d %v", second.status, second.body)
	}

	archive := doJSON(t, ts.URL, http.MethodPatch, "/api/calendly/event-types/"+firstID, owner, `{"status":"archived"}`)
	if archive.status != http.StatusOK {
		t.Fatalf("archive: %d %v", archive.status, archive.body)
	}
	if replacement := create(); replacement.status != http.StatusCreated {
		t.Fatalf("after archive: %d %v", replacement.status, replacement.body)
	}
	reactivate := doJSON(t, ts.URL, http.MethodPatch, "/api/calendly/event-types/"+firstID, owner, `{"status":"active"}`)
	if reactivate.status != http.StatusPaymentRequired {
		t.Fatalf("reactivate over limit: %d %v", reactivate.status, reactivate.body)
	}
}
