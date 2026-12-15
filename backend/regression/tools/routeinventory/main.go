package main

import (
	"encoding/json"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/app"
)

type route struct {
	Method  string `json:"method"`
	Pattern string `json:"pattern"`
	Domain  string `json:"domain"`
	Source  string `json:"source"`
	Line    int    `json:"line"`
}

type inventory struct {
	MountedDomains []string `json:"mountedDomains"`
	Routes         []route  `json:"routes"`
}

func main() {
	root, err := os.Getwd()
	if err != nil {
		fatal(err)
	}
	routes, err := serviceRoutes(root)
	if err != nil {
		fatal(err)
	}
	transport, err := transportRoutes(root)
	if err != nil {
		fatal(err)
	}
	routes = append(routes, transport...)

	sort.Slice(routes, func(i, j int) bool {
		if routes[i].Domain != routes[j].Domain {
			return routes[i].Domain < routes[j].Domain
		}
		if routes[i].Pattern != routes[j].Pattern {
			return routes[i].Pattern < routes[j].Pattern
		}
		return routes[i].Method < routes[j].Method
	})
	seen := make(map[string]route, len(routes))
	var domains []string
	for _, candidate := range routes {
		key := candidate.Method + " " + candidate.Pattern
		if previous, ok := seen[key]; ok {
			fatal(fmt.Errorf("duplicate route %s at %s:%d and %s:%d", key, previous.Source, previous.Line, candidate.Source, candidate.Line))
		}
		seen[key] = candidate
		if candidate.Domain != "transport" {
			domains = append(domains, candidate.Domain)
		}
	}
	if err := json.NewEncoder(os.Stdout).Encode(inventory{MountedDomains: uniqueStrings(domains), Routes: routes}); err != nil {
		fatal(err)
	}
}

func serviceRoutes(root string) ([]route, error) {
	registered := app.RouteInventory()
	routes := make([]route, 0, len(registered))
	for _, entry := range registered {
		if entry.Method == "" {
			return nil, fmt.Errorf("core route %s from %s lacks an HTTP method", entry.Pattern, entry.Module)
		}
		relative, err := filepath.Rel(root, entry.SourceFile)
		validSource := err == nil && entry.SourceLine >= 1 && (filepath.IsLocal(relative) || (entry.Module == "jobs" && strings.HasPrefix(filepath.ToSlash(relative), "../../linear-job-oss/backend/")))
		if !validSource {
			return nil, fmt.Errorf("could not locate core route %s from %s at %s:%d", entry.Pattern, entry.Module, entry.SourceFile, entry.SourceLine)
		}
		domain := filepath.Base(filepath.Dir(relative))
		if entry.Module == "jobs" {
			// Keep one fixture folder as Job Hub moves routes into its sibling repo.
			domain = "jobhub"
		}
		routes = append(routes, route{
			Method: entry.Method, Pattern: entry.Path,
			Domain: domain, Source: filepath.ToSlash(relative), Line: entry.SourceLine,
		})
	}
	return routes, nil
}

func transportRoutes(root string) ([]route, error) {
	directory := filepath.Join(root, "internal", "transport", "http")
	fset := token.NewFileSet()
	constants := make(map[string]ast.Expr)
	var files []*ast.File
	err := filepath.WalkDir(directory, func(path string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".go") || strings.HasSuffix(entry.Name(), "_test.go") {
			return nil
		}
		file, err := parser.ParseFile(fset, path, nil, 0)
		if err != nil {
			return err
		}
		files = append(files, file)
		for _, declaration := range file.Decls {
			general, ok := declaration.(*ast.GenDecl)
			if !ok || general.Tok != token.CONST {
				continue
			}
			for _, spec := range general.Specs {
				value, ok := spec.(*ast.ValueSpec)
				if !ok {
					continue
				}
				for index, name := range value.Names {
					if index < len(value.Values) {
						constants[name.Name] = value.Values[index]
					}
				}
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	var routes []route
	for _, file := range files {
		ast.Inspect(file, func(node ast.Node) bool {
			call, ok := node.(*ast.CallExpr)
			if !ok || len(call.Args) == 0 {
				return true
			}
			selector, ok := call.Fun.(*ast.SelectorExpr)
			if !ok || selector.Sel.Name != "HandleFunc" {
				return true
			}
			owner, ok := selector.X.(*ast.Ident)
			if !ok || owner.Name != "mux" {
				return true
			}
			pattern, ok := stringExpression(call.Args[0], constants, make(map[string]bool))
			if !ok {
				fatal(fmt.Errorf("non-constant route pattern at %s", fset.Position(call.Args[0].Pos())))
			}
			method := "GET"
			pathPattern := pattern
			if fields := strings.SplitN(pattern, " ", 2); len(fields) == 2 {
				method, pathPattern = fields[0], fields[1]
			}
			position := fset.Position(call.Pos())
			relative, err := filepath.Rel(root, position.Filename)
			if err != nil {
				fatal(err)
			}
			routes = append(routes, route{Method: method, Pattern: pathPattern, Domain: "transport", Source: filepath.ToSlash(relative), Line: position.Line})
			return true
		})
	}
	return routes, nil
}

func stringExpression(expr ast.Expr, constants map[string]ast.Expr, visiting map[string]bool) (string, bool) {
	switch value := expr.(type) {
	case *ast.BasicLit:
		if value.Kind != token.STRING {
			return "", false
		}
		decoded, err := strconv.Unquote(value.Value)
		return decoded, err == nil
	case *ast.BinaryExpr:
		if value.Op != token.ADD {
			return "", false
		}
		left, ok := stringExpression(value.X, constants, visiting)
		if !ok {
			return "", false
		}
		right, ok := stringExpression(value.Y, constants, visiting)
		return left + right, ok
	case *ast.Ident:
		if visiting[value.Name] {
			return "", false
		}
		constant, ok := constants[value.Name]
		if !ok {
			return "", false
		}
		visiting[value.Name] = true
		result, ok := stringExpression(constant, constants, visiting)
		delete(visiting, value.Name)
		return result, ok
	default:
		return "", false
	}
}

func uniqueStrings(values []string) []string {
	seen := make(map[string]bool, len(values))
	result := make([]string, 0, len(values))
	for _, value := range values {
		if !seen[value] {
			seen[value] = true
			result = append(result, value)
		}
	}
	return result
}

func fatal(err error) {
	fmt.Fprintln(os.Stderr, err)
	os.Exit(1)
}
