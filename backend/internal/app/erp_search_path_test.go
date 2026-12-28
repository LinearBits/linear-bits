//go:build erp_embedded && !no_erp

package app

import (
	"slices"
	"strings"
	"testing"

	erp "github.com/LinearBits/linear-erp/erp"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestPadPoolSearchPathDecoupledFromERPSuites(t *testing.T) {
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
	if !slices.Contains(hostSchemas, "public") {
		t.Fatalf("database.DefaultSearchPath %q must include public", database.DefaultSearchPath)
	}
	for _, s := range []string{"erp", "jobs"} {
		if slices.Contains(hostSchemas, s) {
			t.Fatalf("database.DefaultSearchPath = %q, must not include decoupled scope schema %q", database.DefaultSearchPath, s)
		}
	}
	erpIdx := slices.Index(erpSchemas, "erp")
	erpPublicIdx := slices.Index(erpSchemas, "public")
	if erpIdx < 0 || erpPublicIdx < 0 || erpIdx > erpPublicIdx {
		t.Fatalf("erp.SuiteSearchPath() = %q, must include erp before public", erp.SuiteSearchPath())
	}
	for _, s := range erpSchemas {
		if s == "public" {
			continue
		}
		if slices.Contains(hostSchemas, s) {
			t.Fatalf("database.DefaultSearchPath = %q, must not include ERP suite schema %q (%s)", database.DefaultSearchPath, s, erp.SuiteSearchPath())
		}
	}
}
