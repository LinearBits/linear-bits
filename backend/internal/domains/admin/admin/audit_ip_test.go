package admin

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestAdminNeverParsesForwardedForItself guards the audit-log forgery: a local
// X-Forwarded-For parser records whatever IP the caller claims, so every admin
// action could be attributed to an innocent address. Resolution must go through
// shared/clientip, which only trusts the header when TRUST_PROXY_HEADERS is set.
func TestAdminNeverParsesForwardedForItself(t *testing.T) {
	files, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range files {
		if strings.HasSuffix(name, "_test.go") {
			continue
		}
		src, err := os.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(string(src), "X-Forwarded-For") {
			t.Errorf("%s parses X-Forwarded-For directly; use clientip.From instead", name)
		}
	}
}
