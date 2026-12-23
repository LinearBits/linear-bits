import {
  ActivityIcon,
  ArrowRightIcon,
  CreditCardIcon,
  GaugeIcon,
  LockIcon,
  ShieldAlertIcon,
  SparklesIcon,
} from 'lucide-react';
import { Metric, MetricGrid, pct, ReportTable, Section } from './analyticsUi';
import type { EngagementReport } from './engagementApi';

type BreakdownRow = { key: string; events: number; users: number };

export function MonetizationFunnelPanel({ report }: { report: EngagementReport }) {
  const m = report.monetization ?? {
    paywallViews: 0,
    lockViews: 0,
    upgradeDialogViews: 0,
    checkoutStarts: 0,
    purchases: 0,
    quotaWalls: 0,
    quotaExhausted: 0,
    portalOpens: 0,
    byReason: [],
    byFeature: [],
    byPlan: [],
  };
  const t = report.telemetry ?? {
    eventsIngested: 0,
    distinctEventNames: 0,
    bySection: [],
    topMonetizationSteps: [],
  };
  const gateImpressions = m.paywallViews + m.lockViews;

  return (
    <div className="space-y-5" data-testid="monetization-funnel-panel">
      <MetricGrid>
        <Metric
          label="Gate impressions"
          value={gateImpressions}
          icon={LockIcon}
          detail={`${m.paywallViews} paywalls · ${m.lockViews} inline locks`}
        />
        <Metric
          label="Upgrade dialogs"
          value={m.upgradeDialogViews}
          icon={SparklesIcon}
          tone="accent"
          detail={
            gateImpressions > 0
              ? `${pct(m.upgradeDialogViews, gateImpressions)} of gate impressions`
              : 'Waiting for gate events'
          }
        />
        <Metric
          label="Checkout starts"
          value={m.checkoutStarts}
          icon={CreditCardIcon}
          tone="info"
          detail={
            m.upgradeDialogViews > 0
              ? `${pct(m.checkoutStarts, m.upgradeDialogViews)} of upgrade dialogs`
              : 'Stripe sessions started'
          }
        />
        <Metric
          label="Confirmed purchases"
          value={m.purchases}
          icon={ArrowRightIcon}
          tone="good"
          detail={
            m.checkoutStarts > 0
              ? `${pct(m.purchases, m.checkoutStarts)} checkout-to-purchase`
              : 'Webhook-confirmed flips'
          }
        />
      </MetricGrid>

      <MetricGrid>
        <Metric
          label="Quota walls viewed"
          value={m.quotaWalls}
          icon={GaugeIcon}
          tone="warn"
          detail={`${m.quotaExhausted} run-quota exhaustion hits`}
        />
        <Metric
          label="Billing portal opens"
          value={m.portalOpens}
          icon={ShieldAlertIcon}
          detail="Customer subscription management opens"
        />
        <Metric
          label="Telemetry ingested"
          value={t.eventsIngested}
          icon={ActivityIcon}
          tone="info"
          detail={`${t.distinctEventNames} closed-set event types observed`}
        />
      </MetricGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section
          title="Monetization triggers by feature"
          info={{
            summary: 'Closed-set features triggering paywalls, inline locks, or upgrade dialogs.',
          }}
        >
          <ReportTable<BreakdownRow>
            label="Monetization features"
            rows={m.byFeature}
            rowKey={(r) => r.key}
            columns={(c) => [
              c.txt('Feature', (r) => r.key),
              c.num('Events', (r) => r.events),
              c.num('Unique users', (r) => r.users),
            ]}
          />
        </Section>

        <Section
          title="Gate outcomes & plan mix"
          info={{
            summary: 'Breakdown by closed-set reason (`plan`, `token`, `sign-in`) and active plan.',
          }}
        >
          <ReportTable<BreakdownRow>
            label="Monetization reasons"
            rows={m.byReason}
            rowKey={(r) => r.key}
            columns={(c) => [
              c.txt('Reason / Outcome', (r) => r.key),
              c.num('Events', (r) => r.events),
              c.num('Unique users', (r) => r.users),
            ]}
          />
        </Section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Monetization steps ranking">
          <ReportTable<BreakdownRow>
            label="Top monetization events"
            rows={t.topMonetizationSteps}
            rowKey={(r) => r.key}
            columns={(c) => [
              c.txt('Event name', (r) => r.key),
              c.num('Events', (r) => r.events),
              c.num('Users', (r) => r.users),
            ]}
          />
        </Section>
        <Section title="Telemetry volume by app section">
          <ReportTable<BreakdownRow>
            label="Sections by ingested events"
            rows={t.bySection}
            rowKey={(r) => r.key}
            columns={(c) => [
              c.txt('Section', (r) => r.key),
              c.num('Events', (r) => r.events),
              c.num('Users', (r) => r.users),
            ]}
          />
        </Section>
      </div>
    </div>
  );
}
