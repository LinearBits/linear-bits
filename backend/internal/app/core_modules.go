package app

import (
	"reflect"

	"github.com/LinearBits/linear-bits/internal/domains/learning/authoring"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httproute"
)

// Core module categories group the module catalog in
// Admin → Platform → Extensions.
const (
	CategoryPlatform      = "Platform"
	CategoryLearning      = "Learning"
	CategoryCareer        = "Career"
	CategoryCollaboration = "Collaboration"
	CategoryCommerce      = "Commerce"
	CategoryOperations    = "Operations"
	CategoryEngagement    = "Engagement"
)

// routeRegistrar is what a core subsystem exposes to the API mux.
type routeRegistrar interface {
	Register(mux httproute.Router)
}

type registerFunc func(mux httproute.Router)

func (f registerFunc) Register(mux httproute.Router) { f(mux) }

// coreModule is one built-in subsystem in the module catalog. Core routes share
// the /api/ namespace; extension modules get /api/ext/<name>/. A core module's
// name is reserved: an extension module may require it, but not reuse it.
type coreModule struct {
	name     string
	category string
	// routes is nil, or a typed nil pointer, when Open did not build the
	// subsystem on this deployment.
	routes routeRegistrar
	// flag is the product flag that switches the whole subsystem off, if one
	// does. An extension module that requires this core module is off while it
	// is off.
	flag featureflags.Key
	// optional subsystems may be absent (mail, collab, or authoring not
	// configured), and Register skips them. A required subsystem always
	// registers: its handlers only bind method values onto the mux.
	optional bool
	// workers lists the background owners this module has besides its route
	// handler, which declares its own loops by implementing WorkerSource. One
	// that Open did not build (nil, or a typed nil pointer) is skipped.
	workers []WorkerSource
}

// liveness is implemented by a core subsystem whose handler is always built
// but whose backend may be absent on a deployment (ERP without its runtime).
// Its routes still register, to report that, while the module catalog and
// extension requirements see it as not mounted.
type liveness interface{ Mounted() bool }

// built reports whether Open built the module's handler: its routes register
// and it is handed its feature gate.
func (m coreModule) built() bool { return present(m.routes) }

// mounted reports whether the subsystem runs on this deployment.
func (m coreModule) mounted() bool {
	if !m.built() {
		return false
	}
	if live, ok := m.routes.(liveness); ok {
		return live.Mounted()
	}
	return true
}

// present reports whether v holds something: neither nil nor a typed nil.
func present(v any) bool {
	if v == nil {
		return false
	}
	rv := reflect.ValueOf(v)
	switch rv.Kind() {
	case reflect.Pointer, reflect.Func, reflect.Map, reflect.Interface, reflect.Slice:
		return !rv.IsNil()
	}
	return true
}

// workerSources lists who declares this module's background loops, in start
// order: its route handler when that implements WorkerSource, then workers.
func (m coreModule) workerSources() []WorkerSource {
	var out []WorkerSource
	if src, ok := m.routes.(WorkerSource); ok && present(src) {
		out = append(out, src)
	}
	for _, src := range m.workers {
		if present(src) {
			out = append(out, src)
		}
	}
	return out
}

// coreModules lists the built-in subsystems in mount order. A new core
// subsystem is one entry here: Register mounts its routes, wireFeatureGates
// hands it the flag gate when it owns one, StartBackgroundWorkers starts the
// loops it declares, extension modules can require it by name, and the admin
// console lists it next to the extension modules.
func (s *Service) coreModules() []coreModule {
	return []coreModule{
		{name: "profiles", category: CategoryPlatform, routes: s.profiles},
		{name: "games", category: CategoryLearning, routes: s.games},
		{name: "canvas", category: CategoryCollaboration, routes: s.canvas},
		{name: "problem-canvases", category: CategoryLearning, routes: s.problemCanvases},
		{name: "interview", category: CategoryCareer, routes: s.interview, flag: featureflags.Interview},
		{name: "content", category: CategoryLearning, routes: s.content},
		{name: "credentials", category: CategoryLearning, routes: s.credential, flag: featureflags.Credentials},
		{name: "prep", category: CategoryLearning, routes: s.prep},
		{name: "learning", category: CategoryLearning, routes: s.learning, flag: featureflags.Learn},
		{name: "ai-coach", category: CategoryPlatform, routes: s.aiCoachRoutes(), flag: featureflags.AICoach, optional: true},
		{name: "voice-clone", category: CategoryCareer, routes: s.voiceclone},
		{name: "resume", category: CategoryCareer, routes: s.resume, optional: true},
		{name: "search", category: CategoryPlatform, routes: s.search},
		{name: "tech-skills", category: CategoryLearning, routes: s.techskills, flag: featureflags.Tech},
		{name: "certifications", category: CategoryLearning, routes: s.certifications, flag: featureflags.Certifications},
		{name: "auth", category: CategoryPlatform, routes: s.auth},
		{name: "billing", category: CategoryCommerce, routes: s.billing, flag: featureflags.Billing},
		{name: "enterprise", category: CategoryCommerce, routes: s.enterprise},
		{name: "scheduling", category: CategoryCareer, routes: s.calendly, flag: featureflags.Interview},
		{name: "company", category: CategoryCareer, routes: s.company},
		{name: "feedback", category: CategoryPlatform, routes: s.feedback, flag: featureflags.Feedback},
		{name: "orbit", category: CategoryLearning, routes: s.orbit, flag: featureflags.Orbit},
		{name: "authoring", category: CategoryPlatform, routes: s.authoringRoutes(), optional: true},
		{name: "client-errors", category: CategoryPlatform, routes: s.clientError, optional: true},
		{name: "reminders", category: CategoryEngagement, routes: s.reminders, optional: true, workers: []WorkerSource{s.reviewDigest}},
		{name: "engagement-email", category: CategoryEngagement, routes: s.engagementEmail, optional: true, workers: []WorkerSource{s.progressSummary}},
		{name: "drip-unsubscribe", category: CategoryEngagement, routes: s.dripUnsubscribe, optional: true, workers: []WorkerSource{s.onboardingDrip}},
		{name: "collab", category: CategoryCollaboration, routes: s.collab, optional: true},
		{name: "admin", category: CategoryPlatform, routes: s.platform, optional: true, workers: []WorkerSource{s.referralRewards}},
		{name: "engagement", category: CategoryEngagement, routes: s.engagement, optional: true},
		{name: "youtube-studio", category: CategoryPlatform, routes: s.youtubeStudio, optional: true},
		{name: "jobs", category: CategoryCareer, routes: s.jobs, flag: featureflags.Jobs, optional: true},
		{name: "erp", category: CategoryOperations, routes: s.erp, flag: featureflags.Erp, optional: true},
		{name: "people", category: CategoryPlatform, routes: s.people},
		{name: "notifications", category: CategoryEngagement, routes: s.notifications},
		{name: "mcp", category: CategoryPlatform, routes: s.mcpHandler},
		{name: "extension-storage", category: CategoryPlatform, routes: s.extStorage, optional: true},
	}
}

func (s *Service) authoringRoutes() routeRegistrar {
	if !authoring.Enabled() {
		return nil
	}
	return registerFunc(func(mux httproute.Router) { authoring.Register(mux, s) })
}

func (s *Service) aiCoachRoutes() routeRegistrar {
	if s.learning == nil {
		return nil
	}
	return registerFunc(func(mux httproute.Router) { s.learning.RegisterCoachChat(mux) })
}

// mountedCoreModules maps every core module name to whether it is mounted on
// this deployment, which is what an extension module's requirement on it
// resolves against.
func (s *Service) mountedCoreModules() map[string]bool {
	mods := s.coreModules()
	out := make(map[string]bool, len(mods))
	for _, mod := range mods {
		out[mod.name] = mod.mounted()
	}
	return out
}

// coreModuleFlags maps each core module that has a product flag to it. The
// catalog's names and flags are static, so no Service is needed.
func coreModuleFlags() map[string]featureflags.Key {
	out := map[string]featureflags.Key{}
	for _, mod := range (&Service{}).coreModules() {
		if mod.flag != "" {
			out[mod.name] = mod.flag
		}
	}
	return out
}

// CoreModuleStatus summarizes a built-in subsystem for the admin module catalog.
type CoreModuleStatus struct {
	Name         string `json:"name"`
	Category     string `json:"category"`
	Flag         string `json:"flag,omitempty"`
	Mounted      bool   `json:"mounted"`
	Optional     bool   `json:"optional"`
	FeatureGated bool   `json:"featureGated"`
	// RequiredBy lists the registered extension modules that declare this one
	// in their requirements, mounted or not.
	RequiredBy []string `json:"requiredBy"`
}

// InspectCoreModules returns the core module catalog in mount order.
func (s *Service) InspectCoreModules() []CoreModuleStatus {
	if s == nil {
		return []CoreModuleStatus{}
	}
	requiredBy := map[string][]string{}
	for _, reg := range registeredModuleFactories() {
		for _, req := range reg.requires {
			requiredBy[req] = append(requiredBy[req], reg.name)
		}
	}
	mods := s.coreModules()
	out := make([]CoreModuleStatus, 0, len(mods))
	for _, mod := range mods {
		gated := routesFeatureGated(mod.routes)
		dependents := requiredBy[mod.name]
		if dependents == nil {
			dependents = []string{}
		}
		out = append(out, CoreModuleStatus{
			Name:         mod.name,
			Category:     mod.category,
			Flag:         string(mod.flag),
			Mounted:      mod.mounted(),
			Optional:     mod.optional,
			FeatureGated: gated && mod.mounted(),
			RequiredBy:   dependents,
		})
	}
	return out
}

func routesFeatureGated(routes routeRegistrar) bool {
	if routes == nil {
		return false
	}
	if _, ok := routes.(featureGated); ok {
		return true
	}
	v := reflect.ValueOf(routes)
	if v.Kind() == reflect.Pointer {
		if v.IsNil() {
			return false
		}
		v = v.Elem()
	}
	if v.Kind() != reflect.Struct {
		return false
	}
	f := v.FieldByName(featureGateField)
	return f.IsValid() && f.Type() == featureGateType
}
