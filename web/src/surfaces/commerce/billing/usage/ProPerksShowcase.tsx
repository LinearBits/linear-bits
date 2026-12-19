import { useId, useMemo, useState } from 'react';
import { Briefcase, Bug, Check, Cloud, History, Minus, Sparkles, Wand2 } from 'lucide-react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import type { FeatureKey } from '@/platform/api/billingApi';
import { useEntitlements } from '@/hooks/useEntitlements';
import {
  describeAllowance,
  resolvePlanAllowance,
  runsAndTracesPhrase,
  type PlanAllowance,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import {
  buildPricingModel,
  featureLabeler,
} from '@/surfaces/commerce/billing/catalog/pricingCatalog';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';

/**
 * Rows in the order /pricing sells them: what Pro adds first, then a few free
 * headliners so the table never implies the library is paid. A row shows only
 * when some plan grants it, so labels and checkmarks always match /pricing.
 */
const SHOWCASE_FEATURES = [
  'personalization',
  'code_execution',
  'ai_coach',
  'post_solve_tools',
  'company_loops',
  'depth_rooms',
  'auto_apply',
  'priority_support',
  'premium_content',
  'extra_solutions',
  'problem_scenes',
];

type PillarId = 'sync' | 'runner' | 'coach' | 'canvas' | 'career';

interface Pillar {
  id: PillarId;
  label: string;
  icon: typeof Bug;
  free: string;
  pro: string;
}

const RUNS = ['hosted run', 'hosted runs'] as const;

function sentence(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

function boardLine(boards: PlanAllowance | null, guests: PlanAllowance | null): string | null {
  if (!boards || boards.limit < 0 || !guests || guests.limit < 0) return null;
  return `${countLabel(boards.limit, 'live board')} with up to ${countLabel(guests.limit, 'guest')} each`;
}

/**
 * Free-vs-Pro pillars. Every number is a catalog allowance (Usage limits), so
 * an operator edit reaches this card; an unknown allowance is described
 * without one.
 */
function buildPillars(plans: Parameters<typeof resolvePlanAllowance>[0], paidId: string): Pillar[] {
  const allow = (planId: string, key: string) => resolvePlanAllowance(plans, planId, key);
  const freeRuns = allow('free', 'sandbox_runs');
  const paidRuns = runsAndTracesPhrase(
    allow(paidId, 'sandbox_runs'),
    allow(paidId, 'debug_traces'),
  );
  const ai = allow(paidId, 'ai_requests');
  const freeBoards = boardLine(allow('free', 'interview_boards'), allow('free', 'board_guests'));
  const paidBoards = boardLine(allow(paidId, 'interview_boards'), allow(paidId, 'board_guests'));
  const freeBookingLinks = allow('free', 'booking_links');
  const paidBookingLinks = allow(paidId, 'booking_links');
  const freeFreezes = allow('free', 'streak_freezes');
  const paidFreezes = allow(paidId, 'streak_freezes');
  const freeSearches = allow('free', 'saved_searches');
  const paidSearches = allow(paidId, 'saved_searches');
  const paidCerts = allow(paidId, 'certificate_claims');
  const hostedDrafts = allow(paidId, 'hosted_resume_drafts');
  const freeFreezeNote =
    freeFreezes && freeFreezes.limit >= 0
      ? ` ${countLabel(freeFreezes.limit, 'streak freeze')} a month.`
      : '';
  const paidFreezeNote =
    paidFreezes && paidFreezes.limit > 0
      ? ` Includes ${countLabel(paidFreezes.limit, 'streak freeze')} a month.`
      : '';
  const freeBookingNote =
    freeBookingLinks && freeBookingLinks.limit > 0
      ? ` ${countLabel(freeBookingLinks.limit, 'booking link')}.`
      : '';
  const paidBookingNote =
    paidBookingLinks && paidBookingLinks.limit > 0
      ? ` Up to ${countLabel(paidBookingLinks.limit, 'booking link')}`
      : '';
  const proCareerParts = [
    'Mid & Senior company interview loops, Depth Rooms',
    'Managed AI Apply',
    ...(paidSearches && paidSearches.limit > 0
      ? [`up to ${countLabel(paidSearches.limit, 'saved search', 'saved searches')}`]
      : []),
    ...(hostedDrafts && hostedDrafts.limit !== 0 ? ['hosted résumé drafts (pilot)'] : []),
    ...(paidCerts && (paidCerts.limit === -1 || paidCerts.limit > 0)
      ? [
          paidCerts.limit === -1
            ? 'unlimited verified certificate claims'
            : `${countLabel(paidCerts.limit, 'verified certificate claim')} a month`,
        ]
      : []),
    'priority support',
  ];
  return [
    {
      id: 'sync',
      label: 'Saved to your account',
      icon: Cloud,
      free: `Progress, notes, drafts, plans, and review history save in this browser. A free account keeps your bookmarks and tags.${freeFreezeNote}`,
      pro: `All of it saves to your account and syncs every device (or stays on one device if you prefer), plus Mistake Journal, mastery calibration, and ML insights.${paidFreezeNote}`,
    },
    {
      id: 'runner',
      label: 'Hosted runs & debug traces',
      icon: Bug,
      free:
        freeRuns && freeRuns.limit !== 0
          ? `Browser-local runs where supported, plus ${describeAllowance(freeRuns, RUNS)} on the hosted runner.`
          : 'Browser-local runs where supported.',
      pro: `${sentence(paidRuns ?? 'hosted runs and debug traces')}, with verified submissions.`,
    },
    {
      id: 'coach',
      label: 'AI Coach & Go further',
      icon: Wand2,
      free: 'Every authored hint, lesson, and reference solution, the post-solve review checklist, local fallback coaching, and bring-your-own AI key (BYOK).',
      pro: `${sentence(
        ai && ai.limit !== 0
          ? describeAllowance(ai, ['AI Coach request', 'AI Coach requests'])
          : 'AI Coach help (when enabled)',
      )}, AI solution review, interviewer follow-ups with Check my twist, and Performance Lab.`,
    },
    {
      id: 'canvas',
      label: 'Live Canvas',
      icon: History,
      free: `${
        freeBoards ? `${sentence(freeBoards)}.` : 'A live Canvas board to practice with others.'
      }${freeBookingNote}`,
      pro: `${sentence(paidBoards ?? 'more live boards and guests')}.${paidBookingNote ? `${paidBookingNote}.` : ''} Study Canvas cloud checkpoints roll out as a pilot where enabled.`,
    },
    {
      id: 'career',
      label: 'Mastery, Jobs & credentials',
      icon: Briefcase,
      free: `Junior company loops, basic company counts, regular Memory Rooms, job search${
        freeSearches && freeSearches.limit > 0
          ? `, ${countLabel(freeSearches.limit, 'saved search', 'saved searches')}`
          : ''
      }, the manual Apply Kit, and application tracking.`,
      pro: `${proCareerParts.join(', ')}.`,
    },
  ];
}

/**
 * Free-vs-Pro comparison built from the same pricing model as /pricing, so the
 * checkmarks follow the live catalog grants and the numbers follow Usage limits.
 */
export function ProPerksShowcase({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { can, planId } = useEntitlements();
  const shared = useOptionalEntitlements();
  const upgrade = useOptionalPremiumUpgrade();
  const pillarId = useId();
  const [activePillar, setActivePillar] = useState<PillarId>('sync');
  const fullCatalog = shared?.fullCatalog ?? null;

  const { items, pillars } = useMemo(() => {
    const model = buildPricingModel(fullCatalog);
    const labelFor = featureLabeler(model);
    const free = model.plans.find((plan) => plan.id === 'free');
    const paid = model.plans.find((plan) => plan.id === 'pro');
    const rows = SHOWCASE_FEATURES.flatMap((key) => {
      const freeIncluded = free?.grants(key) ?? false;
      const proIncluded = paid?.grants(key) ?? false;
      if (!freeIncluded && !proIncluded) return [];
      return [{ key, label: labelFor(key), freeIncluded, proIncluded }];
    });
    return { items: rows, pillars: buildPillars(fullCatalog?.plans, paid?.id ?? 'pro') };
  }, [fullCatalog]);

  // Legacy Starter is not on /pricing, so it asks the live entitlements.
  const currentHas = (row: (typeof items)[number]) =>
    planId === 'pro'
      ? row.proIncluded
      : planId === 'free'
        ? row.freeIncluded
        : can(row.key as FeatureKey);
  const rows = compact ? items.slice(0, 8) : items;
  const currentPillar = pillars.find((p) => p.id === activePillar) ?? pillars[0]!;

  return (
    <section
      data-testid="pro-perks-showcase"
      aria-label="Free vs Pro capability matrix"
      className={cn(
        'min-w-0 rounded-lg border border-border-default bg-surface-100 p-4 space-y-4 [overflow-wrap:anywhere]',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[length:var(--fs-sm)] font-semibold text-ink">
            Free vs. Pro features
          </h3>
          <p className="text-[length:var(--fs-xs)] text-ink3">
            Every authored problem and lesson is free. Pro saves your learning to your account and
            adds hosted runs and AI help.
          </p>
        </div>
        {planId === 'free' && upgrade ? (
          <button
            type="button"
            onClick={() => upgrade.open({ source: 'perks-showcase', planId: 'pro' })}
            className="inline-flex items-center gap-1 rounded-md border border-border-brand bg-primary-solid px-2.5 py-1 text-[length:var(--fs-xs)] font-semibold text-primary-solid-foreground hover:bg-primary-solid-hover"
          >
            <Sparkles className="h-3 w-3" aria-hidden />
            Compare & Upgrade
          </button>
        ) : null}
      </div>

      <div
        data-testid="pro-interactive-preview-strip"
        className="space-y-2.5 border-t border-edge pt-3"
      >
        <span className="text-[length:var(--fs-xs)] font-semibold text-ink">What Pro adds</span>

        <div
          className="flex gap-3 overflow-x-auto overscroll-contain border-b border-edge"
          role="tablist"
          aria-label="What Pro adds"
        >
          {pillars.map((pillar, index) => {
            const Icon = pillar.icon;
            const selected = pillar.id === currentPillar.id;
            return (
              <button
                key={pillar.id}
                type="button"
                role="tab"
                id={`${pillarId}-${pillar.id}`}
                aria-controls={pillarId}
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onKeyDown={(event) => {
                  const direction =
                    getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1;
                  let nextIndex: number;
                  switch (event.key) {
                    case 'ArrowRight':
                      nextIndex = (index + direction + pillars.length) % pillars.length;
                      break;
                    case 'ArrowLeft':
                      nextIndex = (index - direction + pillars.length) % pillars.length;
                      break;
                    case 'Home':
                      nextIndex = 0;
                      break;
                    case 'End':
                      nextIndex = pillars.length - 1;
                      break;
                    default:
                      return;
                  }
                  event.preventDefault();
                  const next = pillars[nextIndex]!;
                  setActivePillar(next.id);
                  document.getElementById(`${pillarId}-${next.id}`)?.focus();
                }}
                data-testid={`pro-pillar-tab-${pillar.id}`}
                onClick={() => setActivePillar(pillar.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 border-b-2 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11',
                  selected
                    ? 'border-accent text-ink'
                    : 'border-transparent text-ink3 hover:text-ink',
                )}
              >
                <Icon className="h-3 w-3 text-accent" aria-hidden />
                <span>{pillar.label}</span>
              </button>
            );
          })}
        </div>

        <div
          data-testid="pro-pillar-preview-body"
          id={pillarId}
          role="tabpanel"
          aria-labelledby={`${pillarId}-${currentPillar.id}`}
          tabIndex={0}
          className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] rounded-md border border-border-muted bg-surface-75 p-3 text-xs focus-visible:outline-2 focus-visible:outline-accent"
        >
          <div className="space-y-1">
            <span className="text-2xs font-semibold uppercase tracking-wider text-good">Free</span>
            <p className="text-ink2">{currentPillar.free}</p>
          </div>
          <div className="space-y-1">
            <span className="text-2xs font-semibold uppercase tracking-wider text-accent">Pro</span>
            <p className="text-ink2">{currentPillar.pro}</p>
          </div>
        </div>
      </div>

      {rows.length > 0 ? (
        <div className="overflow-x-auto rounded-md border border-border-default">
          <table className="w-full border-collapse text-left text-[length:var(--fs-xs)]">
            <caption className="sr-only">Plan capabilities</caption>
            <thead>
              <tr className="border-b border-border-default bg-surface-75 text-foreground-lighter">
                <th scope="col" className="px-3 py-2 font-medium">
                  Capability
                </th>
                <th scope="col" className="px-3 py-2 text-center font-medium">
                  Free
                </th>
                <th scope="col" className="px-3 py-2 text-center font-medium">
                  Pro
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-muted">
              {rows.map((row) => (
                <tr key={row.key} className="hover:bg-surface-75/50">
                  <th scope="row" className="px-3 py-2 font-medium text-ink">
                    {row.label}
                    {currentHas(row) ? (
                      <span className="ml-2 rounded bg-good/15 px-1.5 py-0.5 text-xs font-semibold text-good">
                        Active
                      </span>
                    ) : null}
                  </th>
                  <td className="px-3 py-2 text-center">
                    {row.freeIncluded ? (
                      <Check
                        className="mx-auto h-3.5 w-3.5 text-good"
                        aria-label="Included in Free"
                      />
                    ) : (
                      <Minus className="mx-auto h-3.5 w-3.5 text-ink3" aria-label="Not in Free" />
                    )}
                  </td>
                  <td className="pl-3 py-2 text-center">
                    {row.proIncluded ? (
                      <Check
                        className="mx-auto h-3.5 w-3.5 text-accent"
                        aria-label="Included in Pro"
                      />
                    ) : (
                      <Minus className="mx-auto h-3.5 w-3.5 text-ink3" aria-label="Not in Pro" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="border-t border-edge pt-3 text-xs text-ink3">
          Plan capabilities are unavailable.
        </p>
      )}
    </section>
  );
}
