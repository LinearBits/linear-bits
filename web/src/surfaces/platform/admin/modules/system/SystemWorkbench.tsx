import { useCallback, useState } from 'react';
import {
  ActivityIcon,
  BellIcon,
  GaugeIcon,
  MailIcon,
  RefreshCwIcon,
  ServerCogIcon,
  SparklesIcon,
  WebhookIcon,
} from 'lucide-react';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { AlertsPanel, MailPanel, WebhooksPanel } from './SystemLists';
import { SystemOverview } from './SystemOverview';
import { SpendPanel } from './SystemSpend';
import { useSystemParams } from './systemUi';

export type SystemTab = 'overview' | 'mail' | 'webhooks' | 'alerts' | 'spend';

const OWNER_NOTE =
  'Owner only. Every System route is read-only except Acknowledge on an alert, and a table this database does not have answers "not recorded" instead of an error.';

const SYSTEM_TABS: readonly AdminTabOption<SystemTab>[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: GaugeIcon,
    info: {
      summary:
        'What the background machinery last wrote: migration state against this binary, the mail and booking outbox backlog, the problem-stats refresh, platform report runs, seed checksums and the latest ops alerts.',
      points: [
        'Read migration drift and pending counts before a deploy.',
        'Open a report run, a seed or a recent alert to see its full record on the right.',
        'Acknowledge a recent alert from its details without leaving the overview.',
      ],
      note: `Workers report only through the rows they write — outboxes, report runs, the stats watermark and seed runs. There is no live worker heartbeat, so a worker with no ledger has no status here. ${OWNER_NOTE}`,
    },
  },
  {
    id: 'mail',
    label: 'Mail',
    icon: MailIcon,
    info: {
      summary:
        'The transactional mail outbox, newest first, with a 7-day count per status and the provider sends per day.',
      points: [
        'Search by recipient, subject or kind; filter by status or kind (kept in the URL).',
        'Click a status chip to filter to it; open a row for attempts, schedule and the last error.',
        'Export the filtered outbox as CSV (audited, up to 5,000 rows).',
      ],
      note: `Message bodies, dedupe keys and unsubscribe links are never returned. ${OWNER_NOTE}`,
    },
  },
  {
    id: 'webhooks',
    label: 'Webhooks',
    icon: WebhookIcon,
    info: {
      summary:
        'Webhook receipts per provider — Stripe here, Resend where this database still carries them — with a 7-day count per status.',
      points: [
        'Switch provider, search an event id or type, and filter by status.',
        'Open an event for its processing status and error.',
        'Export the filtered receipts as CSV (audited).',
      ],
      note: `The ledger keeps one timestamp per event, overwritten when it is processed. Payloads and claim tokens are never returned. ${OWNER_NOTE}`,
    },
  },
  {
    id: 'alerts',
    label: 'Alerts',
    icon: BellIcon,
    info: {
      summary:
        'Ops alerts (ops_alert_events): one row per alert key, overwritten on every firing — 5xx spikes, failing probes, a Stripe backlog.',
      points: [
        'Acknowledge an alert so the next owner knows it was seen (audited).',
        'Show only unacknowledged alerts; one that fires again after its acknowledgement counts as open.',
        'Export the alerts as CSV (audited).',
      ],
      note: 'Acknowledgements need migration 308 and record a profile id, never an email. Acknowledge is POST /api/admin/system/alerts/{key}/acknowledge, owner only.',
    },
  },
  {
    id: 'spend',
    label: 'AI spend',
    icon: SparklesIcon,
    info: {
      summary:
        'What AI calls cost over the last 7, 30 or 90 days, by feature, by model and by UTC day.',
      points: [
        'Change the window; read the daily trend on the spend card.',
        'Open a feature, model or day for calls, tokens, cost per call and its share of the window.',
        'Export the window as CSV (audited).',
      ],
      note: `Costs come from the AI usage ledger: the price table at call time, not an invoice. ${OWNER_NOTE}`,
    },
  },
];

export function systemTabFromParam(raw: string | null): SystemTab {
  return SYSTEM_TABS.some((tab) => tab.id === raw) ? (raw as SystemTab) : 'overview';
}

/**
 * Owner-only view over the platform's background machinery: what mail went
 * out, which webhooks arrived, what the workers left behind, which alerts
 * fired and what AI calls cost. Read-only; tab and filters live in the URL.
 */
export function SystemWorkbench() {
  const { params, update } = useSystemParams();
  const tab = systemTabFromParam(params.get('tab'));
  const [reload, setReload] = useState(0);
  const refresh = useCallback(() => setReload((n) => n + 1), []);

  const selectTab = (next: SystemTab) => {
    // A tab's filters mean nothing on another tab, so switching clears them.
    const patch: Record<string, string | null> = { tab: next === 'overview' ? null : next };
    for (const key of params.keys()) if (key !== 'tab') patch[key] = null;
    update(patch);
  };

  return (
    <div
      className="admin-workbench-shell flex h-full min-h-0 flex-col bg-bg"
      data-admin-workbench="system"
    >
      <ModuleHeader
        icon={ActivityIcon}
        title="System"
        subtitle="Mail, webhooks, workers, alerts and AI spend"
        accent="#2dd4bf"
        tabs={
          <AdminTabs
            id="system"
            label="System views"
            tabs={SYSTEM_TABS}
            value={tab}
            onValueChange={selectTab}
          />
        }
        actions={
          <div className="flex items-center gap-2">
            <GuardedLink to="/admin/erp?tab=health" className={btnCls}>
              <ServerCogIcon className="h-3.5 w-3.5" aria-hidden="true" />
              ERP health
            </GuardedLink>
            <button tabIndex={0} type="button" className={btnCls} onClick={refresh}>
              <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </button>
          </div>
        }
      />
      <div
        role="tabpanel"
        id={`system-panel-${tab}`}
        aria-labelledby={`system-tab-${tab}`}
        className="flex min-h-0 flex-1 flex-col"
      >
        {tab === 'overview' ? (
          <SystemOverview
            reload={reload}
            onRetry={refresh}
            onOpenAlerts={() => selectTab('alerts')}
          />
        ) : tab === 'mail' ? (
          <MailPanel reload={reload} onRetry={refresh} />
        ) : tab === 'webhooks' ? (
          <WebhooksPanel reload={reload} onRetry={refresh} />
        ) : tab === 'alerts' ? (
          <AlertsPanel reload={reload} onRetry={refresh} />
        ) : (
          <SpendPanel reload={reload} onRetry={refresh} />
        )}
      </div>
    </div>
  );
}
