package entitlement

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// POST /api/interviews enforces interview_boards through CountAllowance, a
// standing count. Listed as a per-period meter, the admin console let an
// operator set a reset period that nothing read.
func TestInterviewBoardsIsAStandingCount(t *testing.T) {
	if s := UsageLimitSurfaceFor(entitlementkit.MeterInterviewBoards); !s.Countable || !s.Enforced {
		t.Fatalf("interview_boards surface = %+v, want an enforced standing count", s)
	}
}
