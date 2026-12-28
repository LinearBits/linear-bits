package app

import (
	"context"
	"fmt"
	"log/slog"
	"slices"
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/extcontract"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// skippedModule is a registered module that is not mounted, and why.
type skippedModule struct {
	name   string
	reason string
}

// moduleSet is what Open keeps from building the registered modules.
type moduleSet struct {
	modules []Module
	// gates holds each mounted module's switch, as handed to it in
	// ModuleDeps.Enabled.
	gates   map[string]func(context.Context) bool
	skipped []skippedModule
}

// buildRegisteredModules returns the mounted modules of buildModules.
func buildRegisteredModules(deps ModuleDeps, core map[string]bool) ([]Module, error) {
	set, err := buildModules(deps, core, nil)
	return set.modules, err
}

// buildModules runs every factory, each after the factories of the modules it
// requires and otherwise in name order. core maps each core module name to
// whether it is mounted on this deployment. A factory whose required module
// (extension or core) is not mounted is skipped without running. When one
// fails, the modules already built are closed before the error returns.
// buildModules mounts the registered modules. A PrivacyModule's plan joins
// plan, or is only validated when plan is nil.
func buildModules(deps ModuleDeps, core map[string]bool, plan *privacy.Registry) (moduleSet, error) {
	if err := featureflags.ValidateExtensionFlags(); err != nil {
		return moduleSet{}, err
	}
	resolvedDeps := deps.withDefaults()
	factories, err := orderRegistrationsByRequires(registeredModuleFactories(), core)
	if err != nil {
		return moduleSet{}, err
	}
	set := moduleSet{
		modules: make([]Module, 0, len(factories)),
		gates:   make(map[string]func(context.Context) bool, len(factories)),
	}
	fail := func(err error, built ...Module) (moduleSet, error) {
		closeModules(append(set.modules, built...))
		return moduleSet{}, err
	}
	mounted := make(map[string]bool, len(factories)+len(core))
	for name, up := range core {
		mounted[name] = up
	}
	byName := make(map[string]Module, len(factories))
	coreFlags := coreModuleFlags()
	for _, reg := range factories {
		if missing := firstUnmounted(reg.requires, mounted); missing != "" {
			slog.Warn("app: module skipped; a required module is not mounted", "module", reg.name, "requires", missing)
			set.skipped = append(set.skipped, skippedModule{name: reg.name, reason: fmt.Sprintf("requires %q, which is not mounted", missing)})
			continue
		}
		gate := moduleGate(resolvedDeps.Gate, reg, set.gates, coreFlags)
		modDeps := resolvedDeps
		modDeps.Enabled = gate
		requires := reg.requires
		modDeps.Required = func(name string) Module {
			if !slices.Contains(requires, name) {
				return nil
			}
			return byName[name]
		}
		mod, err := reg.factory(modDeps)
		if err != nil {
			return fail(fmt.Errorf("init module %s: %w", reg.name, err))
		}
		if mod == nil {
			set.skipped = append(set.skipped, skippedModule{name: reg.name, reason: "not configured: its factory returned no module"})
			continue
		}
		if mod.Name() != reg.name {
			return fail(fmt.Errorf("init module %s: Name() returned %q; it must match the registered name", reg.name, mod.Name()), mod)
		}
		if pm, ok := mod.(PrivacyModule); ok {
			modulePlan, err := modulePrivacyPlan(reg.name, pm)
			if err == nil && plan != nil {
				err = plan.Register(modulePlan)
			}
			if err != nil {
				return fail(fmt.Errorf("init module %s privacy: %w", reg.name, err), mod)
			}
		}
		set.modules = append(set.modules, mod)
		set.gates[reg.name] = gate
		byName[reg.name] = mod
		mounted[reg.name] = true
	}
	return set, nil
}

// moduleGate composes a module's switch: its own flag, the switches of the
// extension modules it requires (already composed, since they are built
// first), and the flags of the core modules it requires.
func moduleGate(gate featureflags.Gate, reg moduleRegistration, built map[string]func(context.Context) bool, coreFlags map[string]featureflags.Key) func(context.Context) bool {
	var checks []func(context.Context) bool
	flagCheck := func(key featureflags.Key) func(context.Context) bool {
		return func(ctx context.Context) bool { return featureflags.Enabled(ctx, gate, key) }
	}
	if reg.flag != "" {
		checks = append(checks, flagCheck(reg.flag))
	}
	for _, req := range reg.requires {
		if required, ok := built[req]; ok {
			checks = append(checks, required)
		} else if key := coreFlags[req]; key != "" {
			checks = append(checks, flagCheck(key))
		}
	}
	if len(checks) == 0 {
		return alwaysEnabled
	}
	return func(ctx context.Context) bool {
		for _, check := range checks {
			if !check(ctx) {
				return false
			}
		}
		return true
	}
}

func firstUnmounted(requires []string, mounted map[string]bool) string {
	for _, req := range requires {
		if !mounted[req] {
			return req
		}
	}
	return ""
}

// orderRegistrationsByRequires checks every requirement names a registered
// module or a core module, and that the requirements are acyclic, then lists
// each registration after the ones it requires, keeping name order otherwise.
// Core modules are built before any extension module, so they need no place in
// the order.
func orderRegistrationsByRequires(regs []moduleRegistration, core map[string]bool) ([]moduleRegistration, error) {
	byName := make(map[string]moduleRegistration, len(regs))
	for _, reg := range regs {
		if _, taken := core[reg.name]; taken {
			return nil, fmt.Errorf("init module %s: the name belongs to a core module; pick another", reg.name)
		}
		if reg.flag != "" {
			if _, known := featureflags.AnyDefinitionFor(reg.flag); !known {
				return nil, fmt.Errorf("init module %s: flag %q is not a registered feature flag (featureflags.MustRegisterExtensionFlag)", reg.name, reg.flag)
			}
		}
		byName[reg.name] = reg
	}
	for _, reg := range regs {
		for _, req := range reg.requires {
			_, isModule := byName[req]
			_, isCore := core[req]
			if !isModule && !isCore {
				return nil, fmt.Errorf("init module %s: requires %q, which is not registered", reg.name, req)
			}
		}
	}
	ordered := make([]moduleRegistration, 0, len(regs))
	state := make(map[string]int, len(regs)) // 1 visiting, 2 done
	var visit func(reg moduleRegistration, path []string) error
	visit = func(reg moduleRegistration, path []string) error {
		switch state[reg.name] {
		case 2:
			return nil
		case 1:
			cycle := path[slices.Index(path, reg.name):]
			return fmt.Errorf("init module %s: requires form a cycle (%s → %s)", reg.name, strings.Join(cycle, " → "), reg.name)
		}
		state[reg.name] = 1
		for _, req := range reg.requires {
			dep, isModule := byName[req]
			if !isModule {
				continue // a core module
			}
			if err := visit(dep, append(slices.Clone(path), reg.name)); err != nil {
				return err
			}
		}
		state[reg.name] = 2
		ordered = append(ordered, reg)
		return nil
	}
	for _, reg := range regs {
		if err := visit(reg, nil); err != nil {
			return nil, err
		}
	}
	return ordered, nil
}

// closeModules closes every ClosableModule in mods in reverse order, so a
// module closes before the modules it requires, logging failures.
func closeModules(mods []Module) {
	for i := len(mods) - 1; i >= 0; i-- {
		mod := mods[i]
		if closable, ok := mod.(ClosableModule); ok {
			if err := closable.Close(); err != nil {
				slog.Error("app: module close error", "module", mod.Name(), "error", err)
			}
		}
	}
}

// ModuleStatus summarizes a registered backend extension module for admin and
// readiness diagnostics without letting optional module errors fail core /readyz.
type ModuleStatus struct {
	Name        string `json:"name"`
	Category    string `json:"category"`
	RoutePrefix string `json:"routePrefix"`
	// Flag is the module switch, if it has one.
	Flag    string `json:"flag,omitempty"`
	Mounted bool   `json:"mounted"`
	// Enabled is whether a mounted module's switch chain is on right now.
	Enabled *bool `json:"enabled,omitempty"`
	// SkipReason says why a registered module is not mounted.
	SkipReason    string   `json:"skipReason,omitempty"`
	HasWorkers    bool     `json:"hasWorkers"`
	HasHealth     bool     `json:"hasHealth"`
	Healthy       *bool    `json:"healthy,omitempty"`
	HealthError   string   `json:"healthError,omitempty"`
	PrivacyTables []string `json:"privacyTables"`
	Requires      []string `json:"requires"`
}

func registeredRequirements(name string) []string {
	reg, _ := registeredModule(name)
	return append([]string{}, reg.requires...)
}

// moduleHealthTimeout bounds how long InspectModules waits for module health
// checks. A variable so tests can shorten it.
var moduleHealthTimeout = 2 * time.Second

// InspectModules returns every registered backend extension module: the
// mounted ones in mount order (by name, each after the modules it requires)
// with live switch and health status, then the skipped ones with the reason.
// Health checks run concurrently, so one slow module costs at most
// moduleHealthTimeout however many are mounted.
func (s *Service) InspectModules(ctx context.Context) []ModuleStatus {
	if s == nil || len(s.modules)+len(s.skippedModules) == 0 {
		return []ModuleStatus{}
	}
	out := make([]ModuleStatus, 0, len(s.modules)+len(s.skippedModules))
	for _, mod := range s.modules {
		reg, _ := registeredModule(mod.Name())
		status := ModuleStatus{
			Name:          mod.Name(),
			Category:      reg.category,
			RoutePrefix:   ModuleRoutePrefix(mod.Name()),
			Flag:          string(reg.flag),
			Mounted:       true,
			PrivacyTables: []string{},
			Requires:      registeredRequirements(mod.Name()),
		}
		if status.Category == "" {
			status.Category = defaultModuleCategory
		}
		if gate := s.moduleGates[mod.Name()]; gate != nil {
			on := gate(ctx)
			status.Enabled = &on
		}
		if _, ok := mod.(WorkerModule); ok {
			status.HasWorkers = true
		}
		if pm, ok := mod.(PrivacyModule); ok {
			status.PrivacyTables = privacyTables(pm.PrivacyPlan())
		}
		_, status.HasHealth = mod.(HealthModule)
		out = append(out, status)
	}
	s.probeModuleHealth(ctx, out)
	for _, skipped := range s.skippedModules {
		reg, _ := registeredModule(skipped.name)
		category := reg.category
		if category == "" {
			category = defaultModuleCategory
		}
		out = append(out, ModuleStatus{
			Name:          skipped.name,
			Category:      category,
			RoutePrefix:   ModuleRoutePrefix(skipped.name),
			Flag:          string(reg.flag),
			SkipReason:    skipped.reason,
			PrivacyTables: []string{},
			Requires:      registeredRequirements(skipped.name),
		})
	}
	return out
}

type healthResult struct {
	index int
	err   error
}

// probeModuleHealth runs every mounted HealthModule's check concurrently and
// writes the results into out (indexed like s.modules). It returns within
// moduleHealthTimeout even when a check ignores its context: a check that has
// not answered by then, or that panics, is reported unhealthy.
func (s *Service) probeModuleHealth(ctx context.Context, out []ModuleStatus) {
	probeCtx, cancel := context.WithTimeout(ctx, moduleHealthTimeout)
	defer cancel()
	results := make(chan healthResult, len(s.modules))
	pending := map[int]bool{}
	for i, mod := range s.modules {
		hm, ok := mod.(HealthModule)
		if !ok {
			continue
		}
		s.healthMu.Lock()
		if s.healthInFlight == nil {
			s.healthInFlight = map[int]bool{}
		}
		if s.healthInFlight[i] {
			s.healthMu.Unlock()
			setHealth(&out[i], context.DeadlineExceeded)
			continue
		}
		s.healthInFlight[i] = true
		s.healthMu.Unlock()
		pending[i] = true
		idx, checker := i, hm
		safe.Go(probeCtx, "app.module_health."+checker.Name(), func(gctx context.Context) {
			defer func() {
				s.healthMu.Lock()
				delete(s.healthInFlight, idx)
				s.healthMu.Unlock()
			}()
			defer func() {
				if v := recover(); v != nil {
					observability.CapturePanic(v, map[string]string{"module": checker.Name(), "op": "health_check"})
					slog.ErrorContext(gctx, "app: module health check panic", "module", checker.Name(), "panic", v)
					results <- healthResult{index: idx, err: fmt.Errorf("health check panicked")}
				}
			}()
			results <- healthResult{index: idx, err: checker.CheckHealth(gctx)}
		})
	}
	for len(pending) > 0 {
		select {
		case res := <-results:
			delete(pending, res.index)
			setHealth(&out[res.index], res.err)
		case <-probeCtx.Done():
			for i := range pending {
				slog.WarnContext(ctx, "app: module health check timed out", "module", s.modules[i].Name())
				setHealth(&out[i], context.DeadlineExceeded)
			}
			return
		}
	}
}

func setHealth(status *ModuleStatus, err error) {
	ok := err == nil
	status.Healthy = &ok
	if err != nil {
		status.HealthError = "unavailable"
	}
}

func privacyTables(spec privacy.Plan) []string {
	seen := map[string]struct{}{}
	for _, r := range spec.ErasureRules {
		if r.Table != "" {
			seen[r.Table] = struct{}{}
		}
	}
	for _, q := range spec.ExportQueries {
		if q.Table != "" {
			seen[q.Table] = struct{}{}
		}
	}
	tables := make([]string, 0, len(seen))
	for tbl := range seen {
		tables = append(tables, tbl)
	}
	sort.Strings(tables)
	return tables
}

type gatedModuleSearcher struct {
	mod  SearchableModule
	gate func(context.Context) bool
}

func (g gatedModuleSearcher) Name() string { return g.mod.Name() }

func (g gatedModuleSearcher) Search(ctx context.Context, profileID, query string, limit int) ([]extcontract.SearchHit, error) {
	if g.gate != nil && !g.gate(ctx) {
		return nil, nil
	}
	return g.mod.Search(ctx, profileID, query, limit)
}

type gatedModuleNotifier struct {
	gate  func(context.Context) bool
	inner extcontract.Notifier
}

func (g gatedModuleNotifier) Notify(ctx context.Context, input extcontract.NotificationInput) error {
	if g.gate != nil && !g.gate(ctx) {
		return nil
	}
	return g.inner.Notify(ctx, input)
}

// wireExtensionCapabilities connects mounted SearchableModule and NotifyModule
// implementations dynamically into unified Search and Notification Center.
func wireExtensionCapabilities(s *Service) {
	if s == nil {
		return
	}
	for _, mod := range s.modules {
		gate := s.moduleGates[mod.Name()]
		if s.search != nil {
			if sm, ok := mod.(SearchableModule); ok {
				s.search.AddModuleSearcher(gatedModuleSearcher{mod: sm, gate: gate})
			}
		}
		if s.notifications != nil {
			if nm, ok := mod.(NotifyModule); ok {
				s.notifications.RegisterSource(nm.NotificationSpec())
				nm.SetNotifier(gatedModuleNotifier{gate: gate, inner: s.notifications})
			}
		}
	}
}
