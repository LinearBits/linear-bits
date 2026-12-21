import { useState } from 'react';
import { Admonition, Button, ConfirmationModal, Field, Meter, TextInput } from '@linearbits/design';
import { useAppLink } from '@/hooks/useAppLink';
import { appOrigin } from '@/lib/env';
import { pagePath } from '@/lib/navigation/appRoute';
import { SITE_CONTACT_EMAIL, siteOperator } from '@/lib/seo/site';
import {
  changeCompanySeats,
  discardCompany,
  openCompanyPortal,
  type Company,
} from '@/platform/api/enterpriseApi';
import { isTrustedBillingRedirect } from '../checkout/billingRedirectUrl';
import { formatAmount } from '../catalog/pricingCatalog';
import { companyStanding, longDate } from './companyPlan';
import { clampSeats, companyTotalLabel, perInterval, seatQuote } from './seatQuote';
import { useCompanyAction } from './useCompanyAction';

const PANEL = 'rounded-lg border border-border-default bg-surface-100 p-4 sm:p-5';

function standingNotice(company: Company) {
  const contactEmail =
    siteOperator(appOrigin(), import.meta.env.VITE_PUBLIC_OPERATOR).contactEmail ??
    SITE_CONTACT_EMAIL;
  const until = longDate(company.access_until);
  switch (companyStanding(company)) {
    case 'ending':
      return {
        type: 'warning' as const,
        title: `Your plan ends on ${longDate(company.current_period_end)}`,
        description:
          company.billing_mode === 'invoice'
            ? `Everyone keeps Pro until then. Email ${contactEmail} to renew.`
            : 'Everyone keeps Pro until then. Open billing to keep the plan.',
      };
    case 'payment-failed':
      return company.active
        ? {
            type: 'warning' as const,
            title: 'The last payment failed',
            description: `Update your payment method by ${until} to keep Pro for everyone.`,
          }
        : {
            type: 'destructive' as const,
            title: 'Pro is off for everyone because the last payment failed',
            description: 'Update your payment method to turn it back on.',
          };
    case 'paused':
      return {
        type: 'warning' as const,
        title: 'Pro is off for everyone this period',
        description:
          company.status === 'paused'
            ? 'Add a payment method in billing to turn it back on.'
            : 'The payment for it was refunded. Pro comes back when the next period is paid, or open billing to cancel the plan.',
      };
    case 'draft':
      return {
        type: 'note' as const,
        title: 'Payment is not finished',
        description: 'Nobody has Pro from this company yet. Finish payment to turn it on.',
      };
    case 'ended':
      return {
        type: 'warning' as const,
        title: 'This plan has ended',
        description:
          company.billing_mode === 'invoice'
            ? `Your people are still listed here. Email ${contactEmail} to start it again.`
            : 'Your people are still listed here. Buy the plan again to give them Pro back.',
      };
    case 'active':
      return null;
  }
}

export function CompanyPlanSummary({ company, isOwner }: { company: Company; isOwner: boolean }) {
  const link = useAppLink();
  const { run, busy, error } = useCompanyAction();
  const [discarding, setDiscarding] = useState(false);
  const standing = companyStanding(company);
  const notice = standingNotice(company);
  const stripe = company.billing_mode === 'stripe';
  const buyAgain = stripe && (standing === 'draft' || standing === 'ended');
  const running =
    standing === 'active' ||
    standing === 'ending' ||
    standing === 'payment-failed' ||
    standing === 'paused';

  const openPortal = () =>
    run(
      'portal',
      async () => {
        const res = await openCompanyPortal();
        if (!res.ok) return res;
        if (!res.data || !isTrustedBillingRedirect(res.data.url)) {
          return { ok: false as const, status: 400, error: 'Billing did not open' };
        }
        window.location.assign(res.data.url);
        return res;
      },
      { failure: 'Billing did not open' },
    );

  return (
    <section aria-labelledby="company-plan-title" className={PANEL}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="company-plan-title" className="text-base font-medium text-ink">
            Plan
          </h2>
          {running ? (
            <p className="mt-1 text-sm text-ink2">
              {stripe ? companyTotalLabel(company) : 'Billed by invoice'}
              {standing === 'active' && company.current_period_end
                ? ` · ${stripe ? 'renews' : 'runs until'} ${longDate(company.current_period_end)}`
                : ''}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {company.portal_available ? (
            <Button
              variant={standing === 'payment-failed' ? 'primary' : 'default'}
              size="sm"
              className="pointer-coarse:min-h-11"
              loading={busy === 'portal'}
              onClick={() => void openPortal()}
            >
              {standing === 'payment-failed' ? 'Update payment method' : 'Invoices and payment'}
            </Button>
          ) : null}
          {buyAgain ? (
            <Button asChild variant="primary" size="sm" className="pointer-coarse:min-h-11">
              <a {...link(pagePath('enterprise'))}>
                {standing === 'draft' ? 'Finish payment' : 'Buy the plan again'}
              </a>
            </Button>
          ) : null}
          {standing === 'draft' && stripe && isOwner ? (
            <Button
              variant="quiet"
              size="sm"
              className="pointer-coarse:min-h-11"
              onClick={() => setDiscarding(true)}
            >
              Delete company
            </Button>
          ) : null}
        </div>
      </div>

      {notice ? <Admonition className="mt-4" {...notice} /> : null}
      {error ? <Admonition className="mt-4" type="destructive" title={error} /> : null}

      {running ? (
        <div className="mt-4 grid gap-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="text-ink tabular-nums">
              {company.unlimited
                ? `${company.seats_used.toLocaleString()} people, no limit`
                : `${company.seats_used.toLocaleString()} of ${company.seats.toLocaleString()} seats used`}
            </span>
            {company.unlimited ? null : (
              <span className="text-xs text-ink3">Open invitations count as used</span>
            )}
          </div>
          {company.unlimited ? null : (
            <Meter
              value={company.seats_used}
              max={company.seats}
              tone={company.seats_used >= company.seats ? 'warn' : 'good'}
              label="Seats used"
            />
          )}
        </div>
      ) : null}

      {stripe && (standing === 'active' || standing === 'ending') ? (
        <SeatChange key={company.seats} company={company} />
      ) : null}

      <ConfirmationModal
        open={discarding}
        variant="destructive"
        title={`Delete ${company.name}?`}
        description="Nothing has been paid, so nothing is refunded. You can start again at any time."
        confirmLabel="Delete company"
        loading={busy === 'discard'}
        onCancel={() => setDiscarding(false)}
        onConfirm={async () => {
          await run('discard', discardCompany, {
            failure: 'Could not delete the company',
            success: 'Company deleted',
          });
          setDiscarding(false);
        }}
      />
    </section>
  );
}

function SeatChange({ company }: { company: Company }) {
  const { run, busy, error, clearError } = useCompanyAction();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(String(company.seats));
  const [confirming, setConfirming] = useState(false);
  const entered = draft.trim() ? clampSeats(Number(draft), company.min_seats) : company.seats;
  const next = Math.min(entered, company.price_cap_seats);
  const changed = next !== company.seats;
  const growing = next > company.seats;
  const quote = seatQuote(company, next);
  const nextTotal = `${formatAmount(quote.totalCents, company.currency)} ${perInterval(company.interval)}`;
  const tooFew = next < company.price_cap_seats && next < company.seats_used;

  if (!open) {
    return (
      <Button
        variant="default"
        size="sm"
        className="mt-4 pointer-coarse:min-h-11"
        onClick={() => setOpen(true)}
      >
        Change seats
      </Button>
    );
  }

  return (
    <form
      className="mt-4 grid gap-3 border-t border-border-muted pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (changed && !tooFew) setConfirming(true);
      }}
    >
      <Field
        label="Seats"
        hint={`From ${company.price_cap_seats.toLocaleString()} seats on, the price stays the same and you can add anyone.`}
        error={
          tooFew
            ? `${company.seats_used.toLocaleString()} seats are in use. Remove people first.`
            : undefined
        }
      >
        <TextInput
          type="number"
          inputMode="numeric"
          min={1}
          value={draft}
          className="max-w-32 tabular-nums pointer-coarse:min-h-11"
          onChange={(event) => {
            setDraft(event.target.value);
            clearError();
          }}
        />
      </Field>
      <p className="text-sm text-ink2" aria-live="polite">
        {changed ? `New price: ${nextTotal}` : 'This is what you have now.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          disabled={!changed || tooFew}
          className="pointer-coarse:min-h-11"
        >
          Review change
        </Button>
        <Button
          variant="quiet"
          size="sm"
          className="pointer-coarse:min-h-11"
          onClick={() => setOpen(false)}
        >
          Keep {company.seats.toLocaleString()}
        </Button>
      </div>
      <ConfirmationModal
        open={confirming}
        title={
          quote.capped
            ? 'Remove the limit on people?'
            : `Change to ${next.toLocaleString()} ${next === 1 ? 'seat' : 'seats'}?`
        }
        description={
          growing
            ? `The plan becomes ${nextTotal}. Your card is charged now for the rest of this billing period.`
            : `The plan becomes ${nextTotal}. What you already paid for the removed seats is taken off your next bill.`
        }
        confirmLabel={growing ? 'Pay and add seats' : 'Change seats'}
        loading={busy === 'seats'}
        {...(error ? { alert: { type: 'destructive' as const, title: error } } : {})}
        onCancel={() => {
          clearError();
          setConfirming(false);
        }}
        onConfirm={() =>
          run('seats', () => changeCompanySeats(next), {
            failure: 'Could not change the seats',
            success: 'Seats changed',
          })
        }
      />
    </form>
  );
}
