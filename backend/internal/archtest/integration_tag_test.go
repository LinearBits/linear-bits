package archtest

// A test that needs Postgres compiles only under -tags=integration, so the unit
// lane never skips it and the integration lane never misses it. The files below
// still define helpers that untagged tests share; the baseline only shrinks.

import (
	"bufio"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"
)

const (
	untaggedDatabaseTestsFile = "internal/archtest/testdata/untagged_database_tests.txt"
	untaggedDatabaseTestsEnv  = "UPDATE_UNTAGGED_DATABASE_TESTS"
)

var databaseTestEnvRe = regexp.MustCompile(`(^|[^A-Z_])([A-Z]+_)?TEST_DATABASE_URL`)

func TestDatabaseTestsCarryTheIntegrationTag(t *testing.T) {
	root, err := filepath.Abs("../..")
	if err != nil {
		t.Fatal(err)
	}
	found := map[string]bool{}
	err = filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel, _ := filepath.Rel(root, path)
		rel = filepath.ToSlash(rel)
		if d.IsDir() {
			switch rel {
			case "bin", "regression", "internal/archtest":
				return filepath.SkipDir
			}
			if name := d.Name(); name == "node_modules" || name == "testdata" || name == "vendor" {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(path, "_test.go") {
			return nil
		}
		body, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		if databaseTestEnvRe.Match(body) && !hasIntegrationConstraint(string(body)) {
			found[rel] = true
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}

	baselinePath := filepath.Join(root, filepath.FromSlash(untaggedDatabaseTestsFile))
	baseline := map[string]bool{}
	baselineMissing := false
	f, err := os.Open(baselinePath)
	switch {
	case os.IsNotExist(err):
		baselineMissing = true
	case err != nil:
		t.Fatal(err)
	default:
		scanner := bufio.NewScanner(f)
		for scanner.Scan() {
			if line := strings.TrimSpace(scanner.Text()); line != "" && !strings.HasPrefix(line, "#") {
				baseline[line] = true
			}
		}
		f.Close()
	}
	if os.Getenv(untaggedDatabaseTestsEnv) == "1" || baselineMissing {
		next := map[string]bool{}
		for file := range found {
			if baseline[file] || baselineMissing {
				next[file] = true
			}
		}
		writeUntaggedDatabaseTests(t, baselinePath, next)
		if baselineMissing {
			t.Fatalf("wrote %s with %d files; review and commit it", untaggedDatabaseTestsFile, len(next))
		}
		baseline = next
	}
	var problems []string
	for file := range found {
		if !baseline[file] {
			problems = append(problems, file+" reads a test database URL: start it with //go:build integration")
		}
	}
	for file := range baseline {
		if !found[file] {
			problems = append(problems, file+" is tagged or gone: delete it from "+untaggedDatabaseTestsFile+" (or rerun with "+untaggedDatabaseTestsEnv+"=1)")
		}
	}
	sort.Strings(problems)
	for _, p := range problems {
		t.Error(p)
	}
}

func hasIntegrationConstraint(source string) bool {
	for _, line := range strings.Split(source, "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "package ") {
			return false
		}
		if strings.HasPrefix(line, "//go:build ") && strings.Contains(line, "integration") && !strings.Contains(line, "!integration") {
			return true
		}
	}
	return false
}

func writeUntaggedDatabaseTests(t *testing.T, path string, files map[string]bool) {
	t.Helper()
	lines := make([]string, 0, len(files))
	for file := range files {
		lines = append(lines, file)
	}
	sort.Strings(lines)
	body := "# Database test files without //go:build integration, because untagged tests share their helpers.\n" +
		"# Shrink-only: move the shared helpers to an untagged file, tag this one, and delete its line.\n" +
		strings.Join(lines, "\n") + "\n"
	if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
}
