package app

import (
	"fmt"
	"reflect"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// featureGated is implemented by every domain handler that owns a release flag.
type featureGated interface {
	SetFeatureGate(featureflags.Gate)
}

var (
	featureGatedType = reflect.TypeOf((*featureGated)(nil)).Elem()
	featureGateType  = reflect.TypeOf((*featureflags.Gate)(nil)).Elem()
)

// featureGateField is the field every gate-capable handler stores its gate in.
// verifyFeatureGates reads it by name because the handlers live in other
// packages and expose no getter.
const featureGateField = "flags"

// featureGatedHandlers lists the handlers on s that accept the process feature
// gate: every core module whose handler owns a release flag, the background
// workers that own one, and every extension module that does. A gate-capable
// Service field reached by none of these is caught by verifyFeatureGates
// rather than shipping ungated.
func (s *Service) featureGatedHandlers() []featureGated {
	var candidates []featureGated
	for _, mod := range s.coreModules() {
		if !mod.built() {
			continue
		}
		if gated, ok := mod.routes.(featureGated); ok {
			candidates = append(candidates, gated)
		}
	}
	wired := make([]featureGated, 0, len(candidates)+len(s.modules))
	for _, handler := range candidates {
		if handler == nil || reflect.ValueOf(handler).IsNil() {
			continue
		}
		wired = append(wired, handler)
	}
	for _, mod := range s.modules {
		if gated, ok := mod.(featureGated); ok {
			wired = append(wired, gated)
		}
	}
	return wired
}

// wireFeatureGates injects gate into every handler on s that owns a release
// flag, then proves none was missed.
func (s *Service) wireFeatureGates(gate featureflags.Gate) error {
	for _, handler := range s.featureGatedHandlers() {
		handler.SetFeatureGate(gate)
	}
	return s.verifyFeatureGates()
}

// verifyFeatureGates walks the Service's own fields and reports the first
// handler that can hold a feature gate (whether constructor-injected via
// WithFeatureGate or setter-injected via SetFeatureGate) but holds none.
func (s *Service) verifyFeatureGates() error {
	for _, entry := range structPointerFields(reflect.ValueOf(s).Elem()) {
		isSetterGated := entry.val.Type().Implements(featureGatedType)
		elem := entry.val.Elem()
		if elem.Kind() != reflect.Struct {
			continue
		}
		gate := elem.FieldByName(featureGateField)
		hasGateField := gate.IsValid() && gate.Type() == featureGateType
		if !isSetterGated && !hasGateField {
			continue
		}
		if !hasGateField {
			return fmt.Errorf(
				"feature gate wiring: %s (%s) accepts a feature gate but has no %q field of type featureflags.Gate, so the wiring cannot be verified",
				entry.name, entry.val.Type(), featureGateField)
		}
		if gate.IsNil() {
			return fmt.Errorf(
				"feature gate wiring: %s (%s) reached the service without a feature gate — it would serve its flag's catalog default forever; pass WithFeatureGate (or add it to coreModules/featureGatedHandlers)",
				entry.name, entry.val.Type())
		}
	}
	for _, mod := range s.modules {
		if _, ok := mod.(featureGated); !ok {
			continue
		}
		mv := reflect.ValueOf(mod)
		if mv.Kind() == reflect.Pointer {
			mv = mv.Elem()
		}
		if mv.Kind() != reflect.Struct {
			continue
		}
		gate := mv.FieldByName(featureGateField)
		if !gate.IsValid() || gate.Type() != featureGateType || gate.IsNil() {
			return fmt.Errorf("feature gate wiring: module %s reached the service without a wired %q field", mod.Name(), featureGateField)
		}
	}
	return nil
}

type structPointerField struct {
	name  string
	field reflect.StructField
	val   reflect.Value
}

func structPointerFields(v reflect.Value) []structPointerField {
	var out []structPointerField
	t := v.Type()
	for i := 0; i < t.NumField(); i++ {
		sf := t.Field(i)
		fv := v.Field(i)
		if sf.Anonymous && sf.Type.Kind() == reflect.Struct {
			out = append(out, structPointerFields(fv)...)
			continue
		}
		if sf.Type.Kind() != reflect.Pointer || fv.IsNil() {
			continue
		}
		out = append(out, structPointerField{name: sf.Name, field: sf, val: fv})
	}
	return out
}
