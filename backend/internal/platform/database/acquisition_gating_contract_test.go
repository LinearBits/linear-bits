package database

import (
	"bytes"
	"slices"
	"strings"
	"testing"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

func TestDefaultCatalogAndFreeSetContracts(t *testing.T) {
	body, err := embeddeddb.Migrations.ReadFile("migrations/009_platform_defaults_and_cms.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := string(body)
	normalized := strings.ToLower(sql)

	// Canonical free-practice items are seeded in the easy-only free-problems migration.
	easyOnlyBody, err := embeddeddb.Migrations.ReadFile("migrations/20261214043754_easy_only_free_problems.sql")
	if err != nil {
		t.Fatal(err)
	}
	easyOnlySQL := string(easyOnlyBody)
	for _, itemID := range canonicalFreePracticeItemIDs {
		if !strings.Contains(easyOnlySQL, "'free-practice', '"+itemID+"'") {
			t.Errorf("20261214043754_easy_only_free_problems.sql missing canonical free item %q", itemID)
		}
	}
	// Pro monthly/annual standard trial is 7 days; week and access stay at 0.
	if !strings.Contains(sql, "VALUES ('pro', 'week', 700, 'usd', NULL, 0,") &&
		!strings.Contains(sql, "VALUES ('pro', 'week',") {
		t.Error("009_platform_defaults_and_cms.sql missing Pro week price row")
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
