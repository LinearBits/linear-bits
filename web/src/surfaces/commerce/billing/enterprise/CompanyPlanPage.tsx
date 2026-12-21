import { useEffect, useState } from 'react';
import { Building2, Loader2 } from 'lucide-react';
import {
  Admonition,
  Button,
  ConfirmationModal,
  EmptyState,
  PageContainer,
  Skeleton,
  useToast,
  WorkspacePageHeader,
} from '@linearbits/design';
import { useAppLink } from '@/hooks/useAppLink';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { appOrigin } from '@/lib/env';
import { pagePath, replaceAppUrl } from '@/lib/navigation/appRoute';
import { SITE_CONTACT_EMAIL, siteOperator } from '@/lib/seo/site';
import { removeCompanyMember, type CompanyPage } from '@/platform/api/enterpriseApi';
import { useCompanyPage } from '@/platform/api/queries/enterpriseQueries';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useRefreshOwnAccess } from '../checkout/useRefreshOwnAccess';
import { CompanyInviteForm } from './CompanyInviteForm';
import { CompanyInvitations, CompanyPeople } from './CompanyPeople';
import { companyStanding, managesCompany } from './companyPlan';
import { CompanyPlanSummary } from './CompanyPlanSummary';
import { CompanyDomainCard, CompanyNameCard } from './CompanySettings';
import { useCompanyAction } from './useCompanyAction';

const POLL_MS = 2000;
// Stripe sends the buyer back before its webhook lands, usually by seconds.
const CHECKOUT_WAIT_MS = 60_000;
const PORTAL_WAIT_MS = 10_000;

type StripeReturn = 'checkout' | 'portal' | null;

function stripeReturnFromUrl(): StripeReturn {
  const params = new URLSearchParams(window.location.search);
  if (params.get('checkout') === 'success') return 'checkout';
  return params.get('billing') === 'portal' ? 'portal' : null;
}

/** Waits for what Stripe just changed to reach the company, then stops asking. */
function useStripeReturn(page: CompanyPage | null | undefined) {
  const { push } = useToast();
  const refreshOwnAccess = useRefreshOwnAccess();
  const [waiting, setWaiting] = useState<StripeReturn>(stripeReturnFromUrl);
  const [late, setLate] = useState(false);
  const active = page?.company?.active === true;

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('checkout') && !url.searchParams.has('billing')) return;
    for (const key of ['checkout', 'billing', 'session_id']) url.searchParams.delete(key);
    replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
  }, []);

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(
      () => {
        setLate(waiting === 'checkout');
        setWaiting(null);
      },
      waiting === 'checkout' ? CHECKOUT_WAIT_MS : PORTAL_WAIT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [waiting]);

  useEffect(() => {
    if (!active) return;
    setLate(false);
    if (waiting !== 'checkout') return;
    setWaiting(null);
    push('Your company plan is active', 'good');
    void refreshOwnAccess();
  }, [active, waiting, push, refreshOwnAccess]);

  return { waiting, late };
}

export function CompanyPlanPage() {
  useDocumentTitle('Company plan · LinearBits');
  useAppHeader({ title: 'Company plan' });
  const link = useAppLink();
  const profile = useAuthOptional()?.profile;
  const myId = profile && !profile.is_anonymous ? profile.id : null;
  const [polling, setPolling] = useState(() => stripeReturnFromUrl() !== null);
  const query = useCompanyPage(myId !== null, polling ? POLL_MS : false);
  const page = query.data;
  const { waiting, late } = useStripeReturn(page);
  if (polling !== (waiting !== null)) setPolling(waiting !== null);

  return (
    <div className="h-full min-h-0 overflow-y-auto overscroll-contain bg-studio">
      <WorkspacePageHeader
        containerSize="default"
        icon={<Building2 className="size-4" aria-hidden />}
        title={page?.company_name || 'Company plan'}
        subtitle={
          page && managesCompany(page) ? 'Seats, people and billing for your company.' : undefined
        }
      />
      <PageContainer size="default" className="grid gap-6 py-6">
        {waiting === 'checkout' ? (
          <p role="status" className="flex items-center gap-2 text-sm text-ink2">
            <Loader2 className="size-4 animate-spin text-accent" aria-hidden />
            Payment received. Turning on your company plan…
          </p>
        ) : null}
        {late ? (
          <Admonition
            type="warning"
            title="Your plan is taking longer than usual to turn on"
            description={`Reload this page in a minute. If it is still off, email ${siteOperator(appOrigin(), import.meta.env.VITE_PUBLIC_OPERATOR).contactEmail ?? SITE_CONTACT_EMAIL}. Do not pay again.`}
          />
        ) : null}

        {!myId ? (
          <EmptyState
            title="Sign in to see your company plan"
            action={
              <Button
                variant="primary"
                size="md"
                className="pointer-coarse:min-h-11"
                onClick={() => openAuthDialog({ tab: 'login', source: 'enterprise-manage' })}
              >
                Sign in
              </Button>
            }
          />
        ) : query.isPending ? (
          <div className="grid gap-4" role="status" aria-label="Loading your company plan">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : query.isError || !page ? (
          <Admonition
            type="destructive"
            title="Could not load your company plan"
            actions={
              <Button variant="default" size="sm" onClick={() => void query.refetch()}>
                Try again
              </Button>
            }
          />
        ) : !page.company_name ? (
          waiting ? null : (
            <EmptyState
              title="You are not part of a company plan"
              hint="If your company has one, ask its admin to invite you."
              action={
                <Button asChild variant="primary" size="md" className="pointer-coarse:min-h-11">
                  <a {...link(pagePath('enterprise'))}>See the Enterprise plan</a>
                </Button>
              }
            />
          )
        ) : page.company && managesCompany(page) ? (
          <CompanyAdmin page={page} myId={myId} paying={waiting === 'checkout'} />
        ) : (
          <CompanyMembership page={page} myId={myId} />
        )}
      </PageContainer>
    </div>
  );
}

function CompanyAdmin({
  page,
  myId,
  paying,
}: {
  page: CompanyPage;
  myId: string;
  paying: boolean;
}) {
  const company = page.company!;
  const draft = companyStanding(company) === 'draft';
  // "Finish payment" beside "Payment received" would sell the plan twice.
  if (draft && paying) return null;
  return (
    <>
      <CompanyPlanSummary company={company} isOwner={page.role === 'owner'} />
      {draft ? null : (
        <>
          <section aria-labelledby="company-people-title" className="grid gap-4">
            <h2 id="company-people-title" className="text-base font-medium text-ink">
              People
            </h2>
            {company.active ? <CompanyInviteForm company={company} /> : null}
            <CompanyInvitations invitations={page.invitations} />
            <CompanyPeople page={page} myId={myId} />
          </section>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <CompanyDomainCard page={page} />
            <CompanyNameCard key={company.name} name={company.name} />
          </div>
        </>
      )}
    </>
  );
}

function CompanyMembership({ page, myId }: { page: CompanyPage; myId: string }) {
  const { run, busy, error, clearError } = useCompanyAction();
  const [leaving, setLeaving] = useState(false);
  let title = `${page.company_name} pays for your Pro`;
  let detail = 'You have nothing to buy. If you pay for Pro yourself, you can cancel that plan.';
  if (!page.active) {
    title = `${page.company_name} has no active plan`;
    detail = 'You do not get Pro from it right now. Ask a company admin about the plan.';
  } else if (!page.has_seat) {
    title = `You are in ${page.company_name}, without a seat`;
    detail = 'Ask a company admin to give you a seat to get Pro.';
  }
  return (
    <section className="rounded-lg border border-border-default bg-surface-100 p-4 sm:p-5">
      <h2 className="text-base font-medium text-ink">{title}</h2>
      <p className="mt-1 text-pretty text-sm text-ink3">{detail}</p>
      <Button
        variant="default"
        size="sm"
        className="mt-4 pointer-coarse:min-h-11"
        onClick={() => setLeaving(true)}
      >
        Leave company
      </Button>
      <ConfirmationModal
        open={leaving}
        variant="destructive"
        title={`Leave ${page.company_name}?`}
        description="You lose Pro from this company. Your account and everything you learned stay yours."
        confirmLabel="Leave company"
        loading={busy === 'leave'}
        {...(error ? { alert: { type: 'destructive' as const, title: error } } : {})}
        onCancel={() => {
          clearError();
          setLeaving(false);
        }}
        onConfirm={async () => {
          const left = await run('leave', () => removeCompanyMember(myId), {
            failure: 'Could not leave the company',
            success: `You left ${page.company_name}`,
            ownAccess: true,
          });
          if (left) setLeaving(false);
        }}
      />
    </section>
  );
}
