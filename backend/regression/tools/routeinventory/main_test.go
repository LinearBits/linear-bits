package main

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

func TestServiceRoutesKeepRegistrationSites(t *testing.T) {
	t.Setenv("AUTHORING_ENABLED", "false")
	root, err := filepath.Abs("../../..")
	if err != nil {
		t.Fatal(err)
	}
	routes, err := serviceRoutes(root)
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, entry := range routes {
		if _, err := os.Stat(filepath.Join(root, filepath.FromSlash(entry.Source))); err != nil {
			t.Errorf("%s %s registration: %v", entry.Method, entry.Pattern, err)
		}
		if entry.Method == http.MethodGet && entry.Pattern == "/.well-known/oauth-authorization-server" {
			found = true
			if entry.Domain != "jobhub" || !strings.HasSuffix(entry.Source, "/jobs/api.go") {
				t.Errorf("Job Hub route has incorrect fixture domain or registration source: %+v", entry)
			}
		}
	}
	if jobcontract.HasProvider() && !found {
		t.Error("the Job Hub OAuth metadata route is missing")
	}
}

func TestTransportRoutesPreserveMethodlessEndpoints(t *testing.T) {
	root, err := filepath.Abs("../../..")
	if err != nil {
		t.Fatal(err)
	}
	routes, err := transportRoutes(root)
	if err != nil {
		t.Fatal(err)
	}
	seen := make(map[string]bool, len(routes))
	for _, entry := range routes {
		if entry.Domain != "transport" || !strings.HasPrefix(entry.Source, "internal/transport/http/") {
			t.Errorf("transport route has incorrect domain or registration source: %+v", entry)
		}
		seen[entry.Method+" "+entry.Pattern] = true
	}
	for _, pattern := range []string{"/", "/new", "/ws", "/healthz", "/readyz"} {
		if !seen["GET "+pattern] {
			t.Errorf("transport endpoint %q is missing its GET probe", pattern)
		}
	}
}
