import {
  ClipboardListIcon,
  KeyboardIcon,
  MessageSquareTextIcon,
  RefreshCwIcon,
} from 'lucide-react';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { cn } from '@linearbits/shared/ui/cn';
import { AdminTabs } from '@admin/shell/AdminTabs';
import { consoleChrome } from '@admin/shell/console';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { PAGE_TABS, type FeedbackPageTab } from './feedbackPresentation';

export function FeedbackWorkbenchHeader({
  total,
  awaitingOnly,
  overdueOnly,
  pageTab,
  loading,
  listError,
  loadedAt,
  onPageTabChange,
  onOpenShortcuts,
  onReportTask,
  onRefresh,
}: {
  total: number;
  awaitingOnly: boolean;
  overdueOnly: boolean;
  pageTab: FeedbackPageTab;
  loading: boolean;
  listError: string;
  loadedAt: string | null;
  onPageTabChange: (tab: FeedbackPageTab) => void;
  onOpenShortcuts: () => void;
  onReportTask: () => void;
  onRefresh: () => void;
}) {
  return (
    <ModuleHeader
      icon={MessageSquareTextIcon}
      title="Feedback"
      meta={
        <>
          <span className={cn(consoleChrome.badge, 'tabular-nums')}>{total} in queue</span>
          {awaitingOnly ? (
            <span
              className={cn(
                consoleChrome.badge,
                'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad',
              )}
            >
              Awaiting reply
            </span>
          ) : null}
          {overdueOnly ? (
            <span
              className={cn(
                consoleChrome.badge,
                'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
              )}
            >
              Overdue
            </span>
          ) : null}
        </>
      }
      tabs={
        <AdminTabs
          id="feedback-page"
          label="Feedback workspace"
          tabs={PAGE_TABS}
          value={pageTab}
          onValueChange={onPageTabChange}
        />
      }
      actions={
        <>
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            aria-label="Keyboard shortcuts"
            aria-keyshortcuts="?"
            title="Keyboard shortcuts (?)"
            onClick={onOpenShortcuts}
          >
            <KeyboardIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={onReportTask}
            title="File a task into this inbox"
            aria-label="Report a task"
          >
            <ClipboardListIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Report a task</span>
          </button>
          {loadedAt && !loading && !listError ? (
            <span className="hidden text-[12px] text-ink3 xl:inline">
              Updated {relativeTime(loadedAt)}
            </span>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={onRefresh}
            title="Reload the inbox and the pulse"
            aria-label="Refresh inbox and pulse"
            aria-busy={loading}
          >
            <RefreshCwIcon
              className={cn('h-3.5 w-3.5', loading && 'animate-spin')}
              aria-hidden="true"
            />
            <span className={listError ? 'text-warn' : 'hidden xl:inline'}>
              {listError ? 'Degraded' : loading ? 'Loading…' : 'Refresh'}
            </span>
          </button>
        </>
      }
    />
  );
}
