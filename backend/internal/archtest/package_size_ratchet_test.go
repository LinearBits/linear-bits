package archtest

// God packages stop growing. A package under internal/ may hold at most
// maxPkgNonTestFiles production files and maxHandlerMethods methods on its
// Handler type; the packages already past either line are frozen at their
// current size in testdata/package_size_baseline.txt and may only shrink.
// Split a package by capability (a sub-package with its own Handler and
// constructor) instead of adding to it.

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path/filepath"
	"strings"
	"testing"
)

const (
	maxPkgNonTestFiles = 60
	maxHandlerMethods  = 100

	packageSizeBaselineFile = "testdata/package_size_baseline.txt"
	packageSizeUpdateEnv    = "UPDATE_PACKAGE_SIZE_BASELINE"
	packageSizeHeader       = "# Shrink-only: see internal/archtest/package_size_ratchet_test.go. <kind> <package> <count>"
)

func TestPackageSizeRatchet(t *testing.T) {
	root, err := filepath.Abs("../..")
	if err != nil {
		t.Fatal(err)
	}
	found, err := scanPackageSizes(root)
	if err != nil {
		t.Fatal(err)
	}
	runCountRatchet(t, filepath.Join(root, "internal/archtest", filepath.FromSlash(packageSizeBaselineFile)),
		packageSizeHeader, packageSizeUpdateEnv,
		"split the package by capability instead of growing it (see package_size_ratchet_test.go)", found)
}

// scanPackageSizes returns, for every package under internal/ over a limit,
// "files <dir>" and/or "handler-methods <dir>" with its count.
func scanPackageSizes(root string) (map[string]int, error) {
	files := map[string]int{}
	methods := map[string]int{}
	fset := token.NewFileSet()
	err := filepath.WalkDir(filepath.Join(root, "internal"), func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			if d.Name() == "testdata" || d.Name() == "archtest" {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
			return nil
		}
		rel, _ := filepath.Rel(root, filepath.Dir(path))
		dir := filepath.ToSlash(rel)
		files[dir]++
		file, err := parser.ParseFile(fset, path, nil, 0)
		if err != nil {
			return err
		}
		for _, decl := range file.Decls {
			if fn, ok := decl.(*ast.FuncDecl); ok && fn.Recv != nil && receiverTypeName(fn.Recv) == "Handler" {
				methods[dir]++
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	found := map[string]int{}
	for dir, n := range files {
		if n > maxPkgNonTestFiles {
			found["files "+dir] = n
		}
	}
	for dir, n := range methods {
		if n > maxHandlerMethods {
			found["handler-methods "+dir] = n
		}
	}
	return found, nil
}

// receiverTypeName is the type a method hangs off, without pointer or type
// arguments.
func receiverTypeName(recv *ast.FieldList) string {
	if recv == nil || len(recv.List) == 0 {
		return ""
	}
	expr := recv.List[0].Type
	if star, ok := expr.(*ast.StarExpr); ok {
		expr = star.X
	}
	switch e := expr.(type) {
	case *ast.IndexExpr:
		expr = e.X
	case *ast.IndexListExpr:
		expr = e.X
	}
	if ident, ok := expr.(*ast.Ident); ok {
		return ident.Name
	}
	return ""
}

func TestPackageSizeScannerCountsHandlerMethods(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	var src strings.Builder
	src.WriteString("package big\ntype Handler struct{}\ntype Other struct{}\n")
	for i := range maxHandlerMethods + 1 {
		src.WriteString("func (h *Handler) M" + strings.Repeat("x", i%7) + string(rune('a'+i%26)) + string(rune('a'+i/26)) + "() {}\n")
	}
	src.WriteString("func (o Other) Skipped() {}\n")
	if err := writeScratch(dir, "internal/domains/big/h.go", src.String()); err != nil {
		t.Fatal(err)
	}
	found, err := scanPackageSizes(dir)
	if err != nil {
		t.Fatal(err)
	}
	if got := found["handler-methods internal/domains/big"]; got != maxHandlerMethods+1 {
		t.Fatalf("handler-methods = %d, want %d (found %v)", got, maxHandlerMethods+1, found)
	}
	if problems := compareCounts(found, map[string]int{}, "hint", "ENV"); len(problems) != 1 {
		t.Fatalf("a package past the limit and outside the baseline passed: %v", problems)
	}
	if problems := compareCounts(map[string]int{"files p": 70}, map[string]int{"files p": 65}, "hint", "ENV"); len(problems) != 1 {
		t.Fatalf("a grown package passed: %v", problems)
	}
	if problems := compareCounts(map[string]int{"files p": 61}, map[string]int{"files p": 65}, "hint", "ENV"); len(problems) != 1 {
		t.Fatalf("a shrunk package did not ask for the baseline to drop: %v", problems)
	}
}
