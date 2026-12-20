/** What the account has earned so far (`GET /api/billing/value-summary`). */
import { getBillingValueSummary, type BillingValueSummary } from '../billingValueApi';
import {
  accountQuery,
  platformData,
  useAccountQuery,
  type AccountQuery,
} from '../query/accountQuery';

const billingValueQuery: AccountQuery<BillingValueSummary | null> = accountQuery(
  ['billing', 'value-summary'],
  () => platformData(getBillingValueSummary()),
);

/** Null for a guest, while it loads, and when the read failed. */
export function useBillingValueSummary(signedIn: boolean): BillingValueSummary | null {
  const query = useAccountQuery(billingValueQuery, { enabled: signedIn });
  return signedIn ? (query.data ?? null) : null;
}
