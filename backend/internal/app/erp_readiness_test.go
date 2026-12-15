package app

import "testing"

func TestDeployReadinessRequiresERPWhenApplicable(t *testing.T) {
	t.Parallel()
	if !deployReadinessCurrent(true, true, true, true, true) {
		t.Fatal("expected deployReadinessCurrent=true when all gates are satisfied")
	}
	if deployReadinessCurrent(true, true, true, true, false) {
		t.Fatal("expected deployReadinessCurrent=false when erpOK=false")
	}
}
