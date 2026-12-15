// Package routetest holds the checks that keep URL-string policy tables honest
// against the route inventory. A table that names a route by its path keeps no
// link to the registration, so a renamed route used to fall out of it without
// a failure; these helpers let a test compare the two.
package routetest

import (
	"go/ast"
	"go/parser"
	"go/token"
	"sort"
	"strconv"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/shared/httproute"
)

// URLLiterals returns every distinct string literal in the Go source files
// that starts with prefix ("/api/"), sorted. It reads literals rather than a
// table because most of the policy is written as predicates over r.URL.Path.
func URLLiterals(t testing.TB, prefix string, files ...string) []string {
	t.Helper()
	seen := map[string]bool{}
	for _, name := range files {
		file, err := parser.ParseFile(token.NewFileSet(), name, nil, 0)
		if err != nil {
			t.Fatalf("parse %s: %v", name, err)
		}
		ast.Inspect(file, func(n ast.Node) bool {
			lit, ok := n.(*ast.BasicLit)
			if !ok || lit.Kind != token.STRING {
				return true
			}
			value, err := strconv.Unquote(lit.Value)
			if err == nil && strings.HasPrefix(value, prefix) {
				seen[value] = true
			}
			return true
		})
	}
	out := make([]string, 0, len(seen))
	for value := range seen {
		out = append(out, value)
	}
	sort.Strings(out)
	return out
}

// Unmatched returns the literals that name no registered route: no route's
// path equals the literal or lies under it as a prefix.
func Unmatched(routes []httproute.Route, literals []string) []string {
	var out []string
	for _, literal := range literals {
		if !matchesAny(routes, literal) {
			out = append(out, literal)
		}
	}
	return out
}

func matchesAny(routes []httproute.Route, literal string) bool {
	for _, route := range routes {
		if strings.HasPrefix(route.Path, literal) {
			return true
		}
	}
	return false
}
