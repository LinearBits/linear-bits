package migrate

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"testing"
	"testing/fstest"
)

// repoTree is backend/db/migrations, the copy the Pad API embeds.
func repoTree(t *testing.T) fs.FS {
	t.Helper()
	_, file, _, _ := runtime.Caller(0)
	return os.DirFS(filepath.Join(filepath.Dir(file), "..", "..", "db", "migrations"))
}

func TestTreeVersionsAreOrdered(t *testing.T) {
	versions, err := Tree(repoTree(t)).Versions()
	if err != nil {
		t.Fatal(err)
	}
	if len(versions) < 12 {
		t.Fatalf("migration count = %d, want at least 12", len(versions))
	}
	if versions[0] != "base/001_extensions_and_ledger" {
		t.Fatalf("first migration = %q", versions[0])
	}
	// Migrate keys modular migrations by "<module>/<filename_stem>", so each
	// module has ascending unique prefixes in canonical ModuleOrder.
	seen := make(map[string]bool, len(versions))
	prevByMod := make(map[string]int)
	prevVersion := ""
	for _, version := range versions {
		mod, file := cutModule(version)
		prefix, _, ok := strings.Cut(file, "_")
		if !ok || (len(prefix) != 3 && len(prefix) != 14) {
			t.Fatalf("invalid migration name %q", version)
		}
		n, err := strconv.Atoi(prefix)
		if err != nil {
			t.Fatalf("migration %q: %v", version, err)
		}
		if seen[version] {
			t.Fatalf("duplicate migration version %q", version)
		}
		seen[version] = true
		if n < prevByMod[mod] {
			t.Fatalf("migrations in %s must not go backwards: got %d after %d (%q)", mod, n, prevByMod[mod], version)
		}
		if prevVersion != "" && CompareVersions(version, prevVersion) <= 0 {
			t.Fatalf("migrations must be ascending: %q after %q", version, prevVersion)
		}
		prevByMod[mod] = n
		prevVersion = version
	}
}

func TestCompareVersionsTimestampAfterLegacy(t *testing.T) {
	if CompareVersions("470_dojo_level_progress", "20261121120000_community_notes") >= 0 {
		t.Fatal("expected legacy 3-digit migration to sort before 14-digit timestamped migration")
	}
	if CompareVersions("20261121120000_a", "20261121120001_b") >= 0 {
		t.Fatal("expected earlier timestamped migration to sort before later one")
	}
}

func TestBodyRemovesTopLevelTransactionControl(t *testing.T) {
	got := Body([]byte("begin;\nselect 1;\ncommit;\n"))
	if strings.Contains(got, "begin;") || strings.Contains(got, "commit;") {
		t.Fatalf("transaction control was not removed: %q", got)
	}
	if !strings.Contains(got, "select 1;") {
		t.Fatalf("migration statement was removed: %q", got)
	}
}

func TestBodyPreservesPlpgsqlBlocks(t *testing.T) {
	body := []byte("do $$\nbegin\n  perform 1;\nend\n$$;\n")
	if got := Body(body); got != string(body) {
		t.Fatalf("PL/pgSQL body changed:\n%s", got)
	}
}

func TestPending(t *testing.T) {
	pending := Pending([]string{"001_a", "002_b", "003_c"}, map[string]string{"001_a": "sum", "003_c": ""})
	if got := strings.Join(pending, ","); got != "002_b" {
		t.Fatalf("pending = %q", got)
	}
}

func TestChecksumsAreMemoizedFromTheFiles(t *testing.T) {
	fsys := fstest.MapFS{
		"002_b.sql":            {Data: []byte("select 2;\n")},
		"001_a.sql":            {Data: []byte("select 1;\n")},
		"20261121120000_c.sql": {Data: []byte("select 3;\n")},
		"README.md":            {Data: []byte("not a migration")},
	}
	r := New(fsys, Rules{})
	versions, err := r.Versions()
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(versions, ","); got != "001_a,002_b,20261121120000_c" {
		t.Fatalf("versions = %s", got)
	}
	sums, err := r.Checksums()
	if err != nil {
		t.Fatal(err)
	}
	if len(sums) != 3 || sums["001_a"] != Checksum([]byte("select 1;\n")) {
		t.Fatalf("checksums = %v", sums)
	}
	if r.Latest() != "20261121120000_c" {
		t.Fatalf("latest = %q", r.Latest())
	}
}

func TestForeignListsOnlyTheVersionsNoTreeKnows(t *testing.T) {
	versions := []string{"001_platform_extensions_and_schemas", "002_erp_enterprise_schema"}
	applied := map[string]string{
		"471_erp_baseline":                         "a",
		"001_arcade_schema":                        "b",
		"20261122020243_extension_account_storage": "c",
		"038_trading_studio":                       "d",
		"001_platform_extensions_and_schemas":      "e",
	}
	retired := map[string]struct{}{"038_trading_studio": {}}
	got := Foreign(versions, applied, retired)
	want := []string{"001_arcade_schema", "471_erp_baseline", "20261122020243_extension_account_storage"}
	if strings.Join(got, ",") != strings.Join(want, ",") {
		t.Fatalf("Foreign = %v, want %v", got, want)
	}
	if got := Foreign(versions, map[string]string{}, retired); len(got) != 0 {
		t.Fatalf("Foreign of an empty ledger = %v", got)
	}
}

func TestRefuseForeignLedger(t *testing.T) {
	tree := fstest.MapFS{
		"001_platform_extensions_and_schemas.sql": {Data: []byte("select 1;")},
		"002_erp_enterprise_schema.sql":           {Data: []byte("select 2;")},
	}
	retired := map[string]struct{}{"038_trading_studio": {}}
	r := New(tree, Rules{Retired: retired})
	versions, err := r.Versions()
	if err != nil {
		t.Fatal(err)
	}
	legacy := map[string]string{"001_arcade_schema": "", "470_dojo_level_progress": "", "471_erp_baseline": ""}

	cases := []struct {
		name   string
		ledger ledger
		refuse bool
	}{
		{name: "no ledger table is a fresh database", ledger: ledger{}},
		{name: "an empty keyed ledger is a fresh database", ledger: ledger{exists: true, keyed: true, applied: map[string]string{}}},
		{name: "a ledger of this tree continues", ledger: ledger{exists: true, keyed: true, applied: map[string]string{"001_platform_extensions_and_schemas": "x"}}},
		{name: "retired rows alone continue", ledger: ledger{exists: true, keyed: true, applied: map[string]string{"038_trading_studio": ""}}},
		{name: "this tree plus unknown rows continues (Inspect reports them)", ledger: ledger{exists: true, keyed: true, applied: map[string]string{"001_platform_extensions_and_schemas": "x", "999_from_a_newer_image": ""}}},
		{name: "a table without a version column is refused", ledger: ledger{exists: true}, refuse: true},
		{name: "the retired tree's ledger is refused", ledger: ledger{exists: true, keyed: true, applied: legacy}, refuse: true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := r.refuseForeignLedger(versions, tc.ledger)
			if !tc.refuse {
				if err != nil {
					t.Fatalf("refused: %v", err)
				}
				return
			}
			if !errors.Is(err, ErrForeignLedger) {
				t.Fatalf("error = %v, want ErrForeignLedger", err)
			}
		})
	}

	err = r.refuseForeignLedger(versions, ledger{exists: true, keyed: true, applied: legacy})
	for _, want := range []string{"3 migration(s)", "001_arcade_schema through 471_erp_baseline", "none of the 2", "docs/DATABASE.md"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("error %q does not name %q", err, want)
		}
	}
}

func TestNoTransactionDirectiveDetection(t *testing.T) {
	cases := []struct {
		name string
		body string
		want bool
	}{
		{
			name: "plain migration runs in transaction",
			body: "-- regular comment\nCREATE INDEX idx_a ON public.t (a);\n",
			want: false,
		},
		{
			name: "leading directive opts out of transaction",
			body: "-- Migration: concurrent index\n-- migrate:no-transaction\nCREATE INDEX CONCURRENTLY IF NOT EXISTS idx_a ON public.t (a);\n",
			want: true,
		},
		{
			name: "case-insensitive with blank lines before directive",
			body: "\n  --   MIGRATE:NO-TRANSACTION  \nCREATE INDEX CONCURRENTLY idx_a ON public.t (a);\n",
			want: true,
		},
		{
			name: "directive after SQL statement is ignored",
			body: "SELECT 1;\n-- migrate:no-transaction\n",
			want: false,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := NoTransaction([]byte(tc.body)); got != tc.want {
				t.Fatalf("NoTransaction() = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestNoTransactionStatements(t *testing.T) {
	const first = "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_a ON erp.a (tenant_id, id);"
	const second = "create unique index concurrently idx_b on erp.b (tenant_id, company_id, id);"
	const directive = "-- migrate:no-transaction\n"
	body := directive + "-- Indexes; each must run independently.\n\n" + first + "\r\n" + second + "\n"
	got := noTransactionStatements(body)
	if len(got) != 2 || got[0] != first || got[1] != second {
		t.Fatalf("concurrent statements = %q", got)
	}
	for _, sql := range []string{
		directive + first,
		directive + "SELECT 'quoted; text';\n" + first,
		directive + "DO $$\n" + first + "\nEND; $$;",
		directive + "CREATE INDEX CONCURRENTLY idx_a ON a ((lower('semi;colon')));\n" + second,
		directive + "CREATE INDEX CONCURRENTLY idx_a ON a (id); DROP TABLE a;\n" + second,
	} {
		got := noTransactionStatements(sql)
		if len(got) != 1 || got[0] != sql {
			t.Fatalf("changed a non-batch migration: %q", got)
		}
	}
}
