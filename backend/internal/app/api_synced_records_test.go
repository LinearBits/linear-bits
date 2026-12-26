package app

import (
	"context"
	"fmt"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Scratch pads, run history and type-along records are saved learning: a Free
// account gets 402 on every route, and a Pro account's records written from one
// browser are what a second signed-in browser pulls.
func TestSyncedRecordsRequireProAndFollowTheAccount(t *testing.T) {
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

	email := fmt.Sprintf("synced-records-%d@example.com", time.Now().UnixNano())
	laptop, profileID := newSignedInClient(t, ts.URL, email, "Synced Records")
	defer func() {
		cleanupCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_, _ = svc.db.Pool().Exec(cleanupCtx, `delete from billing.accounts where user_id = $1::uuid`, profileID)
		_, _ = svc.db.Pool().Exec(cleanupCtx, `delete from identity.user_roles where user_id = $1::uuid`, profileID)
		if _, err := svc.db.Pool().Exec(cleanupCtx,
			`delete from identity.users where id = $1::uuid`, profileID); err != nil {
			t.Errorf("cleanup: %v", err)
		}
	}()

	routes := []string{"/api/learning/scratch-pads", "/api/learning/run-history", "/api/learning/typealong-records"}
	put := `{"records":[{"key":"k1","body":{"from":"laptop"},"updatedAt":"2026-11-22T10:00:00Z"}]}`
	for _, route := range routes {
		if got := doJSON(t, ts.URL, http.MethodGet, route, laptop, ""); got.status != http.StatusPaymentRequired {
			t.Fatalf("Free GET %s: %d %v", route, got.status, got.body)
		}
		if got := doJSON(t, ts.URL, http.MethodPut, route, laptop, put); got.status != http.StatusPaymentRequired {
			t.Fatalf("Free PUT %s: %d %v", route, got.status, got.body)
		}
	}

	setProfilePro(t, svc, profileID)
	for _, route := range routes {
		if got := doJSON(t, ts.URL, http.MethodPut, route, laptop, put); got.status != http.StatusOK {
			t.Fatalf("Pro PUT %s: %d %v", route, got.status, got.body)
		}
	}

	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatal(err)
	}
	desktop := &http.Client{Jar: jar}
	login := doJSON(t, ts.URL, http.MethodPost, "/api/auth/login", desktop,
		fmt.Sprintf(`{"email":%q,"password":"testpassword123"}`, email))
	if login.status != http.StatusOK {
		t.Fatalf("second browser login: %d %v", login.status, login.body)
	}
	for _, route := range routes {
		got := doJSON(t, ts.URL, http.MethodGet, route, desktop, "")
		records, _ := got.body["records"].([]any)
		if got.status != http.StatusOK || len(records) != 1 {
			t.Fatalf("second browser GET %s: %d %v", route, got.status, got.body)
		}
		record, _ := records[0].(map[string]any)
		body, _ := record["body"].(map[string]any)
		if record["key"] != "k1" || body["from"] != "laptop" {
			t.Fatalf("second browser GET %s record = %v", route, record)
		}
	}
}
