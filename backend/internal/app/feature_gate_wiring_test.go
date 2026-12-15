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
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/certifications"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/orbit"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/domains/learning/problemcanvas"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// wiringGate is a distinguishable Gate: the assertions below check that each
// handler ends up holding THIS gate, so a handler wired with some other value
// (or left on a catalog default) still fails.
type wiringGate struct{}

func (*wiringGate) FeatureEnabled(context.Context, featureflags.Key) bool { return true }

// freshHandlers installs a new, ungated handler in each gate-capable Service
// field. It is both the fixture builder and the way a single missed wire is
// simulated: putting a fresh handler back after wiring is exactly the state a
// handler that featureGatedHandlers misses leaves that field in.
var freshHandlers = map[string]func(*Service){
	"auth":            func(s *Service) { s.auth = &auth.Handler{} },
	"billing":         func(s *Service) { s.billing = &billing.Handler{} },
	"calendly":        func(s *Service) { s.calendly = &calendly.Handler{} },
	"certifications":  func(s *Service) { s.certifications = &certifications.Handler{} },
	"collab":          func(s *Service) { s.collab = &collab.Handler{} },
	"credential":      func(s *Service) { s.credential = &credential.Handler{} },
	"erp":             func(s *Service) { s.erp = &erpbridge.Handler{} },
	"feedback":        func(s *Service) { s.feedback = &feedback.Handler{} },
	"interview":       func(s *Service) { s.interview = &interview.Handler{} },
	"jobs":            func(s *Service) { s.jobs = &jobsBridge{} },
	"learning":        func(s *Service) { s.learning = &learning.Handler{} },
	"orbit":           func(s *Service) { s.orbit = &orbit.Handler{} },
	"prep":            func(s *Service) { s.prep = &prep.Handler{} },
	"problemCanvases": func(s *Service) { s.problemCanvases = &problemcanvas.Handler{} },
	"profiles":        func(s *Service) { s.profiles = &profile.Handler{} },
	"techskills":      func(s *Service) { s.techskills = &techskills.Handler{} },
	"reminders":       func(s *Service) { s.reminders = &reminders.ReminderHandler{} },
	"reviewDigest":    func(s *Service) { s.reviewDigest = &reminders.ReviewDigestWorker{} },
}

// gateCapableFields reads the gate-capable Service fields off the struct itself
// rather than a hand-kept list, so a NEW gated handler joins this guard the day
// it is added to Service.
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
	if len(names) == 0 {
		t.Fatal("no gate-capable fields found on Service — the reflection walk is broken, not the wiring")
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

// The verifier has to name a single missed handler, or the test above could pass
// on a walk that inspects nothing.
func TestVerifyFeatureGatesRejectsOneMissedHandler(t *testing.T) {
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
