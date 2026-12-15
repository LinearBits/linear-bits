package admin

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strconv"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"golang.org/x/sync/singleflight"
)

// The customer-operations view of the dashboard.
//
// The existing metrics payload answers "how big are we": user counts, content
// counts, schema health. It does not answer the questions that actually decide
// whether customers are being served — is anyone waiting for a support reply,
// are renewals failing, how much did we refund, how many people are mid-trial
// and about to be charged. Those are the numbers that tell you something is
// wrong *before* the refund requests arrive.
//
// Everything here is one round trip and cached, because the dashboard is
// polled and these are aggregates over the largest tables in the database.

// opsSnapshot is the customer-operations block of the metrics payload.
type opsSnapshot struct {
	Revenue     opsRevenue     `json:"revenue"`
	Refunds     opsRefunds     `json:"refunds"`
	Support     opsSupport     `json:"support"`
	Reliability opsReliability `json:"reliability"`
}

// opsRevenue values MRR from the cycle each subscriber actually bought, priced
// against the live catalog, and counts only subscriptions that are really being
// billed. Trialing and comped accounts are reported separately because counting
// them as revenue is how a dashboard ends up flattering itself.
type opsRevenue struct {
	MRRCents int64 `json:"mrrCents"`
	// MRRUnpriced counts active subscribers whose billing cycle could not be
	// priced against the catalog — subscriptions written before the cycle was
	// recorded, or on a price that is no longer sold. They contribute nothing to
	// MRRCents, so a non-zero value here means the figure is an undercount, and
	// the console says so rather than letting it read as churn.
	MRRUnpriced  int `json:"mrrUnpriced"`
	PayingActive int `json:"payingActive"`
	Trialing     int `json:"trialing"`
	Comped       int `json:"comped"`
	PastDue      int `json:"pastDue"`
	Canceled30d  int `json:"canceled30d"`
	// TrialEndingIn3d is the population about to be charged for the first time:
	// the single best predictor of next week's support volume.
	TrialEndingIn3d int `json:"trialEndingIn3d"`
	// Trial funnel, measured over trials that have HAD TIME to resolve — those
	// started between 37 and 7 days ago. Counting trials started this week
	// would report most of them as failures purely because the 7-day clock has
	// not run out, which reads as a collapsing funnel every single day.
	TrialsSettled   int `json:"trialsSettled"`
	TrialsConverted int `json:"trialsConverted"`
	// Nil rather than 0 when no trial has settled yet: "no data" and "nobody
	// converted" are opposite facts and must not render the same.
	TrialConversionRate *float64 `json:"trialConversionRate"`
}

type opsRefunds struct {
	// Available is false when the refund ledger could not be read (or no
	// billing repository is wired). The amounts are then zero placeholders,
	// not "nothing was refunded", and the console must say so.
	Available      bool  `json:"available"`
	Count30d       int   `json:"count30d"`
	AmountCents30d int64 `json:"amountCents30d"`
	CountAll       int   `json:"countAll"`
	AmountCentsAll int64 `json:"amountCentsAll"`
	// The amounts are USD only; these count refunds made in another currency
	// and left out of them.
	NonUSDCount30d int `json:"nonUsdCount30d"`
	NonUSDCountAll int `json:"nonUsdCountAll"`
}

// opsSupport is the SLA picture. AwaitingUs is the number that matters: open
// tickets where the last word was the customer's (or where nobody has said
// anything at all).
type opsSupport struct {
	Open              int      `json:"open"`
	AwaitingUs        int      `json:"awaitingUs"`
	NeverAnswered     int      `json:"neverAnswered"`
	OldestWaitingDays *float64 `json:"oldestWaitingDays"`
	MedianFirstReplyH *float64 `json:"medianFirstReplyHours"`
	New24h            int      `json:"new24h"`
	// PriorityWaiting is the subset of AwaitingUs filed at high/urgent — the
	// tickets the Pro plan's "Priority support" line is a promise about.
	PriorityWaiting int `json:"priorityWaiting"`
}

type opsReliability struct {
	ClientErrors24h     int `json:"clientErrors24h"`
	ClientErrorUsers24h int `json:"clientErrorUsers24h"`
	WebhookUnprocessed  int `json:"webhookUnprocessed"`
	// WebhookBacklog counts events stuck in 'processing' past the claim lease
	// or left 'failed' for longer than opsalert's backlog window — the same
	// line the live alert draws, so the report and the page cannot disagree.
	WebhookBacklog    int      `json:"webhookBacklog"`
	WebhookLagSeconds *float64 `json:"webhookLagSeconds"`
}

// opsMetricsTTL keeps a polled dashboard from re-running these aggregates on
// every tick. Short enough that an operator watching a live incident still sees
// movement, long enough that ten open admin tabs cost one query.
const opsMetricsTTL = 20 * time.Second

type opsCache struct {
	mu       sync.Mutex
	snapshot opsSnapshot
	at       time.Time
	ok       bool
	loads    singleflight.Group
}

var opsMetricsCache opsCache

// canceled30dSQL counts the subscriptions that ended in the last 30 days, read
// from the transition ledger. The profile row cannot answer it: a Stripe
// cancellation runs ClearSubscription, which sets the plan to free, the status
// to none and the period end to null, so the old "status canceled or none,
// plan not free, period ended within 30 days" read matched nobody and the tile
// and the daily report said 0 whatever churned. A subscription that ended
// before its first payment (incomplete) is not churn — the same rule billing's
// own "ever subscribed" check applies. Shared by the dashboard and the daily
// report so the two cannot drift apart again.
const canceled30dSQL = `(select count(distinct e.profile_id)
     from billing.subscription_events e
     join public.profiles p on p.id = e.profile_id and not p.is_test
    where e.status = 'canceled'
      and e.previous_status not in ('incomplete', 'incomplete_expired')
      and e.created_at > now() - interval '30 days')`

// opsMetricsQuery is deliberately one statement. Run as separate counts these
// were ~15 sequential scans over profiles, product_feedback, client_errors and
// stripe_webhook_events — the same mistake dashCountsQuery already documents.
var opsMetricsQuery = `
with cycle_price as (
  -- Monthly-equivalent value of each purchasable cycle, from the live catalog.
  --
  -- Joined on the whole (plan, cycle, price book) key, because that is what
  -- billing.plan_prices is keyed by and what the product actually sells: three
  -- Pro cycles across two price books. This used to join billing.plans on
  -- plan_id alone and normalise on billing.plans.interval — a plan-level column
  -- defaulting to 'month' that nothing ever writes — so the year branch could
  -- not fire and every subscriber was valued at the standard monthly price.
  -- An annual subscriber was counted at 2.6x their real contribution and a
  -- Regional Access monthly one at 2.8x.
  select plan_id,
         interval,
         price_book,
         case interval
           -- Both conversions round rather than truncate, so neither cycle is
           -- systematically understated (integer division dropped up to 11
           -- cents per annual subscriber).
           when 'year'  then round(price_cents / 12.0)::integer
           -- 52 weeks / 12 months.
           when 'week'  then round(price_cents * 52.0 / 12.0)::integer
           else price_cents
         end as monthly_cents
  from billing.plan_prices
  where active = true
),
subs as (
  select p.plan_id, p.subscription_status, p.current_period_end,
         p.billing_interval, p.billing_price_book
  from public.profiles p
  where p.is_anonymous = false and not p.is_test and p.plan_id <> 'free'
),
settled_trials as (
  -- One row per profile whose trial started long enough ago to have resolved.
  select distinct e.profile_id, min(e.created_at) as started_at
  from billing.subscription_events e
  join public.profiles p on p.id = e.profile_id and not p.is_test
  where e.status = 'trialing'
    and e.created_at between now() - interval '37 days' and now() - interval '7 days'
  group by e.profile_id
),
open_feedback as (
  select created_at, first_response_at, last_reply_role, priority
  from crm_ops.tickets
  where ticket_origin = 'product_feedback'
    and status not in ('resolved', 'declined', 'duplicate', 'closed')
)
select
  coalesce((
    select sum(coalesce(cp.monthly_cents, 0))
    from subs s
    join cycle_price cp
      on cp.plan_id = s.plan_id
     and cp.interval = s.billing_interval
     and cp.price_book = s.billing_price_book
    where s.subscription_status = 'active'
  ), 0)::bigint                                                                  as mrr_cents,
  -- Active subscribers whose cycle this query could not price: rows written
  -- before billing_interval existed, or on a price the catalog no longer sells.
  -- Surfaced rather than absorbed — an MRR that quietly omits people reads as a
  -- drop, and one that quietly assumes 'month' for them is a guess presented as
  -- a measurement.
  (
    select count(*)
    from subs s
    left join cycle_price cp
      on cp.plan_id = s.plan_id
     and cp.interval = s.billing_interval
     and cp.price_book = s.billing_price_book
    where s.subscription_status = 'active' and cp.plan_id is null
  )                                                                              as mrr_unpriced,
  (select count(*) from subs where subscription_status = 'active')               as paying_active,
  (select count(*) from subs where subscription_status = 'trialing')             as trialing,
  -- An expired comp keeps its status (nothing resets it) but is Free again.
  (select count(*) from subs where subscription_status = 'comp'
    and (current_period_end is null or current_period_end > now()))                                            as comped,
  (select count(*) from subs where subscription_status = 'past_due')             as past_due,
  ` + canceled30dSQL + `                                                          as canceled_30d,
  (select count(*) from subs
    where subscription_status = 'trialing'
      and current_period_end is not null
      and current_period_end between now() and now() + interval '3 days')        as trial_ending_3d,
  (select count(*) from settled_trials)                                          as trials_settled,
  (select count(*) from settled_trials t
    where exists (
      select 1 from billing.subscription_events e
      where e.profile_id = t.profile_id
        and e.status = 'active'
        and e.created_at > t.started_at))                                        as trials_converted,
  (select count(*) from open_feedback)                                           as support_open,
  (select count(*) from open_feedback where last_reply_role in ('', 'reporter')) as support_awaiting,
  (select count(*) from open_feedback where first_response_at is null)           as support_unanswered,
  (select extract(epoch from (now() - min(created_at))) / 86400.0
     from open_feedback where first_response_at is null)                         as support_oldest_days,
  (select percentile_cont(0.5) within group (
     order by extract(epoch from (first_response_at - created_at)) / 3600.0)
   from crm_ops.tickets
   where ticket_origin = 'product_feedback'
     and first_response_at is not null
     and created_at > now() - interval '30 days')                                as support_median_h,
  (select count(*) from crm_ops.tickets
    where ticket_origin = 'product_feedback'
      and created_at > now() - interval '24 hours')                              as support_new_24h,
  (select count(*) from open_feedback
    where last_reply_role in ('', 'reporter')
      and priority in ('high', 'urgent'))                                        as support_priority_waiting,
  -- received_at, not occurred_at: the client-reported time is nullable and
  -- comes from a page that is by definition misbehaving, so a broken clock
  -- would silently drop crashes out of the window.
  coalesce((select count(*) from public.client_error_reports
    where received_at > now() - interval '24 hours'), 0)                         as client_errors_24h,
  coalesce((select count(distinct profile_id) from public.client_error_reports
    where received_at > now() - interval '24 hours' and profile_id is not null), 0) as client_error_users_24h,
  (select count(*) from billing.stripe_webhook_events where processed_at is null) as webhook_unprocessed,
  -- A failed event an owner dismissed (migration 347) no longer counts: it
  -- stopped paging, and the tile would otherwise stay red for good.
  (select count(*) from billing.stripe_webhook_events
    where status in ('processing', 'failed') and dismissed_at is null
      and processed_at < now() - interval '` + webhookBacklogMinutes + ` minutes')  as webhook_backlog,
  (select extract(epoch from (now() - max(processed_at)))
     from billing.stripe_webhook_events)                                          as webhook_lag_seconds`

// webhookBacklogMinutes is the shared opsalert window, as SQL interval text.
var webhookBacklogMinutes = strconv.Itoa(int(opsalert.DefaultThresholds().WebhookBacklog.Minutes()))

// opsMetrics returns the customer-operations block, cached for opsMetricsTTL.
// A failed aggregate is unavailable, never an authoritative zero snapshot.
func (h *Handler) opsMetrics(ctx context.Context) (*opsSnapshot, error) {
	if h == nil || h.db == nil || h.db.Pool() == nil {
		return nil, errors.New("ops metrics database unavailable")
	}
	opsMetricsCache.mu.Lock()
	if opsMetricsCache.ok && time.Since(opsMetricsCache.at) < opsMetricsTTL {
		cached := opsMetricsCache.snapshot
		opsMetricsCache.mu.Unlock()
		return &cached, nil
	}
	opsMetricsCache.mu.Unlock()

	// The aggregate runs outside the cache lock, so a slow refresh no longer
	// queues every dashboard load behind it; concurrent misses share one load.
	flight := opsMetricsCache.loads.DoChan("ops", func() (snap any, err error) {
		// DoChan re-panics off the request goroutine; keep a panic a request error.
		defer func() {
			if p := recover(); p != nil {
				snap, err = nil, fmt.Errorf("ops metrics load panicked: %v", p)
			}
		}()
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
		defer cancel()
		return h.loadOpsMetrics(loadCtx)
	})
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case result := <-flight:
		if result.Err != nil {
			// The shared load ran on the first caller's context; retry on ours if it went away.
			if errors.Is(result.Err, context.Canceled) || errors.Is(result.Err, context.DeadlineExceeded) {
				return h.loadOpsMetrics(ctx)
			}
			return nil, result.Err
		}
		s := *result.Val.(*opsSnapshot)
		return &s, nil
	}
}

func (h *Handler) loadOpsMetrics(ctx context.Context) (*opsSnapshot, error) {
	var s opsSnapshot
	err := h.db.Pool().QueryRow(ctx, opsMetricsQuery).Scan(
		&s.Revenue.MRRCents, &s.Revenue.MRRUnpriced, &s.Revenue.PayingActive, &s.Revenue.Trialing,
		&s.Revenue.Comped, &s.Revenue.PastDue, &s.Revenue.Canceled30d,
		&s.Revenue.TrialEndingIn3d,
		&s.Revenue.TrialsSettled, &s.Revenue.TrialsConverted,
		&s.Support.Open, &s.Support.AwaitingUs, &s.Support.NeverAnswered,
		&s.Support.OldestWaitingDays, &s.Support.MedianFirstReplyH, &s.Support.New24h,
		&s.Support.PriorityWaiting,
		&s.Reliability.ClientErrors24h, &s.Reliability.ClientErrorUsers24h,
		&s.Reliability.WebhookUnprocessed, &s.Reliability.WebhookBacklog, &s.Reliability.WebhookLagSeconds,
	)
	if err != nil {
		slog.Warn("admin: ops metrics query failed", "error", err)
		return nil, err
	}

	if s.Revenue.TrialsSettled > 0 {
		rate := float64(s.Revenue.TrialsConverted) / float64(s.Revenue.TrialsSettled)
		s.Revenue.TrialConversionRate = &rate
	}

	refundsRead := false
	if h.billing != nil {
		if totals, err := h.billing.RefundSummary(ctx); err != nil {
			slog.Warn("admin: refund summary failed", "error", err)
		} else {
			refundsRead = true
			s.Refunds = opsRefunds{
				Available:      true,
				Count30d:       totals.Count30d,
				AmountCents30d: totals.AmountCents30d,
				CountAll:       totals.CountAll,
				AmountCentsAll: totals.AmountCentsAll,
				NonUSDCount30d: totals.NonUSDCount30d,
				NonUSDCountAll: totals.NonUSDCountAll,
			}
		}
	}

	// A failed refund read is reported, not cached: the zero placeholders must
	// not be served as the refund ledger for the rest of the TTL. Without a
	// billing repository there is nothing to retry, so that snapshot caches.
	if refundsRead || h.billing == nil {
		opsMetricsCache.mu.Lock()
		opsMetricsCache.snapshot, opsMetricsCache.at, opsMetricsCache.ok = s, time.Now(), true
		opsMetricsCache.mu.Unlock()
	}
	return &s, nil
}

// resetOpsMetricsCache exists for tests that need a cold read.
func resetOpsMetricsCache() {
	opsMetricsCache.mu.Lock()
	defer opsMetricsCache.mu.Unlock()
	opsMetricsCache.ok = false
}
