package app

import (
	"context"
	"go/ast"
	"go/parser"
	"go/token"
	"reflect"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// wiringGate is a distinguishable Gate: the assertions below check that each
// handler ends up holding THIS gate, so a handler wired with some other value
// (or left on a catalog default) still fails.
type wiringGate struct{}

func (*wiringGate) FeatureEnabled(context.Context, featureflags.Key) bool { return true }

// freshHandlers installs a new, ungated handler in each setter-gated Service
// field. All core Service handlers now receive their feature gate at
// construction time, so this map is empty until a setter-gated field exists.
var freshHandlers = map[string]func(*Service){}

// gateCapableFields reads the setter-gated Service fields off the struct itself
// rather than a hand-kept list, so a NEW setter-gated handler joins this guard
// the day it is added to Service.
func gateCapableFields(t *testing.T) []string {
	t.Helper()
	fields := reflect.TypeOf(Service{})
	var names []string
	for i := 0; i < fields.NumField(); i++ {
		field := fields.Field(i)
		if field.Type.Kind() == reflect.Pointer && field.Type.Implements(featureGatedType) {
			names = append(names, field.Name)
		}
	}
	return names
}

// ungatedService returns a Service whose every gate-capable field holds a fresh
// handler with no gate. It fails if the struct grew a gate-capable field that
// freshHandlers does not build, so the guard cannot quietly stop covering one.
func ungatedService(t *testing.T) *Service {
	t.Helper()
	svc := &Service{}
	for _, build := range freshHandlers {
		build(svc)
	}
	value := reflect.ValueOf(svc).Elem()
	for _, name := range gateCapableFields(t) {
		if value.FieldByName(name).IsNil() {
			t.Fatalf("Service.%s accepts a feature gate but freshHandlers does not build it — add it there so the wiring guard covers it", name)
		}
	}
	return svc
}

// storedGate reads a handler's gate the way verifyFeatureGates does.
func storedGate(t *testing.T, svc *Service, field string) reflect.Value {
	t.Helper()
	handler := reflect.ValueOf(svc).Elem().FieldByName(field)
	if !handler.IsValid() || handler.IsNil() {
		t.Fatalf("Service.%s is nil", field)
	}
	gate := handler.Elem().FieldByName(featureGateField)
	if !gate.IsValid() {
		t.Fatalf("Service.%s has no %q field", field, featureGateField)
	}
	return gate
}

// The composition root must hand its flag service to EVERY handler that owns a
// release flag. A handler left out does not fail loudly: featureflags.Enabled
// falls back to the catalog default on a nil gate, so a default-ON flag becomes
// un-killable and the miss is invisible — which is how scheduling shipped
// ungated in the first place.
func TestEveryGateCapableHandlerIsWired(t *testing.T) {
	svc := ungatedService(t)
	gate := &wiringGate{}

	if err := svc.wireFeatureGates(gate); err != nil {
		t.Fatalf("wireFeatureGates: %v", err)
	}

	for _, name := range gateCapableFields(t) {
		stored := storedGate(t, svc, name)
		if stored.IsNil() {
			t.Fatalf("Service.%s was left without a feature gate — add it to coreModules (or featureGatedHandlers for a worker)", name)
		}
		if got := stored.Elem().Type(); got != reflect.TypeOf(gate) {
			t.Fatalf("Service.%s holds a %s, want the process gate %s", name, got, reflect.TypeOf(gate))
		}
	}
}

// TestVerifyFeatureGatesRejectsOneMissedHandler checks that verifyFeatureGates
// rejects any setter-gated Service field or extension module left without a gate.
func TestVerifyFeatureGatesRejectsOneMissedHandler(t *testing.T) {
	t.Run("extension-module", func(t *testing.T) {
		svc := &Service{modules: []Module{&stubModule{name: "ungated"}}}
		err := svc.verifyFeatureGates()
		if err == nil {
			t.Fatal("verifyFeatureGates accepted an extension module with no feature gate")
		}
		if !strings.Contains(err.Error(), "ungated") {
			t.Fatalf("error does not name the ungated module: %v", err)
		}
	})
	for _, name := range gateCapableFields(t) {
		t.Run(name, func(t *testing.T) {
			svc := ungatedService(t)
			if err := svc.wireFeatureGates(&wiringGate{}); err != nil {
				t.Fatalf("wireFeatureGates: %v", err)
			}
			// Put this one handler back in its unwired state, as
			// featureGatedHandlers missing it would.
			freshHandlers[name](svc)

			err := svc.verifyFeatureGates()
			if err == nil {
				t.Fatalf("verifyFeatureGates accepted a Service whose %s handler holds no gate", name)
			}
			if !strings.Contains(err.Error(), name) {
				t.Fatalf("error does not name the ungated handler %s: %v", name, err)
			}
		})
	}
}

// Open is the only production caller of the wiring, and Open needs Postgres, so
// no unit test can watch it run. This reads the composition root instead: the
// modern shape of the "forgot SetFeatureGate" bug is deleting this call, or
// wiring one handler by hand outside the verified list.
func TestOpenWiresFeatureGates(t *testing.T) {
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, "service.go", nil, 0)
	if err != nil {
		t.Fatalf("parse service.go: %v", err)
	}

	var open *ast.FuncDecl
	for _, decl := range file.Decls {
		if fn, ok := decl.(*ast.FuncDecl); ok && fn.Recv == nil && fn.Name.Name == "Open" {
			open = fn
		}
	}
	if open == nil {
		t.Fatal("service.go has no func Open — this guard is anchored to the wrong file")
	}

	called := map[string]bool{}
	ast.Inspect(open.Body, func(n ast.Node) bool {
		if call, ok := n.(*ast.CallExpr); ok {
			if sel, ok := call.Fun.(*ast.SelectorExpr); ok {
				called[sel.Sel.Name] = true
			}
		}
		return true
	})
	if !called["wireFeatureGates"] {
		t.Fatal("Open no longer calls wireFeatureGates: handlers would reach the mux with a nil gate and serve their flags' catalog defaults forever")
	}
	if called["SetFeatureGate"] {
		t.Fatal("Open wires a feature gate by hand; reach every gate through featureGatedHandlers so verifyFeatureGates covers it")
	}
}

// TestVerifyFeatureGatesRejectsUngatedConstructorHandlers proves that
// constructor-injected handlers (which do not implement SetFeatureGate) are
// still verified by verifyFeatureGates when their flags field is left nil.
func TestVerifyFeatureGatesRejectsUngatedConstructorHandlers(t *testing.T) {
	cases := []struct {
		name  string
		build func() *Service
	}{
		{name: "auth", build: func() *Service { return &Service{auth: &auth.Handler{}} }},
		{name: "calendly", build: func() *Service { return &Service{calendly: &calendly.Handler{}} }},
		{name: "learning", build: func() *Service { return &Service{learning: &learning.Handler{}} }},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := tc.build().verifyFeatureGates()
			if err == nil {
				t.Fatalf("verifyFeatureGates accepted %s with nil flags field", tc.name)
			}
			if !strings.Contains(err.Error(), tc.name) {
				t.Fatalf("error does not name %s: %v", tc.name, err)
			}
		})
	}
}

// Mail-dependent handlers are nil when mail is unconfigured. That is an absent
// feature, not an ungated one, so wiring must skip them rather than panic on a
// nil receiver or refuse to boot.
func TestWiringToleratesAbsentMailHandlers(t *testing.T) {
	svc := ungatedService(t)
	svc.reminders = nil
	svc.reviewDigest = nil

	if err := svc.wireFeatureGates(&wiringGate{}); err != nil {
		t.Fatalf("wireFeatureGates with mail unconfigured: %v", err)
	}
}
