import { useId, useEffect, type ReactNode } from 'react';
import { CrownIcon, LogInIcon, SparklesIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { track } from '@/lib/analytics/track';
import { chromeText } from '@/shell/chromeUi';
import { FEATURE_LABELS, planDisplayName, type FeatureKey } from '@/platform/api/billingApi';
import { AuthGatePreview } from '@/shell/auth/AuthGatePreview';
import { ProFeatureGatePreview } from '@/shell/auth/ProFeatureGatePreview';
import { useProFeatureLink } from '@/hooks/useProFeatureLink';
import { proFeatureForKey } from '@/lib/billing/proFeatures';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { GlyphLock, GlyphLoop, GlyphSpark } from '@/surfaces/marketing/home/LandingIcons';
import '@/surfaces/marketing/home/landingArt.css';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { scrollToBillingAnchor } from '@/lib/navigation/scrollToBillingAnchor';
import { featureTokenPricer, useTokenPriceSheet } from '@/hooks/tokenPriceSheet';
import './product-auth-gate.css';

/**
 * The preview column is decoration on most gates — a fabricated dashboard —
 * so it stays `aria-hidden`. A gate that previews the ACTUAL locked item names
 * it instead, or the only description of what is behind the wall would be
 * unreadable to a screen reader.
 */
function PreviewColumn({ label, children }: { label?: string; children: ReactNode }) {
  if (label) {
    return (
      <aside className="product-auth-gate__preview" aria-label={label}>
        {children}
      </aside>
    );
  }
  return (
    <div className="product-auth-gate__preview" aria-hidden="true">
      {children}
    </div>
  );
}

export function ProductPlanGate({
  feature,
  title,
  lede,
  children,
  preview,
  previewLabel,
  headingLevel = 'h2',
  offerPlan = true,
}: {
  feature: FeatureKey;
  title?: string;
  lede?: string;
  children?: ReactNode;
  preview?: ReactNode;
  /** See {@link ProductAuthGate} — names a preview that carries real content. */
  previewLabel?: string;
  headingLevel?: 'h1' | 'h2';
  /**
   * When false, the wall explains itself and does not sell a plan. A lapsed
   * session and a token balance that could not be read both land here: an
   * upgrade button on either is a charge for a problem the viewer may already
   * be able to open.
   */
  offerPlan?: boolean;
}) {
  const { enterProfile } = useWorkspaceNavigation();
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const { minPlan, catalog, ensureCatalog } = useEntitlements();
  const staff = useStaffAccess();
  const auth = useAuthOptional();
  // Guests get GuestProfilePreview on /profile — it has no billing section and
  // no #billing anchor, so sending them there dead-ends the only upsell CTA.
  // The public /pricing page owns the sign-in→checkout path instead.
  const signedIn = !!auth?.profile && !auth.isAnonymous;
  const entitlements = useOptionalEntitlements();
  // A member's cold load reads as signed out until the session settles, so the
  // wall waits too: a Pro reload must never flash "Sign in free".
  const authSettled = !auth || !auth.loading;
  const planStillUnread = !authSettled || (planPayloadUnread(entitlements) && signedIn);
  const planUnconfirmed = entitlements?.meError === true && signedIn;
  const showPlan = offerPlan && !planStillUnread && !planUnconfirmed;
  useEffect(() => {
    ensureCatalog();
  }, [ensureCatalog]);
  // Every premium surface funnels through this gate, so one effect here measures
  // which locked feature actually drives upgrades. Keyed on `feature` rather than
  // fired in render: a re-render is not a new time the visitor hit the wall.
  useEffect(() => {
    // Held until the session settles: a member's cold load reads as signed out
    // for a frame, and that would count one wall as two asks.
    if (!authSettled || staff || !showPlan) return;
    // A guest is asked for the account, never the plan — see the CTA below.
    track('paywall_view', { feature, reason: signedIn ? 'plan' : 'sign-in' });
  }, [authSettled, feature, showPlan, signedIn, staff]);
  const needed = minPlan(feature);
  const planName = planDisplayName(needed, catalog);
  const featureLabel = FEATURE_LABELS[feature];
  // Since the wallet landed, FEATURE_LABELS name what the PLAN adds
  // ("Unlimited Memory House rooms"), not what is withheld — so "Unlock <label>" both
  // stutters and claims a subscription is the only way in, which is false for
  // anything a token buys. Price the feature first and let that decide the
  // sentence: null means tokens cannot open it and the plan really is the ask.
  const tokenPrice = featureTokenPricer(useTokenPriceSheet())(feature);
  // The first paint fail-closes to Free. The heading would sell a plan the
  // account may already hold, so the wait replaces the pitch entirely.
  const gateTitle = planStillUnread
    ? 'Checking your plan…'
    : planUnconfirmed && title == null
      ? 'We could not confirm your plan'
      : (title ?? (tokenPrice ? `${featureLabel} with ${planName}` : `Unlock ${featureLabel}`));
  const gateLede = planStillUnread
    ? 'Nothing was charged.'
    : planUnconfirmed && lede == null
      ? 'Nothing was charged.'
      : (lede ??
        (tokenPrice === null
          ? `${featureLabel} is included on the ${planName} plan. Upgrade when you're ready.`
          : tokenPrice.kind === 'bundled'
            ? `One purchase opens a problem whole — this comes with it, for ${tokenPrice.boughtWith}. ${planName} removes the budget.`
            : `${planName} removes the token budget. Until then your monthly allowance covers it, ${tokenPrice.label} at a time.`));
  const proFeature = preview ? null : proFeatureForKey(feature);
  const detailsLink = useProFeatureLink(feature);
  const columnLabel = previewLabel ?? (proFeature ? `About ${proFeature.title}` : undefined);
  const gateId = useId();
  const Heading = headingLevel;
  if (staff) return <>{children}</>;

  return (
    <section
      className="product-auth-gate product-auth-gate--billing relative isolate flex flex-1 min-h-0 overflow-y-auto"
      aria-labelledby={`${gateId}-title`}
      aria-describedby={`${gateId}-description`}
    >
      <div className="product-auth-gate__card" data-revealed="true">
        <div className="product-auth-gate__copy">
          {showPlan ? (
            <>
              <div className="product-auth-gate__icon">
                <CrownIcon className="h-6 w-6" strokeWidth={1.5} />
              </div>
              <span className="product-auth-gate__eyebrow">{planName} plan</span>
            </>
          ) : null}
          <Heading id={`${gateId}-title`}>{gateTitle}</Heading>
          <p
            id={`${gateId}-description`}
            className={cn('product-auth-gate__lede', chromeText.base)}
            {...(planStillUnread ? { role: 'status' as const } : {})}
          >
            {gateLede}
          </p>
          {children}
          {planStillUnread ? null : showPlan ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                // A guest is asked for the free account, never the plan: the
                // account is the step in front of Pro (and of any token price).
                if (!signedIn) {
                  openAuthDialog({ tab: 'signup', source: `feature:${feature}` });
                  return;
                }
                if (premiumUpgrade) {
                  premiumUpgrade.open({
                    source: `feature:${feature}`,
                    planId: needed,
                    eyebrow: `${planName} plan`,
                    title: gateTitle,
                    lede: gateLede,
                    featureLabel,
                  });
                  return;
                }
                enterProfile();
                scrollToBillingAnchor();
              }}
              className="product-auth-gate__cta"
            >
              {!signedIn ? <LogInIcon className="h-4 w-4" /> : <SparklesIcon className="h-4 w-4" />}
              {!signedIn ? 'Sign in free' : `Unlock with ${planName}`}
            </button>
          ) : null}
          {showPlan && detailsLink ? (
            <a
              {...detailsLink}
              className="mt-3 inline-flex items-center rounded-sm text-xs font-medium text-accent-text underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11"
            >
              See how it works
            </a>
          ) : null}
        </div>
        {(planStillUnread || planUnconfirmed) && !preview ? null : (
          <PreviewColumn {...(columnLabel ? { label: columnLabel } : {})}>
            {preview ??
              (proFeature ? (
                <ProFeatureGatePreview feature={proFeature} />
              ) : (
                <AuthGatePreview
                  eyebrow={planName}
                  eyebrowIcon={<CrownIcon className="h-4 w-4" />}
                  progressWidth="78%"
                  rows={[
                    {
                      icon: <GlyphLock className="h-5 w-5" />,
                      title: featureLabel,
                      subtitle:
                        tokenPrice === null
                          ? `Included on ${planName}`
                          : tokenPrice.kind === 'bundled'
                            ? `${tokenPrice.label} · unlimited on ${planName}`
                            : `${tokenPrice.label} at a time, or unlimited on ${planName}`,
                      trailing: 'bars',
                    },
                    {
                      icon: <GlyphSpark className="h-5 w-5" />,
                      title: 'Cancel anytime',
                      subtitle: 'No long-term lock-in',
                      trailing: 'timer',
                      timerLabel: 'Pro',
                    },
                    {
                      icon: <GlyphLoop className="h-5 w-5" />,
                      title: 'Stripe checkout',
                      subtitle: 'Secure upgrade in seconds',
                      trailing: 'pulse',
                    },
                  ]}
                />
              ))}
          </PreviewColumn>
        )}
      </div>
    </section>
  );
}
