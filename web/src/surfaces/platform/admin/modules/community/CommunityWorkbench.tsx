import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  DownloadIcon,
  LayoutDashboardIcon,
  MessagesSquareIcon,
  RefreshCwIcon,
  SmilePlusIcon,
} from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { csvFilename, downloadTextFile } from '@admin/lib/csv';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { useToast } from '@admin/shell/ToastProvider';
import { COMMUNITY_TABLES_MISSING, fetchCommentExport } from './communityApi';
import { CommentsPanel, commentFiltersFromParams } from './CommentsPanel';
import { CommunityOverviewPanel } from './CommunityOverviewPanel';
import { ReactionsPanel } from './ReactionsPanel';

export type CommunityTab = 'overview' | 'comments' | 'reactions';

function parseCommunityTab(value: string | null): CommunityTab {
  return value === 'comments' || value === 'reactions' ? value : 'overview';
}

/** Params that belong to one panel and must not leak into the next. */
const PANEL_PARAMS = ['q', 'entity', 'status', 'profile', 'page', 'open', 'view', 'sort'];

const TABS: readonly AdminTabOption<CommunityTab>[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboardIcon,
    info: {
      summary:
        'Comment and reaction totals, how this week compares with the last month, and the entities learners talk about most.',
      points: [
        'Click a card to open the matching comment or reaction list.',
        'Click a most-discussed row for its breakdown, or its comment count for its comments.',
      ],
      note: 'Totals include removed comments. Most discussed ranks the last 30 days of comments plus orbit reactions.',
    },
  },
  {
    id: 'comments',
    label: 'Comments',
    icon: MessagesSquareIcon,
    info: {
      summary:
        'Learner comments on problems, rooms, plans, topics, courses, scenes and articles, 50 to a page, newest first.',
      points: [
        'Filter by status, text, entity kind or a full profile id; filters, page and the open comment live in the URL.',
        'Open a comment to read its thread and author.',
        'Remove or Restore with a reason of up to 500 characters (Community edit; the server gates both on one level).',
        'Export CSV of the current filter from the header.',
      ],
      note: 'Moderation is audited as community.comment_delete / community.comment_restore. A comment its author removed cannot be restored.',
    },
  },
  {
    id: 'reactions',
    label: 'Reactions',
    icon: SmilePlusIcon,
    info: {
      summary:
        'Per-entity tallies of orbit shells and content reactions, one column per reaction word the server reports.',
      points: [
        'Switch between orbit shells and content reactions (scenes, animations, games).',
        'Search by entity id, filter by kind, and sort by total or most recent.',
        'Click a row for its reaction breakdown and links to its comments.',
      ],
      note: 'A reaction word added on the server shows up as a column without a console release.',
    },
  },
];

export function CommunityWorkbench() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const tab = parseCommunityTab(searchParams.get('tab'));
  const [reload, setReload] = useState(0);
  const [exporting, setExporting] = useState(false);
  // The comment list reports whether the tables exist; the header's Export
  // follows it so the button does not offer a file the route cannot build.
  const [commentsAvailable, setCommentsAvailable] = useState(true);
  const refresh = useCallback(() => setReload((n) => n + 1), []);

  const setTab = useCallback(
    (next: CommunityTab) => {
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current);
          for (const key of PANEL_PARAMS) params.delete(key);
          if (next === 'overview') params.delete('tab');
          else params.set('tab', next);
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  // Read here, not in the panel, so the header's Export takes the same filter
  // the list shows without the panel reaching up for a header slot.
  const commentFilters = useMemo(() => commentFiltersFromParams(searchParams), [searchParams]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      // The server builds the file and writes the export audit row itself.
      const res = await fetchCommentExport(commentFilters);
      if (!res.ok) {
        toast(`Export failed: ${res.error}`, 'bad');
        return;
      }
      if (!res.data.available) {
        setCommentsAvailable(false);
        toast(COMMUNITY_TABLES_MISSING, 'bad');
        return;
      }
      downloadTextFile(res.data.csv, 'text/csv', csvFilename('community-comments'));
      toast('Exported the current comment filter', 'good');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="admin-workbench-shell flex h-full min-h-0 flex-col bg-bg"
      data-admin-workbench="community"
    >
      <ModuleHeader
        icon={MessagesSquareIcon}
        title="Community"
        subtitle="Learner comments and what gets reacted to"
        accent="#f59e0b"
        tabs={
          <AdminTabs
            id="community-view"
            label="Community views"
            tabs={TABS}
            value={tab}
            onValueChange={setTab}
          />
        }
        actions={
          <>
            <button tabIndex={0} type="button" className={btnCls} onClick={refresh}>
              <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </button>
            {tab === 'comments' ? (
              <button
                tabIndex={exporting || !commentsAvailable ? -1 : 0}
                type="button"
                className={cn(btnCls)}
                onClick={() => void exportCsv()}
                disabled={exporting || !commentsAvailable}
                title={commentsAvailable ? undefined : COMMUNITY_TABLES_MISSING}
              >
                <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {exporting ? 'Exporting…' : 'Export CSV'}
              </button>
            ) : null}
          </>
        }
      />
      <div
        role="tabpanel"
        id={`community-view-panel-${tab}`}
        aria-labelledby={`community-view-tab-${tab}`}
        className="flex min-h-0 flex-1 flex-col"
      >
        {tab === 'overview' ? (
          <CommunityOverviewPanel reload={reload} onRetry={refresh} />
        ) : tab === 'comments' ? (
          <CommentsPanel reload={reload} onRetry={refresh} onAvailable={setCommentsAvailable} />
        ) : (
          <ReactionsPanel reload={reload} onRetry={refresh} />
        )}
      </div>
    </div>
  );
}
