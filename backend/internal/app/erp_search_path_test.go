//go:build erp_embedded && !no_erp

package app

import (
	"testing"

	erp "github.com/LinearBits/linear-erp/erp"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestPadPoolSearchPathMatchesERPSuites(t *testing.T) {
	if database.DefaultSearchPath != erp.SuiteSearchPath() {
		t.Fatalf("database.DefaultSearchPath = %q, ERP suites need %q", database.DefaultSearchPath, erp.SuiteSearchPath())
	}
}
