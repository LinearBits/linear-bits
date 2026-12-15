package routetest

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"

	"github.com/LinearBits/linear-bits/shared/httproute"
)

func TestURLLiteralsReadsCodeNotComments(t *testing.T) {
	file := filepath.Join(t.TempDir(), "table.go")
	source := `package table

// "/api/in-a-comment" is not a literal.
var prefixes = []string{"/api/learning/ai", "/v1/files/"}

func exact(path string) bool { return path == "/api/billing/webhook" || path == "/api/learning/ai" }
`
	if err := os.WriteFile(file, []byte(source), 0o600); err != nil {
		t.Fatal(err)
	}
	want := []string{"/api/billing/webhook", "/api/learning/ai"}
	if got := URLLiterals(t, "/api/", file); !reflect.DeepEqual(got, want) {
		t.Fatalf("literals = %q, want %q", got, want)
	}
}

func TestUnmatchedReportsALiteralWhoseRouteWasRenamed(t *testing.T) {
	routes := []httproute.Route{
		{Path: "/api/billing/webhook"},
		{Path: "/api/learning/ai/explain"},
		{Path: "/api/admin/users/{id}/anonymize"},
	}
	literals := []string{"/api/billing/webhook", "/api/learning/ai", "/api/admin/users/", "/api/billing/webhooks", "/api/voice/jobs"}
	want := []string{"/api/billing/webhooks", "/api/voice/jobs"}
	if got := Unmatched(routes, literals); !reflect.DeepEqual(got, want) {
		t.Fatalf("unmatched = %q, want %q", got, want)
	}
}
