import {
  BillingUsagePage as SharedBillingUsagePage,
  type BillingOffer,
  type EntitlementDef,
} from '@linearbits/shared/billing';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { effectivePlanId } from '@/platform';
import { trackGa4Ecommerce } from '@/lib/analytics/ga4Ecommerce';
import { minorToMajor } from '@linearbits/shared/billing/money';
import { useAuthOptional } from '@/platform/session/authContext';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { companySeatLive } from '../section/billingStatus';
import { ProAllowanceHud } from '@/surfaces/commerce/billing/usage/ProAllowanceHud';
import { ProPerksCard } from '@/surfaces/commerce/billing/usage/ProPerksCard';
import { ProPerksShowcase } from '@/surfaces/commerce/billing/usage/ProPerksShowcase';
import { QuotaWarningBanner } from '@/surfaces/commerce/billing/usage/QuotaWarningBanner';
import { StandingLimitsPanel } from '@/surfaces/commerce/billing/usage/StandingLimitsPanel';
import { isJobOffer, isLearnUsageMeter } from '../catalog/pricingCatalog';
import { BillingValueRoiCard } from '../cards/BillingValueRoiCard';

type Props = {
  onBack?: () => void;
};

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

/** Learn-styled wrapper around the shared billing usage dashboard. */
export function BillingUsagePage({ onBack }: Props) {
  const profile = useAuthOptional()?.profile;
  const entitlements = useOptionalEntitlements();
  const isStaff = useStaffAccess();
  const companyCovered = companySeatLive(entitlements?.me, profile);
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
    isStaff ||
    companyCovered ||
    (entitlements?.meHidden !== true &&
      (fallbackPlan?.planId ?? entitlements?.effectivePlanId) === 'pro');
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
        usageSummary={
          <div className="min-w-0 space-y-3.5">
            <QuotaWarningBanner />
            <ProAllowanceHud />
            <StandingLimitsPanel />
          </div>
        }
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

      {!isStaff && !companyCovered ? <BillingValueRoiCard className="mt-3.5" /> : null}
      {isStaff ? null : proActive ? (
        <ProPerksCard className="mt-3.5" />
      ) : (
        <ProPerksShowcase className="mt-3.5" />
      )}
    </div>
  );
}
