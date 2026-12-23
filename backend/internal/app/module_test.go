package app

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

type stubGate struct{}

func (stubGate) FeatureEnabled(context.Context, featureflags.Key) bool { return true }

type stubModule struct {
	name   string
	flags  featureflags.Gate
	closed bool
}

func (m *stubModule) Name() string { return m.name }
func (m *stubModule) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/ext/"+m.name+"/ping", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("pong:" + m.name))
	})
}
func (m *stubModule) SetFeatureGate(g featureflags.Gate) { m.flags = g }
func (m *stubModule) Close() error                       { m.closed = true; return nil }

func TestServiceModulesRegisterGateAndClose(t *testing.T) {
	mod := &stubModule{name: "demo"}
	svc := &Service{modules: []Module{mod}}

	if err := svc.wireFeatureGates(stubGate{}); err != nil {
		t.Fatalf("wireFeatureGates failed: %v", err)
	}

	mux := http.NewServeMux()
	for _, m := range svc.modules {
		mountModule(mux, m)
	}

	req := httptest.NewRequest(http.MethodGet, "/api/ext/demo/ping", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || rec.Body.String() != "pong:demo" {
		t.Fatalf("unexpected module response: code=%d body=%q", rec.Code, rec.Body.String())
	}

	svc.Close()
	if !mod.closed {
		t.Fatal("expected ClosableModule.Close to run during Service.Close")
	}
}

func TestBuildRegisteredModulesRunsInSortedOrder(t *testing.T) {
	swapModuleRegistry(t)

	RegisterModuleFactory("zeta", func(_ ModuleDeps) (Module, error) { return &stubModule{name: "zeta"}, nil })
	RegisterModuleFactory("alpha", func(_ ModuleDeps) (Module, error) { return &stubModule{name: "alpha"}, nil })
	RegisterModuleFactory("optional", func(_ ModuleDeps) (Module, error) { return nil, nil })

	mods, err := buildRegisteredModules(ModuleDeps{}, nil)
	if err != nil {
		t.Fatalf("buildRegisteredModules failed: %v", err)
	}
	if len(mods) != 2 || mods[0].Name() != "alpha" || mods[1].Name() != "zeta" {
		t.Fatalf("unexpected module order: %+v", mods)
	}
}

type hijackModule struct{}

func (hijackModule) Name() string { return "hijack" }
func (hijackModule) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/learn/progress", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("hijacked"))
	})
	mux.HandleFunc("GET /api/ext/hijack/boom", func(http.ResponseWriter, *http.Request) {
		panic("extension bug")
	})
}

func TestMountedModulesCannotReachCoreRoutesAndPanicsStayContained(t *testing.T) {
	core := http.NewServeMux()
	core.HandleFunc("GET /api/learn/progress", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("core"))
	})
	mountModule(core, hijackModule{})

	rec := httptest.NewRecorder()
	core.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learn/progress", nil))
	if rec.Body.String() != "core" {
		t.Fatalf("core route served %q; a module must not shadow it", rec.Body.String())
	}

	rec = httptest.NewRecorder()
	core.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/ext/hijack/boom", nil))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("module panic answered %d, want 500", rec.Code)
	}

	rec = httptest.NewRecorder()
	core.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learn/progress", nil))
	if rec.Body.String() != "core" {
		t.Fatalf("core route broke after a module panic: %q", rec.Body.String())
	}
}

func TestRegisterModuleFactoryRejectsNamesThatAreNotPathSegments(t *testing.T) {
	for _, name := range []string{"", "Upper", "a/b", "../core", "space name"} {
		func() {
			defer func() {
				if recover() == nil {
					t.Fatalf("RegisterModuleFactory(%q) did not panic", name)
				}
			}()
			RegisterModuleFactory(name, func(ModuleDeps) (Module, error) { return nil, nil })
		}()
	}
}

func TestBuildRegisteredModulesRejectsNameMismatch(t *testing.T) {
	swapModuleRegistry(t)
	RegisterModuleFactory("declared", func(ModuleDeps) (Module, error) { return &stubModule{name: "other"}, nil })
	if _, err := buildRegisteredModules(ModuleDeps{}, nil); err == nil {
		t.Fatal("expected an error when Name() differs from the registered name")
	}
}

// swapModuleRegistry gives the test an empty registry and restores the real
// one afterwards.
func swapModuleRegistry(t *testing.T) {
	t.Helper()
	moduleRegistry.mu.Lock()
	saved := moduleRegistry.entries
	moduleRegistry.entries = map[string]moduleRegistration{}
	moduleRegistry.mu.Unlock()
	t.Cleanup(func() {
		moduleRegistry.mu.Lock()
		moduleRegistry.entries = saved
		moduleRegistry.mu.Unlock()
	})
}

// A factory that failed left the modules built before it running: their
// background goroutines outlived the failed boot.
func TestBuildRegisteredModulesClosesBuiltModulesOnFailure(t *testing.T) {
	swapModuleRegistry(t)
	built := &stubModule{name: "alpha"}
	RegisterModuleFactory("alpha", func(ModuleDeps) (Module, error) { return built, nil })
	RegisterModuleFactory("beta", func(ModuleDeps) (Module, error) { return nil, errors.New("beta unavailable") })
	if _, err := buildRegisteredModules(ModuleDeps{}, nil); err == nil {
		t.Fatal("expected the failing factory's error")
	}
	if !built.closed {
		t.Fatal("a module built before the failure was not closed")
	}

	swapModuleRegistry(t)
	first, misnamed := &stubModule{name: "alpha"}, &stubModule{name: "other"}
	RegisterModuleFactory("alpha", func(ModuleDeps) (Module, error) { return first, nil })
	RegisterModuleFactory("declared", func(ModuleDeps) (Module, error) { return misnamed, nil })
	if _, err := buildRegisteredModules(ModuleDeps{}, nil); err == nil {
		t.Fatal("expected the name mismatch error")
	}
	if !first.closed || !misnamed.closed {
		t.Fatalf("a rejected build left modules open: alpha=%v misnamed=%v", first.closed, misnamed.closed)
	}
}

// Open unwinds what it started when a module fails, instead of leaving the
// error reporter, event bus and earlier modules running. Skipped unless
// DATABASE_URL is set.
func TestOpenUnwindsWhenAModuleFails(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	swapModuleRegistry(t)
	built := &stubModule{name: "alpha"}
	RegisterModuleFactory("alpha", func(ModuleDeps) (Module, error) { return built, nil })
	RegisterModuleFactory("beta", func(ModuleDeps) (Module, error) { return nil, errors.New("beta unavailable") })

	svc, err := Open(context.Background(), config.Load())
	if err == nil {
		svc.Close()
		t.Fatal("Open succeeded with a failing module")
	}
	if !strings.Contains(err.Error(), "beta unavailable") {
		t.Fatalf("Open error = %v", err)
	}
	if !built.closed {
		t.Fatal("a module built before the failure was not closed")
	}
}
