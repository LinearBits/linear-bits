package app

import (
	"strings"
	"testing"
)

// registerStub registers a stub module and records, in calls, every factory
// that ran.
func registerStub(calls *[]string, name string, requires ...string) *stubModule {
	mod := &stubModule{name: name}
	RegisterModuleFactory(name, func(ModuleDeps) (Module, error) {
		*calls = append(*calls, name)
		return mod, nil
	}, requires...)
	return mod
}

func moduleNames(mods []Module) string {
	names := make([]string, 0, len(mods))
	for _, mod := range mods {
		names = append(names, mod.Name())
	}
	return strings.Join(names, ",")
}

func TestBuildRegisteredModulesRunsFactoriesAfterTheirRequirements(t *testing.T) {
	swapModuleRegistry(t)
	var calls []string
	registerStub(&calls, "alpha", "zeta")
	registerStub(&calls, "beta")
	registerStub(&calls, "zeta", "beta")
	mods, err := buildRegisteredModules(ModuleDeps{}, nil)
	if err != nil {
		t.Fatalf("buildRegisteredModules: %v", err)
	}
	if got := moduleNames(mods); got != "beta,zeta,alpha" {
		t.Fatalf("order = %s, want beta,zeta,alpha", got)
	}
	if got := strings.Join(calls, ","); got != "beta,zeta,alpha" {
		t.Fatalf("factory order = %s, want beta,zeta,alpha", got)
	}
}

// A dependent factory must not run at all when a requirement is unmounted:
// a factory that ran could already have subscribed to the event bus.
func TestBuildRegisteredModulesNeverRunsAFactoryWhoseRequirementIsUnmounted(t *testing.T) {
	swapModuleRegistry(t)
	var calls []string
	RegisterModuleFactory("billing", func(ModuleDeps) (Module, error) {
		calls = append(calls, "billing")
		return nil, nil
	})
	registerStub(&calls, "invoices", "billing")
	registerStub(&calls, "reports", "invoices")
	registerStub(&calls, "notes")
	mods, err := buildRegisteredModules(ModuleDeps{}, nil)
	if err != nil {
		t.Fatalf("buildRegisteredModules: %v", err)
	}
	if got := moduleNames(mods); got != "notes" {
		t.Fatalf("mounted = %s, want notes", got)
	}
	if got := strings.Join(calls, ","); got != "billing,notes" {
		t.Fatalf("factories run = %s, want billing,notes", got)
	}
}

func TestBuildRegisteredModulesRejectsUnknownAndCyclicRequirementsBeforeRunningFactories(t *testing.T) {
	swapModuleRegistry(t)
	var calls []string
	registerStub(&calls, "invoices", "biling")
	registerStub(&calls, "notes")
	if _, err := buildRegisteredModules(ModuleDeps{}, nil); err == nil || !strings.Contains(err.Error(), `requires "biling", which is not registered`) {
		t.Fatalf("err = %v, want unregistered requirement", err)
	}

	swapModuleRegistry(t)
	registerStub(&calls, "alpha", "beta")
	registerStub(&calls, "beta", "gamma")
	registerStub(&calls, "gamma", "beta")
	_, err := buildRegisteredModules(ModuleDeps{}, nil)
	if err == nil || !strings.Contains(err.Error(), "requires form a cycle (beta → gamma → beta)") {
		t.Fatalf("err = %v, want cycle", err)
	}
	if len(calls) != 0 {
		t.Fatalf("factories ran before the requirement check: %v", calls)
	}
}

func TestRegisterModuleFactoryRejectsInvalidRequirements(t *testing.T) {
	swapModuleRegistry(t)
	for _, requires := range [][]string{{"solo"}, {"Bad Name"}} {
		func() {
			defer func() {
				if recover() == nil {
					t.Fatalf("requires %q did not panic", requires)
				}
			}()
			RegisterModuleFactory("solo", func(ModuleDeps) (Module, error) { return nil, nil }, requires...)
		}()
	}
}

func TestInspectModulesReportsRegisteredRequirements(t *testing.T) {
	swapModuleRegistry(t)
	var calls []string
	registerStub(&calls, "billing")
	invoices := registerStub(&calls, "invoices", "billing")
	s := &Service{modules: []Module{invoices}}
	status := s.InspectModules(t.Context())
	if len(status) != 1 || strings.Join(status[0].Requires, ",") != "billing" {
		t.Fatalf("status = %+v", status)
	}
}
