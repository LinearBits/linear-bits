package database

import (
	"strings"
	"testing"
)

func TestServingRefusesASchemaWithPendingMigrations(t *testing.T) {
	if err := requireMigrated(MigrationStatus{}); err != nil {
		t.Fatalf("current schema refused: %v", err)
	}
	err := requireMigrated(MigrationStatus{Pending: []string{"20261215000000_add_x", "20261215000001_add_y"}})
	if err == nil || !strings.Contains(err.Error(), "2 migration(s) pending, first 20261215000000_add_x") ||
		!strings.Contains(err.Error(), "--migrate-only") {
		t.Fatalf("pending schema: %v", err)
	}
}
