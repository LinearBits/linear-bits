package learning

import (
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestActivityDayUUIDRemainsStableForExistingRows(t *testing.T) {
	got := database.PgUUIDString(activityDayUUID(
		"00000000-0000-0000-0000-000000000001", "2026-08-07",
	))
	if got != "4647427f-878d-5288-a31b-b86619fb2600" {
		t.Fatalf("activity day id changed: %s", got)
	}
}

func TestCreateCoachingNoteLocksActiveConsent(t *testing.T) {
	for _, required := range []string{
		"with active_share as (",
		"'notes' = any(scopes)",
		"for update",
		"insert into public.learning_coaching_notes",
		"from active_share",
	} {
		if !strings.Contains(createCoachingNoteSQL, required) {
			t.Fatalf("coaching note insert is missing %q", required)
		}
	}
}
