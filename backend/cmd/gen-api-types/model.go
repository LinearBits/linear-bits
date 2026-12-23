package main

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"unicode"
)

// kind is what decides how encoding/json treats a field: whether omitempty can
// drop it and whether its zero value is null.
type kind int

const (
	kindScalar kind = iota
	kindPointer
	kindSlice
	kindMap
	kindStruct
	// kindAny is an interface or raw JSON: TypeScript `unknown`, which already
	// admits null.
	kindAny
)

type tsRef struct {
	ts   string
	kind kind
}

type fieldModel struct {
	goName    string
	jsonName  string
	ref       tsRef
	omitEmpty bool
	omitZero  bool
}

type structModel struct {
	pkg    *goPackage
	goName string
	tsName string
	fields []fieldModel
	refs   []*structModel
	dirs   map[direction]bool
}

type enumModel struct {
	tsName string
	values []string
}

type goPackage struct {
	name       string
	importPath string
	dir        string
	types      map[string]*ast.TypeSpec
	files      map[*ast.TypeSpec]*ast.File
	marshalers map[string]bool
	consts     map[string][]string
	badConsts  map[string]string

	structs map[string]*structModel
	enums   map[string]*enumModel
	tsNames map[string]string
	imports map[string]map[string]bool
}

type generator struct {
	backendRoot string
	overrides   map[string]tsRef
	nonNil      map[string]string
	usedNonNil  map[string]bool
	packages    map[string]*goPackage
}

var basicTypes = map[string]string{
	"string": "string", "bool": "boolean",
	"int": "number", "int8": "number", "int16": "number", "int32": "number", "int64": "number",
	"uint": "number", "uint8": "number", "uint16": "number", "uint32": "number", "uint64": "number",
	"float32": "number", "float64": "number",
}

func (g *generator) load(importPath string) (*goPackage, error) {
	if pkg, ok := g.packages[importPath]; ok {
		return pkg, nil
	}
	rel, inModule := strings.CutPrefix(importPath, modulePath+"/")
	if !inModule {
		return nil, fmt.Errorf("package %s is outside this module", importPath)
	}
	pkg := &goPackage{
		importPath: importPath,
		dir:        filepath.Join(g.backendRoot, filepath.FromSlash(rel)),
		types:      map[string]*ast.TypeSpec{},
		files:      map[*ast.TypeSpec]*ast.File{},
		marshalers: map[string]bool{},
		consts:     map[string][]string{},
		badConsts:  map[string]string{},
		structs:    map[string]*structModel{},
		enums:      map[string]*enumModel{},
		tsNames:    map[string]string{},
		imports:    map[string]map[string]bool{},
	}
	entries, err := os.ReadDir(pkg.dir)
	if err != nil {
		return nil, err
	}
	fset := token.NewFileSet()
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			continue
		}
		file, err := parser.ParseFile(fset, filepath.Join(pkg.dir, name), nil, parser.SkipObjectResolution)
		if err != nil {
			return nil, err
		}
		pkg.name = file.Name.Name
		if err := pkg.index(file); err != nil {
			return nil, err
		}
	}
	if pkg.name == "" {
		return nil, fmt.Errorf("no Go files in %s", pkg.dir)
	}
	g.packages[importPath] = pkg
	return pkg, nil
}

func (p *goPackage) index(file *ast.File) error {
	for _, decl := range file.Decls {
		switch d := decl.(type) {
		case *ast.FuncDecl:
			if d.Recv == nil || len(d.Recv.List) != 1 {
				continue
			}
			if d.Name.Name == "MarshalJSON" || d.Name.Name == "MarshalText" {
				p.marshalers[receiverName(d.Recv.List[0].Type)] = true
			}
		case *ast.GenDecl:
			switch d.Tok {
			case token.TYPE:
				for _, spec := range d.Specs {
					ts := spec.(*ast.TypeSpec)
					if _, dup := p.types[ts.Name.Name]; dup {
						return fmt.Errorf("%s.%s is declared more than once (build-tagged variants are not supported)", p.importPath, ts.Name.Name)
					}
					p.types[ts.Name.Name] = ts
					p.files[ts] = file
				}
			case token.CONST:
				p.indexConsts(d)
			}
		}
	}
	return nil
}

func receiverName(expr ast.Expr) string {
	for {
		switch e := expr.(type) {
		case *ast.StarExpr:
			expr = e.X
		case *ast.IndexExpr:
			expr = e.X
		case *ast.IndexListExpr:
			expr = e.X
		case *ast.Ident:
			return e.Name
		default:
			return ""
		}
	}
}

// indexConsts records the literal values of typed constants, the members of a
// wire enum. A typed constant whose value is not a literal is remembered as
// unreadable, so an enum that uses one fails instead of losing a member.
func (p *goPackage) indexConsts(decl *ast.GenDecl) {
	var typeName string
	var usesIota bool
	for index, spec := range decl.Specs {
		vs := spec.(*ast.ValueSpec)
		if vs.Type != nil || len(vs.Values) > 0 {
			typeName, usesIota = "", false
			if ident, ok := vs.Type.(*ast.Ident); ok {
				typeName = ident.Name
			}
		}
		for i, name := range vs.Names {
			var value ast.Expr
			if i < len(vs.Values) {
				value = vs.Values[i]
			}
			owner := typeName
			if call, ok := value.(*ast.CallExpr); ok && owner == "" && len(call.Args) == 1 {
				if ident, ok := call.Fun.(*ast.Ident); ok {
					owner, value = ident.Name, call.Args[0]
				}
			}
			if owner == "" || name.Name == "_" {
				continue
			}
			if ident, ok := value.(*ast.Ident); ok && ident.Name == "iota" {
				usesIota = true
			}
			switch lit := value.(type) {
			case *ast.BasicLit:
				if lit.Kind == token.STRING {
					if text, err := strconv.Unquote(lit.Value); err == nil {
						p.consts[owner] = append(p.consts[owner], tsString(text))
						continue
					}
				}
				if lit.Kind == token.INT {
					p.consts[owner] = append(p.consts[owner], lit.Value)
					continue
				}
			case *ast.Ident:
				if lit.Name == "iota" {
					p.consts[owner] = append(p.consts[owner], strconv.Itoa(index))
					continue
				}
			case nil:
				if usesIota {
					p.consts[owner] = append(p.consts[owner], strconv.Itoa(index))
					continue
				}
			}
			p.badConsts[owner] = name.Name
		}
	}
}

func tsString(text string) string {
	return "'" + strings.NewReplacer(`\`, `\\`, `'`, `\'`, "\n", `\n`).Replace(text) + "'"
}

func tsTypeName(goName string) string {
	runes := []rune(goName)
	runes[0] = unicode.ToUpper(runes[0])
	return string(runes)
}

func (p *goPackage) claim(tsName, goName string) error {
	if owner, taken := p.tsNames[tsName]; taken && owner != goName {
		return fmt.Errorf("%s: Go types %s and %s both generate TypeScript type %s", p.importPath, owner, goName, tsName)
	}
	p.tsNames[tsName] = goName
	return nil
}
