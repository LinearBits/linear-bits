package content

import (
	"bytes"
	"go/ast"
	"go/parser"
	"go/printer"
	"go/token"
	"strings"
	"testing"
)

// funcBodies renders the source of every top-level func/method in repository.go
// keyed by name. The problem write path cannot be exercised without a database,
// so the transactional invariant is guarded structurally instead.
func funcBodiesFromFile(t *testing.T, path string) map[string]string {
	t.Helper()
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, path, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	out := map[string]string{}
	for _, decl := range file.Decls {
		fn, ok := decl.(*ast.FuncDecl)
		if !ok || fn.Body == nil {
			continue
		}
		var buf bytes.Buffer
		if err := printer.Fprint(&buf, fset, fn.Body); err != nil {
			t.Fatal(err)
		}
		out[fn.Name.Name] = buf.String()
	}
	return out
}

// opensTransaction accepts the plain begin and the create path's
// repeatable-read begin (beginCreateTx).
func opensTransaction(body string) bool {
	return strings.Contains(body, "Pool().Begin(ctx)") || strings.Contains(body, "r.beginCreateTx(ctx)")
}

func funcBodies(t *testing.T) map[string]string {
	t.Helper()
	out := funcBodiesFromFile(t, "repository.go")
	for k, v := range funcBodiesFromFile(t, "repository_mutations.go") {
		out[k] = v
	}
	return out
}

// TestProblemWritesAreTransactional guards against the partial-write data loss:
// UpsertProblem/UpdateProblem run several delete-then-reinsert steps, so without
// a single transaction a mid-sequence failure leaves a problem whose tags,
// solutions or animations were deleted and never restored.
func TestProblemWritesAreTransactional(t *testing.T) {
	bodies := funcBodies(t)
	for _, name := range []string{"UpsertProblem", "UpdateProblem"} {
		body, ok := bodies[name]
		if !ok {
			t.Fatalf("%s not found in repository.go", name)
		}
		if !opensTransaction(body) {
			t.Errorf("%s does not open a transaction", name)
		}
		if !strings.Contains(body, "tx.Rollback(ctx)") {
			t.Errorf("%s does not roll back on failure", name)
		}
		if !strings.Contains(body, "tx.Commit(ctx)") {
			t.Errorf("%s never commits", name)
		}
		if strings.Contains(strings.ReplaceAll(body, "r.db.Q.WithTx(tx)", ""), "r.db.Q.") {
			t.Errorf("%s writes through the pool querier instead of the tx querier", name)
		}
	}
}

// TestProblemWriteHelpersUseCallerTransaction pins the other half: the helpers
// must accept the caller's transaction rather than reaching for the pool, or the
// enclosing transaction would not cover them.
func TestProblemWriteHelpersUseCallerTransaction(t *testing.T) {
	bodies := funcBodies(t)
	for _, name := range []string{
		"setProblemGist", "replaceProblemTags", "replaceProblemSolutions", "replaceProblemAnimations",
	} {
		body, ok := bodies[name]
		if !ok {
			t.Fatalf("%s not found in repository.go", name)
		}
		if strings.Contains(body, "r.db.") {
			t.Errorf("%s bypasses the caller transaction via r.db", name)
		}
	}
}

func TestProblemCreatePersistsAnimations(t *testing.T) {
	body := funcBodies(t)["UpsertProblem"]
	if !strings.Contains(body, "replaceProblemAnimations") {
		t.Fatal("UpsertProblem ignores authored animations")
	}
}

func TestQuestionWritesAreTransactional(t *testing.T) {
	bodies := funcBodies(t)
	for _, name := range []string{"UpsertQuestion", "UpdateQuestion"} {
		body := bodies[name]
		if !opensTransaction(body) {
			t.Errorf("%s does not open a transaction", name)
		}
		for _, required := range []string{"tx.Rollback(ctx)", "tx.Commit(ctx)", "r.db.Q.WithTx(tx)"} {
			if !strings.Contains(body, required) {
				t.Errorf("%s missing %s", name, required)
			}
		}
	}
	if body := bodies["replaceChoices"]; strings.Contains(body, "r.db.") {
		t.Fatal("replaceChoices bypasses the caller transaction")
	}
}

func TestBrowseRelationshipWritesAreTransactional(t *testing.T) {
	bodies := funcBodiesFromFile(t, "repository_browse.go")
	for _, name := range []string{
		"UpsertBrowseTrack", "UpdateBrowseTrack", "UpsertBrowseCategory", "UpdateBrowseCategory",
	} {
		body := bodies[name]
		for _, required := range []string{"Pool().Begin(ctx)", "tx.Rollback(ctx)", "tx.Commit(ctx)"} {
			if !strings.Contains(body, required) {
				t.Errorf("%s missing %s", name, required)
			}
		}
	}
	for _, name := range []string{"replaceTrackCategories", "replaceCategorySources"} {
		body := bodies[name]
		if strings.Contains(body, "Pool().Begin(ctx)") || strings.Contains(body, "tx.Commit(ctx)") {
			t.Errorf("%s owns a nested transaction", name)
		}
	}
}
