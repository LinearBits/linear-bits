package archtest

import (
	"go/build/constraint"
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
	erpImportRoot          = "github.com/LinearBits/linear-erp"
	jobsImportRoot         = "github.com/LinearBits/linear-job"
	studyJournalImportRoot = "github.com/LinearBits/linear-extensions/modules/study-journal"
	learnImportRoot        = "github.com/LinearBits/linear-bits/internal/domains/learning"
)

// allowedERPProductionWiring lists the ONLY non-test Go files under backend/internal
// or backend/cmd permitted to import the linear-erp module. All
// other host code must depend exclusively on shared/erpcontract so default and
// `-tags no_erp` builds compile with zero ERP code.
var allowedERPProductionWiring = map[string]bool{
	"internal/app/subsystem_erp_embedded.go": true,
	"cmd/migrate/erp_embedded.go":            true,
}

var allowedJobsProductionWiring = map[string]bool{
	"internal/app/subsystem_jobs_embedded.go": true,
	"cmd/migrate/jobs_embedded.go":            true,
}

var allowedStudyJournalProductionWiring = map[string]bool{
	"internal/app/ext_study_journal_embedded.go": true,
	"cmd/migrate/ext_study_journal_embedded.go":  true,
}

func TestOpenSourceBackendERPIsolation(t *testing.T) {
	t.Parallel()
	checkGuardedExtensionImports(
		t,
		erpImportRoot,
		allowedERPProductionWiring,
		"no_erp",
		"erp_embedded",
		"github.com/LinearBits/linear-bits/shared/erpcontract",
	)
}

func TestOpenSourceBackendStudyJournalIsolation(t *testing.T) {
	t.Parallel()
	checkGuardedExtensionImports(
		t,
		studyJournalImportRoot,
		allowedStudyJournalProductionWiring,
		"no_ext_study_journal",
		"ext_study_journal",
		"github.com/LinearBits/linear-bits/shared/extcontract",
	)
}

func TestOpenSourceBackendJobsIsolation(t *testing.T) {
	t.Parallel()
	checkGuardedExtensionImports(
		t,
		jobsImportRoot,
		allowedJobsProductionWiring,
		"no_jobs",
		"jobs_embedded",
		"github.com/LinearBits/linear-bits/shared/jobcontract",
	)
}

var allowedLearnProductionWiring = map[string]bool{
	"internal/app/adapters_learn.go":                 true,
	"internal/app/crossmodule_adapters.go":           true,
	"internal/app/jobs_adapters_skills.go":           true,
	"internal/app/learn_boot_adapters.go":            true,
	"internal/app/learn_service_embedded.go":         true,
	"internal/app/mcp_coach_adapter.go":              true,
	"internal/app/mcp_connector_search.go":           true,
	"internal/app/mcp_learn_embedded.go":             true,
	"internal/app/mcp_learn_workspace.go":            true,
	"internal/app/mcp_prompts.go":                    true,
	"internal/app/ownership_admin_h2_adapters.go":    true,
	"internal/app/ownership_e_learn.go":              true,
	"internal/app/ownership_eng_ret_learn.go":        true,
	"internal/app/ownership_learning_adapters.go":    true,
	"internal/app/ownership_profile_learn_embedded.go": true,
	"internal/app/prep_session_generator.go":         true,
	"internal/app/privacyplan/privacyplan.go":        true,
	"internal/app/subsystem_jobs_learn.go":           true,
	"internal/app/subsystem_learning.go":             true,
}

func TestOpenSourceBackendLearnIsolation(t *testing.T) {
	t.Parallel()
	backendRoot := filepath.Clean(filepath.Join("..", ".."))
	scanRoots := []string{"internal", "cmd"}
	fset := token.NewFileSet()
	for _, root := range scanRoots {
		absRoot := filepath.Join(backendRoot, root)
		err := filepath.WalkDir(absRoot, func(path string, d fs.DirEntry, walkErr error) error {
			if walkErr != nil {
				return walkErr
			}
			if d.IsDir() {
				if d.Name() == "testdata" || strings.HasPrefix(d.Name(), ".") {
					return filepath.SkipDir
				}
				return nil
			}
			if !strings.HasSuffix(d.Name(), ".go") {
				return nil
			}
			rel, err := filepath.Rel(backendRoot, path)
			if err != nil {
				return err
			}
			relSlash := filepath.ToSlash(rel)
			if strings.HasPrefix(relSlash, "internal/domains/learning/") {
				return nil
			}
			raw, err := os.ReadFile(path)
			if err != nil {
				return err
			}
			file, err := parser.ParseFile(fset, path, raw, parser.ImportsOnly|parser.ParseComments)
			if err != nil {
				return err
			}
			matches := false
			for _, spec := range file.Imports {
				imp, unqErr := strconv.Unquote(spec.Path.Value)
				if unqErr != nil {
					continue
				}
				if imp == learnImportRoot || strings.HasPrefix(imp, learnImportRoot+"/") {
					matches = true
					break
				}
			}
			if !matches {
				return nil
			}
			isTest := strings.HasSuffix(relSlash, "_test.go")
			if !isTest && !allowedLearnProductionWiring[relSlash] {
				t.Errorf("%s imports %s directly; use shared/learncontract or internal/app wiring instead",
					relSlash, learnImportRoot)
			}
			if !excludedByTag(string(raw), "no_learn") {
				t.Errorf("%s imports %s without a !no_learn build constraint, breaking `-tags no_learn` builds",
					relSlash, learnImportRoot)
			}
			return nil
		})
		if err != nil {
			t.Fatalf("walk %s: %v", root, err)
		}
	}
}

func checkGuardedExtensionImports(t *testing.T, importRoot string, allowedNonTest map[string]bool, negativeTag, optInTag, contractPkg string) {
	t.Helper()

	backendRoot := filepath.Clean(filepath.Join("..", ".."))
	scanRoots := []string{"internal", "cmd"}
	fset := token.NewFileSet()

	for _, root := range scanRoots {
		absRoot := filepath.Join(backendRoot, root)
		err := filepath.WalkDir(absRoot, func(path string, d fs.DirEntry, walkErr error) error {
			if walkErr != nil {
				return walkErr
			}
			if d.IsDir() {
				if d.Name() == "testdata" || strings.HasPrefix(d.Name(), ".") {
					return filepath.SkipDir
				}
				return nil
			}
			if !strings.HasSuffix(d.Name(), ".go") {
				return nil
			}

			rel, err := filepath.Rel(backendRoot, path)
			if err != nil {
				return err
			}
			relSlash := filepath.ToSlash(rel)

			raw, err := os.ReadFile(path)
			if err != nil {
				return err
			}
			file, err := parser.ParseFile(fset, path, raw, parser.ImportsOnly|parser.ParseComments)
			if err != nil {
				return err
			}

			matches := false
			for _, spec := range file.Imports {
				imp, unqErr := strconv.Unquote(spec.Path.Value)
				if unqErr != nil {
					continue
				}
				if imp == importRoot || strings.HasPrefix(imp, importRoot+"/") {
					matches = true
					break
				}
			}
			if !matches {
				return nil
			}

			isTest := strings.HasSuffix(relSlash, "_test.go")
			if !isTest && !allowedNonTest[relSlash] {
				t.Errorf("%s imports %s directly; use %s instead",
					relSlash, importRoot, contractPkg)
			}

			if !excludedByTag(string(raw), negativeTag) {
				t.Errorf("%s imports %s without a !%s build constraint, breaking `-tags %s` builds",
					relSlash, importRoot, negativeTag, negativeTag)
			}
			if optInTag != "" && !requiresOptInTag(string(raw), optInTag) {
				t.Errorf("%s imports %s without requiring `-tags %s`, breaking default open-source builds",
					relSlash, importRoot, optInTag)
			}
			return nil
		})
		if err != nil {
			t.Fatalf("walk %s: %v", root, err)
		}
	}
}

func excludedByTag(src, tag string) bool {
	for _, line := range strings.Split(src, "\n") {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "package ") {
			break
		}
		if !constraint.IsGoBuild(trimmed) {
			continue
		}
		expr, err := constraint.Parse(trimmed)
		if err != nil {
			return false
		}
		// Under `negativeTag` (with or without `integration`), the file must be excluded.
		activeNeg := expr.Eval(func(t string) bool { return t == tag })
		activeNegInt := expr.Eval(func(t string) bool { return t == tag || t == "integration" })
		return !activeNeg && !activeNegInt
	}
	return false
}

func requiresOptInTag(src, tag string) bool {
	for _, line := range strings.Split(src, "\n") {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "package ") {
			break
		}
		if !constraint.IsGoBuild(trimmed) {
			continue
		}
		expr, err := constraint.Parse(trimmed)
		if err != nil {
			return false
		}
		// Must stay disabled whenever `tag` is absent (even when other positive
		// tags such as `integration` or `jobs_embedded` are set), and must be
		// satisfiable when `tag` and non-negative tags are enabled.
		enabledWithoutOptIn := expr.Eval(func(t string) bool {
			return t != tag && !strings.HasPrefix(t, "no_")
		})
		enabledWithOptIn := expr.Eval(func(t string) bool {
			return !strings.HasPrefix(t, "no_")
		})
		return !enabledWithoutOptIn && enabledWithOptIn
	}
	return false
}
