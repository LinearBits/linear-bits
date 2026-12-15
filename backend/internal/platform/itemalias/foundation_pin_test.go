package itemalias

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

var (
	foundationExport = regexp.MustCompile(`(?s)export const FOUNDATION_ITEM_ALIASES[^=]*=\s*(\{.*?\});`)
	seedAliasInsert  = regexp.MustCompile(`(?is)insert\s+into\s+public\.item_aliases\s*\(\s*retired_id\s*,\s*canonical_id\s*\)\s*values(.*?)on\s+conflict`)
)

// TestFoundationMatchesCatalog pins foundation to the Learn catalog's
// FOUNDATION_ITEM_ALIASES, which build-plugin-meta generates from the built-in
// packs' navigation aliases.
func TestFoundationMatchesCatalog(t *testing.T) {
	path := filepath.Join("..", "..", "..", "..", "web", "src", "lib", "_generated", "catalogBoot.ts")
	raw, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		t.Skip("catalogBoot.ts is not generated in backend-only builds")
	}
	if err != nil {
		t.Fatalf("read %s: %v", path, err)
	}
	block := foundationExport.FindSubmatch(raw)
	if block == nil {
		t.Fatalf("%s: FOUNDATION_ITEM_ALIASES not found", path)
	}
	got := map[string]string{}
	if err := json.Unmarshal(block[1], &got); err != nil {
		t.Fatalf("%s: FOUNDATION_ITEM_ALIASES: %v", path, err)
	}
	if !reflect.DeepEqual(got, foundation) {
		t.Errorf("FOUNDATION_ITEM_ALIASES = %v\nwant %v (update foundation.go)", got, foundation)
	}
}

// TestFoundationMatchesContentSeed pins foundation to the item_aliases rows
// the content seed stores.
func TestFoundationMatchesContentSeed(t *testing.T) {
	path := filepath.Join("..", "..", "..", "db", "seeds", "content_seed.sql")
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read %s: %v", path, err)
	}
	block := seedAliasInsert.FindSubmatch(raw)
	if block == nil {
		t.Fatalf("%s: no `insert into public.item_aliases (retired_id, canonical_id) values … on conflict` block", path)
	}
	got := map[string]string{}
	for _, m := range migrationTuple.FindAllStringSubmatch(string(block[1]), -1) {
		got[strings.TrimSpace(m[1])] = m[2]
	}
	if !reflect.DeepEqual(got, foundation) {
		t.Errorf("%s item_aliases = %v\nwant %v", path, got, foundation)
	}
}
