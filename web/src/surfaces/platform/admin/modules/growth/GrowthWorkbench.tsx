import { chordHint } from '@/lib/utils/keyboard';
import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  LayoutDashboardIcon,
  RefreshCwIcon,
  RocketIcon,
  Settings2Icon,
  TicketPercentIcon,
  TrophyIcon,
  UserPlusIcon,
} from 'lucide-react';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { useGuardedAction } from '@admin/shell/navigationGuard';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import type { PromoStatusFilter, ReferralClaimStatusFilter } from './growthApi';
import { parsePeriod, type GrowthPeriod } from './growthUi';
import { GrowthOverviewPanel } from './GrowthOverviewPanel';
import { parsePromoStatus, PromoCodesPanel } from './PromoCodesPanel';
import { parseClaimStatus, ReferralsPanel } from './ReferralsPanel';
import { ReferrersPanel } from './ReferrersPanel';
import { ReferralSettingsPanel } from './ReferralSettingsPanel';

export type GrowthTab = 'overview' | 'promo' | 'referrals' | 'referrers' | 'settings';

const TAB_IDS: readonly GrowthTab[] = ['overview', 'promo', 'referrals', 'referrers', 'settings'];

function parseGrowthTab(value: string | null): GrowthTab {
  return TAB_IDS.includes(value as GrowthTab) ? (value as GrowthTab) : 'overview';
}

/** Params that belong to one tab's list and must not leak into the next. */
const PANEL_PARAMS = ['q', 'status', 'open'];

export const GROWTH_TABS: readonly AdminTabOption<GrowthTab>[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboardIcon,
    info: {
      summary:
        'How promo codes and referrals are doing at a glance: live codes, promo trial conversion, and the referral funnel from link visit to paying customer.',
      points: [
        'Switch the referral period between 7, 30 and 90 days.',
        'Read the funnel step by step — each rate is a share of the step before.',
        'Open a card to jump to the list behind it.',
      ],
      note: 'Promo numbers are all time, summed over every code; referral numbers cover the period in UTC days. Owner only.',
    },
  },
  {
    id: 'promo',
    label: 'Promo codes',
    icon: TicketPercentIcon,
    info: {
      summary:
        'Codes that turn a plan Checkout into a free trial with the card collected up front — "first month free", not a discount coupon.',
      points: [
        'Create a code from the Free month or Two weeks presets, or set every term yourself.',
        'Open a code to see who redeemed it, copy its share link, edit, or archive it.',
        'Export the list, or one code’s redemptions, as CSV (the export is audited).',
      ],
      note: 'A code is shared as /pricing?promo=CODE. Conversion counts only trials that have ended: paid ÷ (paid + canceled). Every change is written to the audit log.',
    },
  },
  {
    id: 'referrals',
    label: 'Referrals',
    icon: UserPlusIcon,
    info: {
      summary:
        'Every friend who claimed a member’s referral code, who referred them, and whether the referrer has been rewarded.',
      points: [
        'Filter by Joined (claimed), Activated (walked a first memory room) or Revoked.',
        'Check the Same domain and Burst flags for possible farming.',
        'Revoke a claim — it ends the friend’s free access through the Free Access revoke.',
      ],
      note: 'Each claim is a referral gift in Free Access; revoking here and there is the same action. The CSV export is audited.',
    },
  },
  {
    id: 'referrers',
    label: 'Referrers',
    icon: TrophyIcon,
    info: {
      summary:
        'The 20 members who invited the most friends in the period, with their link visits, rewards and friends who now pay.',
      points: [
        'See how close each referrer is to their next milestone bonus.',
        'Disable a code that is being abused (a reason is required), or enable it again.',
      ],
      note: 'The milestone bar uses the rewarded count for the period shown; milestones are paid on a lifetime count, which can be higher.',
    },
  },
  {
    id: 'settings',
    label: 'Program settings',
    icon: Settings2Icon,
    info: {
      summary:
        'The rules of "give a week, get a week": what each side earns, how many rewards a referrer can collect, milestone bonuses and the share message.',
      points: [
        'Pause the program without breaking anyone’s link.',
        'Change rewards, the cap and its window, and the milestone ladder.',
        `Preview the share card as members will see it. ${chordHint('⌘S')} saves.`,
      ],
      note: 'A reason is required and recorded in the audit log. Changes apply to new claims and rewards; gifts already given are kept.',
    },
  },
];

export function GrowthWorkbench() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseGrowthTab(searchParams.get('tab'));
  const openId = searchParams.get('open') || null;
  const query = searchParams.get('q') ?? '';
  const days = parsePeriod(searchParams.get('days'));
  const [reload, setReload] = useState(0);
  // A refresh or a tab switch unmounts an open settings draft or promo form,
  // so both ask before discarding unsaved edits, like leaving the module does.
  const guard = useGuardedAction();
  const refresh = useCallback(() => guard(() => setReload((n) => n + 1)), [guard]);

  const update = useCallback(
    (patch: Record<string, string | null>) =>
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch)) {
            if (value === null || value === '') next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace: true },
      ),
    [setSearchParams],
  );

  const switchTab = useCallback(
    (next: GrowthTab) =>
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current);
          for (const key of PANEL_PARAMS) params.delete(key);
          if (next === 'overview') params.delete('tab');
          else params.set('tab', next);
          return params;
        },
        { replace: true },
      ),
    [setSearchParams],
  );
  const setTab = useCallback((next: GrowthTab) => guard(() => switchTab(next)), [guard, switchTab]);

  const setOpen = useCallback((id: string | null) => update({ open: id }), [update]);
  const setDays = useCallback(
    (next: GrowthPeriod) => update({ days: next === 30 ? null : String(next) }),
    [update],
  );
  const setPromoFilter = useCallback(
    (patch: { q?: string; status?: PromoStatusFilter }) =>
      update({
        ...(patch.q !== undefined ? { q: patch.q } : {}),
        ...(patch.status !== undefined
          ? { status: patch.status === 'all' ? null : patch.status }
          : {}),
      }),
    [update],
  );
  const setClaimFilter = useCallback(
    (patch: { q?: string; status?: ReferralClaimStatusFilter }) =>
      update({
        ...(patch.q !== undefined ? { q: patch.q } : {}),
        ...(patch.status !== undefined
          ? { status: patch.status === 'all' ? null : patch.status }
          : {}),
      }),
    [update],
  );

  return (
    <div
      className="admin-workbench-shell flex h-full min-h-0 flex-col bg-bg"
      data-admin-workbench="growth"
    >
      <ModuleHeader
        icon={RocketIcon}
        title="Growth"
        subtitle="Promo codes and the referral program"
        accent="#fb923c"
        tabs={
          <AdminTabs
            id="growth-view"
            label="Growth views"
            tabs={GROWTH_TABS}
            value={tab}
            onValueChange={setTab}
          />
        }
        actions={
          <button tabIndex={0} type="button" className={btnCls} onClick={refresh}>
            <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        }
      />
      <div
        role="tabpanel"
        id={`growth-view-panel-${tab}`}
        aria-labelledby={`growth-view-tab-${tab}`}
        className="flex min-h-0 flex-1 flex-col"
      >
        {tab === 'overview' ? (
          <GrowthOverviewPanel days={days} onDaysChange={setDays} reload={reload} />
        ) : tab === 'promo' ? (
          <PromoCodesPanel
            query={query}
            status={parsePromoStatus(searchParams.get('status'))}
            openId={openId}
            reload={reload}
            onFilter={setPromoFilter}
            onOpen={setOpen}
          />
        ) : tab === 'referrals' ? (
          <ReferralsPanel
            query={query}
            status={parseClaimStatus(searchParams.get('status'))}
            openId={openId}
            reload={reload}
            onFilter={setClaimFilter}
            onOpen={setOpen}
          />
        ) : tab === 'referrers' ? (
          <ReferrersPanel
            days={days}
            onDaysChange={setDays}
            openId={openId}
            reload={reload}
            onOpen={setOpen}
          />
        ) : (
          <ReferralSettingsPanel reload={reload} />
        )}
      </div>
    </div>
  );
}
