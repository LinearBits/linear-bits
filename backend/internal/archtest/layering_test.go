package archtest

// The layering ratchet counts, per production file, the patterns the
// architecture plan retires:
//   - handler-sql: SQL (pgx imports, Query/QueryRow/Exec/SendBatch/CopyFrom
//     calls) in a file that serves HTTP. A handler calls a service, and only
//     a store runs SQL.
//   - untyped-json: map[string]any (or map[string]interface{}) literals passed
//     to WriteJSON. Responses are structs, so cmd/gen-api-types can type them.
//   - setter-injection: Set* methods. A dependency is a constructor argument,
//     New(Deps) (*X, error), checked once.
//   - nil-db-fallback: db == nil / db != nil checks. The API always has a
//     database, and tests use fakes behind interfaces.
//   - package-state: package-level sync.Mutex/RWMutex/Once/Map, sync/atomic
//     and atomic.* variables. State lives on instances, so a second replica,
//     or a second instance in a test, starts clean.
//   - config-load: config.Load*() calls in internal/domains. Configuration is
//     read from the environment once, at boot in internal/app, and reaches a
//     domain through its constructor or Deps; a handler that re-reads it pays
//     an env scan per request and cannot be tested without t.Setenv.
// Counts may only fall. A new file or a higher count fails. When a count
// drops, rerun with UPDATE_LAYERING_BASELINE=1 to record it; that update
// never raises a count or adds a file.

import (
	"bufio"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"testing"
)

const (
	layeringBaselineFile = "internal/archtest/testdata/layering_baseline.txt"
	layeringBaselineEnv  = "UPDATE_LAYERING_BASELINE"
)

var sqlCallNames = map[string]bool{"Query": true, "QueryRow": true, "Exec": true, "SendBatch": true, "CopyFrom": true}

func TestLayeringRatchet(t *testing.T) {
	root, err := filepath.Abs("../..")
	if err != nil {
		t.Fatal(err)
	}
	found, err := scanLayering(root)
	if err != nil {
		t.Fatal(err)
	}
	baselinePath := filepath.Join(root, filepath.FromSlash(layeringBaselineFile))
	baseline, err := readLayeringBaseline(baselinePath)
	if err != nil {
		t.Fatal(err)
	}
	if baseline == nil {
		writeLayeringBaseline(t, baselinePath, found)
		t.Fatalf("wrote %s with %d entries; review and commit it", layeringBaselineFile, len(found))
	}
	if os.Getenv(layeringBaselineEnv) == "1" {
		next := map[string]int{}
		for key, allowed := range baseline {
			if got := found[key]; got > 0 {
				next[key] = min(got, allowed)
			}
		}
		writeLayeringBaseline(t, baselinePath, next)
		baseline = next
	}
	for _, problem := range compareLayering(found, baseline) {
		t.Error(problem)
	}
}

// The ratchet must see each pattern; a scanner that silently finds nothing
// would pass forever.
func TestLayeringScannerSeesEachPattern(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "internal", "domains", "demo", "handler.go")
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	source := `package demo

import (
	"net/http"
	"sync"
	"sync/atomic"

	"github.com/jackc/pgx/v5"
)

var cacheMu sync.Mutex
var loadOnce = sync.OnceValue(func() int { return 1 })
var hits = &atomic.Int64{}

type Handler struct{ db any }

func (h *Handler) SetMailer(any) {}

func (h *Handler) Get(w http.ResponseWriter, r *http.Request) {
	if h.db == nil {
		return
	}
	_ = config.LoadOrigins()
	_, _ = pool.Exec(r.Context(), "select 1")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true})
	_ = pgx.ErrNoRows
}
`
	if err := os.WriteFile(path, []byte(source), 0o644); err != nil {
		t.Fatal(err)
	}
	found, err := scanLayering(dir)
	if err != nil {
		t.Fatal(err)
	}
	file := "internal/domains/demo/handler.go"
	want := map[string]int{
		"handler-sql " + file:      2,
		"untyped-json " + file:     1,
		"setter-injection " + file: 1,
		"nil-db-fallback " + file:  1,
		"package-state " + file:    3,
		"config-load " + file:      1,
	}
	for key, count := range want {
		if found[key] != count {
			t.Errorf("%s = %d, want %d (found %v)", key, found[key], count, found)
		}
	}
	if problems := compareLayering(map[string]int{"setter-injection " + file: 2}, map[string]int{"setter-injection " + file: 1}); len(problems) != 1 {
		t.Errorf("a raised count passed: %v", problems)
	}
	if problems := compareLayering(map[string]int{"package-state x.go": 1}, map[string]int{}); len(problems) != 1 {
		t.Errorf("a new file passed: %v", problems)
	}
}

func scanLayering(root string) (map[string]int, error) {
	found := map[string]int{}
	fset := token.NewFileSet()
	err := filepath.WalkDir(filepath.Join(root, "internal"), func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel, _ := filepath.Rel(root, path)
		rel = filepath.ToSlash(rel)
		if d.IsDir() {
			if rel == "internal/archtest" || d.Name() == "testdata" {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
			return nil
		}
		file, err := parser.ParseFile(fset, path, nil, parser.ParseComments)
		if err != nil {
			return err
		}
		if ast.IsGenerated(file) {
			return nil
		}
		for kind, count := range layeringCounts(file, rel) {
			if count > 0 {
				found[kind+" "+rel] = count
			}
		}
		return nil
	})
	return found, err
}

func layeringCounts(file *ast.File, rel string) map[string]int {
	counts := map[string]int{}
	inDomains := strings.HasPrefix(rel, "internal/domains/")
	servesHTTP := false
	sqlUses := 0
	for _, spec := range file.Imports {
		if path, _ := strconv.Unquote(spec.Path.Value); strings.HasPrefix(path, "github.com/jackc/pgx") {
			sqlUses++
		}
	}
	for _, decl := range file.Decls {
		switch decl := decl.(type) {
		case *ast.FuncDecl:
			if decl.Recv != nil && strings.HasPrefix(decl.Name.Name, "Set") && len(decl.Name.Name) > 3 &&
				decl.Name.Name[3] >= 'A' && decl.Name.Name[3] <= 'Z' {
				counts["setter-injection"]++
			}
			if takesResponseWriter(decl.Type) {
				servesHTTP = true
			}
		case *ast.GenDecl:
			if decl.Tok == token.VAR {
				for _, spec := range decl.Specs {
					if value, ok := spec.(*ast.ValueSpec); ok && isSharedStateType(value) {
						counts["package-state"] += len(value.Names)
					}
				}
			}
		}
	}
	ast.Inspect(file, func(node ast.Node) bool {
		switch node := node.(type) {
		case *ast.FuncLit:
			if takesResponseWriter(node.Type) {
				servesHTTP = true
			}
		case *ast.CallExpr:
			name := calledName(node.Fun)
			if inDomains && isConfigLoadCall(node) {
				counts["config-load"]++
			}
			if sqlCallNames[name] && !isURLQueryCall(node) {
				if _, isSelector := node.Fun.(*ast.SelectorExpr); isSelector {
					sqlUses++
				}
			}
			if strings.EqualFold(name, "WriteJSON") {
				for _, arg := range node.Args {
					if isUntypedMapLiteral(arg) {
						counts["untyped-json"]++
					}
				}
			}
		case *ast.BinaryExpr:
			if (node.Op == token.EQL || node.Op == token.NEQ) && (isNil(node.X) && namesDB(node.Y) || isNil(node.Y) && namesDB(node.X)) {
				counts["nil-db-fallback"]++
			}
		}
		return true
	})
	if servesHTTP {
		counts["handler-sql"] = sqlUses
	}
	return counts
}

// isConfigLoadCall matches config.Load*(...): the section loaders that read
// the process environment.
func isConfigLoadCall(call *ast.CallExpr) bool {
	selector, ok := call.Fun.(*ast.SelectorExpr)
	if !ok || !strings.HasPrefix(selector.Sel.Name, "Load") {
		return false
	}
	pkg, ok := selector.X.(*ast.Ident)
	return ok && pkg.Name == "config"
}

func takesResponseWriter(fn *ast.FuncType) bool {
	if fn == nil || fn.Params == nil {
		return false
	}
	for _, field := range fn.Params.List {
		if selector, ok := field.Type.(*ast.SelectorExpr); ok && selector.Sel.Name == "ResponseWriter" {
			if pkg, ok := selector.X.(*ast.Ident); ok && pkg.Name == "http" {
				return true
			}
		}
	}
	return false
}

func calledName(fun ast.Expr) string {
	switch fun := fun.(type) {
	case *ast.Ident:
		return fun.Name
	case *ast.SelectorExpr:
		return fun.Sel.Name
	case *ast.IndexExpr:
		return calledName(fun.X)
	}
	return ""
}

// isURLQueryCall excludes zero-arg `r.URL.Query()` calls from handler-sql so
// reading HTTP query parameters is not mistaken for a database Query call.
func isURLQueryCall(call *ast.CallExpr) bool {
	if call == nil || len(call.Args) != 0 {
		return false
	}
	sel, ok := call.Fun.(*ast.SelectorExpr)
	if !ok || sel.Sel.Name != "Query" {
		return false
	}
	recv, ok := sel.X.(*ast.SelectorExpr)
	return ok && recv.Sel.Name == "URL"
}

func isUntypedMapLiteral(expr ast.Expr) bool {
	literal, ok := expr.(*ast.CompositeLit)
	if !ok {
		return false
	}
	mapType, ok := literal.Type.(*ast.MapType)
	if !ok {
		return false
	}
	if key, ok := mapType.Key.(*ast.Ident); !ok || key.Name != "string" {
		return false
	}
	switch value := mapType.Value.(type) {
	case *ast.Ident:
		return value.Name == "any"
	case *ast.InterfaceType:
		return value.Methods == nil || len(value.Methods.List) == 0
	}
	return false
}

func isNil(expr ast.Expr) bool {
	ident, ok := expr.(*ast.Ident)
	return ok && ident.Name == "nil"
}

func namesDB(expr ast.Expr) bool {
	switch expr := expr.(type) {
	case *ast.Ident:
		return expr.Name == "db"
	case *ast.SelectorExpr:
		return expr.Sel.Name == "db" || expr.Sel.Name == "DB"
	}
	return false
}

func isSharedStateType(spec *ast.ValueSpec) bool {
	if spec.Type != nil {
		return isSyncOrAtomic(spec.Type)
	}
	for _, value := range spec.Values {
		if unary, ok := value.(*ast.UnaryExpr); ok && unary.Op == token.AND {
			value = unary.X
		}
		switch value := value.(type) {
		case *ast.CompositeLit:
			if isSyncOrAtomic(value.Type) {
				return true
			}
		case *ast.CallExpr:
			// sync.OnceFunc, sync.OnceValue and sync.OnceValues hold state too.
			if selector, ok := value.Fun.(*ast.SelectorExpr); ok && strings.HasPrefix(selector.Sel.Name, "Once") {
				if pkg, ok := selector.X.(*ast.Ident); ok && pkg.Name == "sync" {
					return true
				}
			}
		}
	}
	return false
}

func isSyncOrAtomic(expr ast.Expr) bool {
	if star, ok := expr.(*ast.StarExpr); ok {
		expr = star.X
	}
	if index, ok := expr.(*ast.IndexExpr); ok {
		expr = index.X
	}
	selector, ok := expr.(*ast.SelectorExpr)
	if !ok {
		return false
	}
	pkg, ok := selector.X.(*ast.Ident)
	if !ok {
		return false
	}
	switch pkg.Name {
	case "atomic":
		return true
	case "singleflight":
		return selector.Sel.Name == "Group"
	case "sync":
		switch selector.Sel.Name {
		case "Mutex", "RWMutex", "Once", "Map":
			return true
		}
	}
	return false
}

func compareLayering(found, baseline map[string]int) []string {
	var problems []string
	for key, count := range found {
		allowed, listed := baseline[key]
		switch {
		case !listed:
			problems = append(problems, fmt.Sprintf("%s: %d new; see the rule at the top of internal/archtest/layering_test.go", key, count))
		case count > allowed:
			problems = append(problems, fmt.Sprintf("%s: %d, baseline %d; counts may only fall", key, count, allowed))
		}
	}
	for key, allowed := range baseline {
		if got := found[key]; got < allowed {
			problems = append(problems, fmt.Sprintf("%s: %d, baseline %d; record the drop with %s=1", key, got, allowed, layeringBaselineEnv))
		}
	}
	sort.Strings(problems)
	return problems
}

func readLayeringBaseline(path string) (map[string]int, error) {
	f, err := os.Open(path)
	if os.IsNotExist(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	defer f.Close()
	baseline := map[string]int{}
	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) != 3 {
			return nil, fmt.Errorf("%s: malformed line %q", path, line)
		}
		count, err := strconv.Atoi(fields[2])
		if err != nil {
			return nil, fmt.Errorf("%s: malformed count in %q", path, line)
		}
		baseline[fields[0]+" "+fields[1]] = count
	}
	return baseline, scanner.Err()
}

func writeLayeringBaseline(t *testing.T, path string, entries map[string]int) {
	t.Helper()
	keys := make([]string, 0, len(entries))
	for key := range entries {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	var body strings.Builder
	body.WriteString("# Shrink-only: see internal/archtest/layering_test.go. <kind> <file> <count>\n")
	for _, key := range keys {
		fmt.Fprintf(&body, "%s %d\n", key, entries[key])
	}
	if err := os.WriteFile(path, []byte(body.String()), 0o644); err != nil {
		t.Fatal(err)
	}
}
