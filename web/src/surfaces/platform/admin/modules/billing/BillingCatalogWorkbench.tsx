/**
 * The subscription engine's control room. Two matrices carry the day-to-day
 * packaging — Pro features (which plan includes each feature) and Usage limits
 * (each plan's allowance per meter and period) — next to Content access (which
 * courses and problems are Pro), the seven raw editors over the catalog, and
 * the token price sheet.
 *
 * The workbench is the console shell — the channel table, the layout presets,
 * and the one gate every panel is behind (the catalog either loaded or it did
 * not). Each section owns its draft in its own file, and
 * {@link ./useBillingCatalogModel} owns what they share: the fetch, the
 * mutation runner, the "discard this draft?" confirm, and Cmd/Ctrl+S.
 */
import { Loader2Icon, RefreshCwIcon, ShieldCheckIcon, type LucideIcon } from 'lucide-react';
import {
  CoinsIcon,
  CrownIcon,
  GaugeIcon,
  GiftIcon,
  LayersIcon,
  PackageIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  TagsIcon,
} from 'lucide-react';
import {
  AdminConsoleCanvas,
  consoleChrome,
  type AdminChannelDef,
  type AdminLayoutPreset,
} from '@admin/shell/console';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { btnCls, ErrorRetry, LoadingLine, UnsavedPill } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import { ContentAccessPanel } from './ContentAccessPanel';
import { EntitlementsPanel } from './EntitlementsPanel';
import { GrantRulesPanel } from './GrantRulesPanel';
import { GrantsPanel } from './GrantsPanel';
import { OffersPanel } from './OffersPanel';
import { PaywallsPanel } from './PaywallsPanel';
import { PlanFeaturesPanel } from './PlanFeaturesPanel';
import { PlansPanel } from './PlansPanel';
import { ServicesPanel } from './ServicesPanel';
import { TokenPricesPanel } from './TokenPricesPanel';
import { UsageLimitsPanel } from './UsageLimitsPanel';
import { DRAFT_LABELS } from './billingCatalogDrafts';
import { CatalogRecordBody, money } from './billingCatalogEditorUi';
import { CopyTextButton } from '@admin/shell/CopyTextButton';
import { useBillingCatalogModel, type BillingCatalogModel } from './useBillingCatalogModel';

const CHANNELS: AdminChannelDef[] = [
  {
    kind: 'pro-features',
    label: 'Pro features',
    icon: CrownIcon,
    accent: '#10b981',
    weight: 1.3,
    fill: true,
  },
  {
    kind: 'content-access',
    label: 'Content access',
    icon: ShieldCheckIcon,
    accent: '#818cf8',
    weight: 1.3,
    fill: true,
  },
  {
    kind: 'services',
    label: 'Services',
    icon: LayersIcon,
    accent: '#38bdf8',
    weight: 0.9,
    fill: true,
  },
  {
    kind: 'entitlements',
    label: 'Entitlements',
    icon: SparklesIcon,
    accent: '#34d399',
    weight: 1,
    fill: true,
  },
  { kind: 'plans', label: 'Plans', icon: PackageIcon, accent: '#a78bfa', weight: 1, fill: true },
  { kind: 'offers', label: 'Offers', icon: TagsIcon, accent: '#fbbf24', weight: 1, fill: true },
  {
    kind: 'grant-rules',
    label: 'Grant rules',
    icon: GiftIcon,
    accent: '#fb7185',
    weight: 0.9,
    fill: true,
  },
  {
    kind: 'paywalls',
    label: 'Paywalls',
    icon: ShieldIcon,
    accent: '#818cf8',
    weight: 0.9,
    fill: true,
  },
  {
    kind: 'grants',
    label: 'Manual grants',
    icon: CoinsIcon,
    accent: '#22d3ee',
    weight: 0.85,
    fill: true,
  },
  {
    kind: 'usage-limits',
    label: 'Usage limits',
    icon: SlidersHorizontalIcon,
    accent: '#10b981',
    weight: 1.2,
    fill: true,
  },
  {
    kind: 'token-prices',
    label: 'Token prices',
    icon: GaugeIcon,
    accent: '#f97316',
    weight: 0.9,
    fill: true,
  },
];

const PRESETS: AdminLayoutPreset[] = [
  {
    id: 'pro',
    label: 'Pro features',
    columns: [{ kinds: ['pro-features'], weight: 1 }],
    info: {
      summary:
        'The packaging matrix: which plan and add-on offer includes each feature entitlement, grouped by product area.',
      points: [
        'Flip a plan or offer switch on a feature row and Save it with a reason — one audited write per feature.',
        'Each row shows where the decision is enforced (API, app, both, or label only) and which meters cap it.',
        'The cards up top count features on Free, paid-only, and off or on no plan.',
      ],
      note: 'Edits billing.grant_rules through /api/admin/billing/plan-features. Refuses a paid plan missing a Free feature, and policy rows (learn, personalization, premium_content) cannot be switched. Owner only.',
    },
  },
  {
    id: 'limits',
    label: 'Usage limits',
    columns: [{ kinds: ['usage-limits'], weight: 1 }],
    info: {
      summary:
        "Each plan's numeric allowance per meter — runs, debug traces, packs, assessments, boards, board guests, booking links, AI coach, certificate claims.",
      points: [
        'Set a limit, Unlimited, or no allowance per plan and per add-on offer (offers stack on the plan).',
        'Change a meter’s reset period, or switch it off to fall back to the plan gate.',
        'Each save takes a reason and writes one audited change; it applies on the next request.',
      ],
      note: 'Meters under Other services are not read by this app. Owner only.',
    },
  },
  {
    id: 'content',
    label: 'Content access',
    columns: [{ kinds: ['content-access'], weight: 1 }],
    info: {
      summary:
        'Which courses and problems need Pro, shown as a signed-in Free member sees them and recomputed live from your drafts.',
      points: [
        'A course switch makes every problem placed in it Pro, except the curated free practice set.',
        'A problem switch walls that one problem wherever it is placed; quick actions draft a whole course at once.',
        'Review & save sends every changed id with a required reason as one audited change.',
      ],
      note: 'Only plan paywalls are toggled here; rows sold separately are edited in the Paywalls panel. Owner only.',
    },
  },
  {
    id: 'catalog',
    label: 'Catalog',
    columns: [
      { kinds: ['services', 'entitlements'], weight: 0.45 },
      { kinds: ['plans', 'offers'], weight: 0.55 },
    ],
    info: {
      summary:
        'The raw catalog the matrices are lenses over: services, entitlements, plans with their billing cycles, and add-on offers.',
      points: [
        'Pick a row to edit it below its list; the details sidebar shows every field the API sent, with the raw record.',
        'Plan prices are per cycle and per price book; a cycle needs a Stripe Price id before it can be activated.',
        'Inactive rows stay listed so they can be switched back on.',
      ],
      note: 'Switching rows with an unsaved draft asks before discarding it; Cmd/Ctrl+S saves the focused section.',
    },
  },
  {
    id: 'rules',
    label: 'Rules',
    columns: [
      { kinds: ['grant-rules', 'paywalls'], weight: 0.55 },
      { kinds: ['grants'], weight: 0.45 },
    ],
    info: {
      summary:
        'What grants what: grant rules (a plan, offer or service granting an entitlement), paywalls (what a piece of content requires), and manual grants to single accounts.',
      points: [
        'Add or delete a grant rule or paywall; Pro features and Content access edit the same rows.',
        'Give one account a time-bounded entitlement under Manual grants; the confirm names who receives it.',
        'Browse active and past grants by source, open one in the sidebar, and revoke it with a reason.',
      ],
      note: 'Manual grants need Revenue manage and send an Idempotency-Key, so a retried confirm never writes a second grant.',
    },
  },
  {
    id: 'tokens',
    label: 'Tokens',
    columns: [{ kinds: ['token-prices'], weight: 1 }],
    info: {
      summary:
        'The token price sheet: what each metered Learn action costs, and whether it is metered.',
      points: [
        'Edit a cost and save it — every learner pays the new price immediately.',
        'Turn an action off the meter to return its surface to pre-token gating.',
      ],
      note: 'Rows are seeded by migration; this view edits and never creates. Owner only.',
    },
  },
  {
    id: 'focus',
    label: 'Plans',
    columns: [{ kinds: ['plans', 'offers'], weight: 1 }],
    info: {
      summary: 'Plans and add-on offers side by side, full width, for pricing work.',
      points: [
        'Edit plan metadata, then each billing cycle the plan sells (Standard or Regional Access book).',
        'Edit an offer’s price, kind, visibility and Stripe price.',
      ],
      note: 'Features on a plan are read-only here — they come from grant rules.',
    },
  },
];

const READ_ONLY_ICON: Partial<Record<string, LucideIcon>> = {
  services: LayersIcon,
  entitlements: SparklesIcon,
  plans: PackageIcon,
  offers: TagsIcon,
  'grant-rules': GiftIcon,
  paywalls: ShieldIcon,
};

type ReadOnlyRow = { key: string; label: string; detail: string; record: object };

const READ_ONLY_COLUMNS: AdminColumn<ReadOnlyRow>[] = [
  {
    id: 'record',
    header: 'Record',
    sortValue: (row) => row.label,
    cell: (row) => <span className="block truncate font-semibold text-ink">{row.label}</span>,
  },
  {
    id: 'detail',
    header: 'Detail',
    cell: (row) => (
      <span className="block truncate text-ink3" title={row.detail}>
        {row.detail}
      </span>
    ),
  },
];

/**
 * The catalog as a view-only operator sees it: the same rows, no editor. A
 * row opens the details sidebar with every field the API sent.
 */
function ReadOnlyCatalog({ kind, model }: { kind: string; model: BillingCatalogModel }) {
  const rows = ((): ReadOnlyRow[] => {
    switch (kind) {
      case 'services':
        return model.services.map((row) => ({
          key: row.id,
          label: row.name || row.id,
          detail: `${row.id} · ${row.active ? 'Active' : 'Inactive'}`,
          record: row,
        }));
      case 'entitlements':
        return model.entitlements.map((row) => ({
          key: row.key,
          label: row.display_name || row.key,
          detail: `${row.key} · ${row.kind} · ${row.active ? 'Active' : 'Inactive'}`,
          record: row,
        }));
      case 'plans':
        return model.plans.map((row) => ({
          key: row.id,
          label: row.name || row.id,
          detail:
            `${row.id} · ${row.active ? 'Active' : 'Inactive'} · ` +
            (model.planPrices
              .filter((price) => price.plan_id === row.id)
              .map(
                (price) =>
                  `${price.price_book || 'standard'} ${price.interval}: ${money(price.price_cents, price.currency)} (${price.active ? 'active' : 'inactive'})`,
              )
              .join(' · ') || 'No prices'),
          record: row,
        }));
      case 'offers':
        return model.offers.map((row) => ({
          key: row.id,
          label: row.title || row.id,
          detail: `${row.id} · ${money(row.price_cents, row.currency)} · ${row.active ? 'Active' : 'Inactive'}`,
          record: row,
        }));
      case 'grant-rules':
        return model.grantRules.map((row) => ({
          key: String(row.id),
          label: `${row.source_kind}:${row.source_id}`,
          detail: row.entitlement_key,
          record: row,
        }));
      case 'paywalls':
        return model.paywalls.map((row) => ({
          key: String(row.id),
          label: `${row.ref_type}:${row.ref_id}`,
          detail: row.required_entitlement || row.required_offer_id || 'No requirement',
          record: row,
        }));
      default:
        return [];
    }
  })();

  if (!rows.length) return <p className="text-xs text-ink3">No records.</p>;
  const label = CHANNELS.find((channel) => channel.kind === kind)?.label ?? 'Catalog';
  const icon = READ_ONLY_ICON[kind];
  return (
    <AdminTable
      label={`${label} (read-only)`}
      rows={rows}
      columns={READ_ONLY_COLUMNS}
      rowKey={readOnlyKey}
      minWidth="18rem"
      className="rounded-xl border border-edge"
      detail={{
        title: (row) => row.label,
        subtitle: (row) => row.detail,
        ...(icon ? { icon } : {}),
        badges: () => <span className={consoleChrome.badge}>Read-only</span>,
        render: (row) => <CatalogRecordBody record={row.record} />,
        actions: (row) => (
          <>
            <CopyTextButton label="Copy ID" text={row.key} />
            <CopyTextButton label="Copy as JSON" text={JSON.stringify(row.record, null, 2)} />
          </>
        ),
      }}
    />
  );
}

const readOnlyKey = (row: ReadOnlyRow) => row.key;

export function BillingCatalogWorkbench() {
  const model = useBillingCatalogModel();
  const { anyDirty, catalog, error, loading, pendingDraftSwitch, refreshing, reload } = model;
  const canManageCatalog = useAdminModulePermission('billing-catalog', 'manage');
  const canManageBilling = useAdminModulePermission('billing', 'manage');

  // The matrices write the same rows the raw editors show (grant rules,
  // entitlements, paywalls); refresh that shared read after their saves so an
  // editor never submits a stale row back over them.
  const refreshCatalog = () => void reload('refresh');

  const renderChannel = (kind: string) => {
    // Token prices are their own table behind their own route, so the panel
    // loads independently of the catalog gate below.
    if (kind === 'token-prices') return <TokenPricesPanel />;
    // The two matrices and Content access read their own routes (lenses over
    // entitlements, grant rules and paywalls), so they load independently.
    if (kind === 'pro-features') return <PlanFeaturesPanel onSaved={refreshCatalog} />;
    if (kind === 'usage-limits') return <UsageLimitsPanel onSaved={refreshCatalog} />;
    if (kind === 'content-access') return <ContentAccessPanel onSaved={refreshCatalog} />;
    if (loading) return <LoadingLine>Loading catalog…</LoadingLine>;
    if (!catalog) {
      return <ErrorRetry message={error || 'Catalog unavailable.'} onRetry={() => void reload()} />;
    }
    if (kind === 'grants' && !canManageBilling) {
      return <p className="text-xs text-ink3">Manual grants require Revenue manage access.</p>;
    }
    if (!canManageCatalog && kind !== 'grants') {
      return <ReadOnlyCatalog kind={kind} model={model} />;
    }

    switch (kind) {
      case 'services':
        return <ServicesPanel model={model} />;
      case 'entitlements':
        return <EntitlementsPanel model={model} />;
      case 'plans':
        return <PlansPanel model={model} />;
      case 'offers':
        return <OffersPanel model={model} />;
      case 'grant-rules':
        return <GrantRulesPanel model={model} />;
      case 'paywalls':
        return <PaywallsPanel model={model} />;
      case 'grants':
        return <GrantsPanel model={model} />;
      // A channel with no panel renders nothing: the console still draws its
      // titled card, and an empty one reads as a panel that failed to load —
      // which is what `consoleChannelCoverage.test.tsx` fails on.
      default:
        return null;
    }
  };

  return (
    <>
      <AdminConsoleCanvas
        moduleId="billing-catalog"
        title="Billing Catalog"
        subtitle="Pro features, usage limits, content access, and the raw catalog behind them"
        channels={CHANNELS}
        presets={PRESETS}
        defaultPresetId="pro"
        renderPanel={renderChannel}
        barExtra={
          <span className="flex items-center gap-2">
            {refreshing ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin text-ink3" aria-label="Refreshing" />
            ) : null}
            {anyDirty ? <UnsavedPill /> : null}
            {error ? <span className="text-xs font-medium text-bad">{error}</span> : null}
            {error ? (
              <button tabIndex={0} type="button" className={btnCls} onClick={() => void reload()}>
                <RefreshCwIcon className="h-3.5 w-3.5" /> Retry
              </button>
            ) : null}
          </span>
        }
      />
      <ConfirmDialog
        open={pendingDraftSwitch != null}
        onClose={model.cancelDraftSwitch}
        title="Discard unsaved changes?"
        description={
          pendingDraftSwitch
            ? `Switching will discard the unsaved ${DRAFT_LABELS[pendingDraftSwitch.kind]} draft.`
            : ''
        }
        confirmLabel="Discard changes"
        destructive
        onConfirm={model.confirmDraftSwitch}
      />
    </>
  );
}
