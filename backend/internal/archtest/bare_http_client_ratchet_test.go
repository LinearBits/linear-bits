package archtest

// Outbound HTTP goes through shared/egress. A bare http.Client composite
// literal has no request-id propagation, no per-upstream metrics and no
// address guard, and its calls cannot be tied back to the request that made
// them. Existing literals are frozen in testdata/bare_http_client_baseline.txt
// and may only be migrated away; use egress.NewClient for a new client.

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const (
	bareHTTPClientBaselineFile = "testdata/bare_http_client_baseline.txt"
	bareHTTPClientUpdateEnv    = "UPDATE_BARE_HTTP_CLIENT_BASELINE"
	bareHTTPClientHeader       = "# Shrink-only: see internal/archtest/bare_http_client_ratchet_test.go. <kind> <file> <count>"
)

func TestBareHTTPClientRatchet(t *testing.T) {
	root, err := filepath.Abs("../..")
	if err != nil {
		t.Fatal(err)
	}
	found, err := scanBareHTTPClients(root)
	if err != nil {
		t.Fatal(err)
	}
	runCountRatchet(t, filepath.Join(root, "internal/archtest", filepath.FromSlash(bareHTTPClientBaselineFile)),
		bareHTTPClientHeader, bareHTTPClientUpdateEnv,
		"build the client with egress.NewClient (shared/egress)", found)
}

// scanBareHTTPClients counts http.Client composite literals per production
// file under cmd/, internal/ and shared/, outside shared/egress itself.
func scanBareHTTPClients(root string) (map[string]int, error) {
	found := map[string]int{}
	fset := token.NewFileSet()
	for _, top := range []string{"cmd", "internal", "shared"} {
		dir := filepath.Join(root, top)
		if _, err := os.Stat(dir); err != nil {
			continue
		}
		err := filepath.WalkDir(dir, func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			rel, _ := filepath.Rel(root, path)
			rel = filepath.ToSlash(rel)
			if d.IsDir() {
				if d.Name() == "testdata" || rel == "internal/archtest" || rel == "shared/egress" {
					return filepath.SkipDir
				}
				return nil
			}
			if !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
				return nil
			}
			file, err := parser.ParseFile(fset, path, nil, 0)
			if err != nil {
				return err
			}
			count := 0
			ast.Inspect(file, func(node ast.Node) bool {
				if lit, ok := node.(*ast.CompositeLit); ok && isHTTPClientType(lit.Type) {
					count++
				}
				return true
			})
			if count > 0 {
				found["bare-http-client "+rel] = count
			}
			return nil
		})
		if err != nil {
			return nil, err
		}
	}
	return found, nil
}

func isHTTPClientType(expr ast.Expr) bool {
	selector, ok := expr.(*ast.SelectorExpr)
	if !ok || selector.Sel.Name != "Client" {
		return false
	}
	pkg, ok := selector.X.(*ast.Ident)
	return ok && pkg.Name == "http"
}

func TestBareHTTPClientScannerSeesLiterals(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	for path, src := range map[string]string{
		"internal/domains/x/a.go":  "package x\nimport \"net/http\"\nvar a = &http.Client{}\nvar b = http.Client{}\n",
		"internal/domains/x/ok.go": "package x\nimport \"net/http\"\nvar c *http.Client\nfunc f() { _ = http.DefaultClient }\n",
		"shared/egress/egress.go":  "package egress\nimport \"net/http\"\nvar a = &http.Client{}\n",
		"shared/other/o.go":        "package other\nimport \"net/http\"\nvar a = &http.Client{}\n",
	} {
		if err := writeScratch(dir, path, src); err != nil {
			t.Fatal(err)
		}
	}
	found, err := scanBareHTTPClients(dir)
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]int{"bare-http-client internal/domains/x/a.go": 2, "bare-http-client shared/other/o.go": 1}
	if len(found) != len(want) {
		t.Fatalf("found %v, want %v", found, want)
	}
	for key, n := range want {
		if found[key] != n {
			t.Fatalf("found %v, want %v", found, want)
		}
	}
}

func writeScratch(root, rel, src string) error {
	path := filepath.Join(root, filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	return os.WriteFile(path, []byte(src), 0o644)
}
