package httpport

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

func TestRecordAdminAuditUsesClientIP(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	t.Setenv("EDGE_PROXY_SECRET", "edge-secret-123")
	t.Setenv("NODE_ENV", "production")

	var got map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewDecoder(r.Body).Decode(&got)
		w.WriteHeader(http.StatusNoContent)
	}))
	defer srv.Close()

	signer, err := serviceauth.NewSigner("job-audit-test-signing-secret-123", "linear-jobs", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	client, err := NewClient(Config{BaseURL: srv.URL, Signer: signer})
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "/admin", nil)
	req.RemoteAddr = "10.0.0.1:4321"
	req.Header.Set("X-LinearBits-Edge-Secret", "edge-secret-123")
	req.Header.Set("CF-Connecting-IP", "203.0.113.7")
	if err := client.RecordAdminAudit(context.Background(), &jobcontract.Profile{ID: "admin-1", IsAdmin: true}, req, "jobs.test", "rec-1", "summary"); err != nil {
		t.Fatal(err)
	}
	if ip, _ := got["ip_address"].(string); ip != "203.0.113.7" {
		t.Fatalf("ip_address = %q, want 203.0.113.7", ip)
	}
}
