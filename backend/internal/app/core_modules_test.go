package app

import (
	"net/http"
	"reflect"
	"strings"
	"testing"
	"unsafe"
)

var routeRegistrarType = reflect.TypeOf((*routeRegistrar)(nil)).Elem()

// serviceWithEveryRouteHandler fills every Service field whose type can mount
// routes with a fresh zero handler and returns the field name of each.
func serviceWithEveryRouteHandler(t *testing.T) (*Service, map[uintptr]string) {
	t.Helper()
	svc := &Service{}
	byPointer := map[uintptr]string{}
	var walk func(reflect.Value)
	walk = func(value reflect.Value) {
		fields := value.Type()
		for i := 0; i < fields.NumField(); i++ {
			field := fields.Field(i)
			slot := value.Field(i)
			if field.Anonymous && field.Type.Kind() == reflect.Struct {
				walk(slot)
				continue
			}
			if field.Type.Kind() != reflect.Pointer || !field.Type.Implements(routeRegistrarType) {
				continue
			}
			handler := reflect.New(field.Type.Elem())
			reflect.NewAt(slot.Type(), unsafe.Pointer(slot.UnsafeAddr())).Elem().Set(handler)
			byPointer[handler.Pointer()] = field.Name
		}
	}
	walk(reflect.ValueOf(svc).Elem())
	if len(byPointer) == 0 {
		t.Fatal("no route-capable fields found on Service — the reflection walk is broken")
	}
	return svc, byPointer
}

// A subsystem added to Service but not to coreModules would build, wire, and
// then never mount: its routes would 404 with nothing to say why.
func TestEveryRouteHandlerOnServiceIsACoreModule(t *testing.T) {
	svc, fields := serviceWithEveryRouteHandler(t)
	listed := map[string]bool{}
	for _, mod := range svc.coreModules() {
		if !mod.built() {
			continue
		}
		if name, ok := fields[reflect.ValueOf(mod.routes).Pointer()]; ok {
			listed[name] = true
		}
	}
	for _, name := range fields {
		if !listed[name] {
			t.Errorf("Service.%s can mount routes but no coreModules entry mounts it", name)
		}
	}
}

func TestCoreModuleCatalogNamesAreValidUniqueAndCategorized(t *testing.T) {
	seen := map[string]bool{}
	for _, mod := range (&Service{}).coreModules() {
		if !moduleNamePattern.MatchString(mod.name) {
			t.Errorf("core module %q: name must be lowercase letters, digits, - or _", mod.name)
		}
		if seen[mod.name] {
			t.Errorf("core module %q is listed twice", mod.name)
		}
		seen[mod.name] = true
		if strings.TrimSpace(mod.category) == "" {
			t.Errorf("core module %q has no category", mod.name)
		}
	}
}

func TestMountedCoreModulesReportsAbsentOptionalSubsystems(t *testing.T) {
	svc, _ := serviceWithEveryRouteHandler(t)
	svc.collab = nil
	mounted := svc.mountedCoreModules()
	if !mounted["billing"] || mounted["collab"] {
		t.Fatalf("mounted = %v", mounted)
	}
	if _, listed := mounted["collab"]; !listed {
		t.Fatal("an absent core module must still be listed, so extensions can require it by name")
	}
}

func TestExtensionModulesCanRequireCoreModules(t *testing.T) {
	swapModuleRegistry(t)
	var calls []string
	registerStub(&calls, "invoices", "billing")
	registerStub(&calls, "reports", "invoices")
	registerStub(&calls, "digest", "collab")
	mods, err := buildRegisteredModules(ModuleDeps{}, map[string]bool{"billing": true, "collab": false})
	if err != nil {
		t.Fatalf("buildRegisteredModules: %v", err)
	}
	if got := moduleNames(mods); got != "invoices,reports" {
		t.Fatalf("mounted = %s, want invoices,reports (digest needs the unmounted collab module)", got)
	}
	if got := strings.Join(calls, ","); got != "invoices,reports" {
		t.Fatalf("factories run = %s; a factory whose core requirement is unmounted must not run", got)
	}
}

func TestExtensionModulesCannotTakeACoreModuleName(t *testing.T) {
	swapModuleRegistry(t)
	var calls []string
	registerStub(&calls, "jobs")
	_, err := buildRegisteredModules(ModuleDeps{}, map[string]bool{"jobs": true})
	if err == nil || !strings.Contains(err.Error(), "belongs to a core module") {
		t.Fatalf("err = %v, want core name collision", err)
	}
	if len(calls) != 0 {
		t.Fatalf("factories ran before the name check: %v", calls)
	}
}

func TestInspectCoreModulesReportsMountStateGatesAndDependents(t *testing.T) {
	swapModuleRegistry(t)
	var calls []string
	invoices := registerStub(&calls, "invoices", "billing")
	svc, _ := serviceWithEveryRouteHandler(t)
	svc.collab = nil
	svc.modules = []Module{invoices}

	byName := map[string]CoreModuleStatus{}
	for _, st := range svc.InspectCoreModules() {
		byName[st.Name] = st
	}
	billing := byName["billing"]
	if !billing.Mounted || !billing.FeatureGated || strings.Join(billing.RequiredBy, ",") != "invoices" {
		t.Fatalf("billing = %+v", billing)
	}
	collab := byName["collab"]
	if collab.Mounted || !collab.Optional || collab.FeatureGated {
		t.Fatalf("collab = %+v", collab)
	}
	if billing.Category != CategoryCommerce || billing.RequiredBy == nil {
		t.Fatalf("billing = %+v", billing)
	}
}

// ERP's bridge handler is built on every deployment so its status routes can
// say ERP is not mounted, but without the runtime the catalog and module
// requirements must still see the module as absent.
func TestERPWithoutARuntimeRegistersRoutesButIsNotMounted(t *testing.T) {
	svc, _ := serviceWithEveryRouteHandler(t)
	var erpModule coreModule
	for _, mod := range svc.coreModules() {
		if mod.name == "erp" {
			erpModule = mod
		}
	}
	if !erpModule.built() || erpModule.mounted() {
		t.Fatalf("erp without a runtime: built=%v mounted=%v, want built and not mounted", erpModule.built(), erpModule.mounted())
	}
	if svc.mountedCoreModules()["erp"] {
		t.Fatal("a module requiring erp would mount without the ERP runtime")
	}

	svc.Register(http.NewServeMux())
	registered := map[string]bool{}
	for _, route := range svc.Routes() {
		registered[route.Pattern] = true
	}
	for _, pattern := range []string{"GET /api/erp/status", "GET /api/erp/admin/overview", "GET /api/erp/workspaces"} {
		if !registered[pattern] {
			t.Errorf("%s is not registered without the ERP runtime; it would 404", pattern)
		}
	}
}
