package notificationemail

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	sharedmail "github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

const (
	workerPollInterval = 30 * time.Second
	workerBatchLimit   = 50
	workerLease        = 2 * time.Minute
	// workerSendTimeout bounds one provider call well inside the lease: a hung
	// send on the worker's own context outlived the lease, and another replica
	// re-claimed and re-sent the row while the first was still stuck.
	workerSendTimeout = 30 * time.Second
	maxAttempts       = 12
)

type Sender interface {
	SendFrom(context.Context, sharedmail.SendParams) (*sharedmail.SendResult, error)
}

type delivery struct {
	ID                 int64
	ToAddress          string
	Subject            string
	Body               string
	Attempts           int
	LeaseToken         string
	Workspace          string
	Event              string
	ListUnsubscribeURL string
	ProfileID          string
	OrganizationID     string
	EmployerMessageID  int64
}

type deliveryDisposition int

const (
	deliverNow deliveryDisposition = iota
	deferDelivery
	suppressDelivery
)

type deliveryStore interface {
	Claim(context.Context, time.Time) (*delivery, error)
	Reevaluate(context.Context, delivery, time.Time) (deliveryDisposition, time.Time, error)
	Defer(context.Context, delivery, time.Time) (bool, error)
	Suppress(context.Context, delivery) (bool, error)
	MarkDelivered(context.Context, delivery, string) (bool, error)
	Reschedule(context.Context, delivery, time.Time, string) (bool, bool, error)
}

type Worker struct {
	store  deliveryStore
	sender Sender
}

// NewWorker delivers the outbox through sender, rechecking each email against
// prefs (see Enqueue) at delivery time.
func NewWorker(pool *pgxpool.Pool, sender Sender, prefs PreferenceSource, opts ...WorkerOption) *Worker {
	if pool == nil || sender == nil {
		return nil
	}
	w := &Worker{
		store:  &postgresStore{pool: pool, prefs: prefs},
		sender: sender,
	}
	for _, opt := range opts {
		if opt != nil {
			opt(w)
		}
	}
	return w
}

func (w *Worker) Run(ctx context.Context) {
	if w == nil || w.store == nil || w.sender == nil {
		return
	}
	telemetry.Event(ctx, "worker.notification_email.lifecycle", "state", "started")
	slog.InfoContext(ctx, "notificationemail: worker started")
	w.runPass(ctx)
	ticker := time.NewTicker(workerPollInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			telemetry.Event(ctx, "worker.notification_email.lifecycle", "state", "stopped")
			slog.InfoContext(ctx, "notificationemail: worker stopped")
			return
		case <-ticker.C:
			w.runPass(ctx)
		}
	}
}

func (w *Worker) runPass(ctx context.Context) {
	runDeliveryPass(ctx, w.store, w.sender, time.Now)
}

func runDeliveryPass(
	ctx context.Context,
	store deliveryStore,
	sender Sender,
	now func() time.Time,
) {
	for i := 0; i < workerBatchLimit && ctx.Err() == nil; i++ {
		item, err := store.Claim(ctx, now().UTC())
		if err != nil {
			telemetry.Failure(ctx, "notification.email.delivery", err, "stage", "claim")
			return
		}
		if item == nil {
			return
		}
		disposition, deferredUntil, err := store.Reevaluate(ctx, *item, now().UTC())
		if err != nil {
			telemetry.Failure(
				ctx, "notification.email.delivery", err,
				"stage", "preference_recheck",
				"outboxId", item.ID,
			)
			// Reschedule with a detached context so persistent Reevaluate
			// errors back off and eventually dead-letter instead of looping
			// forever under Defer.
			retryCtx, cancelRetry := context.WithTimeout(context.WithoutCancel(ctx), workerSendTimeout)
			_, _, retryErr := store.Reschedule(
				retryCtx, *item, now().UTC().Add(retryDelay(max(item.Attempts, 4))), truncateError(err.Error()),
			)
			cancelRetry()
			if retryErr != nil {
				telemetry.Failure(
					ctx, "notification.email.delivery", retryErr,
					"stage", "preference_recheck_release",
					"outboxId", item.ID,
				)
				return
			}
			continue
		}
		switch disposition {
		case suppressDelivery:
			suppressCtx, cancelSuppress := context.WithTimeout(context.WithoutCancel(ctx), workerSendTimeout)
			ok, suppressErr := store.Suppress(suppressCtx, *item)
			cancelSuppress()
			if suppressErr != nil {
				telemetry.Failure(
					ctx, "notification.email.delivery", suppressErr,
					"stage", "suppression_mark",
					"outboxId", item.ID,
				)
				return
			}
			if !ok {
				leaseLost(ctx, *item, "suppression_mark")
				continue
			}
			telemetry.Event(
				ctx, "notification.email.delivery",
				"outcome", "suppressed",
				"workspace", item.Workspace,
				"notificationEvent", item.Event,
			)
			continue
		case deferDelivery:
			deferCtx, cancelDefer := context.WithTimeout(context.WithoutCancel(ctx), workerSendTimeout)
			ok, deferErr := store.Defer(deferCtx, *item, deferredUntil)
			cancelDefer()
			if deferErr != nil {
				telemetry.Failure(
					ctx, "notification.email.delivery", deferErr,
					"stage", "quiet_hours_defer",
					"outboxId", item.ID,
				)
				return
			}
			if !ok {
				leaseLost(ctx, *item, "quiet_hours_defer")
				continue
			}
			telemetry.Event(
				ctx, "notification.email.delivery",
				"outcome", "deferred",
				"reason", "quiet_hours",
				"workspace", item.Workspace,
				"notificationEvent", item.Event,
			)
			continue
		}
		listUnsubscribeURL := strings.TrimSpace(item.ListUnsubscribeURL)
		invalidListUnsubscribe :=
			requiresLearningUnsubscribe(item.Event) != (listUnsubscribeURL != "")
		if !invalidListUnsubscribe && listUnsubscribeURL != "" {
			invalidListUnsubscribe = validateListUnsubscribeURLForEvent(listUnsubscribeURL, item.Event) != nil
		}
		if invalidListUnsubscribe {
			ok, suppressErr := store.Suppress(ctx, *item)
			if suppressErr != nil {
				telemetry.Failure(
					ctx, "notification.email.delivery", suppressErr,
					"stage", "list_unsubscribe_suppression",
					"outboxId", item.ID,
				)
				return
			}
			if !ok {
				leaseLost(ctx, *item, "list_unsubscribe_suppression")
				continue
			}
			telemetry.Event(
				ctx, "notification.email.delivery",
				"outcome", "suppressed",
				"reason", "invalid_list_unsubscribe_url",
				"workspace", item.Workspace,
				"notificationEvent", item.Event,
			)
			continue
		}
		// The Jobs service sends its own outbox through the same provider account
		// as "linear-job-notification-email-<its id>", and both ids count up from
		// 1: sharing that prefix made a Pad row collide with the Jobs row of the
		// same number, and the provider refuses the second send for 24 hours.
		sendCtx, cancelSend := context.WithTimeout(ctx, workerSendTimeout)
		result, err := sender.SendFrom(sendCtx, sharedmail.SendParams{
			To:                 item.ToAddress,
			Subject:            item.Subject,
			Text:               item.Body,
			Hero:               heroForEvent(item.Event),
			ListUnsubscribeURL: listUnsubscribeURL,
			IdempotencyKey:     fmt.Sprintf("linear-pad-notification-email-%d", item.ID),
		})
		cancelSend()
		if err == nil {
			providerID := ""
			if result != nil {
				providerID = result.ProviderID
			}
			markCtx, cancelMark := context.WithTimeout(context.WithoutCancel(ctx), workerSendTimeout)
			ok, markErr := store.MarkDelivered(markCtx, *item, providerID)
			cancelMark()
			if markErr != nil {
				telemetry.Failure(
					ctx, "notification.email.delivery", markErr,
					"stage", "delivery_mark",
					"outboxId", item.ID,
				)
				return
			}
			if !ok {
				leaseLost(ctx, *item, "delivery_mark")
				continue
			}
			telemetry.Event(
				ctx, "notification.email.delivery",
				"outcome", "success",
				"workspace", item.Workspace,
				"notificationEvent", item.Event,
				"attempt", item.Attempts,
			)
			continue
		}
		if errors.Is(err, sharedmail.ErrDailySendCap) {
			// The cap is a per-UTC-day count, so every retry before midnight
			// would be refused too and walk the row to the dead letter. Hold it
			// for tomorrow without spending an attempt, and end the pass: every
			// row behind this one would hit the same cap.
			resume := now().UTC().Truncate(24 * time.Hour).Add(24 * time.Hour)
			deferCtx, cancelDefer := context.WithTimeout(context.WithoutCancel(ctx), workerSendTimeout)
			_, deferErr := store.Defer(deferCtx, *item, resume)
			cancelDefer()
			if deferErr != nil {
				telemetry.Failure(
					ctx, "notification.email.delivery", deferErr,
					"stage", "daily_cap_defer",
					"outboxId", item.ID,
				)
			}
			telemetry.Event(
				ctx, "notification.email.delivery",
				"outcome", "deferred",
				"reason", "daily_send_cap",
				"workspace", item.Workspace,
				"notificationEvent", item.Event,
			)
			return
		}

		nextAttempt := now().UTC().Add(retryDelay(item.Attempts))
		retryCtx, cancelRetry := context.WithTimeout(context.WithoutCancel(ctx), workerSendTimeout)
		ok, deadLettered, retryErr := store.Reschedule(
			retryCtx, *item, nextAttempt, truncateError(err.Error()),
		)
		cancelRetry()
		if retryErr != nil {
			telemetry.Failure(
				ctx, "notification.email.delivery", retryErr,
				"stage", "retry_schedule",
				"outboxId", item.ID,
			)
			return
		}
		if !ok {
			leaseLost(ctx, *item, "retry_schedule")
			continue
		}
		outcome := "retry_scheduled"
		if deadLettered {
			outcome = "dead_lettered"
		}
		telemetry.Failure(
			ctx, "notification.email.delivery", err,
			"outcome", outcome,
			"workspace", item.Workspace,
			"notificationEvent", item.Event,
			"attempt", item.Attempts,
		)
	}
}

// leaseLost records a row whose lease expired mid-pass: another pass has
// reclaimed it and owns its outcome, so this pass moves on to the next row.
func leaseLost(ctx context.Context, item delivery, stage string) {
	telemetry.Event(
		ctx, "notification.email.delivery",
		"outcome", "lease_lost",
		"stage", stage,
		"outboxId", item.ID,
		"workspace", item.Workspace,
		"notificationEvent", item.Event,
	)
}

type postgresStore struct {
	pool       *pgxpool.Pool
	prefs      PreferenceSource
	recipients RecipientPort
}

// leaseUpdate maps the no-row result of a lease-guarded `returning true`
// update to (false, nil): the row is still there, but this pass no longer
// holds its lease.
func leaseUpdate(updated bool, err error) (bool, error) {
	if database.IsNoRows(err) {
		return false, nil
	}
	return updated, err
}

func (s *postgresStore) Claim(ctx context.Context, now time.Time) (*delivery, error) {
	leaseToken, err := database.NewSessionToken()
	if err != nil {
		return nil, err
	}
	var item delivery
	err = s.pool.QueryRow(ctx, `
		with due as (
		  select id
		  from platform.notification_email_outbox
		  where delivered_at is null
		    and dead_lettered_at is null
		    and suppressed_at is null
		    and next_attempt_at <= $1
		    and (lease_expires_at is null or lease_expires_at <= $1)
		  order by next_attempt_at, id
		  for update skip locked
		  limit 1
		)
		update platform.notification_email_outbox outbox
		set attempts=outbox.attempts+1,
		  lease_token=$2,
		  lease_expires_at=$3,
		  updated_at=$1
		from due
		where outbox.id=due.id
		returning outbox.id, outbox.to_address, outbox.subject, outbox.body_text,
		  outbox.attempts, outbox.lease_token, outbox.workspace, outbox.event,
		  coalesce(outbox.list_unsubscribe_url, ''),
		  outbox.profile_id::text, coalesce(outbox.organization_id::text, ''),
		  coalesce(outbox.employer_message_id, 0)`,
		now, leaseToken, now.Add(workerLease),
	).Scan(
		&item.ID, &item.ToAddress, &item.Subject, &item.Body,
		&item.Attempts, &item.LeaseToken, &item.Workspace, &item.Event,
		&item.ListUnsubscribeURL,
		&item.ProfileID, &item.OrganizationID, &item.EmployerMessageID,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

func (s *postgresStore) Reevaluate(
	ctx context.Context,
	item delivery,
	now time.Time,
) (deliveryDisposition, time.Time, error) {
	if item.Workspace == string(WorkspaceEmployer) {
		return suppressDelivery, time.Time{}, nil
	}
	recipients := recipientPortFrom(ctx, s.recipients)
	if recipients == nil {
		return suppressDelivery, time.Time{}, fmt.Errorf("notificationemail recipient port not configured")
	}
	status, err := recipients.CheckEligibility(ctx, s.pool, item.ProfileID, item.ToAddress)
	if err != nil {
		return suppressDelivery, time.Time{}, err
	}
	if !status.Eligible {
		return suppressDelivery, time.Time{}, nil
	}
	if (item.Event == EventReviewDigest || item.Event == EventProgressSummary || item.Event == EventProductUpdates) && !status.EmailVerified {
		verified, err := recipients.HasVerifiedEmailIdentity(ctx, s.pool, item.ProfileID, status.Email)
		if err != nil {
			return suppressDelivery, time.Time{}, err
		}
		if !verified {
			return suppressDelivery, time.Time{}, nil
		}
	}
	params := Params{
		ProfileID:      item.ProfileID,
		OrganizationID: item.OrganizationID,
		Workspace:      Workspace(item.Workspace),
		Event:          item.Event,
	}
	preference, err := resolveDeliveryPreference(ctx, s.pool, params, s.prefs)
	if err != nil {
		return suppressDelivery, time.Time{}, err
	}
	if !preference.Enabled || preference.Cadence == "off" {
		return suppressDelivery, time.Time{}, nil
	}
	next, err := ScheduledAt(
		now, "immediate", preference.Timezone,
		preference.QuietHoursStart, preference.QuietHoursEnd,
	)
	if err != nil {
		// Malformed stored timezone or quiet-hours preferences must not fail
		// Reevaluate and wedge the outbox pass in an infinite Defer loop.
		//nolint:nilerr // malformed preference must not wedge outbox in Defer loop
		return deliverNow, time.Time{}, nil
	}
	if next.After(now.Add(time.Second)) {
		return deferDelivery, next, nil
	}
	return deliverNow, time.Time{}, nil
}

func (s *postgresStore) Defer(
	ctx context.Context,
	item delivery,
	nextAttempt time.Time,
) (bool, error) {
	tag, err := s.pool.Exec(ctx, `
		update platform.notification_email_outbox
		set attempts=greatest(attempts-1, 0),
		  next_attempt_at=$3,
		  lease_token='',
		  lease_expires_at=null,
		  updated_at=now()
		where id=$1 and lease_token=$2
		  and delivered_at is null
		  and dead_lettered_at is null
		  and suppressed_at is null`,
		item.ID, item.LeaseToken, nextAttempt.UTC(),
	)
	return tag.RowsAffected() == 1, err
}

func (s *postgresStore) Suppress(
	ctx context.Context,
	item delivery,
) (bool, error) {
	var updated bool
	err := s.pool.QueryRow(ctx, `
		update platform.notification_email_outbox
		set suppressed_at=now(),
		  lease_token='',
		  lease_expires_at=null,
		  updated_at=now()
		where id=$1 and lease_token=$2
		  and delivered_at is null
		  and dead_lettered_at is null
		  and suppressed_at is null
		returning true`,
		item.ID, item.LeaseToken,
	).Scan(&updated)
	return leaseUpdate(updated, err)
}

func (s *postgresStore) MarkDelivered(
	ctx context.Context,
	item delivery,
	providerID string,
) (bool, error) {
	var updated bool
	err := s.pool.QueryRow(ctx, `
		update platform.notification_email_outbox
		set delivered_at=now(),
		  provider_id=$3,
		  lease_token='',
		  lease_expires_at=null,
		  last_error='',
		  updated_at=now()
		where id=$1 and lease_token=$2
		  and delivered_at is null
		  and dead_lettered_at is null
		  and suppressed_at is null
		returning true`,
		item.ID, item.LeaseToken, strings.TrimSpace(providerID),
	).Scan(&updated)
	return leaseUpdate(updated, err)
}

func (s *postgresStore) Reschedule(
	ctx context.Context,
	item delivery,
	nextAttempt time.Time,
	deliveryError string,
) (bool, bool, error) {
	deadLettered := item.Attempts >= maxAttempts
	var updated bool
	err := s.pool.QueryRow(ctx, `
		update platform.notification_email_outbox
		set next_attempt_at=case when $4 then next_attempt_at else $3 end,
		  dead_lettered_at=case when $4 then now() else null end,
		  lease_token='',
		  lease_expires_at=null,
		  last_error=$5,
		  updated_at=now()
		where id=$1 and lease_token=$2
		  and delivered_at is null
		  and dead_lettered_at is null
		  and suppressed_at is null
		returning true`,
		item.ID, item.LeaseToken, nextAttempt.UTC(), deadLettered, deliveryError,
	).Scan(&updated)
	updated, err = leaseUpdate(updated, err)
	return updated, deadLettered && updated, err
}

func retryDelay(attempt int) time.Duration {
	if attempt < 1 {
		attempt = 1
	}
	shift := attempt - 1
	if shift > 8 {
		shift = 8
	}
	delay := time.Minute * time.Duration(1<<shift)
	if delay > 6*time.Hour {
		return 6 * time.Hour
	}
	return delay
}

func truncateError(value string) string {
	value = strings.TrimSpace(value)
	if utf8.RuneCountInString(value) <= 2_000 {
		return value
	}
	return string([]rune(value)[:2_000])
}

var _ deliveryStore = (*postgresStore)(nil)

// heroForEvent picks the banner a learning digest is wrapped with.
func heroForEvent(event string) string {
	switch event {
	case EventReviewDigest:
		return sharedmail.HeroLearn
	case EventProgressSummary:
		return sharedmail.HeroProgress
	default:
		return sharedmail.HeroUpdate
	}
}
