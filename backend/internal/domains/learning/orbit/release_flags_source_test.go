package orbit

import (
	"os"
	"testing"
)

// registerSource reads api.go so the route count can be checked without
// duplicating the pattern list.
func registerSource(t *testing.T) string {
	t.Helper()
	raw, err := os.ReadFile("api.go")
	if err != nil {
		t.Fatalf("read api.go: %v", err)
	}
	return string(raw)
}
