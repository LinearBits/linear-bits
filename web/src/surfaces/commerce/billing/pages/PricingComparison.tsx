import { Check, ChevronDown, Minus, SlidersHorizontal } from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useSiteStats } from '@/shell/config/siteStats';
import { resolvePlanAllowance } from '../catalog/planAllowances';
import {
  CYCLE_SUFFIX,
  formatAmount,
  planCurrencyForCycle,
  type PricingModel,
} from '../catalog/pricingCatalog';
import type { BillingCycle } from '../cards/PlanCard';
import { countLabel } from '@/lib/utils/plural';

type LeadRow = Readonly<{
  key: string;
  label: string;
  hint: string;
  includedEverywhere: boolean;
}>;

/**
 * Public learning rows the billing catalog has no entitlement key for. Every
 * authored problem, lesson, and solution is free, so the first row names the
 * live library size and no paid split; the board line names the free board
 * allowance from the catalog and the one paid plan that raises it.
 */
function leadRows({
  freeCount,
  problemCount,
  freeBoards,
  paidBoards,
  freeGuests,
  paidGuests,
  freeSearches,
  paidSearches,
  paidName,
}: {
  freeCount: number;
  problemCount: number | null;
  freeBoards: number | null;
  paidBoards: number | null;
  freeGuests: number | null;
  paidGuests: number | null;
  freeSearches: number | null;
  paidSearches: number | null;
  paidName: string;
}): readonly LeadRow[] {
  const boardLimit = (boards: number | null, guests: number | null) =>
    boards !== null && boards >= 0 && guests !== null && guests >= 0
      ? `${countLabel(boards, 'active board')} with up to ${countLabel(guests, 'guest')} each`
      : 'live board access';
  const searchLimits =
    freeSearches !== null && paidSearches !== null && freeSearches >= 0 && paidSearches >= 0
      ? `Free monitors up to ${countLabel(freeSearches, 'saved search')}. ${paidName} monitors up to ${paidSearches}.`
      : `${paidName} expands saved search capacity.`;
  return [
    {
      key: 'always_free',
      label:
        freeCount && problemCount && freeCount < problemCount
          ? `All ${countLabel(freeCount, 'Easy problem')}, lessons, and checkpoints`
          : problemCount && problemCount > 0
            ? `All ${countLabel(problemCount, 'problem')}, lessons, and reference solutions`
            : 'The full problem library, lessons, and reference solutions',
      hint: 'Reference solutions in every language, alternate solutions, Memory Rooms, Scene Book, Doodles, Similarity, games, and supported browser-local runs.',
      includedEverywhere: true,
    },
    {
      key: 'interview_prep',
      label: 'Live Canvas collaboration',
      hint: `Free includes ${boardLimit(freeBoards, freeGuests)}. ${paidName} includes ${boardLimit(paidBoards, paidGuests)}.`,
      includedEverywhere: true,
    },
    {
      key: 'jobs_search',
      label: 'Job search, alerts, and application tracking',
      hint: searchLimits,
      includedEverywhere: true,
    },
  ];
}

/**
 * Full entitlement matrix: every feature any sellable plan grants, grouped by
 * the service that owns it. Row headers and group names come from the catalog,
 * so the comparison is whatever admins have published.
 */
export function PricingComparison({
  model,
  cycle,
}: {
  model: PricingModel;
  /**
   * Cycle selected in the toggle above the table (pricing page). When given,
   * a paid plan that sells that cycle quotes just its price so the header
   * restates the figure the buyer is comparing against; plans that do not
   * sell it — and callers without a toggle (the Store) — list every cycle.
   */
  cycle?: BillingCycle;
}) {
  const { plans, groups } = model;
  const comparisonRef = useRef<HTMLDivElement>(null);
  const scrollNoteId = useId();
  const [canScroll, setCanScroll] = useState(false);
  const [diffOnly, setDiffOnly] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<readonly string[]>([]);
  const toggleGroup = (id: string) =>
    setCollapsedGroups((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );

  useEffect(() => {
    const comparison = comparisonRef.current;
    if (!comparison) return;
    const measure = () =>
      setCanScroll(comparison.clientWidth > 0 && comparison.scrollWidth > comparison.clientWidth);
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(comparison);
    if (comparison.firstElementChild) observer?.observe(comparison.firstElementChild);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [plans.length, groups.length]);

  const { freeCount, problemCount } = useSiteStats();
  const catalogPlans = useOptionalEntitlements()?.fullCatalog?.plans;
  const paid = plans.find((plan) => plan.priceCents > 0);
  const paidId = paid?.id ?? 'pro';
  const paidName = paid?.name.trim() || 'Pro';
  const rows = leadRows({
    freeCount,
    problemCount,
    freeBoards: resolvePlanAllowance(catalogPlans, 'free', 'interview_boards')?.limit ?? null,
    paidBoards: resolvePlanAllowance(catalogPlans, paidId, 'interview_boards')?.limit ?? null,
    freeGuests: resolvePlanAllowance(catalogPlans, 'free', 'board_guests')?.limit ?? null,
    paidGuests: resolvePlanAllowance(catalogPlans, paidId, 'board_guests')?.limit ?? null,
    freeSearches: resolvePlanAllowance(catalogPlans, 'free', 'saved_searches')?.limit ?? null,
    paidSearches: resolvePlanAllowance(catalogPlans, paidId, 'saved_searches')?.limit ?? null,
    paidName,
  });
  if (!plans.length || !groups.length) return null;
  // A single bucket means the catalog defines no services — a lone "Everything
  // else" header would label the whole table with nothing useful.
  const showGroups = groups.length > 1;

  const visibleLeadRows = diffOnly
    ? rows.filter(
        (row) =>
          new Set(plans.map((plan) => row.includedEverywhere || plan.priceCents > 0)).size > 1,
      )
    : rows;
  const visibleGroups = groups.map((group) => ({
    ...group,
    features: diffOnly
      ? group.features.filter((feature) => {
          const states = plans.map((plan) => plan.grants(feature.key));
          return new Set(states).size > 1;
        })
      : group.features,
  }));
  const hasVisibleRows =
    visibleLeadRows.length > 0 || visibleGroups.some((group) => group.features.length > 0);
  const capabilityCount = groups.reduce(
    (total, group) => total + group.features.length,
    rows.length,
  );

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-3">
        {canScroll ? (
          <p id={scrollNoteId} className="pcomp__scroll-note m-0">
            Scroll horizontally to compare every plan.
          </p>
        ) : (
          <span className="text-xs text-ink3">
            {countLabel(plans.length, 'plan')} ·{' '}
            {countLabel(capabilityCount, 'capability', 'capabilities')}
          </span>
        )}
        {plans.length > 1 ? (
          <button
            type="button"
            aria-pressed={diffOnly}
            onClick={() => setDiffOnly((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-panel px-2.5 py-1 text-xs font-medium text-ink2 transition-colors hover:border-accent/50 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:border-accent/60 aria-pressed:bg-accent/15 aria-pressed:text-ink pointer-coarse:min-h-11"
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            <span>Differences only</span>
          </button>
        ) : null}
      </div>
      <div
        ref={comparisonRef}
        className="pcomp__scroll"
        role={canScroll ? 'region' : undefined}
        aria-label={canScroll ? 'Plan comparison' : undefined}
        aria-describedby={canScroll ? scrollNoteId : undefined}
        tabIndex={canScroll ? 0 : undefined}
      >
        <table className="pcomp" style={{ '--pcomp-plan-count': plans.length } as CSSProperties}>
          <caption className="sr-only">Feature comparison across every plan</caption>
          <thead>
            <tr>
              <th scope="col" className="pcomp__corner">
                Feature
              </th>
              {plans.map((plan) => {
                const selectedCents = cycle ? plan.cyclePriceCents[cycle] : undefined;
                return (
                  <th key={plan.id} scope="col" data-featured={plan.highlight ? 'true' : undefined}>
                    {/* A free plan's price is "$0", never "Free" again: the plan
                      name already says it, and the header read "Free Free". */}
                    <span className="pcomp__plan">
                      {plan.name}
                      {plan.highlight ? (
                        <>
                          <span className="pcomp__star" aria-hidden>
                            ★
                          </span>
                          {/* The star was purely decorative, so the column header
                            gave no hint that this is the recommended plan. */}
                          <span className="sr-only"> (recommended plan)</span>
                        </>
                      ) : null}
                    </span>
                    {/* Prices come from the catalog, never a hardcoded /mo + /yr
                    pair: the selected cycle's figure when the plan sells it,
                    else every cycle the plan actually sells — so a weekly
                    offer shows up and a plan that stopped selling annually
                    cannot still advertise a yearly price. */}
                    {!plan.priceConfirmed && plan.priceCents > 0 ? (
                      <span className="pcomp__price">Live price unavailable</span>
                    ) : plan.priceCents <= 0 ? (
                      <span className="pcomp__price">{formatAmount(0, plan.currency)}</span>
                    ) : cycle && selectedCents ? (
                      <span className="pcomp__price">
                        {formatAmount(selectedCents, planCurrencyForCycle(plan, cycle))}
                        {CYCLE_SUFFIX[cycle]}
                      </span>
                    ) : (
                      plan.availableCycles.map((interval, index) => {
                        const cents = plan.cyclePriceCents[interval];
                        if (!cents) return null;
                        return (
                          <span key={interval} className="pcomp__price">
                            {index > 0 ? 'or ' : ''}
                            {formatAmount(cents, planCurrencyForCycle(plan, interval))}
                            {CYCLE_SUFFIX[interval]}
                          </span>
                        );
                      })
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          {visibleLeadRows.length > 0 ? (
            <tbody>
              {visibleLeadRows.map((row) => (
                <tr key={row.key}>
                  <th scope="row">
                    <span className="pcomp__feature">{row.label}</span>
                    <span className="pcomp__hint">{row.hint}</span>
                  </th>
                  {plans.map((plan) => {
                    const included = row.includedEverywhere || plan.priceCents > 0;
                    return (
                      <td key={plan.id} data-included={included ? 'true' : 'false'}>
                        {included ? (
                          <>
                            <Check aria-hidden />
                            <span className="sr-only">Included in {plan.name}</span>
                          </>
                        ) : (
                          <>
                            <Minus aria-hidden />
                            <span className="sr-only">Not included in {plan.name}</span>
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ) : null}
          {visibleGroups.map((group) => {
            if (group.features.length === 0) return null;
            const folded = collapsedGroups.includes(group.id);
            return (
              <tbody key={group.id}>
                {showGroups ? (
                  <tr className="pcomp__group">
                    <th scope="colgroup" colSpan={plans.length + 1}>
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.id)}
                        aria-expanded={!folded}
                        className="inline-flex w-full items-center justify-between gap-2 rounded text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11"
                      >
                        <span>
                          {group.name}{' '}
                          <span className="font-mono text-[10px] font-normal text-foreground-light">
                            ({group.features.length})
                          </span>
                        </span>
                        <ChevronDown
                          className={`size-3.5 transition-transform motion-reduce:transition-none ${folded ? '-rotate-90' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                    </th>
                  </tr>
                ) : null}
                {!folded &&
                  group.features.map((feature) => (
                    <tr key={feature.key}>
                      <th scope="row">
                        <span className="pcomp__feature">{feature.label}</span>
                        {feature.description ? (
                          <span className="pcomp__hint">{feature.description}</span>
                        ) : null}
                      </th>
                      {plans.map((plan) => {
                        const included = plan.grants(feature.key);
                        return (
                          <td key={plan.id} data-included={included ? 'true' : 'false'}>
                            {included ? (
                              <>
                                <Check aria-hidden />
                                <span className="sr-only">Included in {plan.name}</span>
                              </>
                            ) : (
                              <>
                                <Minus aria-hidden />
                                <span className="sr-only">Not included in {plan.name}</span>
                              </>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            );
          })}
          {!hasVisibleRows ? (
            <tbody>
              <tr>
                <td colSpan={plans.length + 1} className="py-4 text-center text-xs text-ink3">
                  Every listed capability is identical across the shown plans.
                </td>
              </tr>
            </tbody>
          ) : null}
        </table>
      </div>
    </div>
  );
}
