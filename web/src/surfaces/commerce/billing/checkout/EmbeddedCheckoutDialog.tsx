import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from '@stripe/react-stripe-js';
import { ArrowLeftIcon, CrownIcon, ShieldCheckIcon, Undo2Icon, XIcon } from 'lucide-react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { learnErrors } from '@/lib/errors/learnErrors';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import type { BillingInterval } from '@linearbits/shared/billing/types';
import { formatAmount } from '../catalog/pricingCatalog';
import type { CheckoutPresentation } from './embeddedCheckoutContext';
import { stripePublishableKey } from './stripePublishableKey';
import './EmbeddedCheckoutDialog.css';

/** Cycle name in the checkout summary line ("Pro · Weekly"). */
const CYCLE_NAME: Record<BillingInterval, string> = {
  week: 'Weekly',
  month: 'Monthly',
  year: 'Yearly',
};

/** Cycle suffix beside the summary price. Spelled out, not "/wk", so the last
 *  line before payment reads unambiguously. */
const CYCLE_PER: Record<BillingInterval, string> = {
  week: '/week',
  month: '/month',
  year: '/year',
};

interface StripeLoaderState {
  promise: Promise<Stripe | null> | null;
}

const STRIPE_LOADER_TOKEN = createRuntimeToken<StripeLoaderState>('commerce/stripe-loader');

function getStripe(runtime: AppRuntime): Promise<Stripe | null> {
  const loader = runtime.get(STRIPE_LOADER_TOKEN, () => ({ promise: null }));
  if (!loader.promise) {
    const key = stripePublishableKey();
    const pending = key ? loadStripe(key) : Promise.resolve(null);
    // js.stripe.com is a common ad-blocker target. Caching the rejection would
    // keep every later checkout in this session blank, retry or not.
    pending.catch(() => {
      if (loader.promise === pending) loader.promise = null;
    });
    loader.promise = pending;
  }
  return loader.promise;
}

type Props = {
  clientSecret: string | null;
  presentation?: CheckoutPresentation | null;
  onBack?: () => void;
  restoreFocusTo?: HTMLElement | null;
  onClose: () => void;
};

/**
 * Stripe Embedded Checkout overlay. Fulfillment still arrives via webhooks;
 * after pay, Stripe redirects to return_url (?billing=success).
 */
export function EmbeddedCheckoutDialog({
  clientSecret,
  presentation = null,
  onBack,
  restoreFocusTo,
  onClose,
}: Props) {
  const runtime = useAppRuntime();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(restoreFocusTo ?? null);
  restoreFocusRef.current = restoreFocusTo ?? null;
  const open = !!clientSecret;
  const [stripe, setStripe] = useState<Promise<Stripe | null> | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  useFocusTrap(open, panelRef, { onEscape: onClose, restoreFocusRef });

  // Started on open, not at mount: this dialog stays mounted app-wide and
  // Stripe.js should not be fetched on pages that never reach checkout.
  const loadCheckout = useCallback(() => {
    const pending = getStripe(runtime);
    setStripe(pending);
    setLoadFailed(false);
    pending.catch(() => setLoadFailed(true));
  }, [runtime]);

  useEffect(() => {
    if (!open) return;
    loadCheckout();
  }, [open, loadCheckout]);

  useBodyScrollLock(open);

  const options = useMemo(() => (clientSecret ? { clientSecret } : undefined), [clientSecret]);
  const publishableKey = stripePublishableKey();

  // The buyer is told only that checkout could not start; the missing key is an
  // operator signal and belongs in the crash report, not in their alert.
  useEffect(() => {
    if (!open || publishableKey) return;
    reportCrash(new Error('Missing VITE_STRIPE_PUBLISHABLE_KEY'), {
      where: 'embedded-checkout',
    });
  }, [open, publishableKey]);
  const title = publishableTitle(!!publishableKey, presentation);

  if (!clientSecret || !options) return null;

  if (!publishableKey) {
    return (
      <div
        className="embedded-checkout ph-no-capture"
        data-analytics-sensitive="true"
        role="presentation"
      >
        <button
          tabIndex={0}
          type="button"
          className="embedded-checkout__backdrop"
          aria-label="Close"
          onClick={onClose}
        />
        <div
          ref={panelRef}
          className="embedded-checkout__panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <header className="embedded-checkout__header">
            {onBack ? (
              <button
                tabIndex={0}
                type="button"
                className="embedded-checkout__back"
                aria-label="Back to plans"
                onClick={onBack}
              >
                <ArrowLeftIcon aria-hidden />
              </button>
            ) : null}
            <div className="embedded-checkout__heading">
              <span className="embedded-checkout__mark" aria-hidden>
                <CrownIcon />
              </span>
              <div>
                <span>LinearBits Pro</span>
                <h2 id={titleId}>{title}</h2>
              </div>
            </div>
            <button
              tabIndex={0}
              type="button"
              className="embedded-checkout__close"
              aria-label="Close"
              onClick={onClose}
            >
              <XIcon aria-hidden />
            </button>
          </header>
          <p className="embedded-checkout__error" role="alert">
            {learnErrors.billing.checkoutFailed}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="embedded-checkout ph-no-capture"
      data-analytics-sensitive="true"
      role="presentation"
    >
      <button
        tabIndex={0}
        type="button"
        className="embedded-checkout__backdrop"
        aria-label="Close checkout"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className={
          presentation
            ? 'embedded-checkout__panel embedded-checkout__panel--split'
            : 'embedded-checkout__panel'
        }
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="embedded-checkout__header">
          {onBack ? (
            <button
              tabIndex={0}
              type="button"
              className="embedded-checkout__back"
              aria-label="Back to plans"
              onClick={onBack}
            >
              <ArrowLeftIcon aria-hidden />
            </button>
          ) : null}
          <div className="embedded-checkout__heading">
            <span className="embedded-checkout__mark" aria-hidden>
              <CrownIcon />
            </span>
            <div>
              <span>LinearBits Pro</span>
              <h2 id={titleId}>{title}</h2>
            </div>
          </div>
          <button
            tabIndex={0}
            type="button"
            className="embedded-checkout__close"
            aria-label="Close"
            onClick={onClose}
          >
            <XIcon aria-hidden />
          </button>
        </header>
        <div className="embedded-checkout__content">
          <aside
            className="embedded-checkout__aside"
            aria-label={presentation ? 'Order summary' : 'Checkout information'}
          >
            {presentation ? (
              <section className="embedded-checkout__summary" aria-label="Selected subscription">
                <div>
                  {/* Every cycle the catalog sells, not a year-or-month ternary:
                      a weekly checkout summary that labels itself "Monthly" and
                      quotes the monthly amount is the last thing a buyer reads
                      before paying. */}
                  <span>{`${presentation.planName} · ${CYCLE_NAME[presentation.interval]}`}</span>
                  <strong translate="no">
                    {formatAmount(presentation.priceCents, presentation.currency ?? 'usd')}
                    <small>{CYCLE_PER[presentation.interval]}</small>
                  </strong>
                </div>
                <div className="embedded-checkout__notes">
                  <p>
                    {presentation.priceBook === 'access' ? 'Regional Access pricing · ' : ''}
                    {presentation.trialDays > 0
                      ? `${presentation.trialDays}-day trial for eligible new members · cancel anytime`
                      : 'Cancel anytime from your profile'}
                  </p>
                  <p>
                    {presentation.adaptivePricing
                      ? `${(presentation.currency ?? 'usd').toUpperCase()} base price · Final local amount shown by Stripe`
                      : `Billed in ${(presentation.currency ?? 'usd').toUpperCase()} · Applicable taxes calculated by Stripe`}
                  </p>
                </div>
              </section>
            ) : null}
            <ul className="embedded-checkout__trust" aria-label="Checkout assurances">
              <li>
                <ShieldCheckIcon aria-hidden /> Payment handled by Stripe
              </li>
              <li>
                <Undo2Icon aria-hidden /> Cancel anytime
              </li>
            </ul>
          </aside>
          <div className="embedded-checkout__body">
            {loadFailed ? (
              <div className="embedded-checkout__error" role="alert">
                <p>Checkout could not load. Disable your ad blocker or try again.</p>
                <button
                  tabIndex={0}
                  type="button"
                  className="embedded-checkout__retry"
                  onClick={loadCheckout}
                >
                  Try again
                </button>
              </div>
            ) : stripe ? (
              <EmbeddedCheckoutProvider stripe={stripe} options={options}>
                <EmbeddedCheckout />
              </EmbeddedCheckoutProvider>
            ) : (
              <p className="embedded-checkout__loading" role="status">
                Loading checkout…
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function publishableTitle(available: boolean, presentation: CheckoutPresentation | null): string {
  if (!available) return 'Checkout unavailable';
  return presentation ? `Complete your ${presentation.planName} upgrade` : 'Secure checkout';
}
