package archtest

// Every API error is the unified RFC 7807 superset envelope (httputil.Problem):
// type, title, status, detail, error, code, request_id, trace_id. A handler that
// writes its own error body, a map with an "error" key behind WriteJSON or raw
// bytes behind w.Write, answers without the code, the request id and the
// content type clients and support tooling rely on. Use httputil.WriteErr,
// WriteErrForRequest, LogAndWriteErrForRequest or WriteProblem (which takes a
// Reason and Fields for the machine-readable extras). Existing sites are frozen
// in testdata/hand_built_error_baseline.txt and may only be migrated away.

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

const (
	handBuiltErrorBaselineFile = "testdata/hand_built_error_baseline.txt"
	handBuiltErrorUpdateEnv    = "UPDATE_HAND_BUILT_ERROR_BASELINE"
	handBuiltErrorHeader       = "# Shrink-only: see internal/archtest/hand_built_error_ratchet_test.go. <kind> <file> <count>"
)

func TestHandBuiltErrorBodyRatchet(t *testing.T) {
	root, err := filepath.Abs("../..")
	if err != nil {
		t.Fatal(err)
	}
	found, err := scanHandBuiltErrorBodies(root)
	if err != nil {
		t.Fatal(err)
	}
	runCountRatchet(t, filepath.Join(root, "internal/archtest", filepath.FromSlash(handBuiltErrorBaselineFile)),
		handBuiltErrorHeader, handBuiltErrorUpdateEnv,
		"write the error with httputil.WriteErrForRequest or httputil.WriteProblem", found)
}

// scanHandBuiltErrorBodies counts, per production file under internal/ and
// shared/ (shared/httputil excepted), the error bodies written outside the
// Problem envelope.
func scanHandBuiltErrorBodies(root string) (map[string]int, error) {
	found := map[string]int{}
	fset := token.NewFileSet()
	for _, top := range []string{"internal", "shared"} {
		dir := filepath.Join(root, top)
		if _, err := os.Stat(dir); err != nil {
			continue
		}
		err := filepath.WalkDir(dir, func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			rel, _ := filepath.Rel(root, path)
			rel = filepath.ToSlash(rel)
			if d.IsDir() {
				if d.Name() == "testdata" || rel == "internal/archtest" || rel == "shared/httputil" {
					return filepath.SkipDir
				}
				return nil
			}
			if !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
				return nil
			}
			file, err := parser.ParseFile(fset, path, nil, 0)
			if err != nil {
				return err
			}
			var jsonMaps, rawBytes int
			ast.Inspect(file, func(node ast.Node) bool {
				call, ok := node.(*ast.CallExpr)
				if !ok {
					return true
				}
				switch {
				case isWriteJSONErrorMap(call):
					jsonMaps++
				case isRawErrorWrite(call):
					rawBytes++
				}
				return true
			})
			if jsonMaps > 0 {
				found["error-map "+rel] = jsonMaps
			}
			if rawBytes > 0 {
				found["raw-error-bytes "+rel] = rawBytes
			}
			return nil
		})
		if err != nil {
			return nil, err
		}
	}
	return found, nil
}

// isWriteJSONErrorMap matches X.WriteJSON(w, <4xx/5xx>, map[...]...{"error": ...}).
func isWriteJSONErrorMap(call *ast.CallExpr) bool {
	sel, ok := call.Fun.(*ast.SelectorExpr)
	if !ok || sel.Sel.Name != "WriteJSON" || len(call.Args) != 3 {
		return false
	}
	if !isErrorStatus(call.Args[1]) {
		return false
	}
	lit, ok := call.Args[2].(*ast.CompositeLit)
	if !ok {
		return false
	}
	if _, isMap := lit.Type.(*ast.MapType); !isMap {
		return false
	}
	for _, elt := range lit.Elts {
		kv, ok := elt.(*ast.KeyValueExpr)
		if !ok {
			continue
		}
		if key, ok := kv.Key.(*ast.BasicLit); ok && key.Kind == token.STRING {
			if s, err := strconv.Unquote(key.Value); err == nil && s == "error" {
				return true
			}
		}
	}
	return false
}

// isRawErrorWrite matches w.Write([]byte("...{\"error\"...")).
func isRawErrorWrite(call *ast.CallExpr) bool {
	sel, ok := call.Fun.(*ast.SelectorExpr)
	if !ok || sel.Sel.Name != "Write" || len(call.Args) != 1 {
		return false
	}
	conv, ok := call.Args[0].(*ast.CallExpr)
	if !ok || len(conv.Args) != 1 {
		return false
	}
	if arr, ok := conv.Fun.(*ast.ArrayType); !ok || arr.Len != nil {
		return false
	}
	lit, ok := conv.Args[0].(*ast.BasicLit)
	if !ok || lit.Kind != token.STRING {
		return false
	}
	s, err := strconv.Unquote(lit.Value)
	if err != nil {
		return false
	}
	return strings.Contains(s, `{"error"`)
}

var errorStatusNames = map[string]bool{
	"StatusBadRequest": true, "StatusUnauthorized": true, "StatusPaymentRequired": true,
	"StatusForbidden": true, "StatusNotFound": true, "StatusMethodNotAllowed": true,
	"StatusConflict": true, "StatusGone": true, "StatusPreconditionFailed": true,
	"StatusRequestEntityTooLarge": true, "StatusUnsupportedMediaType": true,
	"StatusUnprocessableEntity": true, "StatusTooManyRequests": true,
	"StatusInternalServerError": true, "StatusNotImplemented": true, "StatusBadGateway": true,
	"StatusServiceUnavailable": true, "StatusGatewayTimeout": true,
}

// isErrorStatus reports whether expr is a 4xx/5xx status: an http.StatusXxx
// constant or an integer literal. A status held in a variable is not counted,
// so a ratchet hit is always certain to be an error body.
func isErrorStatus(expr ast.Expr) bool {
	switch e := expr.(type) {
	case *ast.SelectorExpr:
		return errorStatusNames[e.Sel.Name]
	case *ast.BasicLit:
		n, err := strconv.Atoi(e.Value)
		return err == nil && n >= 400 && n < 600
	}
	return false
}

func TestHandBuiltErrorScannerSeesTheForms(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	for path, src := range map[string]string{
		"internal/domains/x/a.go": "package x\nimport (\"net/http\"; \"example/httputil\")\n" +
			"func f(w http.ResponseWriter) {\n" +
			"\thttputil.WriteJSON(w, http.StatusBadRequest, map[string]string{\"error\": \"bad\"})\n" +
			"\thttputil.WriteJSON(w, 409, map[string]any{\"error\": \"x\", \"k\": 1})\n" +
			"\t_, _ = w.Write([]byte(`{\"error\":\"module failed\"}`))\n}\n",
		"internal/domains/x/ok.go": "package x\nimport (\"net/http\"; \"example/httputil\")\n" +
			"func f(w http.ResponseWriter) {\n" +
			"\thttputil.WriteJSON(w, http.StatusOK, map[string]string{\"error\": \"fine\"})\n" +
			"\thttputil.WriteJSON(w, http.StatusBadRequest, map[string]string{\"message\": \"no error key\"})\n" +
			"\t_, _ = w.Write([]byte(`{\"ok\":true}`))\n}\n",
		"shared/httputil/own.go": "package httputil\nimport \"net/http\"\nfunc f(w http.ResponseWriter) { _, _ = w.Write([]byte(`{\"error\":\"x\"}`)) }\n",
	} {
		if err := writeScratch(dir, path, src); err != nil {
			t.Fatal(err)
		}
	}
	found, err := scanHandBuiltErrorBodies(dir)
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]int{"error-map internal/domains/x/a.go": 2, "raw-error-bytes internal/domains/x/a.go": 1}
	if len(found) != len(want) {
		t.Fatalf("found %v, want %v", found, want)
	}
	for key, n := range want {
		if found[key] != n {
			t.Fatalf("found %v, want %v", found, want)
		}
	}
}
