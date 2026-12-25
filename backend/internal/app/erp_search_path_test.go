//go:build erp_embedded && !no_erp

package app

import (
	"slices"
	"strings"
	"testing"

	erp "github.com/LinearBits/linear-erp/erp"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestPadPoolSearchPathMatchesERPSuites(t *testing.T) {
	split := func(raw string) []string {
		parts := strings.Split(raw, ",")
		out := make([]string, 0, len(parts))
		for _, p := range parts {
			if s := strings.TrimSpace(p); s != "" {
				out = append(out, s)
			}
		}
		return out
	}
	hostSchemas := split(database.DefaultSearchPath)
	erpSchemas := split(erp.SuiteSearchPath())
	publicIdx := slices.Index(hostSchemas, "public")
	if publicIdx < 0 {
		t.Fatalf("database.DefaultSearchPath %q must include public", database.DefaultSearchPath)
	}
	for _, s := range erpSchemas {
		idx := slices.Index(hostSchemas, s)
		if idx < 0 || (s != "public" && idx > publicIdx) {
			t.Fatalf("database.DefaultSearchPath = %q, must include ERP schema %q before public (%s)", database.DefaultSearchPath, s, erp.SuiteSearchPath())
		}
	}
}
