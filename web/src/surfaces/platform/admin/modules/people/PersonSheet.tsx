import { useState, type ReactNode } from 'react';
import { Building2Icon, ContactRoundIcon } from 'lucide-react';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import type { PeopleEmployer, PeopleErpRecord, PeoplePresence } from '@/platform/api/peopleApi';
import { plural } from '@/lib/utils/plural';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime, READABLE_DATE_TIME } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { btnCls, ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { Sheet } from '@admin/shell/overlays';
import { fetchPersonDetail, type PersonErpAccount, type PersonRow } from './peopleApi';
import { GOOD_BADGE, humanWord, MUTED_LINE, VerifiedBadge } from './peoplePresentation';

type DetailState =
  | { status: 'loading' }
  | {
      status: 'ready';
      person: PersonRow;
      presence: PeoplePresence;
      erpVisible: boolean;
    }
  | { status: 'error'; error: string };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-1.5 border-t border-edge pt-3">
      <h3 className={consoleChrome.metaLabel}>{title}</h3>
      {children}
    </section>
  );
}

function Counts({ items }: { items: readonly (readonly [string, number])[] }) {
  return (
    <dl className="flex flex-wrap gap-1.5">
      {items.map(([label, value]) => (
        <div key={label} className={consoleChrome.statusChip}>
          <dt className={consoleChrome.statusChipLabel}>{label}</dt>
          <dd className={consoleChrome.statusChipValue}>{value.toLocaleString()}</dd>
        </div>
      ))}
    </dl>
  );
}

function EmployerList({ employers }: { employers: readonly PeopleEmployer[] }) {
  if (employers.length === 0) return <p className={MUTED_LINE}>No hiring team.</p>;
  return (
    <ul className="space-y-1">
      {employers.map((team) => (
        <li
          key={team.organizationId}
          className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-ink2"
        >
          <span className="font-medium text-ink">{team.organizationName}</span>
          <span>· {humanWord(team.role)}</span>
          {team.status && team.status !== 'active' ? (
            <span className="text-ink3">· {humanWord(team.status)}</span>
          ) : null}
          {team.erpLinked ? <span className={GOOD_BADGE}>ERP linked</span> : null}
        </li>
      ))}
    </ul>
  );
}

function recordsLine(label: string, records: readonly PeopleErpRecord[]) {
  if (records.length === 0) return null;
  return (
    <p className="text-[11px] text-ink3">
      {label}:{' '}
      {records
        .map((r) => [r.name || r.id, r.companyName, r.status].filter(Boolean).join(' · '))
        .join('; ')}
    </p>
  );
}

function ErpAccounts({ accounts }: { accounts: readonly PersonErpAccount[] }) {
  if (accounts.length === 0) return <p className={MUTED_LINE}>No ERP account.</p>;
  return (
    <ul className="space-y-1">
      {accounts.map((account) => (
        <li
          key={`${account.tenantId}:${account.erpUserId}`}
          className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-ink2"
        >
          <GuardedLink
            to={`/admin/erp?tab=tenants&q=${encodeURIComponent(account.tenantName)}`}
            className="font-medium text-ink underline-offset-2 hover:underline"
          >
            {account.tenantName}
          </GuardedLink>
          {account.status ? <span>· {humanWord(account.status)}</span> : null}
          <span className={consoleChrome.badge}>
            {account.linkSource === 'profile' ? 'Linked account' : 'Matched by email'}
          </span>
          {account.employeeId ? <span className="text-ink3">· employee record</span> : null}
          {account.customerId ? <span className="text-ink3">· customer record</span> : null}
        </li>
      ))}
    </ul>
  );
}

function ErpPresence({
  presence,
  person,
  erpVisible,
}: {
  presence: PeoplePresence;
  person: PersonRow;
  erpVisible: boolean;
}) {
  if (!erpVisible) {
    return <p className={MUTED_LINE}>ERP details need the owner or ERP Platform access.</p>;
  }
  const { erp } = presence;
  return (
    <div className="space-y-2">
      {person.erpAccounts ? <ErpAccounts accounts={person.erpAccounts} /> : null}
      {!erp.available ? (
        <p className={MUTED_LINE}>The ERP is not served here.</p>
      ) : !erp.emailVerified ? (
        <p className={MUTED_LINE}>The email is not verified, so it opens no ERP workspace.</p>
      ) : erp.workspaces.length === 0 ? (
        <p className={MUTED_LINE}>No ERP workspace to open.</p>
      ) : (
        <ul className="space-y-1.5">
          {erp.workspaces.map((w) => (
            <li
              key={w.tenantId}
              className="space-y-0.5 rounded-lg border border-edge bg-panel2/40 px-2 py-1.5"
            >
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink2">
                <Building2Icon aria-hidden="true" className="h-3 w-3 shrink-0 text-ink3" />
                <span className="font-medium text-ink">{w.tenantName}</span>
                <span>· {humanWord(w.role)}</span>
              </p>
              {w.companies.length > 0 ? (
                <p className="text-[11px] text-ink3">
                  {plural(w.companies.length, 'Company', 'Companies')}:{' '}
                  {w.companies.map((c) => c.name || c.id).join(', ')}
                </p>
              ) : null}
              {recordsLine('Employee', w.employees)}
              {recordsLine('Customer', w.customers)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One account across Learn, Jobs and the ERP, loaded by id so `?open=` links work alone. */
export function PersonSheet({
  profileId,
  preview,
  onClose,
}: {
  profileId: string | null;
  /** The directory row, shown while the detail loads. */
  preview: PersonRow | null;
  onClose: () => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const personQuery = useAccountQuery(
    profileId
      ? accountQuery(
          ['admin', 'people', 'detail', profileId, attempt],
          () => fetchPersonDetail(profileId),
          { staleTime: 0 },
        )
      : null,
  );
  const res = personQuery.data;
  const state: DetailState =
    personQuery.isFetching || (personQuery.isPending && !personQuery.isError)
      ? { status: 'loading' }
      : personQuery.isError
        ? {
            status: 'error',
            error:
              personQuery.error instanceof Error
                ? personQuery.error.message
                : 'The account could not load.',
          }
        : res?.ok
          ? { status: 'ready', ...res.data }
          : {
              status: 'error',
              error:
                res?.status === 404
                  ? 'No account has this id.'
                  : res?.error || 'The account could not load.',
            };

  if (!profileId) return null;
  const person = state.status === 'ready' ? state.person : preview;
  const title = person ? person.displayName || person.email || person.profileId : 'Account';
  return (
    <Sheet
      open
      onClose={onClose}
      icon={ContactRoundIcon}
      title={title}
      description={person?.email || profileId}
      width="w-[min(96vw,36rem)]"
    >
      <div className="space-y-3">
        {person ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <VerifiedBadge verified={person.emailVerified} />
            <span
              className={cn(
                consoleChrome.badge,
                person.accountStatus === 'suspended' && 'border-bad/40 text-bad',
              )}
            >
              {humanWord(person.accountStatus)}
            </span>
            {person.createdAt ? (
              <span className="text-[11px] text-ink3">
                Joined {formatDateTime(person.createdAt, READABLE_DATE_TIME)}
              </span>
            ) : null}
            <GuardedLink
              to={`/admin/users?open=${encodeURIComponent(profileId)}`}
              className={cn(btnCls, 'ml-auto')}
            >
              Open in Accounts
            </GuardedLink>
          </div>
        ) : null}
        {state.status === 'loading' ? (
          <LoadingLine>Loading this account across LinearBits…</LoadingLine>
        ) : state.status === 'error' ? (
          <ErrorRetry
            message={state.error}
            onRetry={() => setAttempt((n) => n + 1)}
            layout="banner"
          />
        ) : (
          <>
            <Section title="Learn">
              {state.presence.learn ? (
                <>
                  <Counts
                    items={[
                      ['Enrolled', state.presence.learn.enrolled],
                      ['Completed', state.presence.learn.completed],
                      ['Credentials', state.presence.learn.credentials],
                    ]}
                  />
                  {state.presence.learn.courses.length > 0 ? (
                    <ul className="space-y-0.5">
                      {state.presence.learn.courses.map((course) => (
                        <li
                          key={course.courseId}
                          className="flex items-center gap-2 text-xs text-ink2"
                        >
                          <span className="min-w-0 flex-1 truncate font-mono text-[11px]">
                            {course.courseId}
                          </span>
                          <span className="tabular-nums text-ink3">
                            {course.completedAt
                              ? 'Completed'
                              : `${Math.round(course.progress * 100)}%`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </>
              ) : (
                <p className={MUTED_LINE}>Learn is off.</p>
              )}
            </Section>
            <Section title="Jobs">
              {state.presence.jobs ? (
                <>
                  <Counts
                    items={[
                      ['Résumés', state.presence.jobs.resumes],
                      ['Applications', state.presence.jobs.applicationCount],
                      ['Hiring teams', state.presence.jobs.employers.length],
                    ]}
                  />
                  <EmployerList employers={state.presence.jobs.employers} />
                </>
              ) : (
                <p className={MUTED_LINE}>Jobs is off.</p>
              )}
            </Section>
            <Section title="ERP">
              <ErpPresence
                presence={state.presence}
                person={state.person}
                erpVisible={state.erpVisible}
              />
            </Section>
          </>
        )}
      </div>
    </Sheet>
  );
}
