import { createContext, useContext } from 'react';
import type { BillingInterval, BillingPriceBook } from '@linearbits/shared/billing/types';

export type CheckoutPresentation = {
  planName: string;
  interval: BillingInterval;
  priceCents: number;
  trialDays: number;
  currency: string;
  priceBook: BillingPriceBook;
  adaptivePricing: boolean;
};

export type EmbeddedCheckoutApi = {
  open: (clientSecret: string, presentation?: CheckoutPresentation) => boolean;
  close: () => void;
};

export const EmbeddedCheckoutContext = createContext<EmbeddedCheckoutApi | null>(null);

/** Safe when tests render billing hooks without the provider. */
export function useOptionalEmbeddedCheckout(): EmbeddedCheckoutApi | null {
  return useContext(EmbeddedCheckoutContext);
}
