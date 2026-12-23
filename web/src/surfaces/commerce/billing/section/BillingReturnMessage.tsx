import { learnErrors } from '@/lib/errors/learnErrors';
import { useRefreshOwnAccess } from '../checkout/useRefreshOwnAccess';

/** What a return from Stripe turned out to mean, with a re-check while it is unconfirmed. */
export function BillingReturnMessage({ message }: { message: string }) {
  const recheck = useRefreshOwnAccess();
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 text-sm font-medium text-good">
      <span>{message}</span>
      {message === learnErrors.billing.checkoutUnconfirmed ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => void recheck()}
          className="rounded-xl border border-edge bg-panel px-2.5 py-1 text-xs font-semibold text-ink hover:border-accent"
        >
          Re-check subscription status
        </button>
      ) : null}
    </div>
  );
}
