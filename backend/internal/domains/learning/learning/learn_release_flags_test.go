package learning

import (
	"go/ast"
	"go/parser"
	"go/token"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// The `learn` flag is the operator's kill switch for the whole learning
// surface. It was declared `enforcement: 'client'`, so flipping it in
// /admin/flags hid the SPA routes and left every endpoint in Register serving —
// the control existed but stopped nothing.
//
// Every route mounted by Register, including its registerXRoutes helpers, is
// wrapped in h.learnGated. This file walks those registration methods so the
// guarantee is about the routes that exist rather than the ones someone
// remembered to list: a new learner route added without the wrapper fails here.
func registeredLearningRoutes(t *testing.T) map[string]bool {
	t.Helper()
	fset := token.NewFileSet()
	paths, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatalf("list learning package: %v", err)
	}
	var files []*ast.File
	for _, path := range paths {
		if strings.HasSuffix(path, "_test.go") {
			continue
		}
		file, err := parser.ParseFile(fset, path, nil, 0)
		if err != nil {
			t.Fatalf("parse %s: %v", path, err)
		}
		files = append(files, file)
	}
	routes := map[string]bool{}
	for _, file := range files {
		for _, decl := range file.Decls {
			fn, ok := decl.(*ast.FuncDecl)
			if !ok || fn.Recv == nil ||
				(fn.Name.Name != "Register" &&
					!(strings.HasPrefix(fn.Name.Name, "register") && strings.HasSuffix(fn.Name.Name, "Routes"))) {
				continue
			}
			ast.Inspect(fn.Body, func(n ast.Node) bool {
				call, ok := n.(*ast.CallExpr)
				if !ok {
					return true
				}
				sel, ok := call.Fun.(*ast.SelectorExpr)
				if !ok || sel.Sel.Name != "HandleFunc" || len(call.Args) != 2 {
					return true
				}
				lit, ok := call.Args[0].(*ast.BasicLit)
				if !ok || lit.Kind != token.STRING {
					t.Fatal("learning route registration uses a non-literal pattern; this test cannot see it")
				}
				pattern, err := strconv.Unquote(lit.Value)
				if err != nil {
					t.Fatalf("unquote %s: %v", lit.Value, err)
				}
				routes[pattern] = isLearnGatedCall(call.Args[1])
				return true
			})
		}
	}
	if len(routes) == 0 {
		t.Fatal("no learning routes parsed — the parser, not the handler, is broken")
	}
	return routes
}

func isLearnGatedCall(arg ast.Expr) bool {
	wrap, ok := arg.(*ast.CallExpr)
	if !ok {
		return false
	}
	sel, ok := wrap.Fun.(*ast.SelectorExpr)
	return ok && sel.Sel.Name == "learnGated"
}

func TestLearnKillSwitchCoversEveryLearnerRoute(t *testing.T) {
	var ungated []string
	for pattern, gated := range registeredLearningRoutes(t) {
		if !gated {
			ungated = append(ungated, pattern)
		}
	}
	if len(ungated) > 0 {
		t.Fatalf("routes mounted without h.learnGated, so the learn kill switch does not reach them: %v",
			ungated)
	}
}

// Walking the source proves the wrapper is written; this proves the wrapper
// refuses. Without it the AST check could pass against a learnGated that had
// been quietly turned into a pass-through.
func TestLearnFlagOffRefusesLearnerRoutes(t *testing.T) {
	h := NewHandler(&memoryNamespaceWriteStore{}, gradeTestAuth{profile: entitledLearner("learner-1")})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Learn: false})
	mux := http.NewServeMux()
	h.Register(mux)

	for pattern := range registeredLearningRoutes(t) {
		method, path := learnConcreteRoute(pattern)
		t.Run(method+" "+path, func(t *testing.T) {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader("{}")))
			if rec.Code != http.StatusServiceUnavailable {
				t.Fatalf("status = %d, want 503 while the learn flag is off; body = %s",
					rec.Code, rec.Body.String())
			}
			if got := rec.Header().Get("Retry-After"); got != "60" {
				t.Fatalf("Retry-After = %q, want 60 — the refusal must tell callers to come back", got)
			}
		})
	}
}

func TestLearnFlagOnReopensLearnerRoutes(t *testing.T) {
	h := NewHandler(&memoryNamespaceWriteStore{}, gradeTestAuth{profile: entitledLearner("learner-1")})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Learn: true})
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/progress", nil))
	if rec.Code == http.StatusServiceUnavailable {
		t.Fatalf("the gate stayed shut with the flag on: %s", rec.Body.String())
	}
}

// learnConcreteRoute turns "DELETE /api/notes/{itemId}" into a method and a
// path the mux will match.
func learnConcreteRoute(pattern string) (method, path string) {
	method, path, ok := strings.Cut(pattern, " ")
	if !ok {
		method, path = http.MethodGet, pattern
	}
	return method, memoryRoomWildcardRE.ReplaceAllString(path, "x")
}
