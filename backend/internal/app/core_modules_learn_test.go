//go:build !no_learn

package app

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
)

func TestInspectLearnCoreModulesReportsMountState(t *testing.T) {
	swapModuleRegistry(t)
	svc, _ := serviceWithEveryRouteHandler(t)
	svc.reminders = (*reminders.ReminderHandler)(nil)

	byName := map[string]CoreModuleStatus{}
	for _, st := range svc.InspectCoreModules() {
		byName[st.Name] = st
	}
	if mounted := svc.mountedCoreModules(); mounted["reminders"] {
		t.Fatalf("mounted = %v", mounted)
	} else if _, listed := mounted["reminders"]; !listed {
		t.Fatal("an absent reminders module must still be listed")
	}
	remindersSt := byName["reminders"]
	if remindersSt.Mounted || !remindersSt.Optional || remindersSt.FeatureGated {
		t.Fatalf("reminders = %+v", remindersSt)
	}
	if games := byName["games"]; games.Category != CategoryLearning || games.RequiredBy == nil {
		t.Fatalf("games = %+v", games)
	}
}
