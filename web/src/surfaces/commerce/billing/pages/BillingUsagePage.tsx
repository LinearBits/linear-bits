import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ProgressRingSvg } from '@linearbits/design/ui/feedback';
import {
  BillingUsagePage as SharedBillingUsagePage,
  type BillingOffer,
  type EntitlementDef,
} from '@linearbits/shared/billing';
import { cn } from '@/lib/utils/cn';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { effectivePlanId } from '@/platform';
import { trackGa4Ecommerce } from '@/lib/analytics/ga4Ecommerce';
import { minorToMajor } from '@/lib/utils/currencyMinorUnits';
import { useAuthOptional } from '@/platform/session/authContext';
import { ProAllowanceHud } from '@/surfaces/commerce/billing/usage/ProAllowanceHud';
import { ProPerksShowcase } from '@/surfaces/commerce/billing/usage/ProPerksShowcase';
import { QuotaWarningBanner } from '@/surfaces/commerce/billing/usage/QuotaWarningBanner';
import { StandingLimitsPanel } from '@/surfaces/commerce/billing/usage/StandingLimitsPanel';
import { isLearnUsageMeter } from '../catalog/pricingCatalog';
import {
  describeAllowance,
  resolvePlanAllowance,
  resolveRunAllowances,
  runsAndTracesPhrase,
  type PlanAllowance,
} from '../catalog/planAllowances';
import { BillingValueRoiCard } from '../cards/BillingValueRoiCard';

type Props = {
  onBack?: () => void;
};

function isJobOffer(offer: BillingOffer): boolean {
  return (
    offer.grant_key === 'job_applies' ||
    offer.id.includes('applies') ||
    offer.id.startsWith('pack_')
  );
}

function includeLearnMeter(key: string, def?: EntitlementDef): boolean {
  return isLearnUsageMeter(key, def?.service_id);
}

function includeLearnPackOffer(offer?: BillingOffer): boolean {
  if (!offer) return false;
  return (offer.kind === 'addon_recurring' || offer.kind === 'pack_one_time') && !isJobOffer(offer);
}

function includeLearnAddonOffer(offer?: BillingOffer): boolean {
  if (!offer) return false;
  return !isJobOffer(offer);
}

/** The run perk reads the plan's allowances from the catalog, never a constant. */
function runPerkDescription(phrase: string | null): string {
  if (!phrase) return 'Higher sandbox run and debug-trace limits.';
  return `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}.`;
}

/** The AI perk names the `ai_requests` allowance when the catalog has one. */
function aiPerkDescription(ai: PlanAllowance | null): string {
  const quota =
    ai && ai.limit !== 0
      ? describeAllowance(ai, ['AI Coach request', 'AI Coach requests'])
      : 'AI Coach hints and explanations';
  return `${quota.charAt(0).toUpperCase()}${quota.slice(1)}, plus an AI review of your solution.`;
}

const SAVED_LEARNING_PERK = {
  title: 'Saved to Your Account',
  description:
    'Progress, notes, drafts, plans, and review history sync to every device. You can keep learning on one device instead.',
  badge: 'Every device',
};

const OTHER_PRO_PERKS = [
  {
    title: 'Go, Java & TypeScript Solutions',
    description: 'Every reference solution in four languages, with replay in each one.',
    badge: 'Every language',
  },
  {
    title: 'Game Dojos',
    description: 'Every pattern game, including the one made for each problem.',
    badge: 'Practice',
  },
  {
    title: 'Practice Plans, Assessments & Study Packs',
    description:
      'Curated plans, company problem sets, custom sessions, saved plans, timed assessments, and printable packs.',
    badge: 'Interview prep',
  },
  {
    title: 'Verified Submissions',
    description:
      'Submit code to the hosted judge and save your verified results on supported problems.',
    badge: 'Hosted judge',
  },
  {
    title: 'Mid & Senior Company Loops & Drills',
    description:
      'Full level-calibrated hiring rubrics, high-cut rationales, exact company frequency/recency scores, and timed Tech Prep drills.',
    badge: 'Mastery',
  },
  {
    title: 'Depth Rooms & Post-Solve Tools',
    description:
      'Deep interactive Memory House rooms plus interviewer follow-ups with Check my twist and Performance Lab.',
    badge: 'Deep practice',
  },
  {
    title: 'Diagnostics & Streak Freezes',
    description:
      'Spaced Mistake Journal, mastery calibration, ML insights, and higher monthly streak-freeze shields.',
    badge: 'Retention',
  },
  {
    title: 'Larger Live Boards',
    description: 'Keep more live boards active and invite more guests to each board.',
    badge: 'Collaboration',
  },
  {
    title: 'AI Apply & Verified Credentials',
    description:
      'Pick the jobs you want. AI Apply fills in each application and submits it after you review it. Pro also includes verified certificates.',
    badge: 'Pro Career',
  },
];

const BILLING_PERKS_KEY = 'lb:billing-pro-perks';

/** Learn-styled wrapper around the shared billing usage dashboard. */
export function BillingUsagePage({ onBack }: Props) {
  const perksListId = useId();
  const [perksOpen, setPerksOpen] = useState<boolean>(() => {
    try {
      return (
        typeof window === 'undefined' || window.localStorage.getItem(BILLING_PERKS_KEY) !== '0'
      );
    } catch {
      return true;
    }
  });
  const togglePerks = () => {
    const next = !perksOpen;
    setPerksOpen(next);
    try {
      window.localStorage.setItem(BILLING_PERKS_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  };
  const profile = useAuthOptional()?.profile;
  const entitlements = useOptionalEntitlements();
  const meError = entitlements?.meError === true;
  const planStillUnread = planPayloadUnread(entitlements);
  const billedHeld =
    typeof entitlements?.effectivePlanId === 'string' &&
    entitlements.effectivePlanId !== '' &&
    entitlements.effectivePlanId !== 'free';
  // A later failure keeps the last billing payload. Passing the free profile
  // over that payload renamed a comp as Free on this page. The first paint
  // has no payload either, and it fail-closes to the same Free.
  const fallbackPlan =
    (meError || planStillUnread) && !billedHeld
      ? {
          planId: effectivePlanId(
            profile?.plan_id,
            profile?.subscription_status,
            profile?.current_period_end,
          ),
          status: profile?.subscription_status ?? null,
          periodEnd: profile?.current_period_end ?? null,
        }
      : undefined;
  const proActive =
    entitlements?.meHidden !== true &&
    (fallbackPlan?.planId ?? entitlements?.effectivePlanId) === 'pro';
  const catalogPlans = entitlements?.fullCatalog?.plans;
  const runs = resolveRunAllowances(catalogPlans, 'pro');
  const proPerks = [
    SAVED_LEARNING_PERK,
    {
      title: 'Code Runs & Debug Traces',
      description: runPerkDescription(runsAndTracesPhrase(runs.paidRuns, runs.paidTraces)),
      badge: 'Higher limits',
    },
    {
      title: 'AI Coach & Solution Review',
      description: aiPerkDescription(resolvePlanAllowance(catalogPlans, 'pro', 'ai_requests')),
      badge: 'AI',
    },
    ...OTHER_PRO_PERKS,
  ];
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <SharedBillingUsagePage
        {...(onBack ? { onBack } : {})}
        {...(fallbackPlan ? { fallbackPlan } : {})}
        surface="learn"
        includeMeter={includeLearnMeter}
        includePackOffer={includeLearnPackOffer}
        includeAddonOffer={includeLearnAddonOffer}
        packsSectionTitle="Add-ons & packs"
        onOfferCheckoutEvent={(offer, quantity, stage) => {
          // Minor units per currency: a yen pack is not 1/100 of its price.
          const unitPrice = minorToMajor(offer.price_cents ?? 0, offer.currency || 'usd');
          trackGa4Ecommerce(stage, {
            currency: (offer.currency || 'USD').toUpperCase(),
            value: unitPrice * quantity,
            items: [
              {
                item_id: offer.id,
                item_name: offer.title,
                item_category: offer.kind,
                price: unitPrice,
                quantity,
              },
            ],
          });
        }}
      />

      <QuotaWarningBanner className="mt-3.5" />
      <ProAllowanceHud className="mt-3.5" />
      <StandingLimitsPanel className="mt-3.5" />
      <BillingValueRoiCard className="mt-3.5" />
      <ProPerksShowcase className="mt-3.5" />

      {proActive ? (
        <section
          aria-labelledby="learn-pro-perks-title"
          className="mt-4 rounded-lg border border-border-default bg-surface-100 p-4"
          data-testid="pro-perks-card"
        >
          <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <ProgressRingSvg
                value={proPerks.length}
                max={proPerks.length}
                size={22}
                tone="accent"
              />
              <div>
                <h3
                  id="learn-pro-perks-title"
                  className="flex items-center gap-1.5 text-sm font-semibold text-ink"
                >
                  Pro Perks &amp; Capabilities
                </h3>
                <p className="text-xs text-ink3">
                  Everything included with your LinearBits Pro subscription ({proPerks.length}{' '}
                  active)
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <span className="rounded-md border border-border-brand bg-brand-200/35 px-2 py-0.5 text-[length:var(--fs-tight)] font-semibold text-good">
                Pro Active
              </span>
              <button
                type="button"
                onClick={togglePerks}
                aria-expanded={perksOpen}
                aria-controls={perksOpen ? perksListId : undefined}
                aria-label={perksOpen ? 'Collapse Pro perks' : 'Expand Pro perks'}
                className="grid size-7 place-items-center rounded-md border border-border-control bg-control text-foreground-lighter hover:border-border-control-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:size-11"
              >
                <ChevronDown
                  className={cn(
                    'size-3.5 transition-transform motion-reduce:transition-none',
                    !perksOpen && '-rotate-90',
                  )}
                  aria-hidden="true"
                />
              </button>
            </div>
          </header>
          {perksOpen ? (
            <ul
              id={perksListId}
              className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-2"
            >
              {proPerks.map((perk) => (
                <li
                  key={perk.title}
                  className="min-w-0 rounded-md border border-border-muted bg-surface-75 p-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs font-semibold text-ink">
                    <span>{perk.title}</span>
                    <span className="font-mono text-[length:var(--fs-2xs)] text-accent">
                      {perk.badge}
                    </span>
                  </div>
                  <p className="mt-0.5 text-pretty text-[length:var(--fs-tight)] leading-snug text-ink3">
                    {perk.description}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
