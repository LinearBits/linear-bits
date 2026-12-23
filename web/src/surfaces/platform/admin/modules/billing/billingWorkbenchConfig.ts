import {
  ActivityIcon,
  AlertTriangleIcon,
  CreditCardIcon,
  PackageIcon,
  PiggyBankIcon,
  ReceiptTextIcon,
  UsersIcon,
} from 'lucide-react';
import { type AdminChannelDef, type AdminLayoutPreset } from '@admin/shell/console';

export const PAGE_SIZE = 50;

/**
 * What `profiles.subscription_status` actually holds: Stripe's own subscription
 * status (billing/stripe_sync.go stores `string(sub.Status)`) plus the console's
 * manual `comp` / `none`. Same set the revenue SQL counts in
 * internal/admin/ops_metrics.go — not a vocabulary invented here.
 */
export const STATUS_OPTIONS = [
  'all',
  'active',
  'trialing',
  'past_due',
  'comp',
  'canceled',
  'none',
] as const;

export const CHANNELS: AdminChannelDef[] = [
  { kind: 'money', label: 'Money', icon: PiggyBankIcon, accent: '#34d399', weight: 0.8 },
  {
    kind: 'subscribers',
    label: 'Subscribers',
    icon: UsersIcon,
    accent: '#fbbf24',
    weight: 1.2,
    fill: true,
  },
  {
    kind: 'override',
    label: 'Override',
    icon: CreditCardIcon,
    accent: '#34d399',
    weight: 1.1,
    fill: true,
  },
  {
    kind: 'catalog',
    label: 'Catalog',
    icon: PackageIcon,
    accent: '#38bdf8',
    weight: 0.9,
    fill: true,
  },
  {
    kind: 'pastdue',
    label: 'Past due',
    icon: AlertTriangleIcon,
    accent: '#f87171',
    weight: 0.8,
    fill: true,
  },
  {
    kind: 'refunds',
    label: 'Refunds',
    icon: ReceiptTextIcon,
    accent: '#fb923c',
    weight: 1.1,
    fill: true,
  },
  { kind: 'events', label: 'Events', icon: ActivityIcon, accent: '#a78bfa', weight: 1, fill: true },
  {
    kind: 'unified',
    label: 'Unified Ledger',
    icon: ReceiptTextIcon,
    accent: '#22c55e',
    weight: 1.2,
    fill: true,
  },
];

export const PRESETS: AdminLayoutPreset[] = [
  {
    id: 'overview',
    label: 'Overview',
    columns: [
      { kinds: ['money', 'subscribers'], weight: 0.34 },
      { kinds: ['override'], weight: 0.36 },
      { kinds: ['pastdue', 'catalog'], weight: 0.3 },
    ],
    info: {
      summary:
        'Revenue at a glance beside the working surface: the money cards, the subscriber list, the open customer’s billing, and the dunning queue.',
      points: [
        'Pick a subscriber (or a past-due row) to load their billing in Override and their record in the details sidebar.',
        'Money cards come from the ops metrics the dashboard uses; Paying accounts is a 90-day series.',
        'Catalog mirrors what the public pricing page serves right now.',
      ],
      note: 'Platform owner only. Plan overrides, credits, refunds and grants are audited.',
    },
  },
  {
    id: 'ledgers',
    label: 'Ledgers',
    columns: [
      { kinds: ['unified', 'refunds', 'events'], weight: 0.58 },
      { kinds: ['pastdue', 'override'], weight: 0.42 },
    ],
    info: {
      summary:
        'The cross-customer ledgers: every refund, every subscription status change, and the renewals Stripe is retrying.',
      points: [
        'Search and filter each ledger; the filters live in the URL.',
        'Click a row for its Stripe ids and notes in the details sidebar; the customer opens in Override.',
        'Each ledger exports CSV for its current filter (up to 5,000 rows), audited first.',
      ],
      note: 'Refund totals are per currency; a regional refund is never added to a USD sum.',
    },
  },
  {
    id: 'ops',
    label: 'Catalog',
    columns: [
      { kinds: ['catalog', 'money'], weight: 0.45 },
      { kinds: ['subscribers', 'override'], weight: 0.55 },
    ],
    info: {
      summary:
        'The live plans and credit packs next to the money cards — for checking what customers are offered while working an account.',
      points: [
        'Plans and packs here are read-only; Edit in Billing Catalog changes them.',
        'Each list refreshes on its own, so a catalog edit one route away shows up without a reload.',
      ],
    },
  },
  {
    id: 'focus',
    label: 'Overrides',
    columns: [{ kinds: ['subscribers', 'override'], weight: 1 }],
    info: {
      summary:
        'Just the subscriber list and the billing editor, full width — for working through customer billing one account at a time.',
      points: [
        'Search by email, filter by plan or subscription status; Past due is one click.',
        'Override changes the plan, status and period with a confirmation; credits, refunds and grants live in the same panel.',
        'CSV exports the filtered subscribers (needs the Accounts view grant too).',
      ],
      note: 'Unsaved override drafts ask before you switch customers or leave.',
    },
  },
];
