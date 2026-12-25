package db

import (
	"bytes"
	"io/fs"
	"regexp"
	"testing"
	"testing/fstest"
	"unicode/utf8"
)

var migrationFilename = regexp.MustCompile(`^([0-9]{3}|[0-9]{14})_[a-z0-9_]+\.sql$`)

func TestEmbeddedMigrations(t *testing.T) {
	entries, err := fs.ReadDir(Migrations, "migrations")
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) == 0 {
		t.Fatal("no migrations embedded")
	}

	paths := make([]string, 0)
	for _, entry := range entries {
		if !entry.IsDir() {
			t.Fatalf("unexpected non-directory migration file %q in modular migrations tree", entry.Name())
		}
		subEntries, err := fs.ReadDir(Migrations, "migrations/"+entry.Name())
		if err != nil {
			t.Fatal(err)
		}
		for _, sub := range subEntries {
			if sub.IsDir() {
				t.Fatalf("unexpected nested directory %q in module %q", sub.Name(), entry.Name())
			}
			if !migrationFilename.MatchString(sub.Name()) {
				t.Errorf("migration filename %s/%s must use a legacy number or UTC timestamp prefix", entry.Name(), sub.Name())
			}
			paths = append(paths, "migrations/"+entry.Name()+"/"+sub.Name())
		}
	}
	if len(paths) == 0 {
		t.Fatal("no modular migration SQL files embedded")
	}
	if err := fstest.TestFS(Migrations, paths...); err != nil {
		t.Fatal(err)
	}

	for _, name := range paths {
		data, err := fs.ReadFile(Migrations, name)
		if err != nil {
			t.Errorf("read %s: %v", name, err)
			continue
		}
		assertSQLAsset(t, name, data, nil)
	}
}

func TestPlatformDailyReportRegistrationMigrationContract(t *testing.T) {
	data, err := fs.ReadFile(Migrations, "migrations/identity/001_identity_schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, fragment := range [][]byte{
		[]byte("registered_at timestamp with time zone"),
		[]byte("old.is_anonymous and not new.is_anonymous"),
		[]byte("new.registered_at=coalesce(new.registered_at, now())"),
		[]byte("BEFORE INSERT OR UPDATE OF is_anonymous ON identity.users"),
		[]byte("CREATE INDEX users_registered_at_idx ON identity.users USING btree (registered_at DESC) WHERE ((NOT is_anonymous) AND (NOT is_test))"),
	} {
		if !bytes.Contains(data, fragment) {
			t.Errorf("platform report registration migration missing %q", fragment)
		}
	}
}

func TestOneClickUnsubscribeMigrationContract(t *testing.T) {
	for _, rel := range []string{"migrations/platform/001_platform_schema.sql", "migrations/jobs/001_jobs_schema.sql"} {
		data, err := fs.ReadFile(Migrations, rel)
		if err != nil {
			t.Fatal(err)
		}
		for _, fragment := range [][]byte{
			[]byte("list_unsubscribe_url text"),
			[]byte("notification_email_outbox_list_unsubscribe_url_check"),
			[]byte(`"left"(list_unsubscribe_url, 8) = 'https://'::text`),
			[]byte("length(list_unsubscribe_url) >= 12) AND (length(list_unsubscribe_url) <= 2048"),
		} {
			if !bytes.Contains(data, fragment) {
				t.Fatalf("%s is missing %q", rel, fragment)
			}
		}
	}
}

func TestEmbeddedSeeds(t *testing.T) {
	tests := []struct {
		name string
		data []byte
		want []byte
	}{
		{name: "content", data: ContentSeedSQL, want: []byte("courses")},
		{name: "enrichment", data: EnrichmentSeedSQL, want: []byte("pattern_cards")},
		{name: "memory_rooms", data: MemoryRoomSeedSQL, want: []byte("memory_room_specs")},
		{name: "achievement", data: AchievementSeedSQL, want: []byte("achievements")},
		{name: "jobtrace", data: JobtraceSeedSQL, want: []byte("jobtrace_companies")},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			assertSQLAsset(t, test.name, test.data, test.want)
		})
	}
}

func assertSQLAsset(t *testing.T, name string, data, want []byte) {
	t.Helper()
	if len(bytes.TrimSpace(data)) == 0 {
		t.Fatalf("%s SQL is empty", name)
	}
	if !utf8.Valid(data) {
		t.Fatalf("%s SQL is not valid UTF-8", name)
	}
	if !bytes.Contains(data, []byte(";")) {
		t.Errorf("%s SQL has no statement terminator", name)
	}
	if len(want) > 0 && !bytes.Contains(data, want) {
		t.Errorf("%s SQL does not contain %q", name, want)
	}
}
