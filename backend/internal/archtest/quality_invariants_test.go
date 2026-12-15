package archtest

import (
	"fmt"
	"go/ast"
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

const maxProductionGoFileLines = 600

// oversizeFileRatchet holds legacy production Go files frozen at <= their
// recorded line count while trending down below maxProductionGoFileLines (600).
// Splitting any file below 600 lines requires removing its ratchet entry.
var oversizeFileRatchet = map[string]int{
	"cmd/gen-api-types/model.go":                                                  628,
	"internal/app/subsystem_jobs.go":                                              686,
	"internal/domains/admin/admin/billing_catalog.go":                             607,
	"internal/domains/admin/admin/handler.go":                                     636,
	"internal/domains/admin/admin/plan_templates.go":                              651,
	"internal/domains/admin/admin/platform_reports_config.go":                     607,
	"internal/domains/admin/admin/referrals.go":                                   601,
	"internal/domains/admin/admin/resources_handler_mutations.go":                 601,
	"internal/domains/admin/admin/revenue_ledgers.go":                             697,
	"internal/domains/admin/admin/users_learning.go":                              627,
	"internal/domains/admin/youtubestudio/youtube_studio_ai.go":                   670,
	"internal/domains/admin/youtubestudio/youtube_studio_db.go":                   660,
	"internal/domains/admin/youtubestudio/youtube_studio_db_articles_handlers.go": 660,
	"internal/domains/admin/youtubestudio/youtube_studio_db_scripts_handlers.go":  647,
	"internal/domains/admin/youtubestudio/youtube_studio_db_scripts_store.go":     646,
	"internal/domains/admin/youtubestudio/youtube_studio_db_seed_articles.go":     610,
	"internal/domains/admin/youtubestudio/youtube_studio_db_seed_scripts.go":      654,
	"internal/domains/career/calendly/outbox.go":                                  612,
	"internal/domains/commerce/billing/regional_readiness.go":                     678,
	"internal/domains/commerce/billing/support_ops.go":                            681,
	"internal/domains/enterprise/feedback/ml.go":                                  684,
	"internal/domains/identity/auth/api_session.go":                               643,
	"internal/domains/identity/auth/providers.go":                                 690,
	"internal/domains/learning/content/api.go":                                    677,
	"internal/domains/learning/content/catalog_cache.go":                          618,
	"internal/domains/learning/content/paywall_problem.go":                        635,
	"internal/domains/learning/credential/repository.go":                          625,
	"internal/domains/learning/learndrip/drip.go":                                 689,
	"internal/domains/learning/learning/ai_repository.go":                         669,
	"internal/domains/learning/learning/coaching_repository.go":                   626,
	"internal/domains/learning/learning/guest_import_repository.go":               682,
	"internal/domains/learning/learning/memory_room_admin_api.go":                 671,
	"internal/domains/learning/learning/ml_gateway_repository.go":                 605,
	"internal/domains/learning/learning/run_token_api.go":                         648,
	"internal/domains/learning/learning/scenes_api.go":                            609,
	"internal/domains/commerce/entitlement/registry.go":                           609,
	"internal/platform/featureflags/service.go":                                   634,
	"internal/platform/media/http/handlers.go":                                    683,
	"shared/mail/sendfrom.go":                                                     607,
	"shared/resumekit/questions.go":                                               608,
}

type qualityViolation struct {
	rule string
	file string
	line int
	msg  string
}

func (v qualityViolation) String() string {
	return fmt.Sprintf("[%s] %s:%d %s", v.rule, v.file, v.line, v.msg)
}

func scanProductionGoFile(fset *token.FileSet, relSlash string, raw []byte) ([]qualityViolation, error) {
	src := string(raw)
	if strings.Contains(src, "Code generated") && strings.Contains(src, "DO NOT EDIT") {
		return nil, nil
	}
	var out []qualityViolation
	lineCount := strings.Count(src, "\n") + 1
	capLimit, ratcheted := oversizeFileRatchet[relSlash]
	switch {
	case lineCount < maxProductionGoFileLines && ratcheted:
		out = append(out, qualityViolation{
			rule: "max_file_lines",
			file: relSlash,
			line: lineCount,
			msg:  fmt.Sprintf("file shrunk below %d lines (%d); remove stale entry from oversizeFileRatchet", maxProductionGoFileLines, lineCount),
		})
	case ratcheted && lineCount > capLimit:
		out = append(out, qualityViolation{
			rule: "max_file_lines",
			file: relSlash,
			line: lineCount,
			msg:  fmt.Sprintf("file grew from ratcheted cap %d to %d lines", capLimit, lineCount),
		})
	case !ratcheted && lineCount >= maxProductionGoFileLines:
		out = append(out, qualityViolation{
			rule: "max_file_lines",
			file: relSlash,
			line: lineCount,
			msg:  fmt.Sprintf("file has %d lines (limit <%d); split into cohesive same-package files", lineCount, maxProductionGoFileLines),
		})
	}

	file, err := parser.ParseFile(fset, relSlash, raw, parser.ParseComments)
	if err != nil {
		return nil, err
	}

	skipGoCheck := strings.HasSuffix(relSlash, "shared/safe/safe.go")
	isRepoFile := isRepositoryFile(relSlash)
	if isRepoFile {
		for _, imp := range file.Imports {
			if p, unquoteErr := strconv.Unquote(imp.Path.Value); unquoteErr == nil && p == "net/http" {
				out = append(out, qualityViolation{
					rule: "repo_no_net_http",
					file: relSlash,
					line: fset.Position(imp.Pos()).Line,
					msg:  "repository file must not import net/http (keep transport concerns in handler/api)",
				})
			}
		}
	}

	isHttputil := strings.HasPrefix(relSlash, "shared/httputil/")

	for _, decl := range file.Decls {
		fn, ok := decl.(*ast.FuncDecl)
		if !ok || fn.Body == nil {
			continue
		}
		fnName := fn.Name.Name
		if !isHttputil && fn.Recv == nil && isDuplicateHTTPJSONHelperName(fnName) {
			out = append(out, qualityViolation{
				rule: "duplicate_http_json_helper",
				file: relSlash,
				line: fset.Position(fn.Pos()).Line,
				msg:  fnName + ": duplicate HTTP JSON helper; use shared/httputil",
			})
		}
		rowsNextVars := map[string]int{}
		rowsErrVars := map[string]bool{}

		var walk func(n ast.Node, loopDepth int)
		walk = func(n ast.Node, loopDepth int) {
			if n == nil {
				return
			}
			switch node := n.(type) {
			case *ast.ForStmt:
				walk(node.Init, loopDepth)
				walk(node.Cond, loopDepth)
				walk(node.Post, loopDepth)
				walk(node.Body, loopDepth+1)
				return
			case *ast.RangeStmt:
				walk(node.X, loopDepth)
				walk(node.Body, loopDepth+1)
				return
			case *ast.FuncLit:
				walk(node.Body, 0)
				return
			case *ast.DeferStmt:
				if loopDepth > 0 {
					pos := fset.Position(node.Pos())
					out = append(out, qualityViolation{
						rule: "defer_in_loop",
						file: relSlash,
						line: pos.Line,
						msg:  fnName + ": defer inside loop leaks resources until function exit",
					})
				}
			case *ast.GoStmt:
				if !skipGoCheck && !goStmtHasRecovery(node) {
					pos := fset.Position(node.Pos())
					out = append(out, qualityViolation{
						rule: "unrecovered_goroutine",
						file: relSlash,
						line: pos.Line,
						msg:  fnName + ": bare goroutine without panic recovery (use safe.Go / safe.GoWG / safe.GoFunc)",
					})
				}
			case *ast.CallExpr:
				pos := fset.Position(node.Pos())
				checkCallExpr(relSlash, fnName, pos.Line, loopDepth, node, rowsNextVars, rowsErrVars, &out)
			case *ast.AssignStmt:
				if loopDepth > 0 && node.Tok == token.ADD_ASSIGN {
					for _, rhs := range node.Rhs {
						if isStringConcatExpr(rhs) {
							pos := fset.Position(node.Pos())
							out = append(out, qualityViolation{
								rule: "string_concat_in_loop",
								file: relSlash,
								line: pos.Line,
								msg:  fnName + ": string concatenation (+=) inside loop allocates quadratically; use strings.Builder or strings.Join",
							})
							break
						}
					}
				}
			case *ast.CompositeLit:
				if sel, ok := node.Type.(*ast.SelectorExpr); ok {
					if id, ok := sel.X.(*ast.Ident); ok && id.Name == "http" && sel.Sel.Name == "Client" {
						if !compositeHasField(node, "Timeout") {
							pos := fset.Position(node.Pos())
							out = append(out, qualityViolation{
								rule: "http_client_no_timeout",
								file: relSlash,
								line: pos.Line,
								msg:  fnName + ": http.Client literal must set an explicit Timeout",
							})
						}
					}
				}
			}
			ast.Inspect(n, func(child ast.Node) bool {
				if child == n || child == nil {
					return true
				}
				walk(child, loopDepth)
				return false
			})
		}
		walk(fn.Body, 0)

		for v, ln := range rowsNextVars {
			if !rowsErrVars[v] {
				out = append(out, qualityViolation{
					rule: "rows_err_unchecked",
					file: relSlash,
					line: ln,
					msg:  fmt.Sprintf("%s: %s.Next() loop without %s.Err() check", fnName, v, v),
				})
			}
		}
	}

	return out, nil
}

func goStmtHasRecovery(stmt *ast.GoStmt) bool {
	found := false
	ast.Inspect(stmt.Call, func(n ast.Node) bool {
		c, ok := n.(*ast.CallExpr)
		if !ok {
			return true
		}
		switch fun := c.Fun.(type) {
		case *ast.Ident:
			lower := strings.ToLower(fun.Name)
			if fun.Name == "recover" || strings.Contains(lower, "recover") {
				found = true
				return false
			}
		case *ast.SelectorExpr:
			if strings.Contains(strings.ToLower(fun.Sel.Name), "recover") {
				found = true
				return false
			}
		}
		return true
	})
	if found {
		return true
	}
	if id, ok := stmt.Call.Fun.(*ast.Ident); ok {
		lower := strings.ToLower(id.Name)
		if strings.Contains(lower, "supervise") || strings.Contains(lower, "safe") {
			return true
		}
	}
	return false
}

func compositeHasField(lit *ast.CompositeLit, field string) bool {
	for _, elt := range lit.Elts {
		if kv, ok := elt.(*ast.KeyValueExpr); ok {
			if k, ok := kv.Key.(*ast.Ident); ok && k.Name == field {
				return true
			}
		}
	}
	return false
}

func checkCallExpr(
	relSlash, fnName string,
	line, loopDepth int,
	call *ast.CallExpr,
	rowsNextVars map[string]int,
	rowsErrVars map[string]bool,
	out *[]qualityViolation,
) {
	if callLeaksInternalError(call) {
		*out = append(*out, qualityViolation{
			rule: "http_500_error_leak",
			file: relSlash,
			line: line,
			msg:  fnName + ": HTTP 500 response must not serialize raw err.Error() to clients",
		})
	}

	sel, ok := call.Fun.(*ast.SelectorExpr)
	if !ok {
		return
	}
	selName := sel.Sel.Name

	if innerSel, ok := sel.X.(*ast.SelectorExpr); ok {
		if id, ok := innerSel.X.(*ast.Ident); ok && id.Name == "http" && innerSel.Sel.Name == "DefaultClient" {
			*out = append(*out, qualityViolation{
				rule: "http_default_client",
				file: relSlash,
				line: line,
				msg:  fmt.Sprintf("%s: http.DefaultClient.%s has no timeout", fnName, selName),
			})
		}
	}

	pkgIdent, isIdent := sel.X.(*ast.Ident)
	if !isIdent {
		return
	}
	pkg := pkgIdent.Name

	switch {
	case pkg == "http" && (selName == "Get" || selName == "Post" || selName == "PostForm" || selName == "Head"):
		*out = append(*out, qualityViolation{
			rule: "http_default_client",
			file: relSlash,
			line: line,
			msg:  fmt.Sprintf("%s: http.%s uses http.DefaultClient with no timeout", fnName, selName),
		})
	case pkg == "time" && selName == "After" && loopDepth > 0:
		*out = append(*out, qualityViolation{
			rule: "time_after_in_loop",
			file: relSlash,
			line: line,
			msg:  fnName + ": time.After inside loop leaks timers; use safe.SleepContext or time.NewTimer",
		})
	case pkg == "time" && selName == "Sleep":
		*out = append(*out, qualityViolation{
			rule: "blocking_time_sleep",
			file: relSlash,
			line: line,
			msg:  fnName + ": blocking time.Sleep ignores context cancellation; use safe.SleepContext",
		})
	case pkg == "io" && selName == "Copy" && len(call.Args) == 2:
		if dst, ok := call.Args[0].(*ast.SelectorExpr); ok && dst.Sel.Name == "Discard" {
			limited := false
			if c2, ok := call.Args[1].(*ast.CallExpr); ok {
				if s2, ok := c2.Fun.(*ast.SelectorExpr); ok && s2.Sel.Name == "LimitReader" {
					limited = true
				}
			}
			if !limited {
				*out = append(*out, qualityViolation{
					rule: "unbounded_discard_copy",
					file: relSlash,
					line: line,
					msg:  fnName + ": unbounded io.Copy(io.Discard, ...); use io.LimitReader or safe.DrainAndClose",
				})
			}
		}
	}

	if selName == "Next" && strings.Contains(strings.ToLower(pkg), "row") {
		rowsNextVars[pkg] = line
	}
	if selName == "Err" && strings.Contains(strings.ToLower(pkg), "row") {
		rowsErrVars[pkg] = true
	}
}

func callLeaksInternalError(call *ast.CallExpr) bool {
	has500 := false
	hasErrString := false
	for _, arg := range call.Args {
		if sel, ok := arg.(*ast.SelectorExpr); ok {
			if id, ok := sel.X.(*ast.Ident); ok && id.Name == "http" && sel.Sel.Name == "StatusInternalServerError" {
				has500 = true
			}
		}
		ast.Inspect(arg, func(n ast.Node) bool {
			c, ok := n.(*ast.CallExpr)
			if !ok || len(c.Args) != 0 {
				return true
			}
			if sel, ok := c.Fun.(*ast.SelectorExpr); ok && sel.Sel.Name == "Error" {
				hasErrString = true
				return false
			}
			return true
		})
	}
	return has500 && hasErrString
}

func isRepositoryFile(relSlash string) bool {
	base := filepath.Base(relSlash)
	return base == "repository.go" ||
		strings.HasSuffix(base, "_repository.go") ||
		strings.HasPrefix(base, "repository_")
}

func isDuplicateHTTPJSONHelperName(name string) bool {
	switch name {
	case "writeJSON", "writeError", "respondJSON", "respondError":
		return true
	default:
		return false
	}
}

func isStringConcatExpr(expr ast.Expr) bool {
	switch e := expr.(type) {
	case *ast.BasicLit:
		return e.Kind == token.STRING
	case *ast.ParenExpr:
		return isStringConcatExpr(e.X)
	case *ast.BinaryExpr:
		return e.Op == token.ADD && (isStringConcatExpr(e.X) || isStringConcatExpr(e.Y))
	case *ast.CallExpr:
		sel, ok := e.Fun.(*ast.SelectorExpr)
		if !ok {
			return false
		}
		pkg, ok := sel.X.(*ast.Ident)
		if !ok {
			return false
		}
		switch pkg.Name {
		case "fmt":
			return sel.Sel.Name == "Sprintf" || sel.Sel.Name == "Sprint" || sel.Sel.Name == "Sprintln"
		case "strconv":
			return sel.Sel.Name == "Itoa" || strings.HasPrefix(sel.Sel.Name, "Format") || sel.Sel.Name == "Quote"
		case "strings":
			return sel.Sel.Name == "Join" ||
				strings.HasPrefix(sel.Sel.Name, "Trim") ||
				strings.HasPrefix(sel.Sel.Name, "Replace") ||
				sel.Sel.Name == "Repeat" ||
				sel.Sel.Name == "ToLower" ||
				sel.Sel.Name == "ToUpper"
		}
	}
	return false
}

func scanTreeQuality(t *testing.T, rootDir string, displayPrefix string) []qualityViolation {
	t.Helper()
	fset := token.NewFileSet()
	var violations []qualityViolation

	err := filepath.WalkDir(rootDir, func(path string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if d.IsDir() {
			switch d.Name() {
			case "vendor", "node_modules", "testdata", "testutil", "bin", ".git":
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
			return nil
		}
		rel, err := filepath.Rel(rootDir, path)
		if err != nil {
			return err
		}
		relSlash := displayPrefix + "/" + filepath.ToSlash(rel)
		if strings.Contains(relSlash, "/database/postgres/") ||
			strings.Contains(relSlash, "/db/sqlc/") ||
			strings.HasSuffix(relSlash, "_generated.go") ||
			strings.HasSuffix(relSlash, ".sql.go") ||
			strings.HasSuffix(relSlash, ".pb.go") {
			return nil
		}
		raw, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		fileViolations, err := scanProductionGoFile(fset, relSlash, raw)
		if err != nil {
			return fmt.Errorf("parse %s: %w", relSlash, err)
		}
		violations = append(violations, fileViolations...)
		return nil
	})
	if err != nil {
		t.Fatalf("walk %s: %v", rootDir, err)
	}
	return violations
}

func TestProductionQualityInvariants(t *testing.T) {
	backendRoot, err := filepath.Abs("../..")
	if err != nil {
		t.Fatalf("resolve backend root: %v", err)
	}

	var violations []qualityViolation
	for _, sub := range []string{"cmd", "internal", "shared", "realtime"} {
		dir := filepath.Join(backendRoot, sub)
		if _, err := os.Stat(dir); err != nil {
			t.Fatalf("expected directory %s: %v", dir, err)
		}
		violations = append(violations, scanTreeQuality(t, dir, sub)...)
	}

	sort.Slice(violations, func(i, j int) bool {
		return violations[i].String() < violations[j].String()
	})
	if len(violations) > 0 {
		lines := make([]string, len(violations))
		for i, v := range violations {
			lines[i] = "  " + v.String()
		}
		t.Fatalf("production quality invariant violations (%d):\n%s", len(violations), strings.Join(lines, "\n"))
	}
}

func TestQualityInvariantsGateRejectsEachViolation(t *testing.T) {
	cases := []struct {
		name     string
		file     string
		wantRule string
		src      string
	}{
		{
			name:     "http default client",
			wantRule: "http_default_client",
			src:      `package p; import "net/http"; func f() { _, _ = http.Get("https://example.com") }`,
		},
		{
			name:     "http client without timeout",
			wantRule: "http_client_no_timeout",
			src:      `package p; import "net/http"; func f() { _ = &http.Client{} }`,
		},
		{
			name:     "time.After in loop",
			wantRule: "time_after_in_loop",
			src:      `package p; import "time"; func f() { for { <-time.After(time.Second) } }`,
		},
		{
			name:     "blocking time.Sleep",
			wantRule: "blocking_time_sleep",
			src:      `package p; import "time"; func f() { time.Sleep(time.Second) }`,
		},
		{
			name:     "defer in loop",
			wantRule: "defer_in_loop",
			src:      `package p; func f(xs []func()) { for _, x := range xs { defer x() } }`,
		},
		{
			name:     "unbounded io.Copy to Discard",
			wantRule: "unbounded_discard_copy",
			src:      `package p; import "io"; func f(r io.Reader) { _, _ = io.Copy(io.Discard, r) }`,
		},
		{
			name:     "rows.Next without rows.Err",
			wantRule: "rows_err_unchecked",
			src:      `package p; type R interface{ Next() bool }; func f(rows R) { for rows.Next() {} }`,
		},
		{
			name:     "http 500 leaking raw err.Error",
			wantRule: "http_500_error_leak",
			src:      `package p; import "net/http"; func writeErr(http.ResponseWriter, int, string) {}; func f(w http.ResponseWriter, err error) { writeErr(w, http.StatusInternalServerError, err.Error()) }`,
		},
		{
			name:     "unrecovered goroutine",
			wantRule: "unrecovered_goroutine",
			src:      `package p; func work() {}; func f() { go work() }`,
		},
		{
			name:     "repository imports net/http",
			file:     "internal/sample/user_repository.go",
			wantRule: "repo_no_net_http",
			src:      `package p; import "net/http"; var _ = http.StatusOK`,
		},
		{
			name:     "duplicate HTTP JSON helper",
			wantRule: "duplicate_http_json_helper",
			src:      `package p; import "net/http"; func writeJSON(http.ResponseWriter, int, any) {}`,
		},
		{
			name:     "string concat in loop",
			wantRule: "string_concat_in_loop",
			src:      `package p; func f(xs []string) string { s := ""; for _, x := range xs { s += x + "," }; return s }`,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			fset := token.NewFileSet()
			file := tc.file
			if file == "" {
				file = "internal/sample/sample.go"
			}
			got, err := scanProductionGoFile(fset, file, []byte(tc.src))
			if err != nil {
				t.Fatalf("parse snippet: %v", err)
			}
			for _, v := range got {
				if v.rule == tc.wantRule {
					return
				}
			}
			t.Fatalf("expected rule %q to trigger, got %v", tc.wantRule, got)
		})
	}
}
