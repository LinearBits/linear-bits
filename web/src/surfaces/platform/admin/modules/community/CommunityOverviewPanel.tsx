import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDaysIcon,
  CalendarRangeIcon,
  ExternalLinkIcon,
  MessageCircleIcon,
  MessagesSquareIcon,
  OrbitIcon,
  SmilePlusIcon,
  Trash2Icon,
  TrendingUpIcon,
} from 'lucide-react';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { btnCls, ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { InfoButton } from '@admin/shell/InfoPopover';
import { BarStrip, StatCard } from '@admin/shell/StatCard';
import { fetchCommunityOverview, type CommunityOverview } from './communityApi';
import {
  entityCommentsHref,
  entityLabel,
  entityLearnerHref,
  entityReactionsHref,
} from './communityEntities';
import { EntityCell } from './communityUi';

type OverviewState =
  | { status: 'loading'; data: CommunityOverview | null }
  | { status: 'ready'; data: CommunityOverview }
  | { status: 'error'; data: CommunityOverview | null; error: string };

type TopEntity = CommunityOverview['topEntities'][number];

/** What an average week of the last 30 days looked like, for the 7-day delta. */
function weeklyPace(last30d: number): number {
  return Math.round((last30d * 7) / 30);
}

function percentOf(value: number, total: number): string {
  return total > 0 ? `${Math.round((value / total) * 100)}%` : '—';
}

function TopEntityDetail({ row, max }: { row: TopEntity; max: number }) {
  const total = row.comments + row.reactions;
  return (
    <>
      <AdminDetailSection
        title="Last 30 days"
        fields={[
          { label: 'Kind', value: entityLabel(row.entityType) },
          {
            label: 'Entity id',
            value: <span className="break-all font-mono text-[11px]">{row.entityId}</span>,
          },
          { label: 'Comments', value: row.comments.toLocaleString() },
          { label: 'Orbit reactions', value: row.reactions.toLocaleString() },
          { label: 'Engagement', value: total.toLocaleString() },
          { label: 'Comment share', value: percentOf(row.comments, total) },
        ]}
      />
      <AdminDetailSection title="Against the busiest entity">
        <div className="space-y-1.5 rounded-lg border border-edge p-2.5">
          {(
            [
              ['Comments', row.comments],
              ['Reactions', row.reactions],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex items-center gap-2 text-[11px]">
              <span className="w-16 shrink-0 text-ink3">{label}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel2">
                <span
                  className="block h-full rounded-full bg-accent"
                  style={{ width: `${max > 0 ? Math.round((value / max) * 100) : 0}%` }}
                />
              </span>
              <span className="w-8 shrink-0 text-right tabular-nums text-ink">{value}</span>
            </div>
          ))}
        </div>
      </AdminDetailSection>
    </>
  );
}

function TopEntityActions({ row }: { row: TopEntity }) {
  const learnerHref = entityLearnerHref(row.entityType, row.entityId);
  return (
    <>
      <Link to={entityCommentsHref(row.entityType, row.entityId)} className={btnCls}>
        <MessagesSquareIcon className="h-3.5 w-3.5" aria-hidden="true" />
        Comments
      </Link>
      <Link to={entityReactionsHref(row.entityType, row.entityId)} className={btnCls}>
        <SmilePlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
        Reactions
      </Link>
      {learnerHref ? (
        <a href={learnerHref} target="_blank" rel="noreferrer" className={btnCls}>
          <ExternalLinkIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Open in app
        </a>
      ) : null}
    </>
  );
}

export function CommunityOverviewPanel({
  reload,
  onRetry,
}: {
  reload: number;
  onRetry: () => void;
}) {
  const request = useLatestRequest();
  const [state, setState] = useState<OverviewState>({ status: 'loading', data: null });

  useEffect(() => {
    const id = request.begin();
    setState((current) => ({ status: 'loading', data: current.data }));
    void fetchCommunityOverview().then((res) => {
      if (!request.isLatest(id)) return;
      setState((current) =>
        res.ok
          ? { status: 'ready', data: res.data }
          : { status: 'error', data: current.data, error: res.error },
      );
    });
  }, [reload, request]);

  const columns = useMemo<AdminColumn<TopEntity>[]>(
    () => [
      {
        id: 'entity',
        header: 'Entity',
        cell: (row) => <EntityCell entityType={row.entityType} entityId={row.entityId} />,
      },
      {
        id: 'comments',
        header: 'Comments',
        align: 'right',
        sortValue: (row) => row.comments,
        cell: (row) => (
          <Link
            to={entityCommentsHref(row.entityType, row.entityId)}
            onClick={(event) => event.stopPropagation()}
            className="tabular-nums text-accent hover:underline"
          >
            {row.comments.toLocaleString()}
          </Link>
        ),
      },
      {
        id: 'reactions',
        header: 'Reactions',
        align: 'right',
        sortValue: (row) => row.reactions,
        cell: (row) => <span className="tabular-nums">{row.reactions.toLocaleString()}</span>,
      },
    ],
    [],
  );

  const data = state.data;
  const topMax = Math.max(
    0,
    ...(data?.topEntities ?? []).map((row) => Math.max(row.comments, row.reactions)),
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {state.status === 'error' ? (
        <div className="shrink-0 px-3 pt-2">
          <ErrorRetry message={state.error} onRetry={onRetry} layout="banner" />
        </div>
      ) : null}
      {!data ? (
        state.status === 'loading' ? (
          <div className="px-3 py-3">
            <LoadingLine>Loading community overview…</LoadingLine>
          </div>
        ) : null
      ) : !data.available ? (
        <div className="px-3 py-3">
          <div className={consoleChrome.empty}>
            Community tables are not installed on this environment, so there is nothing to show.
          </div>
        </div>
      ) : (
        <>
          <section aria-label="Comment totals" className="space-y-1.5 px-3 pt-3">
            <h2 className={consoleChrome.metaLabel}>Comments</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
              <StatCard
                label="Total"
                value={data.comments.total.toLocaleString()}
                sub={`${data.comments.live.toLocaleString()} live · ${data.comments.deleted.toLocaleString()} removed`}
                icon={MessagesSquareIcon}
                to="/admin/community?tab=comments&status=all"
                info={{
                  summary: 'Every learner comment ever posted, live and removed.',
                  note: 'Counts come from the comment table on each load; click to list them all.',
                }}
              />
              <StatCard
                label="Live"
                value={data.comments.live.toLocaleString()}
                sub="Visible to learners"
                icon={MessageCircleIcon}
                tone="good"
                ring={{ value: data.comments.live, max: data.comments.total, label: 'Live share' }}
                to="/admin/community?tab=comments"
              />
              <StatCard
                label="Removed"
                value={data.comments.deleted.toLocaleString()}
                sub="By moderators or their authors"
                icon={Trash2Icon}
                tone="warn"
                ring={{
                  value: data.comments.deleted,
                  max: data.comments.total,
                  label: 'Removed share',
                }}
                to="/admin/community?tab=comments&status=deleted"
                info={{
                  summary:
                    'Soft-deleted comments: hidden from learners, kept in the record, restorable unless the author removed them.',
                }}
              />
              <StatCard
                label="Last 7 days"
                value={data.comments.last7d.toLocaleString()}
                icon={CalendarDaysIcon}
                tone="info"
                delta={{
                  value: data.comments.last7d - weeklyPace(data.comments.last30d),
                  label: 'vs 30-day pace',
                }}
                info={{
                  summary: 'Comments posted in the last seven days, live or since removed.',
                  note: 'The chip compares it with an average week of the last 30 days.',
                }}
              />
              <StatCard
                label="Last 30 days"
                value={data.comments.last30d.toLocaleString()}
                sub={`≈ ${weeklyPace(data.comments.last30d).toLocaleString()} a week`}
                icon={CalendarRangeIcon}
                tone="info"
              />
            </div>
          </section>
          <section aria-label="Reaction totals" className="space-y-1.5 px-3 pt-3">
            <h2 className={consoleChrome.metaLabel}>Reactions</h2>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <StatCard
                label="Orbit shells"
                value={data.reactions.orbitTotal.toLocaleString()}
                sub="Locks in · over the top · hard to picture"
                icon={OrbitIcon}
                to="/admin/community?tab=reactions"
                info={{
                  summary:
                    'Votes learners cast on problems, memory rooms, plans, topics, courses, scenes and articles with the three orbit shells.',
                  note: 'Memory room and article votes live here since migration 320.',
                }}
              />
              <StatCard
                label="Orbit, last 7 days"
                value={data.reactions.orbitLast7d.toLocaleString()}
                sub={`${percentOf(data.reactions.orbitLast7d, data.reactions.orbitTotal)} of all time`}
                icon={TrendingUpIcon}
                tone="info"
                ring={{
                  value: data.reactions.orbitLast7d,
                  max: data.reactions.orbitTotal,
                  label: 'Share cast this week',
                }}
              />
              <StatCard
                label="Content reactions"
                value={data.reactions.contentTotal.toLocaleString()}
                sub="Scenes, animations and games"
                icon={SmilePlusIcon}
                tone="good"
                to="/admin/community?tab=reactions&view=content"
              />
              <StatCard
                label="Content, last 7 days"
                value={data.reactions.contentLast7d.toLocaleString()}
                sub={`${percentOf(data.reactions.contentLast7d, data.reactions.contentTotal)} of all time`}
                icon={TrendingUpIcon}
                tone="good"
                ring={{
                  value: data.reactions.contentLast7d,
                  max: data.reactions.contentTotal,
                  label: 'Share cast this week',
                }}
              />
            </div>
          </section>
          <section
            aria-label="Most discussed entities"
            className="flex shrink-0 flex-col space-y-1.5 px-3 pb-3 pt-3"
          >
            <div className="flex items-center gap-1">
              <h2 className={consoleChrome.metaLabel}>Most discussed</h2>
              <InfoButton
                label="About Most discussed"
                info={{
                  title: 'Most discussed',
                  summary:
                    'The eight entities with the most comments plus orbit reactions in the last 30 days.',
                  points: [
                    'Click a row for its breakdown and links to its comments and reactions.',
                    'Click a comment count to open the comment list filtered to that entity.',
                  ],
                  note: 'Removed comments still count here; content reactions (scenes, animations, games) do not.',
                }}
              />
              {data.topEntities.length > 1 ? (
                <BarStrip
                  data={data.topEntities.map((row) => row.comments + row.reactions)}
                  className="ms-auto h-5 w-24"
                  label="Engagement of the most discussed entities"
                />
              ) : null}
            </div>
            <div className="overflow-hidden rounded-lg border border-edge">
              <AdminTable
                label="Top entities"
                rows={data.topEntities}
                columns={columns}
                rowKey={(row) => `${row.entityType}:${row.entityId}`}
                defaultSort={{ id: 'comments', direction: 'desc' }}
                loading={state.status === 'loading'}
                focusable={false}
                minWidth="28rem"
                empty={<div className={consoleChrome.empty}>No comments or reactions yet.</div>}
                detail={{
                  title: (row) => `${entityLabel(row.entityType)} · ${row.entityId}`,
                  subtitle: () => 'Most discussed, last 30 days',
                  icon: MessagesSquareIcon,
                  badges: (row) => (
                    <span className={consoleChrome.badge}>
                      {(row.comments + row.reactions).toLocaleString()} total
                    </span>
                  ),
                  render: (row) => <TopEntityDetail row={row} max={topMax} />,
                  actions: (row) => <TopEntityActions row={row} />,
                }}
              />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
