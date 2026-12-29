package archtest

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

// TestDomainsShareTheIdentityAuthenticator keeps every domain on
// identitykit.Authenticator. A domain that needs more than the profile lookup
// embeds it (identitykit.Authenticator plus its extra methods) or aliases it;
// redeclaring ProfileFromRequest forks the contract six ways.
func TestDomainsShareTheIdentityAuthenticator(t *testing.T) {
	t.Parallel()
	for _, problem := range findForkedAuthenticators(t, "../../internal/domains") {
		t.Error(problem)
	}
}

func TestForkedAuthenticatorScannerSeesTheFork(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	write := func(name, src string) {
		t.Helper()
		path := filepath.Join(dir, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(src), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write("forked/a.go", "package forked\ntype Authenticator interface {\n\tProfileFromRequest()\n}\n")
	write("alias/a.go", "package alias\ntype Authenticator = identitykit.Authenticator\n")
	write("embed/a.go", "package embed\ntype Authenticator interface {\n\tidentitykit.Authenticator\n\tExtra()\n}\n")
	got := findForkedAuthenticators(t, dir)
	if len(got) != 1 || !strings.Contains(got[0], "forked/a.go") {
		t.Fatalf("problems = %v, want only forked/a.go", got)
	}
}

func findForkedAuthenticators(t *testing.T, root string) []string {
	t.Helper()
	var problems []string
	fset := token.NewFileSet()
	err := filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() || !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
			return nil
		}
		file, err := parser.ParseFile(fset, path, nil, 0)
		if err != nil {
			return err
		}
		for _, decl := range file.Decls {
			gen, ok := decl.(*ast.GenDecl)
			if !ok || gen.Tok != token.TYPE {
				continue
			}
			for _, spec := range gen.Specs {
				typeSpec := spec.(*ast.TypeSpec)
				iface, ok := typeSpec.Type.(*ast.InterfaceType)
				if !ok || typeSpec.Name.Name != "Authenticator" {
					continue
				}
				for _, method := range iface.Methods.List {
					for _, name := range method.Names {
						if name.Name == "ProfileFromRequest" {
							rel, _ := filepath.Rel(root, path)
							problems = append(problems, filepath.ToSlash(rel)+
								" redeclares Authenticator.ProfileFromRequest; alias or embed identitykit.Authenticator")
						}
					}
				}
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return problems
}
