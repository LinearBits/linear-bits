package database

import (
	"io/fs"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/db"
	"github.com/LinearBits/linear-bits/shared/migrate"
)

func TestEmbeddedChecksumsAreMemoizedFromTheEmbed(t *testing.T) {
	entries, err := fs.Glob(db.Migrations, "migrations/*.sql")
	if err != nil {
		t.Fatal(err)
	}
	checksums, err := migrations.Checksums()
	if err != nil {
		t.Fatal(err)
	}
	if len(checksums) != len(entries) {
		t.Fatalf("memoized %d migration checksums, embed has %d", len(checksums), len(entries))
	}
	for _, name := range entries {
		body, err := db.Migrations.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		version := strings.TrimSuffix(strings.TrimPrefix(name, "migrations/"), ".sql")
		if checksums[version] != migrate.Checksum(body) {
			t.Fatalf("%s checksum mismatch", name)
		}
	}

	var cache seedChecksumCache
	seeds := cache.get()
	if seeds[SeedContentName] != seedChecksum(db.ContentSeedSQL) || seeds[SeedMemoryRoomsName] != seedChecksum(db.MemoryRoomSeedSQL) {
		t.Fatal("memoized seed checksums do not match the embedded seeds")
	}
	if len(seeds) != 5 {
		t.Fatalf("seed checksum count = %d, want 5", len(seeds))
	}
}
