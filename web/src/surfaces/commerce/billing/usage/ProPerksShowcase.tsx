import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@linearbits/design';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { focusRing } from '@linearbits/design/ui/typography';
import { useAppLink } from '@/hooks/useAppLink';
import { useEntitlements } from '@/hooks/useEntitlements';
import {
  PRO_FEATURE_GROUPS,
  proCopy,
  proFacts,
  proFeaturePath,
  proFeaturesIn,
  type ProFeature,
  type ProFeatureGroupId,
} from '@/lib/billing/proFeatures';
import { pagePath } from '@/lib/navigation/appRoute';
import { cn } from '@/lib/utils/cn';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import {
  buildPricingModel,
  featureLabeler,
} from '@/surfaces/commerce/billing/catalog/pricingCatalog';

const TAB_STEP: Readonly<Record<string, (index: number, count: number) => number>> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_, count) => count - 1,
};

/** Named beside the Pro list so it never implies the library is paid. */
const FREE_HEADLINERS = ['premium_content', 'problem_scenes'];

/**
 * Free and Pro side by side, one group at a time. A feature shows only while the
 * live catalog sells it in Pro and not Free, and its numbers come from Usage limits.
 */
export function ProPerksShowcase({ className }: { className?: string }) {
  const { planId } = useEntitlements();
  const fullCatalog = useOptionalEntitlements()?.fullCatalog ?? null;
  const upgrade = useOptionalPremiumUpgrade();
  const link = useAppLink();
  const baseId = useId();
  const [activeId, setActiveId] = useState<ProFeatureGroupId | null>(null);

  const { facts, groups, freeLabels } = useMemo(() => {
    const model = buildPricingModel(fullCatalog);
    const free = model.plans.find((plan) => plan.id === 'free');
    const pro = model.plans.find((plan) => plan.id === 'pro');
    const planFacts = proFacts(fullCatalog?.plans);
    const sold = ({ entitlement }: ProFeature) =>
      entitlement.kind === 'flag'
        ? (pro?.grants(entitlement.key) ?? false) && !free?.grants(entitlement.key)
        : (planFacts.pro(entitlement.meter)?.limit ?? 0) !== 0;
    return {
      facts: planFacts,
      freeLabels: FREE_HEADLINERS.filter((key) => free?.grants(key)).map(featureLabeler(model)),
      groups: PRO_FEATURE_GROUPS.flatMap((group) => {
        const features = proFeaturesIn(group.id).filter(sold);
        return features.length > 0 ? [{ ...group, features }] : [];
      }),
    };
  }, [fullCatalog]);

  const active = groups.find((group) => group.id === activeId) ?? groups[0];
  const tabId = (id: string) => `${baseId}-${id}`;

  const moveTab = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const key =
      rtl && event.key === 'ArrowRight'
        ? 'ArrowLeft'
        : rtl && event.key === 'ArrowLeft'
          ? 'ArrowRight'
          : event.key;
    const next = groups[TAB_STEP[key]?.(index, groups.length) ?? -1];
    if (!next) return;
    event.preventDefault();
    setActiveId(next.id);
    document.getElementById(tabId(next.id))?.focus();
  };

  return (
    <section
      data-testid="pro-perks-showcase"
      aria-label="Free and Pro compared"
      className={cn(
        'min-w-0 rounded-lg border border-border-default bg-surface-100 [overflow-wrap:anywhere]',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4">
        <div className="min-w-0 flex-1 basis-72">
          <h3 className="text-sm font-semibold text-ink">What Pro adds</h3>
          <p className="mt-0.5 text-pretty text-xs text-ink3">
            Every authored problem and lesson is free. Pro saves your learning to your account and
            adds hosted runs and AI help.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a
            {...link(pagePath('pro'))}
            className={cn(
              focusRing,
              'inline-flex items-center rounded-sm text-xs font-medium text-accent-text hover:underline pointer-coarse:min-h-11',
            )}
          >
            See all Pro features
          </a>
          {planId === 'free' && upgrade ? (
            <Button
              variant="primary"
              size="sm"
              className="pointer-coarse:min-h-11"
              onClick={() => upgrade.open({ source: 'perks-showcase', planId: 'pro' })}
            >
              <Sparkles className="size-3.5" aria-hidden />
              Upgrade to Pro
            </Button>
          ) : null}
        </div>
      </div>

      {active ? (
        <>
          <div
            role="tablist"
            aria-label="What Pro adds"
            className="mt-3 flex gap-4 overflow-x-auto overscroll-contain border-b border-border-muted px-4"
          >
            {groups.map((group, index) => {
              const selected = group.id === active.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  role="tab"
                  id={tabId(group.id)}
                  data-testid={`pro-pillar-tab-${group.id}`}
                  aria-selected={selected}
                  aria-controls={baseId}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveId(group.id)}
                  onKeyDown={(event) => moveTab(event, index)}
                  className={cn(
                    'shrink-0 whitespace-nowrap border-b-2 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none pointer-coarse:min-h-11',
                    selected
                      ? 'border-accent text-ink'
                      : 'border-transparent text-ink3 hover:text-ink',
                  )}
                >
                  {group.label}
                </button>
              );
            })}
          </div>
          <div
            role="tabpanel"
            id={baseId}
            aria-labelledby={tabId(active.id)}
            tabIndex={0}
            data-testid="pro-pillar-preview-body"
            className="@container focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
          >
            <ul className="divide-y divide-border-muted">
              {active.features.map((feature) => (
                <li
                  key={feature.id}
                  className="grid gap-x-6 gap-y-2 px-4 py-3 @2xl:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_minmax(0,1fr)]"
                >
                  <h4 className="text-[0.8125rem] font-medium text-ink">
                    <a
                      {...link(proFeaturePath(feature.id))}
                      className={cn(focusRing, 'rounded-sm no-underline hover:underline')}
                    >
                      {feature.title}
                    </a>
                  </h4>
                  <p className="text-pretty text-xs leading-relaxed text-ink3">
                    <span className="mr-1.5 font-semibold text-ink2">Free</span>
                    {proCopy(feature.free, facts)}
                  </p>
                  <p className="text-pretty text-xs leading-relaxed text-ink2">
                    <span className="mr-1.5 font-semibold text-accent-text">Pro</span>
                    {proCopy(feature.pro, facts)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : (
        <p className="px-4 py-3 text-xs text-ink3">Plan details are unavailable right now.</p>
      )}
      {freeLabels.length > 0 ? (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-border-muted px-4 py-3 text-xs">
          <h4 className="font-semibold text-ink2">Free on every plan</h4>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-ink3">
            {freeLabels.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
