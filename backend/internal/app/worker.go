package app

import (
	"context"
	"fmt"
	"log/slog"
	"runtime/debug"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/app/mailrecipients"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
	"github.com/LinearBits/linear-bits/internal/domains/admin/retention"
	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/career/company"
	hostmcp "github.com/LinearBits/linear-bits/internal/domains/enterprise/mcp"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/games"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/problemcanvas"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// startWorker launches fn on a goroutine that survives panics. Every
// background worker used to be a bare `go fn(ctx)`: one panic in any of them
// took the whole process down, and the only trace was the runtime stack on
// stdout. A panicking worker is now reported, logged, and relaunched with
// backoff; a worker that returns normally (finished, or stood itself down) is
// not relaunched. A non-nil wg hears the goroutine's exit, and release runs
// once the relaunch loop is over (never between relaunches).
func startWorker(ctx context.Context, wg *sync.WaitGroup, name string, fn func(context.Context), release func()) {
	if wg != nil {
		wg.Add(1)
	}
	safe.Go(ctx, "app.worker."+name, func(ctx context.Context) {
		if wg != nil {
			defer wg.Done()
		}
		if release != nil {
			defer release()
		}
		backoff := time.Second
		for {
			panicked := runWorkerOnce(ctx, name, fn)
			if !panicked || ctx.Err() != nil {
				return
			}
			timer := time.NewTimer(backoff)
			select {
			case <-ctx.Done():
				timer.Stop()
				return
			case <-timer.C:
			}
			if backoff < time.Minute {
				backoff *= 2
			}
		}
	})
}

func runWorkerOnce(ctx context.Context, name string, fn func(context.Context)) (panicked bool) {
	defer func() {
		if v := recover(); v != nil {
			panicked = true
			slog.ErrorContext(ctx, "worker panic recovered", "worker", name, "error", fmt.Sprint(v), "stack", string(debug.Stack()))
			observability.CapturePanic(v, map[string]string{"source": "panic", "worker": name})
		}
	}()
	fn(ctx)
	return false
}

// StartBackgroundWorkers launches every background worker. A core module's
// loops are not listed here: its handler declares them (WorkerSource) and
// StartCoreModuleWorkers starts them, so a worker cannot be built and then
// never started. What is listed is what no core module owns: the telemetry
// log writer, which is not a supervised worker, and loops that are wired from
// several subsystems or serve all of them. Each Start method stands down when
// its dependency is not configured.
func (s *Service) StartBackgroundWorkers(ctx context.Context) {
	if s == nil {
		return
	}
	ctx = notificationemail.ContextWithRecipientPort(ctx, mailrecipients.Port{})
	for _, start := range []func(context.Context){
		s.StartTelemetryLogs,
		s.StartContentEmbeddingWorker,
		s.StartEventOutboxRelay,
		s.StartNotificationEmailWorker,
		s.StartRetentionSweeper,
		s.StartOpsAlertWorker,
		s.StartCoreModuleWorkers,
		s.StartModuleWorkers,
	} {
		start(ctx)
	}
}

// StartCoreModuleWorkers launches the background loops the core modules
// declare, in catalog order, under the Service's panic supervisor and drain
// WaitGroup. A module that Open did not build declares none.
func (s *Service) StartCoreModuleWorkers(ctx context.Context) {
	if s == nil {
		return
	}
	s.declareCoreModuleWorkers(ctx, func(name string, fn func(context.Context)) {
		s.runWorker(ctx, name, fn)
	})
}

// declareCoreModuleWorkers hands run every loop the core modules declare, under
// the name its owner gave it. It starts nothing itself.
func (s *Service) declareCoreModuleWorkers(ctx context.Context, run WorkerRunner) {
	for _, mod := range s.coreModules() {
		for _, src := range mod.workerSources() {
			src.StartWorkers(ctx, func(name string, fn func(context.Context)) {
				if fn == nil {
					return
				}
				run(name, fn)
			})
		}
	}
}

// StartModuleWorkers launches background loops declared by registered
// WorkerModule extensions under the Service's panic supervisor and drain WaitGroup.
func (s *Service) StartModuleWorkers(ctx context.Context) {
	if s == nil {
		return
	}
	for _, mod := range s.modules {
		wm, ok := mod.(WorkerModule)
		if !ok {
			continue
		}
		prefix := "ext:" + mod.Name() + ":"
		wm.StartWorkers(ctx, func(name string, fn func(context.Context)) {
			if fn == nil {
				return
			}
			label := strings.TrimSpace(name)
			if label == "" {
				label = "worker"
			}
			s.runWorker(ctx, prefix+label, fn)
		})
	}
}

// runWorker launches a tracked background worker owned by this Service.
//
// The worker stops with the caller's context or with Close, whichever comes
// first, and Close waits for it before closing the pool it queries.
func (s *Service) runWorker(ctx context.Context, name string, fn func(context.Context)) {
	var release func()
	if s.backgroundCtx != nil {
		var cancel context.CancelFunc
		ctx, cancel = context.WithCancel(ctx)
		stop := context.AfterFunc(s.backgroundCtx, cancel)
		release = func() {
			stop()
			cancel()
		}
	}
	startWorker(ctx, &s.workers, name, fn, release)
}

// waitForWorkers blocks until every tracked worker and every mail a handler
// sends after its response has returned or timeout elapses; work stuck past the
// budget is logged, not waited on forever.
func (s *Service) waitForWorkers(timeout time.Duration) {
	done := make(chan struct{})
	safe.GoFunc("app.wait_for_workers", func() {
		defer close(done)
		s.workers.Wait()
		s.feedback.WaitNotifications()
		s.auth.WaitNotifications()
		s.billing.WaitNotifications()
		s.company.WaitNotifications()
		s.learning.WaitNotifications()
	})
	timer := time.NewTimer(timeout)
	defer timer.Stop()
	select {
	case <-done:
	case <-timer.C:
		slog.Warn("app: background workers still running at shutdown", "waited", timeout.String())
	}
}

// StartEventOutboxRelay launches the relay that delivers durable domain events
// (domainevents.PublishDurable) to the bus's subscribers. It stands down when
// there is no database behind the bus.
func (s *Service) StartEventOutboxRelay(ctx context.Context) {
	if s == nil {
		return
	}
	if s.eventOutbox != nil {
		s.runWorker(ctx, "event-outbox", s.eventOutbox.Run)
	}
	if s.outboxWebhooks != nil {
		s.runWorker(ctx, "event-outbox-webhooks", s.outboxWebhooks.Run)
	}
	if s.eventOutboxStore != nil && (s.eventOutbox != nil || s.outboxWebhooks != nil) {
		s.runWorker(ctx, "event-outbox-listen", func(wctx context.Context) {
			s.eventOutboxStore.Listen(wctx, func() {
				if s.eventOutbox != nil {
					s.eventOutbox.Wake()
				}
				if s.outboxWebhooks != nil {
					s.outboxWebhooks.Wake()
				}
			})
		})
	}
}

// StartNotificationEmailWorker launches preference-aware, retryable candidate
// and employer notification email delivery.
func (s *Service) StartNotificationEmailWorker(ctx context.Context) {
	if s == nil || s.notifyEmail == nil {
		return
	}
	s.runWorker(ctx, "notification-email", s.notifyEmail.Run)
}

// StartTelemetryLogs starts the admin telemetry log writer and its retention
// prune. They deliberately outlive ctx: requests still emit telemetry during
// the HTTP drain after SIGTERM, so Close stops them once that drain is over.
func (s *Service) StartTelemetryLogs(context.Context) {
	if s == nil || s.platform == nil {
		return
	}
	s.platform.StartTelemetryLogs()
}

// StartContentEmbeddingWorker keeps Learn's semantic "similar items" catalog
// embedded and fresh. Job embeddings are a separate Jobs worker
// (jobhub.Hub.Workers).
//
// The worker runs when the existing hosted embeddings provider is configured.
func (s *Service) StartContentEmbeddingWorker(ctx context.Context) {
	if s == nil || !s.Enabled() {
		return
	}
	s.runWorker(ctx, "content-embedding", func(ctx context.Context) {
		learning.StartContentEmbeddingWorker(
			ctx,
			NewLearningRepository(s.db),
			meteredOpenAIClient(s.aiGuard, "embeddings"),
			s.learning.InvalidateEmbeddedCatalog,
		)
	})
}

// StartRetentionSweeper deletes spent or expired sign-in tokens and delivered
// notification mail once they are past their windows. Nothing else removes them,
// and they hold token hashes and recipient addresses.
func (s *Service) StartRetentionSweeper(ctx context.Context) {
	if s == nil || !s.Enabled() {
		return
	}
	s.runWorker(ctx, "retention-sweeper", retention.NewSweeperWithAlerts(s.db, s.purgeAbandonedGuests, opsAlertAdapter{notifier: s.opsNotifier},
		retention.ContactLeadsTarget(company.PurgeOldLeadsBatch),
		retention.AuthTokenTarget("password_reset_tokens", auth.PurgePasswordResetTokens),
		retention.AuthTokenTarget("email_activation_tokens", auth.PurgeEmailActivationTokens),
		retention.AuthTokenTarget("daily_challenge_attempts", games.PurgeDailyChallengeAttempts),
		retention.OutboxTarget("notification_email_outbox", notificationemail.PurgeFinishedOutbox),
		retention.OutboxTarget("calendly_booking_outbox", calendly.PurgeFinishedBookingOutbox),
		retention.EngagementTarget(engagement.PurgeProductEngagementEvents),
		retention.OutboxTarget("learning_email_preference_changes", reminders.PurgeEmailPreferenceChanges),
		retention.OutboxTarget("admin_feedback_digest_deliveries", engagement.PurgeFeedbackDigestDeliveries),
		retention.OutboxTarget("admin_product_update_campaigns", engagement.PurgeProductUpdateCampaigns),
		retention.ProblemCanvasVersionsTarget(problemcanvas.PurgeVersionsWithStorage(s.mediaStore)),
		retention.AuthTokenTarget("mcp_oauth_codes", hostmcp.PurgeExpiredCodes),
		retention.AuthTokenTarget("mcp_oauth_tokens", hostmcp.PurgeExpiredTokens),
		retention.MCPClientTarget(hostmcp.PurgeUnusedClients),
		retention.MCPAuditTarget(hostmcp.PurgeAuditLogs),
	).Run)
}

// StartOpsAlertWorker pages an operator on a 5xx burst, a probe target that
// has failed three ticks running, a Stripe webhook backlog, or work that has
// stopped in the ERP. It stands down
// without a notifier; the notifier itself stays silent outside production
// unless OPS_ALERTS_ALLOW_NONPRODUCTION is set.
func (s *Service) StartOpsAlertWorker(ctx context.Context) {
	if s == nil || s.opsAlerts == nil {
		return
	}
	s.runWorker(ctx, "ops-alerts", s.opsAlerts.Run)
}

// purgeAbandonedGuests lets the retention sweep erase abandoned guests through
// the identity domain's erasure plan across every tenant (RLS bypass pool).
func (s *Service) purgeAbandonedGuests(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	bypass, err := db.BypassPool(ctx)
	if err != nil {
		return 0, err
	}
	return profile.PurgeAbandonedGuests(ctx, bypass, s.privacyPlan, admin.GuestPurgeFailureStore{}, cutoff, limit,
		profile.WithGuestAuthExclusionSQL(auth.AbandonedGuestAuthExclusionSQL))
}
