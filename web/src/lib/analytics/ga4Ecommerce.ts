/**
 * GA4 Recommended Ecommerce event helper routed strictly through Consent Mode
 * and `window.dataLayer` so GTM-TLLQ6NR3 receives structured `view_item_list`,
 * `select_item`, `begin_checkout`, and `purchase` payloads without polluting
 * typed product event schemas.
 */
import { analyticsAllowed } from '@/lib/consent/consentStore';
import { isProviderDebugMode, shouldDispatchToProvider } from '@/lib/analytics/runtimeConfig';
import { recordTelemetryEntry } from '@/lib/analytics/telemetryLog';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

export type Ga4EcommerceEventName =
  'view_item_list' | 'select_item' | 'begin_checkout' | 'purchase';

type Ga4EcommerceItem = {
  item_id: string;
  item_name: string;
  item_category?: string;
  item_variant?: string;
  price?: number;
  quantity?: number;
};

export type Ga4EcommercePayload = {
  transaction_id?: string;
  item_list_id?: string;
  item_list_name?: string;
  currency: string;
  value?: number;
  coupon?: string;
  items: Ga4EcommerceItem[];
};

type DataLayerWindow = Window & { dataLayer?: unknown[] };

export function trackGa4Ecommerce(
  event: Ga4EcommerceEventName,
  payload: Ga4EcommercePayload,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (typeof window === 'undefined') return;
  if (!analyticsAllowed(runtime)) {
    recordTelemetryEntry(
      event,
      'dropped_no_consent',
      {
        gtm: false,
        ga4Ecommerce: false,
        posthog: false,
        firstParty: false,
      },
      {},
      runtime,
    );
    return;
  }
  const ga4Allowed =
    shouldDispatchToProvider('ga4', undefined, runtime) &&
    shouldDispatchToProvider('gtm', undefined, runtime);
  if (!ga4Allowed) {
    recordTelemetryEntry(
      event,
      'dropped_disabled',
      {
        gtm: false,
        ga4Ecommerce: false,
        posthog: false,
        firstParty: false,
      },
      {},
      runtime,
    );
    return;
  }

  const target = window as DataLayerWindow;
  const currency = (payload.currency || 'USD').toUpperCase();
  const safeItems = payload.items.map((item) => ({
    item_id: item.item_id,
    item_name: item.item_name,
    ...(item.item_category ? { item_category: item.item_category } : {}),
    ...(item.item_variant ? { item_variant: item.item_variant } : {}),
    ...(typeof item.price === 'number' ? { price: Number(item.price.toFixed(2)) } : {}),
    quantity: item.quantity ?? 1,
  }));

  const ecommerce: Record<string, unknown> = {
    currency,
    items: safeItems,
    ...(typeof payload.value === 'number' ? { value: Number(payload.value.toFixed(2)) } : {}),
    ...(payload.transaction_id ? { transaction_id: payload.transaction_id } : {}),
    ...(payload.item_list_id ? { item_list_id: payload.item_list_id } : {}),
    ...(payload.item_list_name ? { item_list_name: payload.item_list_name } : {}),
    ...(payload.coupon ? { coupon: payload.coupon } : {}),
  };

  if (Array.isArray(target.dataLayer)) {
    // Clear previous ecommerce object per Google Tag Manager GA4 specification.
    target.dataLayer.push({ ecommerce: null });
    target.dataLayer.push({ event, ecommerce });
  }

  recordTelemetryEntry(
    event,
    'sent',
    {
      gtm: Array.isArray(target.dataLayer),
      ga4Ecommerce: true,
      posthog: false,
      firstParty: false,
      ...(isProviderDebugMode('ga4', runtime) || isProviderDebugMode('gtm', runtime)
        ? { debug: true }
        : {}),
    },
    {
      currency,
      item_id: safeItems[0]?.item_id ?? 'plan',
      ...(payload.coupon ? { coupon: 'applied' } : {}),
    },
    runtime,
  );
}
