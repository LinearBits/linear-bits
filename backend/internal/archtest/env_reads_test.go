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

// Configuration is typed and read once: internal/platform/config (and, for the
// separate shared module and the sibling repositories that import it,
// shared/config) are the only production code that may call os.Getenv,
// os.LookupEnv or os.Environ. Everything else takes its settings from the
// config.Config cmd/server loads and validates at boot, or from one of that
// package's typed section loaders.
//
// envReadAllowedDirs are backend-relative directories whose files may read
// the environment.
var envReadAllowedDirs = []string{
	"internal/platform/config/",
	"shared/config/",
}

// envReadBaseline is the shrink-only list of production files that still read
// the environment directly, with how many reads each makes. A new file, or a
// listed one that reads more, fails. A file that reads less must lower its
// count, and one that reads nothing must be deleted from the list, so a fixed
// read cannot come back. Move a read into internal/platform/config rather than
// raising a number here.
var envReadBaseline = map[string]int{
	"internal/app/subsystem_learning.go":                                2,
	"internal/domains/admin/admin/analytics_integrations_repository.go": 1,
	"internal/domains/admin/admin/books.go":                             2,
	"internal/domains/admin/admin/cost_metrics.go":                      1,
	"internal/domains/admin/admin/memory_language_review_2026_10_24.go": 1,
	"internal/domains/admin/admin/platform_reports_config.go":           3,
	"internal/domains/admin/admin/referral_program.go":                  1,
	"internal/domains/admin/clienterror/retention.go":                   1,
	"internal/domains/admin/engagement/feedback_digest.go":              2,
	"internal/domains/admin/engagement/product_updates.go":              1,
	"internal/domains/admin/retention/retention.go":                     1,
	"internal/domains/admin/youtubestudio/youtube_studio.go":            2,
	"internal/domains/admin/youtubestudio/youtube_studio_ai.go":         2,
	"internal/domains/career/calendly/api.go":                           4,
	"internal/domains/career/calendly/gcal.go":                          5,
	"internal/domains/career/calendly/notify.go":                        4,
	"internal/domains/career/calendly/reminder.go":                      1,
	"internal/domains/career/interview/retention.go":                    1,
	"internal/domains/career/voiceclone/client.go":                      2,
	"internal/domains/career/voiceclone/storage.go":                     1,
	"internal/domains/collab/collab/retention.go":                       1,
	"internal/domains/collab/collabrelay/relay_health.go":               2,
	"internal/domains/commerce/billing/checkout_trust.go":               2,
	"internal/domains/enterprise/feedback/retention.go":                 1,
	"internal/domains/identity/auth/native.go":                          1,
	"internal/domains/identity/auth/otp.go":                             3,
	"internal/domains/identity/auth/providers.go":                       1,
	"internal/domains/learning/authoring/handler.go":                    2,
	"internal/domains/learning/credential/anchor.go":                    2,
	"internal/domains/learning/credential/api_issue.go":                 1,
	"internal/domains/learning/learndrip/drip.go":                       3,
	"internal/domains/learning/learning/wallet_mail.go":                 1,
	"internal/platform/database/dbtest/scratch.go":                      1,
	"internal/domains/learning/reminders/engagement_preferences.go":     1,
	"internal/domains/learning/reminders/progress_summary_worker.go":    1,
	"internal/domains/learning/reminders/reviewdigest_store.go":         3,
	"internal/domains/learning/reminders/reviewdigest_worker.go":        1,
	"internal/platform/observability/budget.go":                         1,
	"internal/platform/opsalert/opsalert.go":                            3,
	"internal/platform/opsalert/thresholds.go":                          2,
	"internal/platform/opsalert/worker.go":                              1,
	"internal/domains/identity/profile/jobs_privacy.go":                 3,
	"internal/domains/identity/profile/storage_oauth.go":                12,
	"internal/domains/identity/profile/storage_s3.go":                   4,
	"shared/aispend/account.go":                                         1,
	"shared/aispend/aispend.go":                                         3,
	"shared/clientip/clientip.go":                                       1,
	"shared/crypto/secrets.go":                                          2,
	"shared/jobcontract/entitlement.go":                                 1,
	"shared/llm/client.go":                                              3,
	"shared/llm/embed.go":                                               1,
	"shared/mail/config.go":                                             23,
	"shared/mail/service.go":                                            1,
	"shared/migrate/approval.go":                                        1,
	"shared/migrate/tree.go":                                            2,
	"shared/mlgateway/config.go":                                        5,
	"shared/padml/client.go":                                            2,
}

// envReadFuncs are the os functions that read the process environment.
var envReadFuncs = map[string]bool{"Getenv": true, "LookupEnv": true, "Environ": true}

// scanEnvReads counts, per backend-relative path, the environment reads in
// every non-test Go file under root outside envReadAllowedDirs.
func scanEnvReads(root string) (map[string]int, error) {
	reads := map[string]int{}
	fset := token.NewFileSet()
	err := filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		name := d.Name()
		if d.IsDir() {
			if path != root && (name == "bin" || name == "testdata" || name == "node_modules" ||
				strings.HasPrefix(name, ".") || strings.HasPrefix(name, "_")) {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			return nil
		}
		rel, err := filepath.Rel(root, path)
		if err != nil {
			return err
		}
		rel = filepath.ToSlash(rel)
		for _, dir := range envReadAllowedDirs {
			if strings.HasPrefix(rel, dir) {
				return nil
			}
		}
		file, err := parser.ParseFile(fset, path, nil, 0)
		if err != nil {
			return err
		}
		if n := countEnvReads(file); n > 0 {
			reads[rel] = n
		}
		return nil
	})
	return reads, err
}

// countEnvReads counts references to os.Getenv, os.LookupEnv and os.Environ,
// whatever name the file imports "os" under. A reference passed as a value
// (LoadFrom(os.Getenv)) counts: it reads the environment all the same.
func countEnvReads(file *ast.File) int {
	osName := ""
	for _, spec := range file.Imports {
		path, err := strconv.Unquote(spec.Path.Value)
		if err != nil || path != "os" {
			continue
		}
		osName = "os"
		if spec.Name != nil {
			osName = spec.Name.Name
		}
	}
	if osName == "" || osName == "_" {
		return 0
	}
	n := 0
	ast.Inspect(file, func(node ast.Node) bool {
		sel, ok := node.(*ast.SelectorExpr)
		if !ok {
			return true
		}
		if pkg, ok := sel.X.(*ast.Ident); ok && pkg.Name == osName && envReadFuncs[sel.Sel.Name] {
			n++
		}
		return true
	})
	return n
}

// checkEnvReads compares scanned reads with the baseline.
func checkEnvReads(reads, baseline map[string]int) []string {
	var out []string
	for path, n := range reads {
		allowed, listed := baseline[path]
		switch {
		case !listed:
			out = append(out, fmt.Sprintf(
				"%s reads the environment %d time(s) (os.Getenv/LookupEnv/Environ). "+
					"Add the variable to internal/platform/config and take it from the boot Config or a section loader.", path, n))
		case n > allowed:
			out = append(out, fmt.Sprintf(
				"%s reads the environment %d time(s), above its baseline of %d. "+
					"Add the variable to internal/platform/config instead.", path, n, allowed))
		case n < allowed:
			out = append(out, fmt.Sprintf(
				"%s now reads the environment %d time(s); lower envReadBaseline from %d to %d so the reads cannot come back.",
				path, n, allowed, n))
		}
	}
	for path := range baseline {
		if _, ok := reads[path]; !ok {
			out = append(out, fmt.Sprintf(
				"envReadBaseline lists %s, which no longer reads the environment. Delete the entry.", path))
		}
	}
	sort.Strings(out)
	return out
}

func TestEnvironmentReadsStayInConfig(t *testing.T) {
	t.Parallel()
	reads, err := scanEnvReads("../..")
	if err != nil {
		t.Fatal(err)
	}
	for _, problem := range checkEnvReads(reads, envReadBaseline) {
		t.Error(problem)
	}
}

// TestEnvGateRejectsEachViolation proves the gate catches a new reader, a
// grown one, an aliased os import and a value reference, and that it demands
// shrinking and deleting fixed entries.
func TestEnvGateRejectsEachViolation(t *testing.T) {
	t.Parallel()
	root := t.TempDir()
	write := func(rel, src string) {
		t.Helper()
		path := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(src), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write("internal/platform/config/config.go", "package config\nimport \"os\"\nvar _ = os.Getenv(\"A\")\n")
	write("shared/config/env.go", "package config\nimport \"os\"\nvar _ = os.Getenv(\"A\")\n")
	write("internal/domains/learning/fresh/fresh.go", "package fresh\nimport \"os\"\nvar _ = os.Getenv(\"A\")\n")
	write("internal/domains/learning/fresh/fresh_test.go", "package fresh\nimport \"os\"\nvar _ = os.Getenv(\"B\")\n")
	write("internal/app/grown.go", "package app\nimport \"os\"\nvar _, _ = os.LookupEnv(\"A\")\nvar _ = os.Environ()\n")
	write("internal/app/shrunk.go", "package app\nimport goos \"os\"\nvar _ = goos.Getenv(\"A\")\n")
	write("cmd/tool/main.go", "package main\nimport \"os\"\nvar read = os.Getenv\n")
	write("internal/app/fixed.go", "package app\nimport \"os\"\nvar _ = os.Args\n")
	write("bin/zen-go/vendored.go", "package zen\nimport \"os\"\nvar _ = os.Getenv(\"A\")\n")

	reads, err := scanEnvReads(root)
	if err != nil {
		t.Fatal(err)
	}
	got := checkEnvReads(reads, map[string]int{
		"internal/app/grown.go":  1,
		"internal/app/shrunk.go": 2,
		"internal/app/fixed.go":  1,
	})
	want := []string{
		"cmd/tool/main.go reads the environment 1 time(s)",
		"envReadBaseline lists internal/app/fixed.go, which no longer reads the environment",
		"internal/app/grown.go reads the environment 2 time(s), above its baseline of 1",
		"internal/app/shrunk.go now reads the environment 1 time(s); lower envReadBaseline from 2 to 1",
		"internal/domains/learning/fresh/fresh.go reads the environment 1 time(s)",
	}
	if len(got) != len(want) {
		t.Fatalf("got %d problems, want %d:\n%s", len(got), len(want), strings.Join(got, "\n"))
	}
	for i, prefix := range want {
		if !strings.HasPrefix(got[i], prefix) {
			t.Errorf("problem %d = %q, want prefix %q", i, got[i], prefix)
		}
	}
}

// TestCoreReadsConfigThroughPlatformConfig keeps shared/config an
// implementation detail of internal/platform/config: the rest of the main
// module (tests included) imports the typed package instead.
func TestCoreReadsConfigThroughPlatformConfig(t *testing.T) {
	t.Parallel()
	const sharedConfig = "github.com/LinearBits/linear-bits/shared/config"
	fset := token.NewFileSet()
	for _, dir := range []string{"../../cmd", "../../internal", "../../regression"} {
		err := filepath.WalkDir(dir, func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			if d.IsDir() {
				if name := d.Name(); name == "testdata" || strings.HasPrefix(name, ".") {
					return filepath.SkipDir
				}
				return nil
			}
			if !strings.HasSuffix(path, ".go") || strings.Contains(filepath.ToSlash(path), "internal/platform/config/") {
				return nil
			}
			file, err := parser.ParseFile(fset, path, nil, parser.ImportsOnly)
			if err != nil {
				return err
			}
			for _, spec := range file.Imports {
				if p, _ := strconv.Unquote(spec.Path.Value); p == sharedConfig {
					t.Errorf("%s imports %s; import internal/platform/config instead", filepath.ToSlash(path), sharedConfig)
				}
			}
			return nil
		})
		if err != nil {
			t.Fatal(err)
		}
	}
}
