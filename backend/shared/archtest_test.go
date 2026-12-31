package shared_test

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

const maxSharedFileLines = 600

func TestSharedModuleIsolationAndSize(t *testing.T) {
	t.Parallel()
	fset := token.NewFileSet()
	err := filepath.WalkDir(".", func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			if d.Name() == ".git" || d.Name() == "testdata" {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
			return nil
		}
		raw, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		lines := strings.Count(string(raw), "\n")
		if lines > maxSharedFileLines {
			t.Errorf("%s has %d lines (max %d)", path, lines, maxSharedFileLines)
		}
		file, err := parser.ParseFile(fset, path, raw, parser.ImportsOnly)
		if err != nil {
			return err
		}
		for _, imp := range file.Imports {
			pkg := strings.Trim(imp.Path.Value, `"`)
			if strings.HasPrefix(pkg, "github.com/LinearBits/linear-bits/internal") ||
				strings.HasPrefix(pkg, "github.com/LinearBits/linear-erp") ||
				strings.HasPrefix(pkg, "github.com/LinearBits/linear-job") {
				t.Errorf("%s must not import %s", path, pkg)
			}
		}
		return nil
	})
	if err != nil {
		t.Fatalf("walk shared module: %v", err)
	}
}

func TestTransportAgnosticPortsHaveNoPgxImports(t *testing.T) {
	t.Parallel()
	fset := token.NewFileSet()
	for _, path := range []string{
		"jobcontract/ports.go",
		"jobcontract/httpport/client.go",
		"jobcontract/httpport/files_entitlements.go",
		"jobcontract/httpport/ai_ports.go",
		"jobcontract/httpport/core_to_jobs.go",
		"erpcontract/httpport/client.go",
		"erpcontract/httpport/bridge.go",
		"hiringcontract/hiringcontract.go",
		"hiringcontract/httpport/client.go",
		"learncontract/ports.go",
		"learncontract/httpport/client.go",
		"learncontract/httpport/bridge.go",
		"flagsync/client.go",
		"serviceclient/client.go",
	} {
		file, err := parser.ParseFile(fset, path, nil, 0)
		if err != nil {
			t.Fatalf("parse %s: %v", path, err)
		}
		for _, imp := range file.Imports {
			pkg := strings.Trim(imp.Path.Value, `"`)
			if strings.HasPrefix(pkg, "github.com/jackc/pgx") {
				t.Errorf("%s must be transport-agnostic (imports %s)", path, pkg)
			}
		}
		ast.Inspect(file, func(n ast.Node) bool {
			sel, ok := n.(*ast.SelectorExpr)
			if !ok {
				return true
			}
			if id, ok := sel.X.(*ast.Ident); ok && id.Name == "pgx" && sel.Sel.Name == "Tx" {
				t.Errorf("%s must not reference pgx.Tx", path)
			}
			return true
		})
	}
}
