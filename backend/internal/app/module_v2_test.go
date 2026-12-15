package app

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
)

type stubSessionResolver struct {
	user *identitykit.Profile
}

func (s stubSessionResolver) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if s.user == nil {
		return nil, http.StatusUnauthorized, "unauthorized"
	}
	return s.user, 0, ""
}

type v2Module struct {
	name       string
	healthy    bool
	workerRuns atomic.Int32
	sessions   SessionResolver
}

func (m *v2Module) Name() string { return m.name }
func (m *v2Module) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/ext/"+m.name+"/whoami", func(w http.ResponseWriter, r *http.Request) {
		p, status, msg := m.sessions.ProfileFromRequest(r.Context(), r)
		if status != 0 {
			http.Error(w, msg, status)
			return
		}
		_, _ = w.Write([]byte(p.ID))
	})
}

func (m *v2Module) CheckHealth(context.Context) error {
	if !m.healthy {
		return errors.New("db degraded")
	}
	return nil
}

func (m *v2Module) StartWorkers(_ context.Context, run WorkerRunner) {
	run("sweeper", func(ctx context.Context) {
		m.workerRuns.Add(1)
		<-ctx.Done()
	})
}

func (m *v2Module) PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: privacy.ExtensionOwner(m.name),
	}
}

func TestModuleV2LifecycleHealthWorkersAndSessionInterface(t *testing.T) {
	swapModuleRegistry(t)

	var built *v2Module
	RegisterModuleFactory("v2-demo", func(deps ModuleDeps) (Module, error) {
		built = &v2Module{
			name:     "v2-demo",
			healthy:  true,
			sessions: deps.Sessions,
		}
		return built, nil
	})

	mods, err := buildRegisteredModules(ModuleDeps{
		Sessions: stubSessionResolver{user: &identitykit.Profile{ID: "prof-42"}},
	}, nil)
	if err != nil {
		t.Fatalf("buildRegisteredModules failed: %v", err)
	}

	bgCtx, stopBg := context.WithCancel(context.Background())
	svc := &Service{
		modules:        mods,
		backgroundCtx:  bgCtx,
		stopBackground: stopBg,
	}
	mux := http.NewServeMux()
	for _, mod := range svc.modules {
		mountModule(mux, mod)
	}

	// Interface-injected SessionResolver works without a concrete *auth.Handler
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/ext/v2-demo/whoami", nil))
	if rec.Code != http.StatusOK || rec.Body.String() != "prof-42" {
		t.Fatalf("whoami got code=%d body=%q", rec.Code, rec.Body.String())
	}

	// Auto-mounted _health endpoint reflects HealthModule status
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/ext/v2-demo/_health", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("healthy _health got %d", rec.Code)
	}
	built.healthy = false
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/ext/v2-demo/_health", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("unhealthy _health got %d, want 503", rec.Code)
	}
	inspected := svc.InspectModules(context.Background())
	if len(inspected) != 1 || inspected[0].Name != "v2-demo" || !inspected[0].HasWorkers || !inspected[0].HasHealth {
		t.Fatalf("unexpected InspectModules: %+v", inspected)
	}
	if inspected[0].Healthy == nil || *inspected[0].Healthy {
		t.Fatalf("expected Healthy=false when degraded, got %+v", inspected[0])
	}

	// WorkerModule starts under Service supervision and drains cleanly on Close
	svc.StartModuleWorkers(bgCtx)
	deadline := time.Now().Add(2 * time.Second)
	for built.workerRuns.Load() == 0 && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	if built.workerRuns.Load() != 1 {
		t.Fatalf("expected WorkerModule to start once, got %d", built.workerRuns.Load())
	}
	stopBg()
	svc.waitForWorkers(time.Second)
}
