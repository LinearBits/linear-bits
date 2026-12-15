import { createContext, useContext } from 'react';
import type { BillingInterval } from '@linearbits/shared/billing/types';
import type { PremiumActionIntent } from './premiumActionIntent';

export type PremiumUpgradeRequest = {
  source: string;
  planId?: string;
  /** Same-origin route that replays the locked action after checkout is confirmed. */
  returnPath?: string;
  /** Narrow, validated action to resume after the paid entitlement is confirmed. */
  intent?: PremiumActionIntent;
  eyebrow?: string;
  title?: string;
  lede?: string;
  featureLabel?: string;
  initialCycle?: BillingInterval;
};

export type PremiumUpgradeApi = {
  open: (request: PremiumUpgradeRequest) => void;
  close: () => void;
};

export const PremiumUpgradeContext = createContext<PremiumUpgradeApi | null>(null);

/** Safe for isolated surfaces and tests that mount without the app provider. */
export function useOptionalPremiumUpgrade(): PremiumUpgradeApi | null {
  return useContext(PremiumUpgradeContext);
}
