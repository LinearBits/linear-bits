// Package archtest holds the import-layer gate for backend/internal.
//
// Go itself only forbids import cycles. This test enforces the layered
// directory architecture and fails whenever any non-test Go file crosses it:
//
//	edge         internal/transport                  may import everything below
//	composition  internal/app                        may import domains/* and platform/*
//	domain       internal/domains/<group>/<pkg>      may import platform/* only (ZERO cross-domain imports)
//	platform     internal/platform/<pkg>             may import platform/* only
//
// (backend/cmd is the other edge; it lives outside internal and is not scanned.)
//
// Every package unit under internal/ is classified strictly by its directory
// layout:
//   - internal/platform/<pkg>          -> platform
//   - internal/domains/<group>/<pkg>   -> domain
//   - internal/app                     -> composition
//   - internal/transport               -> edge
//   - internal/archtest                -> test-only
//
// frozenPlatformToDomain is EMPTY. frozenDomainEdges lists the cross-domain
// imports that remain, each with the reason beside it; the list only shrinks.
package archtest

import (
	"fmt"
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

const internalPrefix = "github.com/LinearBits/linear-bits/internal/"

type layer string

const (
	platform    layer = "platform"
	domain      layer = "domain"
	composition layer = "composition"
	edge        layer = "edge"
	// testOnly directories hold only _test.go files; they import freely and
	// nothing can import them.
	testOnly layer = "test-only"
)

// unitOf maps an internal-relative slash path (e.g. "platform/llm/client.go",
// "domains/career/jobhub/jobs/api.go", "app/service.go") to its canonical
// architectural unit key ("platform/llm", "domains/career/jobhub", "app").
func unitOf(relPath string) (string, bool) {
	parts := strings.Split(relPath, "/")
	if len(parts) < 2 {
		return "", false
	}
	switch parts[0] {
	case "platform":
		if len(parts) < 3 {
			return parts[0], true
		}
		return parts[0] + "/" + parts[1], true
	case "domains":
		if len(parts) < 4 {
			return strings.Join(parts[:len(parts)-1], "/"), true
		}
		return parts[0] + "/" + parts[1] + "/" + parts[2], true
	default:
		return parts[0], true
	}
}

// importUnitOf maps an internal-relative import suffix (e.g. "platform/llm",
// "domains/career/jobhub/jobs", "app") to its architectural unit key.
func importUnitOf(importSuffix string) string {
	parts := strings.Split(importSuffix, "/")
	switch parts[0] {
	case "platform":
		if len(parts) >= 2 {
			return parts[0] + "/" + parts[1]
		}
	case "domains":
		if len(parts) >= 3 {
			return parts[0] + "/" + parts[1] + "/" + parts[2]
		}
	}
	return parts[0]
}

// allowedDomainGroups lists the canonical business domain folders under internal/domains/.
var allowedDomainGroups = map[string]bool{
	"admin":      true,
	"career":     true,
	"collab":     true,
	"commerce":   true,
	"enterprise": true,
	"identity":   true,
	"learning":   true,
}

func classifyUnit(unit string) (layer, bool) {
	switch {
	case unit == "app":
		return composition, true
	case unit == "transport":
		return edge, true
	case unit == "archtest":
		return testOnly, true
	case strings.HasPrefix(unit, "platform/"):
		parts := strings.Split(unit, "/")
		if len(parts) == 2 && parts[1] != "" {
			return platform, true
		}
		return "", false
	case strings.HasPrefix(unit, "domains/"):
		parts := strings.Split(unit, "/")
		if len(parts) == 3 && allowedDomainGroups[parts[1]] && parts[2] != "" {
			return domain, true
		}
		return "", false
	default:
		return "", false
	}
}

type importEdge struct{ from, to string }

// The domains below still call the commerce entitlement engine itself, not
// the read-side interfaces in platform/entitlementkit. Each leaves the list
// when it holds an interface for what it calls.
var frozenDomainEdges = map[importEdge]string{
	{"domains/admin/admin", "domains/commerce/entitlement"}: "the console edits the commerce catalog and " +
		"admin grants (AdminCreateGrantWithAudit, plans, offers) through the engine that owns those ledgers",
	{"domains/commerce/billing", "domains/commerce/entitlement"}: "Stripe fulfilment records purchases, " +
		"subscription items and meter grants in the ledgers the engine owns",
	{"domains/learning/content", "domains/commerce/entitlement"}: "paywall evaluation reads the engine's " +
		"registry (PaywallFor, ContentAccessResolved, offer access) for every gated item",
	{"domains/learning/learning", "domains/commerce/entitlement"}: "token unlocks and run allowances spend " +
		"through the engine (SpendForUnlock, SpendForAction, TokenStateFor) and its price registry",
}

// Zero frozen upward platform-to-domain violations.
var frozenPlatformToDomain = map[importEdge]string{}

type tree struct {
	// dirs maps each architectural unit containing Go code to whether it has
	// any non-test Go file.
	dirs map[string]bool
	// edges maps a cross-unit import to the first file that makes it.
	edges map[importEdge]string
}

func scan(root string) (tree, error) {
	t := tree{dirs: map[string]bool{}, edges: map[importEdge]string{}}
	fset := token.NewFileSet()
	err := filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		name := d.Name()
		if d.IsDir() {
			if path != root && (name == "testdata" || name == "node_modules" || strings.HasPrefix(name, ".") || strings.HasPrefix(name, "_")) {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(name, ".go") {
			return nil
		}
		rel, err := filepath.Rel(root, path)
		if err != nil {
			return err
		}
		rel = filepath.ToSlash(rel)
		unit, ok := unitOf(rel)
		if !ok {
			return nil
		}
		if strings.HasSuffix(name, "_test.go") {
			if _, ok := t.dirs[unit]; !ok {
				t.dirs[unit] = false
			}
			return nil
		}
		t.dirs[unit] = true
		file, err := parser.ParseFile(fset, path, nil, parser.ImportsOnly)
		if err != nil {
			return err
		}
		for _, spec := range file.Imports {
			target, err := strconv.Unquote(spec.Path.Value)
			if err != nil {
				return err
			}
			rest, ok := strings.CutPrefix(target, internalPrefix)
			if !ok {
				continue
			}
			to := importUnitOf(rest)
			if to == unit {
				continue
			}
			e := importEdge{unit, to}
			if _, seen := t.edges[e]; !seen {
				t.edges[e] = fmt.Sprintf("internal/%s imports %q", rel, target)
			}
		}
		return nil
	})
	return t, err
}

type ruleSet struct {
	classify               func(unit string) (layer, bool)
	frozenDomainEdges      map[importEdge]string
	frozenPlatformToDomain map[importEdge]string
}

const howToFix = "Either move the shared code down into internal/platform/<pkg>, " +
	"or declare a small interface in the importing package for what it needs and let internal/app pass the implementation in."

func (r ruleSet) check(t tree) []string {
	var out []string
	for dir, hasCode := range t.dirs {
		l, ok := r.classify(dir)
		switch {
		case !ok:
			out = append(out, fmt.Sprintf(
				"internal/%s is outside the declared layout (internal/platform/<pkg>, internal/domains/<group>/<pkg>, internal/app, internal/transport).", dir))
		case l == testOnly && hasCode:
			out = append(out, fmt.Sprintf(
				"internal/%s is classified test-only but now has non-test Go files.", dir))
		}
	}

	for e, where := range t.edges {
		from, okFrom := r.classify(e.from)
		to, okTo := r.classify(e.to)
		if !okFrom || !okTo {
			continue
		}
		_, frozenDomain := r.frozenDomainEdges[e]
		_, frozenPlatform := r.frozenPlatformToDomain[e]
		switch {
		case from == domain && to == domain && !frozenDomain:
			out = append(out, fmt.Sprintf(
				"%s -> %s: a domain package may not import another domain package (%s). %s",
				e.from, e.to, where, howToFix))
		case from == platform && to == domain && !frozenPlatform:
			out = append(out, fmt.Sprintf(
				"%s -> %s: a platform package may not import a domain package (%s). %s",
				e.from, e.to, where, howToFix))
		case (from == platform || from == domain) && (to == composition || to == edge):
			out = append(out, fmt.Sprintf(
				"%s -> %s: a %s package may not import the %s layer (%s). "+
					"Wiring flows downward: declare an interface here and let internal/app inject the implementation.",
				e.from, e.to, from, to, where))
		case from == composition && to == edge:
			out = append(out, fmt.Sprintf(
				"%s -> %s: the composition root may not import the transport edge (%s). "+
					"Have the edge call into internal/app instead.",
				e.from, e.to, where))
		}
	}

	out = append(out, r.staleFrozen("frozenDomainEdges", r.frozenDomainEdges, domain, t)...)
	out = append(out, r.staleFrozen("frozenPlatformToDomain", r.frozenPlatformToDomain, platform, t)...)
	sort.Strings(out)
	return out
}

func (r ruleSet) staleFrozen(list string, frozen map[importEdge]string, from layer, t tree) []string {
	var out []string
	for e := range frozen {
		fl, _ := r.classify(e.from)
		tl, _ := r.classify(e.to)
		if fl != from || tl != domain {
			out = append(out, fmt.Sprintf(
				"%s lists %s -> %s, but layers classifies them %s -> %s, which the list does not cover. Delete the entry.",
				list, e.from, e.to, fl, tl))
			continue
		}
		if _, ok := t.edges[e]; !ok {
			out = append(out, fmt.Sprintf(
				"%s lists %s -> %s, but no non-test file makes that import any more. "+
					"Delete the entry so the edge cannot come back.", list, e.from, e.to))
		}
	}
	return out
}

func TestInternalImportLayers(t *testing.T) {
	t.Parallel()
	scanned, err := scan("..")
	if err != nil {
		t.Fatal(err)
	}
	rules := ruleSet{
		classify:               classifyUnit,
		frozenDomainEdges:      frozenDomainEdges,
		frozenPlatformToDomain: frozenPlatformToDomain,
	}
	for _, problem := range rules.check(scanned) {
		t.Error(problem)
	}
}

// TestGateRejectsEachViolation proves the gate fails on every forbidden edge.
func TestGateRejectsEachViolation(t *testing.T) {
	t.Parallel()
	root := t.TempDir()
	write := func(rel, pkg string, imports ...string) {
		t.Helper()
		var src strings.Builder
		fmt.Fprintf(&src, "package %s\n", pkg)
		for _, imp := range imports {
			fmt.Fprintf(&src, "import _ %q\n", internalPrefix+imp)
		}
		path := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(src.String()), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write("platform/store/store.go", "store", "domains/learning/beta/sub")
	write("domains/learning/alpha/alpha.go", "alpha", "platform/store", "domains/learning/beta", "domains/career/gamma", "app")
	write("domains/learning/alpha/alpha_test.go", "alpha", "transport")
	write("domains/learning/alpha/sub/sub.go", "sub", "domains/learning/alpha", "domains/career/delta")
	write("domains/learning/beta/sub/sub.go", "sub", "platform/store")
	write("domains/career/gamma/gamma.go", "gamma")
	write("domains/career/delta/delta.go", "delta")
	write("app/wiring.go", "app", "domains/learning/alpha", "platform/store", "transport")
	write("transport/server.go", "transport", "app", "domains/learning/alpha")
	write("stray/stray.go", "stray")
	write("archtest/helper.go", "archtest")

	rules := ruleSet{
		classify:               classifyUnit,
		frozenDomainEdges:      map[importEdge]string{},
		frozenPlatformToDomain: map[importEdge]string{},
	}
	scanned, err := scan(root)
	if err != nil {
		t.Fatal(err)
	}
	got := rules.check(scanned)
	want := []string{
		"domains/learning/alpha -> app: a domain package may not import the composition layer",
		"domains/learning/alpha -> domains/career/delta: a domain package may not import another domain package",
		"domains/learning/alpha -> domains/career/gamma: a domain package may not import another domain package",
		"domains/learning/alpha -> domains/learning/beta: a domain package may not import another domain package",
		"platform/store -> domains/learning/beta: a platform package may not import a domain package",
		"app -> transport: the composition root may not import the transport edge",
		"internal/stray is outside the declared layout",
		"internal/archtest is classified test-only but now has non-test Go files",
	}
	if len(got) != len(want) {
		t.Errorf("got %d problems, want %d:\n%s", len(got), len(want), strings.Join(got, "\n"))
	}
	for _, prefix := range want {
		found := false
		for _, problem := range got {
			if strings.HasPrefix(problem, prefix) {
				found = true
				break
			}
		}
		if !found {
			t.Errorf("missing problem starting with %q", prefix)
		}
	}
}
