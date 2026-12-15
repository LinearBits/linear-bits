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

	paths := make([]string, 0, len(entries))
	for _, entry := range entries {
		if entry.IsDir() {
			t.Fatalf("unexpected migration directory %q", entry.Name())
		}
		if !migrationFilename.MatchString(entry.Name()) {
			t.Errorf("migration filename %q must use a legacy number or UTC timestamp prefix", entry.Name())
		}
		paths = append(paths, "migrations/"+entry.Name())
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
	data, err := fs.ReadFile(Migrations, "migrations/003_identity_and_access.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, fragment := range [][]byte{
		[]byte("registered_at timestamp with time zone"),
		[]byte("old.is_anonymous and not new.is_anonymous"),
		[]byte("new.registered_at=coalesce(new.registered_at, now())"),
		[]byte("BEFORE INSERT OR UPDATE OF is_anonymous ON public.profiles"),
		[]byte("CREATE INDEX profiles_registered_at_idx ON public.profiles USING btree (registered_at DESC) WHERE ((NOT is_anonymous) AND (NOT is_test))"),
	} {
		if !bytes.Contains(data, fragment) {
			t.Errorf("platform report registration migration missing %q", fragment)
		}
	}
}

func TestOneClickUnsubscribeMigrationContract(t *testing.T) {
	data, err := fs.ReadFile(Migrations, "migrations/008_erp_unified_enterprise_pillars.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, fragment := range [][]byte{
		[]byte("list_unsubscribe_url text"),
		[]byte("notification_email_outbox_list_unsubscribe_url_check"),
		[]byte("left(list_unsubscribe_url, 8) = 'https://'"),
		[]byte("length(list_unsubscribe_url) BETWEEN 12 AND 2048"),
	} {
		if !bytes.Contains(data, fragment) {
			t.Fatalf("migration is missing %q", fragment)
		}
	}
}

func TestEmbeddedSeeds(t *testing.T) {
	tests := []struct {
		name string
		data []byte
		want []byte
	}{
		{name: "content", data: ContentSeedSQL, want: []byte("insert into public.courses")},
		{name: "enrichment", data: EnrichmentSeedSQL, want: []byte("insert into public.pattern_cards")},
		{name: "memory_rooms", data: MemoryRoomSeedSQL, want: []byte("insert into public.memory_room_specs")},
		{name: "achievement", data: AchievementSeedSQL, want: []byte("insert into public.achievements")},
		{name: "jobtrace", data: JobtraceSeedSQL, want: []byte("insert into linear_job.jobtrace_companies")},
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
