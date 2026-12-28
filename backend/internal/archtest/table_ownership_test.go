package archtest

// Table ownership gate. backend/db/ownership.yaml names one owner for every
// table the migrations create: a backend unit (the same units the import gate
// uses: "domains/<group>/<pkg>", "platform/<pkg>", "app", "shared/<pkg>") or a
// sibling repository ("repo:linear-erp", "repo:linear-job"). The scan below
// finds every table a unit's SQL names and fails when a unit touches a table
// it does not own, unless the pair is in the shrink-only baseline.
//
// What counts as a reference: a schema-qualified name of a known table in any
// string literal, and a bare name of a known table after FROM, JOIN, INTO,
// UPDATE, TABLE or TRUNCATE inside a literal that reads as SQL. SQL assembled
// from fragments can hide a reference, so the scan is a lower bound.

import (
	"bufio"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"testing"

	"gopkg.in/yaml.v3"
)

const (
	ownershipFile          = "db/ownership.yaml"
	ownershipBaselineFile  = "internal/archtest/testdata/table_ownership_baseline.txt"
	ownershipUpdateEnv     = "UPDATE_TABLE_OWNERSHIP_BASELINE"
	repoOwnerPrefix        = "repo:"
	ownershipBaselineIntro = "# Units that touch a table they do not own, as \"<unit>\\t<schema>.<table>\".\n" +
		"# Shrink-only: fix a pair and delete its line; never add one. Regenerate the\n" +
		"# shrunk file with UPDATE_TABLE_OWNERSHIP_BASELINE=1 go test ./internal/archtest -run TestTableOwnership\n"
)

type ownershipMap struct {
	Schemas map[string]string   `yaml:"schemas"`
	Owners  map[string][]string `yaml:"owners"`
	// Tables inverts Owners: table -> owner.
	Tables map[string]string `yaml:"-"`
	// claimedTwice lists tables more than one owner claims.
	claimedTwice []string
}

var (
	createTableRe = regexp.MustCompile(`(?i)create\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?(?:"?([a-z_][a-z0-9_]*)"?\.)?"?([a-z_][a-z0-9_]*)"?`)
	qualifiedRe   = regexp.MustCompile(`(?i)\b([a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)\b`)
	sqlLikeRe     = regexp.MustCompile(`(?is)\bselect\b.+\bfrom\b|\binsert\s+into\b|\bupdate\s+\S+\s+set\b|\bdelete\s+from\b|\btruncate\b|\bmerge\s+into\b|\balter\s+table\b|\bcreate\s+(?:unlogged\s+)?table\b`)
	bareRefRe     = regexp.MustCompile(`(?i)\b(?:from|join|into|update|table|truncate)\s+(?:only\s+|if\s+(?:not\s+)?exists\s+)?"?([a-z_][a-z0-9_]*)"?(\s*[.(])?`)
)

// tableInventory reads every table the migrations create, keyed by
// "schema.table", plus the schemas each bare name lives in.
func tableInventory(t *testing.T, backendRoot string) (map[string]bool, map[string][]string) {
	t.Helper()
	roots := []string{
		filepath.Join(backendRoot, "db/migrations"),
		filepath.Join(backendRoot, "../extensions/study-journal/backend/migrations"),
		filepath.Join(backendRoot, "../../linear-erp/backend/db/migrations"),
		filepath.Join(backendRoot, "../../linear-job/backend/db/migrations"),
	}
	var files []string
	for i, migRoot := range roots {
		if _, statErr := os.Stat(migRoot); statErr != nil {
			if i == 0 {
				t.Fatalf("read migrations: %v", statErr)
			}
			continue
		}
		err := filepath.Walk(migRoot, func(path string, info os.FileInfo, walkErr error) error {
			if walkErr != nil {
				return walkErr
			}
			if !info.IsDir() && strings.HasSuffix(info.Name(), ".sql") {
				files = append(files, path)
			}
			return nil
		})
		if err != nil {
			t.Fatalf("walk migrations %s: %v", migRoot, err)
		}
	}
	if len(files) == 0 {
		t.Fatal("read migrations: 0 files")
	}
	tables := map[string]bool{}
	byName := map[string][]string{}
	for _, file := range files {
		body, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		for _, m := range createTableRe.FindAllStringSubmatch(string(body), -1) {
			schema := strings.ToLower(m[1])
			if schema == "" {
				schema = "public"
			}
			key := schema + "." + strings.ToLower(m[2])
			if !tables[key] {
				tables[key] = true
				byName[strings.ToLower(m[2])] = append(byName[strings.ToLower(m[2])], schema)
			}
		}
	}
	return tables, byName
}

func loadOwnership(t *testing.T, backendRoot string) ownershipMap {
	t.Helper()
	body, err := os.ReadFile(filepath.Join(backendRoot, ownershipFile))
	if err != nil {
		t.Fatalf("read %s: %v", ownershipFile, err)
	}
	var m ownershipMap
	if err := yaml.Unmarshal(body, &m); err != nil {
		t.Fatalf("parse %s: %v", ownershipFile, err)
	}
	m.Tables = map[string]string{}
	for owner, tables := range m.Owners {
		for _, table := range tables {
			if previous, ok := m.Tables[table]; ok && previous != owner {
				m.claimedTwice = append(m.claimedTwice, fmt.Sprintf("%s (%s and %s)", table, previous, owner))
			}
			m.Tables[table] = owner
		}
	}
	return m
}

func (m ownershipMap) ownerOf(table string) string {
	if owner, ok := m.Tables[table]; ok {
		return owner
	}
	schema, _, _ := strings.Cut(table, ".")
	return m.Schemas[schema]
}

// sqlUnitOf maps a backend-relative Go file to the unit that owns its SQL.
func sqlUnitOf(rel string) (string, bool) {
	rel = filepath.ToSlash(rel)
	if after, ok := strings.CutPrefix(rel, "internal/"); ok {
		if strings.HasPrefix(after, "archtest/") {
			return "", false
		}
		return unitOf(after)
	}
	if after, ok := strings.CutPrefix(rel, "shared/"); ok {
		if parts := strings.Split(after, "/"); len(parts) >= 2 {
			return "shared/" + parts[0], true
		}
	}
	return "", false
}

// tableReferences scans non-test Go under internal/ and shared/ and returns
// the tables each unit names.
func tableReferences(t *testing.T, backendRoot string, tables map[string]bool, byName map[string][]string) map[string]map[string]bool {
	t.Helper()
	refs := map[string]map[string]bool{}
	add := func(unit, table string) {
		if refs[unit] == nil {
			refs[unit] = map[string]bool{}
		}
		refs[unit][table] = true
	}
	fset := token.NewFileSet()
	for _, dir := range []string{"internal", "shared"} {
		err := filepath.WalkDir(filepath.Join(backendRoot, dir), func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			if d.IsDir() {
				if name := d.Name(); name == "testdata" || name == "node_modules" {
					return filepath.SkipDir
				}
				return nil
			}
			if !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
				return nil
			}
			rel, _ := filepath.Rel(backendRoot, path)
			unit, ok := sqlUnitOf(rel)
			if !ok {
				return nil
			}
			file, err := parser.ParseFile(fset, path, nil, parser.SkipObjectResolution)
			if err != nil {
				return err
			}
			ast.Inspect(file, func(n ast.Node) bool {
				lit, ok := n.(*ast.BasicLit)
				if !ok || lit.Kind != token.STRING {
					return true
				}
				text, err := strconv.Unquote(lit.Value)
				if err != nil {
					return true
				}
				for _, table := range literalTables(text, tables, byName) {
					add(unit, table)
				}
				return true
			})
			return nil
		})
		if err != nil {
			t.Fatalf("scan %s: %v", dir, err)
		}
	}
	return refs
}

func literalTables(text string, tables map[string]bool, byName map[string][]string) []string {
	var found []string
	for _, m := range qualifiedRe.FindAllStringSubmatch(text, -1) {
		if key := strings.ToLower(m[1] + "." + m[2]); tables[key] {
			found = append(found, key)
		}
	}
	if !sqlLikeRe.MatchString(text) {
		return found
	}
	for _, m := range bareRefRe.FindAllStringSubmatch(text, -1) {
		if m[2] != "" {
			continue // a schema-qualified name (handled above) or a function call
		}
		name := strings.ToLower(m[1])
		schemas := byName[name]
		switch {
		case tables["public."+name]:
			found = append(found, "public."+name)
		case len(schemas) == 1:
			found = append(found, schemas[0]+"."+name)
		}
	}
	return found
}

func readOwnershipBaseline(t *testing.T, path string) (map[string]bool, bool) {
	t.Helper()
	f, err := os.Open(path)
	if os.IsNotExist(err) {
		return nil, false
	}
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	pairs := map[string]bool{}
	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		pairs[line] = true
	}
	if err := scanner.Err(); err != nil {
		t.Fatal(err)
	}
	return pairs, true
}

func writeOwnershipBaseline(t *testing.T, path string, pairs map[string]bool) {
	t.Helper()
	lines := make([]string, 0, len(pairs))
	for pair := range pairs {
		lines = append(lines, pair)
	}
	sort.Strings(lines)
	body := ownershipBaselineIntro + strings.Join(lines, "\n") + "\n"
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestTableOwnership(t *testing.T) {
	backendRoot := filepath.Join("..", "..")
	tables, byName := tableInventory(t, backendRoot)
	owners := loadOwnership(t, backendRoot)

	// The map is complete, names only real tables, and every owner exists.
	var problems []string
	for _, claim := range owners.claimedTwice {
		problems = append(problems, "two owners claim "+claim)
	}
	for table := range tables {
		if owners.ownerOf(table) == "" {
			problems = append(problems, fmt.Sprintf("%s has no owner: list it under its owner in %s", table, ownershipFile))
		}
	}
	for table := range owners.Tables {
		if !tables[table] {
			problems = append(problems, fmt.Sprintf("%s lists %s, which no migration creates", ownershipFile, table))
		}
	}
	ownerSet := map[string]bool{}
	for _, owner := range owners.Schemas {
		ownerSet[owner] = true
	}
	for owner := range owners.Owners {
		ownerSet[owner] = true
	}
	for owner := range ownerSet {
		if repo, ok := strings.CutPrefix(owner, repoOwnerPrefix); ok {
			if repo != "linear-erp" && repo != "linear-job" && repo != "linear-video" {
				problems = append(problems, fmt.Sprintf("owner %q names an unknown repository", owner))
			}
			continue
		}
		dir := filepath.Join(backendRoot, "internal", filepath.FromSlash(owner))
		if strings.HasPrefix(owner, "shared/") {
			dir = filepath.Join(backendRoot, filepath.FromSlash(owner))
		}
		if info, err := os.Stat(dir); err != nil || !info.IsDir() {
			problems = append(problems, fmt.Sprintf("owner %q is not a backend unit directory", owner))
		}
	}
	sort.Strings(problems)
	for _, p := range problems {
		t.Error(p)
	}
	if len(problems) > 0 {
		return
	}

	violations := map[string]bool{}
	for unit, touched := range tableReferences(t, backendRoot, tables, byName) {
		for table := range touched {
			if owners.ownerOf(table) != unit {
				violations[unit+"\t"+table] = true
			}
		}
	}

	baselinePath := filepath.Join(backendRoot, filepath.FromSlash(ownershipBaselineFile))
	baseline, exists := readOwnershipBaseline(t, baselinePath)
	if !exists {
		writeOwnershipBaseline(t, baselinePath, violations)
		t.Fatalf("wrote %s with %d pairs; review and commit it", ownershipBaselineFile, len(violations))
	}
	if os.Getenv(ownershipUpdateEnv) == "1" {
		shrunk := map[string]bool{}
		for pair := range baseline {
			if violations[pair] {
				shrunk[pair] = true
			}
		}
		writeOwnershipBaseline(t, baselinePath, shrunk)
		baseline = shrunk
	}

	var added, stale []string
	for pair := range violations {
		if !baseline[pair] {
			added = append(added, pair)
		}
	}
	for pair := range baseline {
		if !violations[pair] {
			stale = append(stale, pair)
		}
	}
	sort.Strings(added)
	sort.Strings(stale)
	for _, pair := range added {
		unit, table, _ := strings.Cut(pair, "\t")
		t.Errorf("%s touches %s, which %s owns (%s): call the owner instead of its table", unit, table, owners.ownerOf(table), ownershipFile)
	}
	for _, pair := range stale {
		t.Errorf("%s no longer happens: delete it from %s (or rerun with %s=1)", strings.ReplaceAll(pair, "\t", " -> "), ownershipBaselineFile, ownershipUpdateEnv)
	}
	t.Logf("table ownership: %d tables, %d baselined cross-owner pairs", len(tables), len(baseline))
}
