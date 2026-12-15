package main

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path"
	"path/filepath"
	"reflect"
	"sort"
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

// resolveStructAlias unwraps Go type aliases (`type Foo = otherpkg.Foo`) and
// reports whether the underlying type is a struct.
func (g *generator) resolveStructAlias(pkg *goPackage, spec *ast.TypeSpec) (*goPackage, *ast.TypeSpec, bool, error) {
	srcPkg := pkg
	srcSpec := spec
	for srcSpec.Assign.IsValid() {
		switch rhs := srcSpec.Type.(type) {
		case *ast.SelectorExpr:
			id, ok := rhs.X.(*ast.Ident)
			if !ok {
				return nil, nil, false, nil
			}
			impPath, err := importPathOf(srcPkg.files[srcSpec], id.Name)
			if err != nil {
				return nil, nil, false, fmt.Errorf("%s.%s: %w", srcPkg.name, srcSpec.Name.Name, err)
			}
			if !strings.HasPrefix(impPath, modulePath+"/") {
				return nil, nil, false, nil
			}
			targetPkg, err := g.load(impPath)
			if err != nil {
				return nil, nil, false, err
			}
			nextSpec, ok := targetPkg.types[rhs.Sel.Name]
			if !ok {
				return nil, nil, false, fmt.Errorf("%s has no type %s", targetPkg.importPath, rhs.Sel.Name)
			}
			srcPkg = targetPkg
			srcSpec = nextSpec
		case *ast.Ident:
			nextSpec, ok := srcPkg.types[rhs.Name]
			if !ok {
				return nil, nil, false, nil
			}
			srcSpec = nextSpec
		default:
			return nil, nil, false, nil
		}
	}
	_, isStruct := srcSpec.Type.(*ast.StructType)
	return srcPkg, srcSpec, isStruct, nil
}

// structOf builds (once) the model of a named struct type (following Go type
// aliases such as `type Foo = otherpkg.Foo` while keeping the alias's owning
// package and TypeScript name).
func (g *generator) structOf(pkg *goPackage, goName string) (*structModel, error) {
	if model, ok := pkg.structs[goName]; ok {
		return model, nil
	}
	spec, ok := pkg.types[goName]
	if !ok {
		return nil, fmt.Errorf("%s has no type %s", pkg.importPath, goName)
	}
	srcPkg, srcSpec, isStruct, err := g.resolveStructAlias(pkg, spec)
	if err != nil {
		return nil, err
	}
	if !isStruct {
		return nil, fmt.Errorf("%s.%s is not a struct", pkg.name, goName)
	}
	st := srcSpec.Type.(*ast.StructType)
	if srcSpec.TypeParams != nil {
		return nil, fmt.Errorf("%s.%s is generic, which is not supported", pkg.name, goName)
	}
	if err := g.requireNoMarshaler(srcPkg, srcSpec.Name.Name); err != nil {
		return nil, err
	}
	model := &structModel{pkg: pkg, goName: goName, tsName: tsTypeName(goName), dirs: map[direction]bool{}}
	if err := pkg.claim(model.tsName, goName); err != nil {
		return nil, err
	}
	pkg.structs[goName] = model
	fields, err := g.fieldsOfSpec(model, srcPkg, srcSpec, st)
	if err != nil {
		return nil, err
	}
	seen := map[string]string{}
	for _, field := range fields {
		if other, dup := seen[field.jsonName]; dup {
			return nil, fmt.Errorf("%s.%s: fields %s and %s share the JSON name %q", pkg.name, goName, other, field.goName, field.jsonName)
		}
		seen[field.jsonName] = field.goName
	}
	model.fields = fields
	return model, nil
}

func (g *generator) requireNoMarshaler(pkg *goPackage, goName string) error {
	if pkg.marshalers[goName] {
		return fmt.Errorf("%s.%s has a custom MarshalJSON/MarshalText: declare its JSON shape in typeOverrides (spec.go) as %q",
			pkg.name, goName, pkg.importPath+"."+goName)
	}
	return nil
}

func (g *generator) fieldsOf(owner *structModel, pkg *goPackage, st *ast.StructType) ([]fieldModel, error) {
	return g.fieldsOfSpec(owner, pkg, pkg.types[owner.goName], st)
}

func (g *generator) fieldsOfSpec(owner *structModel, pkg *goPackage, spec *ast.TypeSpec, st *ast.StructType) ([]fieldModel, error) {
	file := pkg.files[spec]
	var fields []fieldModel
	for _, field := range st.Fields.List {
		tag := ""
		if field.Tag != nil {
			unquoted, err := strconv.Unquote(field.Tag.Value)
			if err != nil {
				return nil, fmt.Errorf("%s.%s: unreadable struct tag %s", pkg.name, owner.goName, field.Tag.Value)
			}
			tag = reflect.StructTag(unquoted).Get("json")
		}
		if tag == "-" {
			continue
		}
		jsonName, options, _ := strings.Cut(tag, ",")
		model := fieldModel{jsonName: jsonName}
		for _, option := range strings.Split(options, ",") {
			switch option {
			case "":
			case "omitempty":
				model.omitEmpty = true
			case "omitzero":
				model.omitZero = true
			default:
				return nil, fmt.Errorf("%s.%s: json option %q is not supported", pkg.name, owner.goName, option)
			}
		}

		if len(field.Names) == 0 {
			if jsonName != "" {
				return nil, fmt.Errorf("%s.%s: a tagged embedded field is not supported", pkg.name, owner.goName)
			}
			embedded, err := g.embeddedFields(owner, pkg, field.Type)
			if err != nil {
				return nil, err
			}
			fields = append(fields, embedded...)
			continue
		}
		for _, name := range field.Names {
			if !name.IsExported() {
				continue
			}
			ref, err := g.resolve(owner, pkg, file, field.Type)
			if err != nil {
				return nil, fmt.Errorf("%s.%s.%s: %w", pkg.name, owner.goName, name.Name, err)
			}
			named := model
			named.goName = name.Name
			named.ref = ref
			if named.jsonName == "" {
				named.jsonName = name.Name
			}
			fields = append(fields, named)
		}
	}
	return fields, nil
}

// embeddedFields flattens an untagged embedded struct the way encoding/json
// does. Anything json would treat specially (a pointer, a type that marshals
// itself, a type from another package) stops generation.
func (g *generator) embeddedFields(owner *structModel, pkg *goPackage, expr ast.Expr) ([]fieldModel, error) {
	ident, ok := expr.(*ast.Ident)
	if !ok {
		return nil, fmt.Errorf("%s.%s: only a same-package struct can be embedded untagged", pkg.name, owner.goName)
	}
	spec, ok := pkg.types[ident.Name]
	if !ok {
		return nil, fmt.Errorf("%s.%s embeds unknown type %s", pkg.name, owner.goName, ident.Name)
	}
	st, ok := spec.Type.(*ast.StructType)
	if !ok {
		return nil, fmt.Errorf("%s.%s embeds %s, which is not a struct", pkg.name, owner.goName, ident.Name)
	}
	if pkg.marshalers[ident.Name] {
		return nil, fmt.Errorf("%s.%s embeds %s, whose MarshalJSON/MarshalText would replace the whole struct's JSON", pkg.name, owner.goName, ident.Name)
	}
	inner := &structModel{pkg: pkg, goName: ident.Name, tsName: owner.tsName, dirs: owner.dirs}
	fields, err := g.fieldsOf(inner, pkg, st)
	owner.refs = append(owner.refs, inner.refs...)
	return fields, err
}

func (g *generator) resolve(owner *structModel, pkg *goPackage, file *ast.File, expr ast.Expr) (tsRef, error) {
	switch e := expr.(type) {
	case *ast.Ident:
		if e.Name == "any" {
			return tsRef{ts: "unknown", kind: kindAny}, nil
		}
		if ts, ok := basicTypes[e.Name]; ok {
			return tsRef{ts: ts, kind: kindScalar}, nil
		}
		return g.resolveNamed(owner, pkg, e.Name)
	case *ast.SelectorExpr:
		alias, ok := e.X.(*ast.Ident)
		if !ok {
			return tsRef{}, fmt.Errorf("unsupported type expression")
		}
		importPath, err := importPathOf(file, alias.Name)
		if err != nil {
			return tsRef{}, err
		}
		if ref, ok := g.overrides[importPath+"."+e.Sel.Name]; ok {
			return ref, nil
		}
		other, err := g.load(importPath)
		if err != nil {
			return tsRef{}, fmt.Errorf("%s.%s: %w; declare its JSON shape in typeOverrides (spec.go)", alias.Name, e.Sel.Name, err)
		}
		return g.resolveNamed(owner, other, e.Sel.Name)
	case *ast.StarExpr:
		inner, err := g.resolve(owner, pkg, file, e.X)
		if err != nil {
			return tsRef{}, err
		}
		if inner.kind == kindPointer {
			return tsRef{}, fmt.Errorf("pointer to pointer is not supported")
		}
		if inner.kind == kindAny {
			return inner, nil
		}
		return tsRef{ts: inner.ts, kind: kindPointer}, nil
	case *ast.ArrayType:
		if ident, ok := e.Elt.(*ast.Ident); ok && (ident.Name == "byte" || ident.Name == "uint8") {
			if e.Len != nil {
				return tsRef{}, fmt.Errorf("byte arrays are not supported")
			}
			// encoding/json writes []byte as a base64 string, and nil as null.
			return tsRef{ts: "string", kind: kindSlice}, nil
		}
		if e.Len != nil {
			return tsRef{}, fmt.Errorf("fixed-size arrays are not supported")
		}
		elem, err := g.resolve(owner, pkg, file, e.Elt)
		if err != nil {
			return tsRef{}, err
		}
		return tsRef{ts: arrayOf(elem), kind: kindSlice}, nil
	case *ast.MapType:
		key, err := g.resolve(owner, pkg, file, e.Key)
		if err != nil {
			return tsRef{}, err
		}
		if key.kind != kindScalar || key.ts == "boolean" {
			return tsRef{}, fmt.Errorf("map key type is not supported")
		}
		value, err := g.resolve(owner, pkg, file, e.Value)
		if err != nil {
			return tsRef{}, err
		}
		return tsRef{ts: "Record<string, " + nullableElement(value) + ">", kind: kindMap}, nil
	case *ast.InterfaceType:
		if len(e.Methods.List) == 0 {
			return tsRef{ts: "unknown", kind: kindAny}, nil
		}
	}
	return tsRef{}, fmt.Errorf("unsupported type expression %T", expr)
}

// nullableElement is the type of a value held inside a pointer, slice or map,
// where no field tag can say it is never nil.
func nullableElement(ref tsRef) string {
	switch ref.kind {
	case kindPointer, kindSlice, kindMap:
		return ref.ts + " | null"
	}
	return ref.ts
}

func arrayOf(elem tsRef) string {
	ts := nullableElement(elem)
	if strings.Contains(ts, " ") {
		return "(" + ts + ")[]"
	}
	return ts + "[]"
}

func importPathOf(file *ast.File, alias string) (string, error) {
	for _, spec := range file.Imports {
		importPath, err := strconv.Unquote(spec.Path.Value)
		if err != nil {
			return "", err
		}
		if spec.Name != nil {
			if spec.Name.Name == alias {
				return importPath, nil
			}
			continue
		}
		if path.Base(importPath) == alias {
			return importPath, nil
		}
	}
	return "", fmt.Errorf("cannot find the import for %q", alias)
}

func (g *generator) resolveNamed(owner *structModel, pkg *goPackage, goName string) (tsRef, error) {
	if owner != nil && owner.pkg != pkg {
		if aliasSpec, ok := owner.pkg.types[goName]; ok && aliasSpec.Assign.IsValid() {
			if targetPkg, targetSpec, _, err := g.resolveStructAlias(owner.pkg, aliasSpec); err == nil && targetPkg == pkg && targetSpec.Name.Name == goName {
				pkg = owner.pkg
			}
		}
	}
	if ref, ok := g.overrides[pkg.importPath+"."+goName]; ok {
		return ref, nil
	}
	spec, ok := pkg.types[goName]
	if !ok {
		return tsRef{}, fmt.Errorf("%s has no type %s", pkg.importPath, goName)
	}
	if err := g.requireNoMarshaler(pkg, goName); err != nil {
		return tsRef{}, err
	}
	if spec.TypeParams != nil {
		return tsRef{}, fmt.Errorf("%s.%s is generic, which is not supported", pkg.name, goName)
	}
	file := pkg.files[spec]
	if _, _, isStruct, err := g.resolveStructAlias(pkg, spec); err != nil {
		return tsRef{}, err
	} else if isStruct {
		model, err := g.structOf(pkg, goName)
		if err != nil {
			return tsRef{}, err
		}
		owner.refs = append(owner.refs, model)
		g.importInto(owner.pkg, pkg, model.tsName)
		return tsRef{ts: model.tsName, kind: kindStruct}, nil
	}
	underlying, err := g.resolve(owner, pkg, file, spec.Type)
	if err != nil {
		return tsRef{}, err
	}
	if spec.Assign.IsValid() || underlying.kind != kindScalar {
		return underlying, nil
	}
	if bad, ok := pkg.badConsts[goName]; ok {
		return tsRef{}, fmt.Errorf("%s.%s: constant %s is not a literal, so the enum cannot be read", pkg.name, goName, bad)
	}
	values := pkg.consts[goName]
	if len(values) == 0 {
		return underlying, nil
	}
	tsName := tsTypeName(goName)
	if _, ok := pkg.enums[goName]; !ok {
		if err := pkg.claim(tsName, goName); err != nil {
			return tsRef{}, err
		}
		sorted := append([]string(nil), values...)
		sort.Strings(sorted)
		pkg.enums[goName] = &enumModel{tsName: tsName, values: sorted}
	}
	g.importInto(owner.pkg, pkg, tsName)
	return tsRef{ts: tsName, kind: kindScalar}, nil
}

func (g *generator) importInto(into, from *goPackage, tsName string) {
	if into == from {
		return
	}
	if into.imports[from.name] == nil {
		into.imports[from.name] = map[string]bool{}
	}
	into.imports[from.name][tsName] = true
}
