package main

import (
	"fmt"
	"regexp"
	"sort"
	"strings"
)

// printWidth is Prettier's, so the generated files are already formatted.
const printWidth = 100

var tsIdentifier = regexp.MustCompile(`^[A-Za-z_$][A-Za-z0-9_$]*$`)

func generate(backendRoot string, packages []wirePackage, nonNil map[string]string, overrides map[string]tsRef) (map[string]string, error) {
	g, err := build(backendRoot, packages, nonNil, overrides)
	if err != nil {
		return nil, err
	}
	files := map[string]string{}
	for _, pkg := range g.packages {
		if len(pkg.structs) == 0 && len(pkg.enums) == 0 {
			continue
		}
		name := pkg.name + ".ts"
		if _, dup := files[name]; dup {
			return nil, fmt.Errorf("two packages named %s would both write %s", pkg.name, name)
		}
		content, err := g.renderPackage(pkg)
		if err != nil {
			return nil, err
		}
		files[name] = content
	}
	for key := range nonNil {
		if !g.usedNonNil[key] {
			return nil, fmt.Errorf("nonNilFields entry %q matches no response slice or map field without omitempty; delete or fix it in spec.go", key)
		}
	}
	return files, nil
}

// build reads the declared packages and models every struct the roots reach.
func build(backendRoot string, packages []wirePackage, nonNil map[string]string, overrides map[string]tsRef) (*generator, error) {
	g := &generator{
		backendRoot: backendRoot,
		overrides:   overrides,
		nonNil:      nonNil,
		usedNonNil:  map[string]bool{},
		packages:    map[string]*goPackage{},
	}
	for _, wire := range packages {
		pkg, err := g.load(modulePath + "/" + wire.Dir)
		if err != nil {
			return nil, err
		}
		for _, root := range wire.Roots {
			model, err := g.structOf(pkg, root.Name)
			if err != nil {
				return nil, err
			}
			mark(model, root.Dir)
		}
	}
	return g, nil
}

func mark(model *structModel, dir direction) {
	if model.dirs[dir] {
		return
	}
	model.dirs[dir] = true
	for _, ref := range model.refs {
		mark(ref, dir)
	}
}

func (g *generator) renderPackage(pkg *goPackage) (string, error) {
	rel := strings.TrimPrefix(pkg.importPath, modulePath+"/")
	var out strings.Builder
	fmt.Fprintf(&out, "/**\n * %s from the Go wire structs in\n * backend/%s. Do not edit: change the Go struct, then run\n * `%s`.\n */\n",
		generatedMarker, rel, regenerateHint)

	from := make([]string, 0, len(pkg.imports))
	for name := range pkg.imports {
		from = append(from, name)
	}
	sort.Strings(from)
	for _, name := range from {
		names := make([]string, 0, len(pkg.imports[name]))
		for tsName := range pkg.imports[name] {
			names = append(names, tsName)
		}
		sort.Strings(names)
		line := fmt.Sprintf("import type { %s } from './%s';", strings.Join(names, ", "), name)
		if len(line) > printWidth {
			line = fmt.Sprintf("import type {\n  %s,\n} from './%s';", strings.Join(names, ",\n  "), name)
		}
		out.WriteString(line + "\n")
	}

	blocks := map[string]string{}
	for _, enum := range pkg.enums {
		line := fmt.Sprintf("export type %s = %s;", enum.tsName, strings.Join(enum.values, " | "))
		if len(line) > printWidth {
			line = fmt.Sprintf("export type %s =\n  | %s;", enum.tsName, strings.Join(enum.values, "\n  | "))
		}
		blocks[enum.tsName] = fmt.Sprintf("/** Go: %s.%s */\n%s\n", pkg.name, pkg.tsNames[enum.tsName], line)
	}
	for _, model := range pkg.structs {
		block, err := g.renderStruct(model)
		if err != nil {
			return "", err
		}
		blocks[model.tsName] = block
	}
	names := make([]string, 0, len(blocks))
	for name := range blocks {
		names = append(names, name)
	}
	sort.Strings(names)
	for _, name := range names {
		out.WriteString("\n" + blocks[name])
	}
	return out.String(), nil
}

func (g *generator) renderStruct(model *structModel) (string, error) {
	if len(model.dirs) == 0 {
		return "", fmt.Errorf("%s.%s is reachable from no declared root", model.pkg.name, model.goName)
	}
	if len(model.fields) == 0 {
		return "", fmt.Errorf("%s.%s has no JSON fields", model.pkg.name, model.goName)
	}
	var body, note string
	for _, dir := range []direction{response, request} {
		if !model.dirs[dir] {
			continue
		}
		lines := make([]string, len(model.fields))
		for i, field := range model.fields {
			lines[i] = g.renderField(model, field, dir)
		}
		rendered := strings.Join(lines, "")
		if body != "" && body != rendered {
			return "", fmt.Errorf("%s.%s is used in both a response and a request and the two shapes differ; give the request its own Go type",
				model.pkg.name, model.goName)
		}
		body = rendered
		if dir == request && len(model.dirs) == 1 {
			note = " (request body)"
		}
	}
	return fmt.Sprintf("/** Go: %s.%s%s */\nexport interface %s {\n%s}\n", model.pkg.name, model.goName, note, model.tsName, body), nil
}

// renderField applies encoding/json's rules.
//
// Response: `omitempty` drops a false, 0, "", nil or empty value, so the key is
// optional and never null when present, but it never drops a struct, so a
// struct field stays required. `omitzero` drops any zero value. Without either,
// a nil pointer is null, and so is a nil slice or map unless nonNilFields says
// the server always makes it non-nil.
//
// Request: the decoder leaves a missing key at its zero value, and accepts null
// for a pointer, slice or map, so those are optional and nullable; a plain
// value is required unless the struct itself marks it omitempty.
func (g *generator) renderField(model *structModel, field fieldModel, dir direction) string {
	optional, nullable := g.shape(model, field, dir)
	name := field.jsonName
	if !tsIdentifier.MatchString(name) {
		name = tsString(name)
	}
	if optional {
		name += "?"
	}
	ts := field.ref.ts
	if nullable {
		ts += " | null"
	}
	return fmt.Sprintf("  %s: %s;\n", name, ts)
}

// shape reports whether a field's key may be absent and whether its value may
// be null.
func (g *generator) shape(model *structModel, field fieldModel, dir direction) (optional, nullable bool) {
	kind := field.ref.kind
	if dir == request {
		switch kind {
		case kindPointer, kindSlice, kindMap:
			return true, true
		case kindAny:
			return true, false
		}
		return field.omitEmpty || field.omitZero, false
	}
	if field.omitZero || (field.omitEmpty && kind != kindStruct) {
		return true, false
	}
	switch kind {
	case kindPointer:
		return false, true
	case kindSlice, kindMap:
		key := model.pkg.name + "." + model.goName + "." + field.goName
		if _, declared := g.nonNil[key]; declared {
			g.usedNonNil[key] = true
			return false, false
		}
		return false, true
	}
	return false, false
}
