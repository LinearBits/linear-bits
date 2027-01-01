import { countLabel } from '@/lib/utils/plural';
import type { ReactNode } from 'react';
import {
  BugIcon,
  CircleDollarSignIcon,
  CreditCardIcon,
  CrownIcon,
  HourglassIcon,
  MessagesSquareIcon,
  PercentIcon,
  PiggyBankIcon,
  ServerIcon,
  SparklesIcon,
  TimerIcon,
  Undo2Icon,
  UserMinusIcon,
  WebhookIcon,
  type LucideIcon,
} from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';
import { StatCard } from '@admin/shell/StatCard';
import { cn } from '@linearbits/shared/ui/cn';
import { mrrTileCaption, nonUsdRefundNote, type AdminMetrics } from './metricsApi';
import { formatMoney } from '@admin/lib/format';
import { LoadingLine } from '@admin/shell/forms/adminFormUi';

/**
 * The "is anyone being badly served right now" panel.
 *
 * Every number here is one a person can act on within the hour: someone is
 * waiting for a reply, a renewal is failing, a trial is about to convert. The
 * existing Metrics panel is a size report; this is a duty roster.
 *
 * Cards turn red on a threshold rather than a trend, because at this size a
 * trend over three tickets is noise while "one person has waited four days" is
 * a fact.
 *
 * A card links out only when a filter reproduces exactly what it counts. The
 * support cards map onto the feedback queue; the 30-day money cards do not, and
 * a link that lands on the wrong list is worse than no link.
 */

const OPS_NOTE =
  'From the customer-operations block of /api/admin/metrics, cached by the API for 20 seconds (opsMetricsTTL) and polled every 30 seconds.';

/** One labelled row of cards, its purpose behind an eye. */
function TileGroup({
  label,
  icon: Icon,
  info,
  children,
}: {
  label: string;
  icon: LucideIcon;
  info: AdminInfo;
  children: ReactNode;
}) {
  return (
    <section aria-label={label}>
      <h3 className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-ink3">
        <Icon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
        {label}
        <InfoButton
          info={{ title: label, ...info }}
          label={`About ${label}`}
          icon={Icon}
          className="size-6"
        />
      </h3>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-2">
        {children}
      </div>
    </section>
  );
}

/** The class the tests and admin.css hover rule hang off. */
const TILE = 'admin-kpi-tile';

function hours(value: number | null): string {
  if (value == null) return '—';
  if (value < 1) return `${Math.round(value * 60)}m`;
  if (value < 48) return `${value.toFixed(1)}h`;
  return `${Math.round(value / 24)}d`;
}

export function CustomerOpsPanel({
  metrics,
  error,
}: {
  metrics: AdminMetrics | null;
  error?: string;
}) {
  if (!metrics) {
    if (error)
      return (
        <p className={cn(consoleChrome.empty, 'text-bad')} role="alert">
          Ops metrics unavailable: {error}
        </p>
      );
    return <LoadingLine>Loading customer ops…</LoadingLine>;
  }
  const ops = metrics.ops;
  if (!ops) {
    return (
      <p
        className={cn(consoleChrome.empty, metrics.opsAvailable === false && 'text-bad')}
        role="alert"
      >
        {metrics.opsAvailable === false
          ? 'Customer ops metrics unavailable. Other dashboard totals are still live.'
          : 'This API build does not report customer ops yet.'}
      </p>
    );
  }

  const { revenue, refunds, support, reliability } = ops;
  const oldestDays = support.oldestWaitingDays;
  const refundsKnown = refunds.available !== false;
  const costs = metrics.costs;
  const mrrCaption = mrrTileCaption(revenue);

  return (
    <div className="space-y-3">
      {/* The deck keeps the last good payload when a poll fails. Every other
          metrics panel said so; this one kept "0 need a reply" looking current. */}
      {error ? (
        <p role="status" className="text-[11px] text-warn">
          Last refresh failed — showing the previous figures.
        </p>
      ) : null}
      <TileGroup
        label="Waiting on us"
        icon={MessagesSquareIcon}
        info={{
          summary:
            'People waiting on the team right now. Each card turns red the moment one person is waiting, not on a trend.',
          points: [
            'Needs a reply and Longest wait open the feedback queue filtered to exactly what they count.',
            'Priority waiting counts high and urgent tickets — the "Priority support" Pro sells.',
            'Payments failing is the past-due dunning queue in Revenue.',
          ],
          note: OPS_NOTE,
        }}
      >
        <StatCard
          className={TILE}
          label="Needs a reply"
          value={support.awaitingUs.toLocaleString()}
          sub={`${support.open} open · ${support.new24h} new today`}
          icon={MessagesSquareIcon}
          tone="accent"
          alarm={support.awaitingUs > 0}
          to="/admin/feedback?unresolved=1&awaiting=1"
          info={{
            summary: 'Open tickets where the last word was the customer’s.',
            note: OPS_NOTE,
          }}
        />
        <StatCard
          className={TILE}
          label="Longest wait"
          value={oldestDays == null ? '—' : `${oldestDays.toFixed(1)}d`}
          sub={`${support.neverAnswered} never answered`}
          icon={HourglassIcon}
          tone="warn"
          // A first reply that has not happened in two days is the point at
          // which people stop waiting and start asking their bank instead.
          alarm={oldestDays != null && oldestDays >= 2}
          to="/admin/feedback?unresolved=1&awaiting=1"
          info={{
            summary:
              'How long the oldest waiting customer has waited. Red from two days, when people start asking their bank instead.',
            note: OPS_NOTE,
          }}
        />
        <StatCard
          className={TILE}
          label="Priority waiting"
          value={(support.priorityWaiting ?? 0).toLocaleString()}
          sub={`of ${support.awaitingUs} · median 1st reply ${hours(support.medianFirstReplyHours)}`}
          icon={CrownIcon}
          tone="warn"
          // Pro is sold on "Priority support". A queued priority ticket is
          // that promise going unmet, so it alarms at one, not at a trend.
          alarm={(support.priorityWaiting ?? 0) > 0}
          {...(support.awaitingUs > 0
            ? {
                ring: {
                  value: support.priorityWaiting ?? 0,
                  max: support.awaitingUs,
                  label: 'Share of waiting tickets that are priority',
                },
              }
            : {})}
          // No link: this counts high *and* urgent, and the feedback filter
          // takes one priority, so any link would drop half the queue.
          info={{
            summary:
              'Waiting tickets filed at high or urgent priority, with the median time to a first reply.',
            note: `No link: the feedback filter takes one priority at a time. ${OPS_NOTE}`,
          }}
        />
        <StatCard
          className={TILE}
          label="Payments failing"
          value={revenue.pastDue.toLocaleString()}
          sub="past due — card needs updating"
          icon={CreditCardIcon}
          tone="warn"
          alarm={revenue.pastDue > 0}
          info={{
            summary:
              'Subscriptions in past_due: a renewal failed and the card needs updating. Revenue → Past due lists them oldest first.',
            note: OPS_NOTE,
          }}
        />
      </TileGroup>

      <TileGroup
        label="Money"
        icon={CircleDollarSignIcon}
        info={{
          summary:
            'Recurring revenue priced from the live plan catalog against the cycle each subscriber bought, with trials, refunds and cancellations beside it.',
          points: [
            'MRR excludes trialing and comped accounts; an unpriced subscriber marks MRR as an undercount.',
            'Refund sums are USD only; refunds in other currencies are counted and named, never added.',
          ],
          note: `No 30-day card links out: no list in the console filters to exactly these windows. ${OPS_NOTE}`,
        }}
      >
        <StatCard
          className={TILE}
          label="MRR"
          value={formatMoney(revenue.mrrCents)}
          sub={mrrCaption.sub}
          alarm={mrrCaption.alarm}
          icon={CircleDollarSignIcon}
          tone="good"
          info={{
            summary:
              'Monthly recurring revenue from billed subscriptions, priced from the plan catalog per cycle.',
            note: OPS_NOTE,
          }}
        />
        <StatCard
          className={TILE}
          label="Trialing"
          value={revenue.trialing.toLocaleString()}
          sub={`${revenue.trialEndingIn3d} convert within 3d`}
          icon={TimerIcon}
          tone="info"
          info={{
            summary:
              'Accounts on a trial. Those converting within three days are next week’s billing questions.',
            note: OPS_NOTE,
          }}
        />
        <StatCard
          className={TILE}
          label="Trial conversion"
          value={
            revenue.trialConversionRate == null
              ? '—'
              : `${Math.round(revenue.trialConversionRate * 100)}%`
          }
          icon={PercentIcon}
          tone="good"
          // Measured over trials that have had time to resolve, so the
          // denominator is not padded with trials still running.
          sub={
            revenue.trialsSettled > 0
              ? `${revenue.trialsConverted} of ${revenue.trialsSettled} settled trials`
              : 'no settled trials yet'
          }
          info={{
            summary:
              'Trials started 7–37 days ago that became paid, over all of them — trials still running are left out of the denominator.',
            note: OPS_NOTE,
          }}
        />
        {/* A refund ledger the API could not read used to arrive as zeros and
              render as "$0 refunded" — the reassuring answer, unearned. */}
        <StatCard
          className={TILE}
          label="Refunded 30d"
          value={refundsKnown ? formatMoney(refunds.amountCents30d) : '—'}
          sub={
            refundsKnown
              ? `${countLabel(refunds.count30d, 'refund')}${nonUsdRefundNote(refunds.nonUsdCount30d)} · ` +
                `${formatMoney(refunds.amountCentsAll)} all time${nonUsdRefundNote(refunds.nonUsdCountAll)}`
              : 'Refund ledger unavailable'
          }
          icon={Undo2Icon}
          tone="neutral"
          info={{
            summary:
              'Refunds issued in the last 30 days and all time, in USD. Revenue → Refunds lists every one.',
            note: OPS_NOTE,
          }}
        />
        <StatCard
          className={TILE}
          label="Canceled 30d"
          value={revenue.canceled30d.toLocaleString()}
          sub="subscriptions ended"
          icon={UserMinusIcon}
          tone="neutral"
          info={{ summary: 'Subscriptions that ended in the last 30 days.', note: OPS_NOTE }}
        />
      </TileGroup>

      {/* MRR without costs is a vanity number. The margin card is the one
          figure the owner runs the company on, so it is unavailable — not
          zero — until every fixed cost is declared. */}
      <TileGroup
        label="Margin"
        icon={PiggyBankIcon}
        info={{
          summary:
            'MRR minus what it costs to run: fixed hosting costs declared in the API env, and metered AI, mail and Stripe fees.',
          points: [
            'The margin stays unavailable — never $0 — until every fixed-cost env var is set; the card names the missing ones.',
            'The ring is margin as a share of MRR.',
          ],
          note: 'Computed on every poll from the customer-ops block and the AI and mail usage ledgers.',
        }}
      >
        {costs ? (
          <>
            <StatCard
              className={TILE}
              label="Margin / month"
              value={costs.available ? formatMoney(costs.marginCents) : '—'}
              sub={
                costs.available ? (
                  `${formatMoney(costs.mrrCents)} MRR − ${formatMoney(costs.fixedCents + costs.variableCents)} costs`
                ) : (
                  <>
                    Set monthly cost vars
                    {costs.missing?.length ? (
                      <span className="sr-only">: {costs.missing.join(', ')}</span>
                    ) : null}
                  </>
                )
              }
              icon={PiggyBankIcon}
              tone="good"
              alarm={costs.available && costs.marginCents < 0}
              {...(!costs.available && costs.missing?.length
                ? {
                    info: {
                      title: 'Missing cost variables',
                      summary: 'Set these server env vars to compute monthly margin:',
                      points: costs.missing.map((name) => (
                        <code key={name} className="break-words text-xs">
                          {name}
                        </code>
                      )),
                    },
                  }
                : {})}
              {...(costs.available && costs.mrrCents > 0
                ? {
                    ring: {
                      value: Math.max(0, costs.marginCents),
                      max: costs.mrrCents,
                      label: 'Margin as a share of MRR',
                    },
                  }
                : {})}
            />
            <StatCard
              className={TILE}
              label="Fixed costs"
              value={costs.available ? formatMoney(costs.fixedCents) : '—'}
              sub="hosting · runner · domains · other"
              icon={ServerIcon}
              tone="neutral"
              {...(costs.available
                ? {
                    bars: [
                      costs.fixed.railwayCents,
                      costs.fixed.linodeCents,
                      costs.fixed.domainsCents,
                      costs.fixed.otherCents,
                    ],
                  }
                : {})}
            />
            <StatCard
              className={TILE}
              label="Variable costs"
              value={costs.usageAvailable ? formatMoney(costs.variableCents) : '—'}
              sub={
                costs.usageAvailable
                  ? `AI ${formatMoney(costs.variable.openaiCents)} · mail ${formatMoney(costs.variable.mailCents)} · Stripe ${formatMoney(costs.variable.stripeFeeCents)}`
                  : 'usage ledgers unavailable'
              }
              icon={SparklesIcon}
              tone="info"
              info={{
                summary:
                  'Metered AI spend and mail sends this month, plus Stripe fees derived from MRR. System → AI spend breaks the AI part down by feature and model.',
              }}
            />
          </>
        ) : (
          <StatCard
            className={TILE}
            label="Margin / month"
            value="—"
            sub="this API build does not report costs"
            icon={PiggyBankIcon}
            tone="neutral"
          />
        )}
      </TileGroup>

      <TileGroup
        label="Reliability"
        icon={BugIcon}
        info={{
          summary:
            'Signals that customers are hitting breakage: crash beacons from their browsers and Stripe events that have not been applied.',
          points: [
            'Client errors lists every fingerprint in the Client errors panel, where it can be resolved or muted.',
            'A Stripe backlog means someone paid and their entitlement has not landed yet.',
          ],
          note: OPS_NOTE,
        }}
      >
        <StatCard
          className={TILE}
          label="Client errors 24h"
          value={reliability.clientErrors24h.toLocaleString()}
          sub={`${reliability.clientErrorUsers24h} accounts affected`}
          icon={BugIcon}
          tone="neutral"
          alarm={reliability.clientErrorUsers24h > 0}
          info={{
            summary:
              'Crash beacons received in the last 24 hours, and the signed-in accounts that sent them.',
            note: OPS_NOTE,
          }}
        />
        <StatCard
          className={TILE}
          label="Stripe backlog"
          value={reliability.webhookUnprocessed.toLocaleString()}
          // A backlog with no processed row ever is the failure this card
          // exists to catch (the worker never started), and "no events yet"
          // denied the number sitting above it.
          sub={
            reliability.webhookLagSeconds != null
              ? `last processed ${hours(reliability.webhookLagSeconds / 3600)} ago`
              : reliability.webhookUnprocessed > 0
                ? 'nothing has ever been processed'
                : 'no events yet'
          }
          icon={WebhookIcon}
          tone="neutral"
          // Unprocessed webhooks mean entitlements are not landing: someone
          // paid and did not get what they paid for.
          alarm={reliability.webhookUnprocessed > 0}
          info={{
            summary:
              'Stripe webhook events received but not yet processed. System → Webhooks lists the receipts by status.',
            note: OPS_NOTE,
          }}
        />
      </TileGroup>
    </div>
  );
}
