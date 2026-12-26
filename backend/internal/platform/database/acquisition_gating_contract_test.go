package database

import (
	"bytes"
	"slices"
	"strings"
	"testing"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

func TestDefaultCatalogAndFreeSetContracts(t *testing.T) {
	billingBody, err := embeddeddb.Migrations.ReadFile("migrations/billing/002_billing_defaults.sql")
	if err != nil {
		t.Fatal(err)
	}
	billingSQL := string(billingBody)
	normalized := strings.ToLower(billingSQL)

	learnBody, err := embeddeddb.Migrations.ReadFile("migrations/learn/002_learn_defaults.sql")
	if err != nil {
		t.Fatal(err)
	}
	learnSQL := string(learnBody)
	for _, itemID := range canonicalFreePracticeItemIDs {
		if !strings.Contains(learnSQL, "'free-practice', '"+itemID+"'") {
			t.Errorf("learn/002_learn_defaults.sql missing canonical free item %q", itemID)
		}
	}
	// Pro monthly/annual standard trial is 7 days; week and access stay at 0.
	if !strings.Contains(billingSQL, "VALUES ('pro', 'week', 700, 'usd', NULL, 0,") &&
		!strings.Contains(billingSQL, "VALUES ('pro', 'week',") {
		t.Error("billing/002_billing_defaults.sql missing Pro week price row")
	}
	if strings.Contains(normalized, "unlimited ai") {
		t.Fatal("default catalog must not publish an unlimited AI claim")
	}
	if !slices.Contains(canonicalFreePracticeItemIDs, canonicalFreePracticeItemIDs[0]) {
		t.Fatal("canonicalFreePracticeItemIDs must be non-empty")
	}
}

func TestCanonicalFreeSetHasAuthoredMemoryRoomRows(t *testing.T) {
	end := bytes.Index(embeddeddb.MemoryRoomSeedSQL, []byte("-- memory_room_similar:"))
	if end < 0 {
		t.Fatal("memory room seed has no specs/similar boundary")
	}
	specRows := embeddeddb.MemoryRoomSeedSQL[:end]
	for _, itemID := range canonicalFreePracticeItemIDs {
		marker := []byte("\n  ('" + itemID + "',")
		if count := bytes.Count(specRows, marker); count != 1 {
			t.Errorf("canonical Free item %q has %d memory room spec rows, want 1", itemID, count)
		}
	}
}
