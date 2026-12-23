import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import {
  ArrowUpRightIcon,
  BriefcaseBusinessIcon,
  Building2Icon,
  GraduationCapIcon,
  Loader2Icon,
  MailWarningIcon,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { plural } from '@/lib/utils/plural';
import { focusRing } from '@linearbits/design/ui/typography';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { jobsLink } from '@/lib/navigation/jobsRoute';
import { resolveProfileOriginMode, type ActiveProductMode } from '@/lib/navigation/productMode';
import { useAuth } from '@/platform/session/authContext';
import {
  erpWorkspaceHref,
  getMyPeoplePresence,
  type PeopleErp,
  type PeopleErpRecord,
  type PeopleErpWorkspace,
  type PeopleJobs,
  type PeopleLearn,
  type PeoplePresence,
} from '@/platform/api/peopleApi';
import { CardHeader, IconChip } from '@/components/shared/profileUi';

type LoadState =
  | { readonly key: string; readonly status: 'ready'; readonly presence: PeoplePresence }
  | { readonly key: string; readonly status: 'error' };

function humanRole(role: string): string {
  const words = role.replace(/[_-]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Member';
}

/** A same-app link: a plain left click routes in place, a modified click opens a tab. */
function AppLink({
  href,
  className,
  children,
}: {
  readonly href: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    navigateToAppUrl(href);
  };
  return (
    <a href={href} onClick={onClick} className={cn(focusRing, className)}>
      {children}
    </a>
  );
}

function Stat({ label, value }: { readonly label: string; readonly value: number }) {
  return (
    <div className="pf-stat">
      <dt>{label}</dt>
      <dd>{value.toLocaleString()}</dd>
    </div>
  );
}

function Group({
  title,
  icon,
  children,
}: {
  readonly title: string;
  readonly icon: LucideIcon;
  readonly children: ReactNode;
}) {
  return (
    <section aria-label={title} className="space-y-2.5">
      <div className="flex items-center gap-2">
        <IconChip icon={icon} size="xs" />
        <h4 className="pf-subhead">{title}</h4>
      </div>
      {children}
    </section>
  );
}

function LearnSummary({ learn }: { readonly learn: PeopleLearn }) {
  return (
    <Group title="Learn" icon={GraduationCapIcon}>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-2.5">
        <Stat label="Courses enrolled" value={learn.enrolled} />
        <Stat label="Completed" value={learn.completed} />
        <Stat label="Credentials" value={learn.credentials} />
      </dl>
    </Group>
  );
}

function JobsSummary({ jobs }: { readonly jobs: PeopleJobs }) {
  return (
    <Group title="Jobs" icon={BriefcaseBusinessIcon}>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-2.5">
        <Stat label="Résumés" value={jobs.resumes} />
        <Stat label="Applications" value={jobs.applicationCount} />
        <Stat label="Hiring teams" value={jobs.employers.length} />
      </dl>
      {jobs.employers.length > 0 ? (
        <ul className="divide-y divide-edge/60" aria-label="Hiring teams">
          {jobs.employers.map((team) => (
            <li
              key={team.organizationId}
              className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2 text-xs"
            >
              <AppLink
                href={jobsLink('employer', { org: team.organizationId })}
                className="min-w-0 rounded font-semibold text-ink [overflow-wrap:anywhere] hover:underline"
              >
                {team.organizationName}
              </AppLink>
              <span className="text-ink3">{humanRole(team.role)}</span>
              {team.status && team.status !== 'active' ? (
                <span className="pf-pill" data-tone="muted">
                  {humanRole(team.status)}
                </span>
              ) : null}
              {team.erpLinked ? (
                <span className="pf-pill" data-tone="good">
                  ERP linked
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </Group>
  );
}

function RecordLine({
  label,
  records,
}: {
  readonly label: string;
  readonly records: readonly PeopleErpRecord[];
}) {
  if (records.length === 0) return null;
  return (
    <p className="text-xs text-ink2">
      <span className="font-medium text-ink3">{label}: </span>
      {records
        .map((r) =>
          [r.name || r.id, r.companyName, r.status ? humanRole(r.status) : '']
            .filter(Boolean)
            .join(' · '),
        )
        .join('; ')}
    </p>
  );
}

function WorkspaceRow({ workspace }: { readonly workspace: PeopleErpWorkspace }) {
  return (
    <li className="pf-inset space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-[min(10rem,100%)] flex-1 text-sm font-semibold text-ink [overflow-wrap:anywhere]">
          {workspace.tenantName}
        </p>
        <span className="pf-pill">{humanRole(workspace.role)}</span>
        <AppLink
          href={erpWorkspaceHref(workspace)}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-semibold text-[var(--ph-ink,var(--accent))] hover:underline"
        >
          Open
          <ArrowUpRightIcon className="h-3 w-3" aria-hidden />
          <span className="sr-only"> {workspace.tenantName}</span>
        </AppLink>
      </div>
      {workspace.companies.length > 0 ? (
        <p className="text-xs text-ink2">
          <span className="font-medium text-ink3">
            {plural(workspace.companies.length, 'Company', 'Companies')}:{' '}
          </span>
          {workspace.companies.map((c) => c.name || c.id).join(', ')}
        </p>
      ) : null}
      <RecordLine label="Your employee record" records={workspace.employees} />
      <RecordLine label="Your customer record" records={workspace.customers} />
    </li>
  );
}

function ErpWorkspaces({ erp }: { readonly erp: PeopleErp }) {
  return (
    <Group title="Company workspaces" icon={Building2Icon}>
      {!erp.emailVerified ? (
        <p className="flex items-start gap-2 text-xs text-ink2" data-testid="workspaces-unverified">
          <MailWarningIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" aria-hidden />
          ERP workspaces need a verified email. Verify your email address to see the company
          workspaces you belong to.
        </p>
      ) : erp.workspaces.length === 0 ? (
        <p className="rounded-md border border-dashed border-edge bg-panel2/40 p-3 text-xs text-ink3">
          You are not a member of a company workspace yet.
        </p>
      ) : (
        <ul className="space-y-2">
          {erp.workspaces.map((workspace) => (
            <WorkspaceRow key={workspace.tenantId} workspace={workspace} />
          ))}
        </ul>
      )}
    </Group>
  );
}

/**
 * Profile → Account: where this account shows up across LinearBits — Learn
 * progress, Jobs résumés and hiring teams, and the ERP workspaces it can open
 * with its linked employee and customer records. A product that is off says
 * nothing; with none on, the card is not drawn.
 */
export function YourWorkspacesSection({
  mode = resolveProfileOriginMode(),
}: {
  readonly mode?: ActiveProductMode;
} = {}) {
  const { userId, isAnonymous, loading: authLoading, identityEpoch } = useAuth();
  const accountId = !authLoading && userId && !isAnonymous ? userId : null;
  const [attempt, setAttempt] = useState(0);
  const key = accountId ? `${accountId}#${identityEpoch}#${attempt}` : '';
  const [loaded, setLoaded] = useState<LoadState | null>(null);

  useEffect(() => {
    if (!key) return;
    let live = true;
    void getMyPeoplePresence()
      .then((res) => {
        if (!live) return;
        setLoaded(res.ok ? { key, status: 'ready', presence: res.data } : { key, status: 'error' });
      })
      .catch(() => {
        if (live) setLoaded({ key, status: 'error' });
      });
    return () => {
      live = false;
    };
  }, [key]);

  if (!accountId) return null;
  const state = loaded?.key === key ? loaded : null;
  const presence = state?.status === 'ready' ? state.presence : null;
  const showErp = mode === 'erp' && Boolean(presence?.erp.available);
  const showLearn = mode === 'learn' && Boolean(presence?.learn);
  const showJobs = mode === 'jobs' && Boolean(presence?.jobs);
  if (presence && !showErp && !showLearn && !showJobs) return null;

  const title =
    mode === 'erp'
      ? 'Company workspaces'
      : mode === 'jobs'
        ? 'Your Jobs workspace'
        : 'Your learning activity';
  const description =
    mode === 'erp'
      ? 'ERP workspaces your account belongs to.'
      : mode === 'jobs'
        ? 'Your saved résumés and hiring teams in Linear Jobs.'
        : 'Your active progress in LinearBits Learn.';

  return (
    <section
      aria-labelledby="your-workspaces-title"
      className="pf-card"
      data-hue="indigo"
      data-testid="your-workspaces"
    >
      <CardHeader
        icon={Building2Icon}
        solid
        titleId="your-workspaces-title"
        title={title}
        description={description}
      />
      <div className="mt-4">
        {!state ? (
          <p className="flex items-center gap-2 text-xs text-ink3" role="status" aria-live="polite">
            <Loader2Icon
              className="h-3.5 w-3.5 animate-spin text-[var(--ph,var(--accent))]"
              aria-hidden="true"
            />
            Loading your workspaces…
          </p>
        ) : state.status === 'error' ? (
          <p className="text-xs text-bad" role="alert">
            Your workspaces could not load right now.{' '}
            <button
              tabIndex={0}
              type="button"
              className="underline transition-transform active:scale-95 touch-manipulation"
              onClick={() => setAttempt((n) => n + 1)}
            >
              Try again
            </button>
          </p>
        ) : presence ? (
          <div className="space-y-5">
            {showErp ? <ErpWorkspaces erp={presence.erp} /> : null}
            {showLearn ? <LearnSummary learn={presence.learn!} /> : null}
            {showJobs ? <JobsSummary jobs={presence.jobs!} /> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
