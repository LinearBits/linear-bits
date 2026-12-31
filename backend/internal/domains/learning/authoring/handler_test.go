package authoring

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
)

type allowProfile struct{}

func (allowProfile) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: "operator", IsAdmin: true, AdminRole: identitykit.RoleOwner}, 0, ""
}

type learnerProfile struct{}

func (learnerProfile) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: "learner"}, 0, ""
}

func TestRegisterWithRegistryDoesNotPanic(t *testing.T) {
	t.Setenv("AUTHORING_REPO_ROOT", t.TempDir())
	registry := httproute.NewRegistry(http.NewServeMux())
	Register(registry.Module("authoring"), allowProfile{})
	if len(registry.Routes()) == 0 {
		t.Fatal("expected authoring routes to register")
	}
}

func TestAuthoringRequiresAdmin(t *testing.T) {
	h := &Handler{Auth: learnerProfile{}, Repo: t.TempDir()}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/authoring/animations", h.List)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/authoring/animations", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("learner status %d body %s", rec.Code, rec.Body.String())
	}
}

func TestPutRejectsTraversalAndRequiresRevision(t *testing.T) {
	repo := t.TempDir()
	src := filepath.Join(repo, "packages", "anim-animations", "src", "bubble-sort")
	if err := os.MkdirAll(src, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(src, "index.tsx"), []byte("export const plugin = 1;\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	manifest := filepath.Join(repo, "packages", "anim-animations", "manifest.json")
	if err := os.WriteFile(manifest, []byte(`{"animations":[{"id":"bubble-sort"}]}`), 0o644); err != nil {
		t.Fatal(err)
	}
	h := &Handler{Auth: allowProfile{}, Repo: repo}
	mux := http.NewServeMux()
	mux.HandleFunc("PUT /api/authoring/animations/{id}", h.Put)

	bad := httptest.NewRequest(http.MethodPut, "/api/authoring/animations/NotSafe", strings.NewReader(`{"source":"x"}`))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, bad)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("traversal status %d", rec.Code)
	}

	missing := httptest.NewRequest(http.MethodPut, "/api/authoring/animations/bubble-sort", strings.NewReader(`{"source":"next"}`))
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, missing)
	if rec.Code != http.StatusPreconditionRequired {
		t.Fatalf("revision status %d body %s", rec.Code, rec.Body.String())
	}
}

func TestEnabledDefaultsOff(t *testing.T) {
	t.Setenv("AUTHORING_ENABLED", "")
	if Enabled() {
		t.Fatal("authoring must stay off unless AUTHORING_ENABLED=true")
	}
	t.Setenv("AUTHORING_ENABLED", "true")
	if !Enabled() {
		t.Fatal("expected authoring on")
	}
}

func TestBoundedBuildOutputKeepsRecentDiagnostics(t *testing.T) {
	var out boundedBuildOutput
	first := strings.Repeat("a", maxBuildOutputBytes-3)
	if _, err := out.Write([]byte(first)); err != nil {
		t.Fatal(err)
	}
	if _, err := out.Write([]byte("123456")); err != nil {
		t.Fatal(err)
	}
	if got := out.String(); !strings.HasPrefix(got, "[earlier build output omitted]\n") ||
		!strings.HasSuffix(got, "123456") || len(got) > maxBuildOutputBytes+40 {
		t.Fatalf("unexpected bounded output length=%d", len(got))
	}
	if _, err := out.Write([]byte(strings.Repeat("b", maxBuildOutputBytes+1))); err != nil {
		t.Fatal(err)
	}
	if got := out.String(); !strings.HasSuffix(got, strings.Repeat("b", maxBuildOutputBytes)) ||
		len(got) > maxBuildOutputBytes+40 {
		t.Fatalf("large write was not bounded: length=%d", len(got))
	}
}

// A journal only ever restores the two registry files AddVariant writes; one
// naming any other path must not be able to overwrite it on startup.
func TestRecoverJournalOnlyRestoresTheRegistryFiles(t *testing.T) {
	repo := t.TempDir()
	h := &Handler{Repo: repo}
	if err := os.MkdirAll(filepath.Join(h.srcRoot(), "draft"), 0o755); err != nil {
		t.Fatal(err)
	}
	source := filepath.Join(h.srcRoot(), "draft", "index.tsx")
	victim := filepath.Join(repo, "victim.txt")
	for path, body := range map[string]string{
		h.indexPath(): "next index", h.variantsPath(): "next variants", source: "draft", victim: "keep",
	} {
		if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	writeJournal := func(indexFile string) {
		t.Helper()
		raw, _ := json.Marshal(map[string]any{
			"version": 1, "indexFile": indexFile, "variantsFile": h.variantsPath(),
			"sourceFile": source, "originalIndex": "orig index", "originalVariants": "orig variants",
		})
		if err := atomicWrite(h.journalPath(), raw); err != nil {
			t.Fatal(err)
		}
	}

	writeJournal(victim)
	h.recoverJournal()
	if body, _ := os.ReadFile(victim); string(body) != "keep" {
		t.Fatalf("journal overwrote a foreign path: %q", body)
	}

	writeJournal(h.indexPath())
	h.recoverJournal()
	if body, _ := os.ReadFile(h.indexPath()); string(body) != "orig index" {
		t.Fatalf("index not restored: %q", body)
	}
	if _, err := os.Stat(source); !os.IsNotExist(err) {
		t.Fatalf("scaffolded source survived rollback: %v", err)
	}
	if _, err := os.Stat(h.journalPath()); !os.IsNotExist(err) {
		t.Fatalf("journal survived rollback: %v", err)
	}
}

func TestWriteVariantRollsBackWhenSourceDirCannotBeCreated(t *testing.T) {
	repo := t.TempDir()
	h := &Handler{Repo: repo}
	if err := os.MkdirAll(h.srcRoot(), 0o755); err != nil {
		t.Fatal(err)
	}
	for path, body := range map[string]string{
		h.indexPath(): "orig index", h.variantsPath(): "orig variants",
		filepath.Join(h.srcRoot(), "blocker"): "a file, not a directory",
	} {
		if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	source := filepath.Join(h.srcRoot(), "blocker", "draft", "index.tsx")
	err := h.writeVariant(h.journalPath(), h.indexPath(), h.variantsPath(), source,
		"orig index", "orig variants", "next index", "next variants", "draft")
	if err == nil {
		t.Fatal("expected writeVariant to fail")
	}
	if _, err := os.Stat(h.journalPath()); !os.IsNotExist(err) {
		t.Fatalf("stale journal left behind after a failed write: %v", err)
	}
	if body, _ := os.ReadFile(h.indexPath()); string(body) != "orig index" {
		t.Fatalf("index changed: %q", body)
	}
}

func TestPutRefusesToScaffoldAnUnregisteredID(t *testing.T) {
	repo := t.TempDir()
	h := &Handler{Auth: allowProfile{}, Repo: repo}
	if err := os.MkdirAll(h.srcRoot(), 0o755); err != nil {
		t.Fatal(err)
	}
	manifest := filepath.Join(h.packageRoot(), "manifest.json")
	if err := os.WriteFile(manifest, []byte(`{"animations":[{"id":"bubble-sort"}]}`), 0o644); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("PUT /api/authoring/animations/{id}", h.Put)
	empty := sourceRevision(nil)

	req := httptest.NewRequest(http.MethodPut, "/api/authoring/animations/new-thing",
		strings.NewReader(`{"source":"draft","baseHash":"`+empty+`"}`))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("unregistered scaffold status %d body %s", rec.Code, rec.Body.String())
	}
	if _, err := os.Stat(filepath.Join(h.srcRoot(), "new-thing")); !os.IsNotExist(err) {
		t.Fatalf("unregistered id was scaffolded: %v", err)
	}

	req = httptest.NewRequest(http.MethodPut, "/api/authoring/animations/bubble-sort",
		strings.NewReader(`{"source":"draft","baseHash":"`+empty+`"}`))
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("manifest id scaffold status %d body %s", rec.Code, rec.Body.String())
	}
}

// A journal left by a crashed AddVariant must not revert registry files that
// changed after the crash (for example a git pull before the next start).
func TestRecoverJournalKeepsFilesEditedAfterTheCrash(t *testing.T) {
	repo := t.TempDir()
	h := &Handler{Repo: repo}
	if err := os.MkdirAll(filepath.Join(h.srcRoot(), "draft"), 0o755); err != nil {
		t.Fatal(err)
	}
	source := filepath.Join(h.srcRoot(), "draft", "index.tsx")
	for path, body := range map[string]string{
		h.indexPath(): "pulled index", h.variantsPath(): "next variants", source: "draft",
	} {
		if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	raw, _ := json.Marshal(map[string]any{
		"version": 1, "indexFile": h.indexPath(), "variantsFile": h.variantsPath(),
		"sourceFile": source, "originalIndex": "orig index", "originalVariants": "orig variants",
		"nextIndexHash": contentHash("next index"), "nextVariantsHash": contentHash("next variants"),
		"sourceHash": contentHash("draft"),
	})
	if err := atomicWrite(h.journalPath(), raw); err != nil {
		t.Fatal(err)
	}
	h.recoverJournal()
	if body, _ := os.ReadFile(h.indexPath()); string(body) != "pulled index" {
		t.Fatalf("recovery overwrote a post-crash edit: %q", body)
	}
	if body, _ := os.ReadFile(h.variantsPath()); string(body) != "orig variants" {
		t.Fatalf("crashed variants write not rolled back: %q", body)
	}
	if _, err := os.Stat(source); !os.IsNotExist(err) {
		t.Fatalf("scaffolded source survived rollback: %v", err)
	}
}

const curatedBarrelFixture = `// AUTO-GENERATED by scripts/build-manifest.mjs — do not edit by hand.
import type { ProblemPlugin } from '@linear-anim/runtime';
import { bubbleSortPlugin } from './bubble-sort';
import curatedDefaultPlugin1 from './merge-sort';

export const curatedPluginModules: readonly ProblemPlugin<any, any>[] = [
  bubbleSortPlugin,
  curatedDefaultPlugin1,
];
`

// The curated registry moved from src/index.ts into the generated barrel; an
// AddVariant aimed at the old shape answered 500 every time.
func TestAddVariantRegistersInTheGeneratedCuratedBarrel(t *testing.T) {
	repo := t.TempDir()
	h := &Handler{Auth: allowProfile{}, Repo: repo}
	if err := os.MkdirAll(h.srcRoot(), 0o755); err != nil {
		t.Fatal(err)
	}
	for path, body := range map[string]string{
		filepath.Join(h.packageRoot(), "manifest.json"): `{"animations":[{"id":"bubble-sort"}]}`,
		h.variantsPath(): `{"variants":{}}`,
		h.indexPath():    curatedBarrelFixture,
	} {
		if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/authoring/problems/{id}/animations", h.AddVariant)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/authoring/problems/bubble-sort/animations",
		strings.NewReader(`{"animationId":"bubble-sort-two-pass","label":"Two pass"}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("AddVariant status %d body %s", rec.Code, rec.Body.String())
	}
	barrel, _ := os.ReadFile(h.indexPath())
	want := strings.NewReplacer(
		"import curatedDefaultPlugin1", "import { bubbleSortTwoPassPlugin } from './bubble-sort-two-pass';\nimport curatedDefaultPlugin1",
		"  curatedDefaultPlugin1,", "  bubbleSortTwoPassPlugin,\n  curatedDefaultPlugin1,",
	).Replace(curatedBarrelFixture)
	if string(barrel) != want {
		t.Fatalf("barrel =\n%s\nwant\n%s", barrel, want)
	}
	if variants, _ := os.ReadFile(h.variantsPath()); !strings.Contains(string(variants), `"bubble-sort-two-pass"`) {
		t.Fatalf("variant registry not updated: %s", variants)
	}
	if h.findSource("bubble-sort-two-pass") == "" {
		t.Fatal("variant source was not scaffolded")
	}
}

// Guards the real barrel against drifting from the shape insertIndex edits.
func TestInsertIndexAcceptsTheCheckedInCuratedBarrel(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "..", "..", "packages", "anim-animations", "src", "curated.generated.ts"))
	if os.IsNotExist(err) {
		t.Skip("animations package not present")
	}
	if err != nil {
		t.Fatal(err)
	}
	next, err := insertIndex(string(raw), "zz-draft", "zzDraftPlugin")
	if err != nil {
		t.Fatalf("insertIndex on the checked-in barrel: %v", err)
	}
	if !strings.Contains(next, "import { zzDraftPlugin } from './zz-draft';\n\nexport const") ||
		!strings.Contains(next, "  zzDraftPlugin,\n];") {
		t.Fatalf("draft not appended in directory order:\n%s", next)
	}
}
