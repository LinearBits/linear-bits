package app

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// registerSwitchFlags registers the ext_* switches a test's modules use.
// Registration is idempotent, so reruns in one process are safe.
func registerSwitchFlags(t *testing.T, keys ...featureflags.Key) {
	t.Helper()
	for _, key := range keys {
		featureflags.MustRegisterExtensionFlag(featureflags.Definition{Key: key, Label: string(key)})
	}
}

func status(t *testing.T, mux *http.ServeMux, path string) int {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec.Code
}

// A switched-off module is absent: its routes 404, its health probe still
// answers, and ModuleDeps.Enabled reports false for its event handlers and
// workers. The switch follows the module's own flag, the switch of every
// extension module it requires, and the flag of every core module it requires.
func TestModuleSwitchFollowsItsFlagAndEveryRequirement(t *testing.T) {
	swapModuleRegistry(t)
	registerSwitchFlags(t, "ext_contacts_enabled", "ext_invoices_enabled")
	var invoicesDeps ModuleDeps
	RegisterModule(ModuleSpec{
		Name: "contacts", Flag: "ext_contacts_enabled",
		Factory: func(ModuleDeps) (Module, error) { return &stubModule{name: "contacts"}, nil },
	})
	RegisterModule(ModuleSpec{
		Name: "invoices", Category: "Operations", Flag: "ext_invoices_enabled", Requires: []string{"contacts", "billing"},
		Factory: func(deps ModuleDeps) (Module, error) {
			invoicesDeps = deps
			return &healthStub{stubModule: stubModule{name: "invoices"}}, nil
		},
	})
	gate := featureflags.StaticGate{"ext_contacts_enabled": true, "ext_invoices_enabled": true, featureflags.Billing: true}
	set, err := buildModules(ModuleDeps{Gate: gate}, map[string]bool{"billing": true}, nil)
	if err != nil {
		t.Fatalf("buildModules: %v", err)
	}
	if got := invoicesDeps.Required("contacts"); got == nil || got.Name() != "contacts" {
		t.Fatalf("Required(contacts) = %v, want the mounted contacts module", got)
	}
	if invoicesDeps.Required("billing") != nil || invoicesDeps.Required("notes") != nil {
		t.Fatal("Required must answer only for required extension modules")
	}
	svc := &Service{modules: set.modules, moduleGates: set.gates}
	mux := http.NewServeMux()
	for _, mod := range svc.modules {
		mountGatedModule(mux, mod, svc.moduleGates[mod.Name()])
	}
	ctx := context.Background()

	for name, off := range map[string]featureflags.Key{
		"own flag":             "ext_invoices_enabled",
		"required module":      "ext_contacts_enabled",
		"required core module": featureflags.Billing,
	} {
		gate[off] = false
		if code := status(t, mux, "/api/ext/invoices/ping"); code != http.StatusNotFound {
			t.Errorf("%s off: route answered %d, want 404", name, code)
		}
		if invoicesDeps.Enabled(ctx) {
			t.Errorf("%s off: ModuleDeps.Enabled stayed true", name)
		}
		if code := status(t, mux, "/api/ext/invoices/_health"); code != http.StatusOK {
			t.Errorf("%s off: health probe answered %d, want 200", name, code)
		}
		gate[off] = true
	}
	if code := status(t, mux, "/api/ext/invoices/ping"); code != http.StatusOK || !invoicesDeps.Enabled(ctx) {
		t.Fatalf("all switches on: route %d, Enabled %v", code, invoicesDeps.Enabled(ctx))
	}

	byName := map[string]ModuleStatus{}
	for _, st := range svc.InspectModules(ctx) {
		byName[st.Name] = st
	}
	invoices := byName["invoices"]
	if invoices.Category != "Operations" || invoices.Flag != "ext_invoices_enabled" || !invoices.Mounted ||
		invoices.Enabled == nil || !*invoices.Enabled || invoices.Healthy == nil || !*invoices.Healthy {
		t.Fatalf("invoices status = %+v", invoices)
	}
	if byName["contacts"].Category != defaultModuleCategory {
		t.Fatalf("contacts category = %q, want %q", byName["contacts"].Category, defaultModuleCategory)
	}
}

func TestOpenRefusesAModuleSwitchThatIsNotARegisteredFlag(t *testing.T) {
	swapModuleRegistry(t)
	ran := false
	RegisterModule(ModuleSpec{
		Name: "invoices", Flag: "ext_invoces_enabled",
		Factory: func(ModuleDeps) (Module, error) { ran = true; return nil, nil },
	})
	_, err := buildModules(ModuleDeps{}, nil, nil)
	if err == nil || !strings.Contains(err.Error(), `flag "ext_invoces_enabled" is not a registered feature flag`) {
		t.Fatalf("err = %v, want unregistered flag", err)
	}
	if ran {
		t.Fatal("the factory ran before the flag check")
	}
}

// Operators need to see a module that did not mount, and why, most of all
// when it is missing.
func TestInspectModulesListsSkippedModulesWithTheReason(t *testing.T) {
	swapModuleRegistry(t)
	var calls []string
	registerStub(&calls, "notes")
	RegisterModule(ModuleSpec{
		Name: "mailer", Category: "Engagement",
		Factory: func(ModuleDeps) (Module, error) { return nil, nil },
	})
	registerStub(&calls, "digest", "reminders")
	set, err := buildModules(ModuleDeps{}, map[string]bool{"reminders": false}, nil)
	if err != nil {
		t.Fatalf("buildModules: %v", err)
	}
	svc := &Service{modules: set.modules, moduleGates: set.gates, skippedModules: set.skipped}
	got := map[string]ModuleStatus{}
	for _, st := range svc.InspectModules(context.Background()) {
		got[st.Name] = st
	}
	if !got["notes"].Mounted || got["notes"].SkipReason != "" {
		t.Fatalf("notes = %+v", got["notes"])
	}
	if mailer := got["mailer"]; mailer.Mounted || mailer.Category != "Engagement" || !strings.Contains(mailer.SkipReason, "not configured") {
		t.Fatalf("mailer = %+v", mailer)
	}
	if digest := got["digest"]; digest.Mounted || digest.SkipReason != `requires "reminders", which is not mounted` ||
		strings.Join(digest.Requires, ",") != "reminders" {
		t.Fatalf("digest = %+v", digest)
	}

	svc.reminders = nil
	for _, core := range svc.InspectCoreModules() {
		if core.Name == "reminders" && strings.Join(core.RequiredBy, ",") != "digest" {
			t.Fatalf("an unmounted core module must still list its dependents: %+v", core)
		}
	}
}

type healthStub struct{ stubModule }

func (*healthStub) CheckHealth(context.Context) error { return nil }

type panickyHealth struct{ stubModule }

func (*panickyHealth) CheckHealth(context.Context) error { panic("nil map in health check") }

type stuckHealth struct {
	stubModule
	release chan struct{}
}

func (m *stuckHealth) CheckHealth(context.Context) error { <-m.release; return nil }

// A health check runs in its own goroutine, where net/http's recovery does not
// reach: a panic must mark the module unhealthy, not crash the API. A check
// that ignores its context must not hold readiness past the timeout.
func TestInspectModulesSurvivesPanickingAndStuckHealthChecks(t *testing.T) {
	saved := moduleHealthTimeout
	moduleHealthTimeout = 50 * time.Millisecond
	t.Cleanup(func() { moduleHealthTimeout = saved })
	stuck := &stuckHealth{stubModule: stubModule{name: "stuck"}, release: make(chan struct{})}
	t.Cleanup(func() { close(stuck.release) })
	svc := &Service{modules: []Module{
		&panickyHealth{stubModule: stubModule{name: "panicky"}},
		stuck,
		&healthStub{stubModule: stubModule{name: "fine"}},
	}}

	start := time.Now()
	statuses := svc.InspectModules(context.Background())
	if elapsed := time.Since(start); elapsed > time.Second {
		t.Fatalf("InspectModules waited %v for a stuck check", elapsed)
	}
	for _, st := range statuses {
		wantHealthy := st.Name == "fine"
		if st.Healthy == nil || *st.Healthy != wantHealthy {
			t.Errorf("%s healthy = %v, want %v", st.Name, st.Healthy, wantHealthy)
		}
	}
}

type wildcardModule struct{ stubModule }

func (m *wildcardModule) Register(mux *http.ServeMux) {
	mux.HandleFunc("/api/ext/"+m.name+"/{id}", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("module code ran"))
	})
}

// Only a GET or HEAD of the module's real health route passes a switched-off
// module's gate. Another method, or a module wildcard that matches the
// "_health" segment, must not reach module code.
func TestSwitchedOffModuleAdmitsOnlyItsRealHealthProbe(t *testing.T) {
	off := func(context.Context) bool { return false }
	mux := http.NewServeMux()
	mountGatedModule(mux, &healthStub{stubModule: stubModule{name: "notes"}}, off)
	mountGatedModule(mux, &wildcardModule{stubModule: stubModule{name: "wild"}}, off)

	for _, tc := range []struct {
		method, path string
		want         int
	}{
		{http.MethodGet, "/api/ext/notes/_health", http.StatusOK},
		{http.MethodHead, "/api/ext/notes/_health", http.StatusOK},
		{http.MethodPost, "/api/ext/notes/_health", http.StatusNotFound},
		{http.MethodGet, "/api/ext/notes/ping", http.StatusNotFound},
		{http.MethodGet, "/api/ext/wild/_health", http.StatusNotFound},
		{http.MethodDelete, "/api/ext/wild/%5Fhealth", http.StatusNotFound},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, nil))
		if rec.Code != tc.want || strings.Contains(rec.Body.String(), "module code ran") {
			t.Errorf("%s %s = %d %q, want %d without module code", tc.method, tc.path, rec.Code, rec.Body.String(), tc.want)
		}
	}
}

func TestRegisterModuleWithFlagDefAutoRegistersSwitch(t *testing.T) {
	swapModuleRegistry(t)
	RegisterModule(ModuleSpec{
		Name:     "flagdef-sample",
		Category: "Learning",
		FlagDef: &featureflags.Definition{
			Key:            "ext_flagdef_sample_enabled",
			Label:          "FlagDef Sample",
			Description:    "Auto-registered switch",
			DefaultEnabled: true,
		},
		Factory: func(ModuleDeps) (Module, error) {
			return &stubModule{name: "flagdef-sample"}, nil
		},
	})
	set, err := buildModules(ModuleDeps{
		Gate: featureflags.StaticGate{"ext_flagdef_sample_enabled": true},
	}, nil, nil)
	if err != nil {
		t.Fatalf("buildModules: %v", err)
	}
	if _, ok := set.gates["flagdef-sample"]; !ok {
		t.Fatal("expected flagdef-sample gate to be built from auto-registered FlagDef")
	}
}
