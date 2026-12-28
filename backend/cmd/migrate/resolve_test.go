package main

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
	"testing/fstest"

	"github.com/LinearBits/linear-bits/shared/migrate"
)

func TestResolveMigrationsFSComposesRegisteredModules(t *testing.T) {
	dir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(dir, "base"), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "base", "001_extensions_and_ledger.sql"), []byte("SELECT 1;\n"), 0o600); err != nil {
		t.Fatal(err)
	}

	restore := migrate.SwapModuleFSForTest("jobs", fstest.MapFS{
		"jobs/001_jobs_schema.sql": {Data: []byte("SELECT 2;\n")},
	})
	defer restore()

	fsys, _, err := resolveMigrationsFS(dir)
	if err != nil {
		t.Fatalf("resolveMigrationsFS: %v", err)
	}
	versions, err := migrate.Tree(fsys).Versions()
	if err != nil {
		t.Fatalf("Versions: %v", err)
	}
	for _, want := range []string{"base/001_extensions_and_ledger", "jobs/001_jobs_schema"} {
		if !slices.Contains(versions, want) {
			t.Errorf("missing %s in %v", want, versions)
		}
	}
}
