package itemalias

import (
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

const migrationFile = "009_platform_defaults_and_cms.sql"

var (
	migrationInsert = regexp.MustCompile(`(?is)insert\s+into\s+public\.item_aliases\s*\(\s*retired_id\s*,\s*canonical_id\s*\)\s*values(.*?)on\s+conflict`)
	migrationTuple  = regexp.MustCompile(`\(\s*'([^']+)'\s*,\s*'([^']+)'\s*\)`)
	twinEntry       = regexp.MustCompile(`\{\s*primary:\s*'([^']+)',\s*twins:\s*\[([^\]]*)\]\s*,?\s*\}`)
	quoted          = regexp.MustCompile(`'([^']+)'`)
)

func migrationPairs(t *testing.T, path string) map[string]string {
	t.Helper()
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read %s: %v", path, err)
	}
	block := migrationInsert.FindSubmatch(raw)
	if block == nil {
		t.Fatalf("%s: no `insert into public.item_aliases (retired_id, canonical_id) values … on conflict` block", path)
	}
	out := map[string]string{}
	for _, m := range migrationTuple.FindAllStringSubmatch(string(block[1]), -1) {
		if _, dup := out[m[1]]; dup {
			t.Errorf("%s lists %s twice", path, m[1])
		}
		out[m[1]] = m[2]
	}
	return out
}

// TestPairsMatchMigration and TestPairsMatchCatalogTwins pin the Go constant
// to the rows migration 375 stores and to the Learn catalog's twin list, so the
// three cannot drift: a pair added in one place and not the others fails here.
func TestPairsMatchMigration(t *testing.T) {
	want := Pairs()

	path := filepath.Join("..", "..", "..", "db", "migrations", migrationFile)
	if got := migrationPairs(t, path); !reflect.DeepEqual(got, want) {
		t.Errorf("%s pairs = %v\nwant %v", path, got, want)
	}
}

func TestPairsMatchCatalogTwins(t *testing.T) {
	want := Pairs()
	twinsPath := filepath.Join("..", "..", "..", "..", "web", "src", "lib", "content", "catalogTwins.ts")
	raw, err := os.ReadFile(twinsPath)
	if os.IsNotExist(err) {
		t.Skip("linear-learn is not checked out next to the backend")
	}
	if err != nil {
		t.Fatalf("read %s: %v", twinsPath, err)
	}
	src := string(raw)
	start := strings.Index(src, "SAME_PROBLEM_TWINS")
	if start < 0 {
		t.Fatalf("%s: SAME_PROBLEM_TWINS not found", twinsPath)
	}
	fromTwins := map[string]string{}
	for _, m := range twinEntry.FindAllStringSubmatch(src[start:], -1) {
		for _, twin := range quoted.FindAllStringSubmatch(m[2], -1) {
			fromTwins[twin[1]] = m[1]
		}
	}
	if !reflect.DeepEqual(fromTwins, want) {
		t.Errorf("catalogTwins.ts pairs = %v\nwant %v", fromTwins, want)
	}
}
