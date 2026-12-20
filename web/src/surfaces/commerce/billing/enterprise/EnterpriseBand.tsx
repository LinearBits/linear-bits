import { useAppLink } from '@/hooks/useAppLink';
import { pagePath } from '@/lib/navigation/appRoute';
import { useEnterprisePricing } from '@/platform/api/queries/enterpriseQueries';
import { seatPriceLine } from './seatQuote';

/** The Enterprise plan on the pricing page, under the plans a person buys for themself. */
export function EnterpriseBand() {
  const link = useAppLink();
  const pricing = useEnterprisePricing().data;
  const price = pricing?.checkout_enabled ? pricing.prices[0] : undefined;
  return (
    <section className="pxp-enterprise" aria-labelledby="pricing-enterprise-title">
      <div>
        <h2 id="pricing-enterprise-title">Enterprise</h2>
        <p>
          Pro for everyone in your company, on one bill.
          {price ? ` ${seatPriceLine(price)}.` : ''}
        </p>
      </div>
      <a className="pxp-enterprise__action" {...link(pagePath('enterprise'))}>
        See the Enterprise plan
      </a>
    </section>
  );
}
