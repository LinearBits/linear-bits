//go:build !no_learn

package app

import (
	"context"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/admin/clienterror"
	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learndrip"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// mountedPattern reports the mux pattern that would serve method+path, or ""
// when nothing is registered for it. It never invokes the handler, so a Service
// assembled field-by-field (rather than through Open) stays safe to route
// against.
func mountedPattern(t *testing.T, mux *http.ServeMux, method, path string) string {
	t.Helper()
	req := httptest.NewRequest(method, path, nil)
	_, pattern := mux.Handler(req)
	return pattern
}

// registeredService runs the real Service.Register against a Service whose
// domain handlers are nil. Register only binds method values onto the mux, so
// nothing is dereferenced; mountedPattern then asks the mux what it routes
// without invoking any handler.
func registeredService(t *testing.T, reminders *reminders.ReminderHandler) *http.ServeMux {
	t.Helper()
	mux := http.NewServeMux()
	(&Service{serviceLearnFields: serviceLearnFields{reminders: reminders}}).Register(mux)
	return mux
}

// Every route added by the submissions / daily-challenge / rewards /
// problem-stats / crash-beacon work must land on the mux that Handler() mounts
// under /api/ — a handler that is compiled but never registered is a feature
// that does not exist at runtime.
func TestWaveRoutesAreMountedOnTheAPIMux(t *testing.T) {
	mux := http.NewServeMux()
	(&Service{
		clientError:        clienterror.NewHandler(nil, nil),
		serviceLearnFields: serviceLearnFields{reminders: reminders.NewReminderHandler(nil, nil)},
	}).Register(mux)

	for _, tc := range []struct{ method, path string }{
		{http.MethodPost, "/api/client-errors"},
		{http.MethodPost, "/api/learning/submissions"},
		{http.MethodGet, "/api/learning/submissions"},
		{http.MethodGet, "/api/learning/submissions/sub-1"},
		{http.MethodGet, "/api/learning/submissions/sub-1/percentile"},
		{http.MethodGet, "/api/learning/daily"},
		{http.MethodPost, "/api/learning/daily/complete"},
		{http.MethodGet, "/api/learning/rewards"},
		{http.MethodPost, "/api/learning/rewards/recompute"},
		{http.MethodGet, "/api/learning/problem-stats"},
		{http.MethodGet, "/api/learning/problem-stats/percentile"},
		{http.MethodGet, "/api/learning-reminders/preferences"},
		{http.MethodPost, "/api/learning-reminders/unsubscribe"},
	} {
		if got := mountedPattern(t, mux, tc.method, tc.path); got == "" {
			t.Fatalf("%s %s is not mounted on the API mux", tc.method, tc.path)
		}
	}
}

// The review-digest opt-in and unsubscribe routes were compiled but never
// registered: every reminder email would have linked to a 404.
func TestReminderRoutesAreRegisteredWhenMailIsConfigured(t *testing.T) {
	mux := registeredService(t, reminders.NewReminderHandler(nil, nil))

	for _, tc := range []struct{ method, path string }{
		{http.MethodGet, "/api/learning-reminders/preferences"},
		{http.MethodPut, "/api/learning-reminders/preferences"},
		{http.MethodGet, "/api/learning-reminders/unsubscribe"},
		{http.MethodPost, "/api/learning-reminders/unsubscribe"},
	} {
		if got := mountedPattern(t, mux, tc.method, tc.path); got == "" {
			t.Fatalf("%s %s is not mounted on the API mux", tc.method, tc.path)
		}
	}
}

// Without mail the opt-in is absent rather than present-but-inert: a settings
// screen must not be able to collect a preference nothing can act on.
func TestReminderRoutesAreAbsentWithoutMail(t *testing.T) {
	mux := registeredService(t, nil)

	if got := mountedPattern(t, mux, http.MethodGet, "/api/learning-reminders/preferences"); got != "" {
		t.Fatalf("preferences mounted as %q without a mail service", got)
	}
	if got := mountedPattern(t, mux, http.MethodPost, "/api/learning-reminders/unsubscribe"); got != "" {
		t.Fatalf("unsubscribe mounted as %q without a mail service", got)
	}
}

// Every background start path is called unconditionally from
// StartBackgroundWorkers, before we know whether persistence or mail is
// configured, so each must be a no-op rather than a nil dereference.
func TestBackgroundStartersAreNoOpsWithoutDependencies(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	starters := map[string]func(*Service, context.Context){
		"telemetry logs":      (*Service).StartTelemetryLogs,
		"content embeddings":  (*Service).StartContentEmbeddingWorker,
		"notification email":  (*Service).StartNotificationEmailWorker,
		"retention sweep":     (*Service).StartRetentionSweeper,
		"ops alerts":          (*Service).StartOpsAlertWorker,
		"core module workers": (*Service).StartCoreModuleWorkers,
		"extension workers":   (*Service).StartModuleWorkers,
		"all workers":         (*Service).StartBackgroundWorkers,
	}
	for name, start := range starters {
		t.Run(name, func(t *testing.T) {
			start(nil, ctx)
			start(&Service{}, ctx)
		})
	}
}

// declaredCoreWorkers lists the loops the core modules of s declare, in start
// order, without starting any of them.
func declaredCoreWorkers(s *Service) []string {
	var names []string
	s.declareCoreModuleWorkers(context.Background(), func(name string, _ func(context.Context)) {
		names = append(names, name)
	})
	return names
}

// A subsystem Open did not build must declare nothing: its loops would
// dereference the handler that is not there.
func TestAbsentCoreModulesDeclareNoWorkers(t *testing.T) {
	if got := declaredCoreWorkers(&Service{}); len(got) != 0 {
		t.Fatalf("an empty Service declared workers: %v", got)
	}
}

// A handler built without its dependencies still declares its loops, and each
// one must stand itself down instead of dereferencing what is missing.
func TestCoreModuleWorkersStandDownWithoutDependencies(t *testing.T) {
	background, stopBackground := context.WithCancel(context.Background())
	defer stopBackground()
	svc, _ := serviceWithEveryRouteHandler(t)
	svc.backgroundCtx = background

	want := []string{
		"subscription-reconciler", "calendly-effects", "calendly-availability-sync", "calendly-reminders",
		"platform-daily-report", "feedback-digest", "product-updates",
	}
	if got := declaredCoreWorkers(svc); !slices.Equal(got, want) {
		t.Fatalf("zero-value handlers declared %v, want %v", got, want)
	}

	svc.StartCoreModuleWorkers(context.Background())
	done := make(chan struct{})
	go func() {
		svc.workers.Wait()
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(10 * time.Second):
		t.Fatal("a core module worker kept running without its dependencies")
	}
}

// Every loop the hand-kept start list used to launch is now declared by the
// subsystem that owns it. Losing one here is a worker that is built and never
// started: mail that is never sent, rows that are never swept.
func TestCoreModulesDeclareTheirWorkers(t *testing.T) {
	t.Setenv("CREDENTIAL_ANCHORING_ENABLED", "1")
	db := database.NewDB(nil)
	collabHandler := collab.NewHandler(nil, nil, collab.WithRoomStore(collab.NewRoomStore(db)))
	jobsHub := newInventoryJobsBridge()
	var jobsWorkers []jobcontract.Worker
	if jobsHub.rt != nil {
		jobsWorkers = jobsHub.rt.Workers()
	}
	svc := &Service{
		interview: interview.NewHandler(interview.NewRepository(db), nil),
		serviceLearnFields: serviceLearnFields{
			credential:      credential.NewHandler(credential.NewRepository(db), nil),
			learning:        learning.NewHandler(learning.NewRepository(db), nil),
			reviewDigest:    new(reminders.ReviewDigestWorker),
			progressSummary: new(reminders.ProgressSummaryWorker),
			onboardingDrip:  new(learndrip.Worker),
		},
		billing:         new(billing.Handler),
		calendly:        new(calendly.Handler),
		feedback:        feedback.NewHandler(feedback.NewRepository(db), nil, nil),
		clientError:     clienterror.NewHandler(clienterror.NewRepository(db), nil),
		collab:          collabHandler,
		platform:        new(admin.Handler),
		engagement:      engagement.NewHandler(db, nil),
		referralRewards: new(admin.ReferralRewardWorker),
		jobs:            jobsHub,
	}

	want := []string{
		"interview-idle-close",
		"credential-anchor",
		"problem-stats",
		"subscription-reconciler",
		"calendly-effects", "calendly-availability-sync", "calendly-reminders",
		"feedback-screenshot-retention",
		"client-error-retention",
		"review-digest",
		"learning-progress-summary",
		"learn-onboarding-drip",
		"yjs-retention",
		"platform-daily-report", "referral-rewards", "feedback-digest", "product-updates",
	}
	if jobcontract.HasProvider() {
		// With -tags jobs_embedded and a non-nil pool, Workers() lists all Jobs loops;
		// without a pool here, inventory Jobs runtime has nil pool and lists 0 workers.
		for _, worker := range jobsWorkers {
			want = append(want, worker.Name)
		}
	}
	if got := declaredCoreWorkers(svc); !slices.Equal(got, want) {
		t.Fatalf("declared workers\n got %v\nwant %v", got, want)
	}

	t.Setenv("CREDENTIAL_ANCHORING_ENABLED", "")
	if slices.Contains(declaredCoreWorkers(svc), "credential-anchor") {
		t.Fatal("the credential anchor worker must stay opt-in")
	}
}

type stubWorkerSource struct{ names []string }

func (s *stubWorkerSource) Register(httproute.Router) {}

func (s *stubWorkerSource) StartWorkers(_ context.Context, run WorkerRunner) {
	for _, name := range s.names {
		run(name, func(context.Context) {})
	}
}

// A module's loops are its route handler's, then its row's extra workers; a
// typed nil pointer is a subsystem that was not built.
func TestCoreModuleWorkerSourcesSkipWhatWasNotBuilt(t *testing.T) {
	handler := &stubWorkerSource{names: []string{"handler-loop"}}
	extra := &stubWorkerSource{names: []string{"extra-loop"}}
	var absent *stubWorkerSource
	mod := coreModule{name: "stub", routes: handler, workers: []WorkerSource{absent, extra}}
	if got := mod.workerSources(); len(got) != 2 || got[0] != WorkerSource(handler) || got[1] != WorkerSource(extra) {
		t.Fatalf("workerSources = %v", got)
	}
	if got := (coreModule{name: "stub", routes: absent}).workerSources(); len(got) != 0 {
		t.Fatalf("an unbuilt handler declared workers: %v", got)
	}
	if got := (coreModule{name: "stub", routes: registerFunc(func(httproute.Router) {})}).workerSources(); len(got) != 0 {
		t.Fatalf("a handler without loops declared workers: %v", got)
	}
}
