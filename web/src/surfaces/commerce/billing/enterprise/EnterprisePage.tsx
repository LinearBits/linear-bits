import { useState, type FormEvent } from 'react';
import { Building2Icon } from 'lucide-react';
import {
  Admonition,
  Button,
  Field,
  PageContainer,
  Skeleton,
  TextInput,
  WorkspacePageHeader,
} from '@linearbits/design';
import { useAppLink } from '@/hooks/useAppLink';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { pagePath } from '@/lib/navigation/appRoute';
import { useSiteContactEmail } from '@/platform/config/useSiteConfigFeatures';
import { startCompanyCheckout, type SeatPrice } from '@/platform/api/enterpriseApi';
import { useCompanyPage, useEnterprisePricing } from '@/platform/api/queries/enterpriseQueries';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { humanizeThrownError, requestErrorSentence } from '@/shell/auth/humanizeRequestError';
import { isTrustedBillingRedirect } from '../checkout/billingRedirectUrl';
import { SeatCalculator } from './SeatCalculator';
import { canBuyCompanyPlan } from './companyPlan';
import { readOrderDraft, saveOrderDraft } from './orderDraft';
import { clampSeats, seatPriceLine } from './seatQuote';

const PANEL = 'rounded-lg border border-border-default bg-surface-100 p-5 sm:p-6';

const STEPS = [
  {
    title: 'Buy the plan',
    body: 'Choose how many people need it and pay for all of them on one bill.',
  },
  {
    title: 'Add your people',
    body: 'Invite them by email, or let everyone with your company email address in.',
  },
  {
    title: 'They have Pro',
    body: 'Pro turns on as soon as they sign in. They never see a checkout.',
  },
];

function salesMailto(contactEmail: string): string {
  const params = new URLSearchParams({ subject: 'LinearBits for our company' });
  return `mailto:${contactEmail}?${params.toString().replace(/\+/g, '%20')}`;
}

export function EnterprisePage() {
  useSeoRoute('enterprise');
  useAppHeader({ title: 'Enterprise' });
  const link = useAppLink();
  const contactEmail = useSiteContactEmail();
  const profile = useAuthOptional()?.profile;
  const signedIn = Boolean(profile && !profile.is_anonymous);
  const pricing = useEnterprisePricing();
  const company = useCompanyPage(signedIn);
  const prices = pricing.data?.prices ?? [];
  const onSale = pricing.data?.checkout_enabled === true && prices.length > 0;
  const inCompany = Boolean(company.data?.company_name);

  return (
    <div className="h-full min-h-0 overflow-y-auto overscroll-contain bg-studio">
      <WorkspacePageHeader
        containerSize="default"
        icon={<Building2Icon className="size-4" aria-hidden />}
        title="Pro for your company"
        subtitle="One bill for everyone, with a price that stops rising as you grow."
        actions={
          inCompany ? (
            <Button asChild variant="primary" size="sm" className="pointer-coarse:min-h-11">
              <a {...link(pagePath('enterprise-manage'))}>Open your company plan</a>
            </Button>
          ) : undefined
        }
      />
      <PageContainer size="default" className="grid gap-6 py-6 lg:grid-cols-2 lg:items-start">
        <section aria-labelledby="enterprise-how" className="grid gap-5">
          <h2 id="enterprise-how" className="text-base font-medium text-ink">
            How it works
          </h2>
          <ol className="grid gap-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span
                  aria-hidden
                  className="grid size-7 shrink-0 place-items-center rounded-full border border-border-default bg-surface-100 text-xs font-semibold text-ink2 tabular-nums"
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-medium text-ink">{step.title}</h3>
                  <p className="mt-0.5 text-pretty text-sm text-ink3">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="text-pretty text-sm text-ink3">
            People keep their account and everything they learned if they leave the company. Company
            admins see names and emails, not anyone&rsquo;s learning.
          </p>
          <p className="text-sm text-ink3">
            <a className="text-accent hover:underline" {...link(pagePath('pro'))}>
              See everything Pro includes
            </a>
          </p>
        </section>

        <section aria-label="Price" className={PANEL}>
          {pricing.isPending ? (
            <div className="grid gap-4" role="status" aria-label="Loading prices">
              <Skeleton className="h-9 w-40" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : onSale ? (
            <EnterpriseOrder
              key={company.data?.company_name ?? ''}
              prices={prices}
              signedIn={signedIn}
              blocked={!canBuyCompanyPlan(company.data)}
              companyName={company.data?.company_name ?? ''}
            />
          ) : (
            <div className="grid gap-3">
              <h2 className="text-base font-medium text-ink">Talk to us</h2>
              <p className="text-pretty text-sm text-ink2">
                {pricing.isError
                  ? 'We could not load the price just now. Reload the page, or email us and we will set your company up.'
                  : 'Email us with how many people need Pro and we will set your company up.'}
              </p>
              <div>
                <Button asChild variant="primary" size="md" className="pointer-coarse:min-h-11">
                  <a href={salesMailto(contactEmail)}>Email {contactEmail}</a>
                </Button>
              </div>
            </div>
          )}
        </section>
      </PageContainer>
    </div>
  );
}

function EnterpriseOrder({
  prices,
  signedIn,
  blocked,
  companyName: savedName,
}: {
  prices: readonly SeatPrice[];
  signedIn: boolean;
  blocked: boolean;
  companyName: string;
}) {
  const contactEmail = useSiteContactEmail();
  const [draft] = useState(readOrderDraft);
  const [interval, setInterval] = useState(draft?.interval ?? prices[0]!.interval);
  const price = prices.find((option) => option.interval === interval) ?? prices[0]!;
  const [seats, setSeats] = useState(() => draft?.seats ?? String(Math.max(10, price.min_seats)));
  const [name, setName] = useState(draft?.name || savedName);
  const [nameMissing, setNameMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seatsTrimmed = seats.trim();
  const parsedSeats = seatsTrimmed === '' ? NaN : Number(seatsTrimmed);
  const seatsError =
    !Number.isInteger(parsedSeats) || parsedSeats < price.min_seats
      ? `Enter at least ${price.min_seats.toLocaleString()} seats.`
      : parsedSeats > 100_000
        ? 'Enter at most 100,000 seats.'
        : undefined;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const companyName = name.trim();
    setNameMissing(!companyName);
    if (!companyName || seatsError || busy) return;
    const validSeats = clampSeats(parsedSeats, price.min_seats);
    setSeats(String(validSeats));
    saveOrderDraft({ interval: price.interval, seats: String(validSeats), name: companyName });
    if (!signedIn) {
      openAuthDialog({ tab: 'login', source: 'enterprise' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await startCompanyCheckout({
        companyName,
        seats: validSeats,
        price,
      });
      if (res.ok && res.data && isTrustedBillingRedirect(res.data.url)) {
        window.location.assign(res.data.url);
        return;
      }
      setError(
        res.ok
          ? 'Checkout did not open. Nothing was charged.'
          : requestErrorSentence(res, 'Checkout did not open. Nothing was charged.'),
      );
    } catch (err) {
      setError(humanizeThrownError(err, 'Checkout did not open. Nothing was charged.'));
    }
    setBusy(false);
  };

  return (
    <form className="grid gap-5" onSubmit={(event) => void submit(event)} noValidate>
      <SeatCalculator
        prices={prices}
        price={price}
        seats={seats}
        error={seatsError}
        onInterval={setInterval}
        onSeats={setSeats}
      />
      {blocked ? (
        <p className="text-sm text-ink2">
          You already belong to a company plan. Open it to change seats or people.
        </p>
      ) : (
        <>
          <Field
            label="Company name"
            error={nameMissing ? 'Enter your company name.' : undefined}
            hint="People you invite see this name."
          >
            <TextInput
              value={name}
              maxLength={120}
              autoComplete="organization"
              className="pointer-coarse:min-h-11"
              onChange={(event) => {
                setName(event.target.value);
                setNameMissing(false);
              }}
            />
          </Field>
          {error ? <Admonition type="destructive" title={error} /> : null}
          <div className="grid gap-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={busy}
              className="pointer-coarse:min-h-11"
            >
              {signedIn ? 'Continue to payment' : 'Sign in to continue'}
            </Button>
            <p className="text-pretty text-xs text-ink3">
              {seatPriceLine(price)}. Cancel any time; the plan runs until the period you paid for
              ends. Need an invoice?{' '}
              <a className="text-accent hover:underline" href={salesMailto(contactEmail)}>
                Email us
              </a>
              .
            </p>
          </div>
        </>
      )}
    </form>
  );
}
