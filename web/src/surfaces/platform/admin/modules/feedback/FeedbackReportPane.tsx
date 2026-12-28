import type { ReactNode, RefObject } from 'react';
import { ArrowLeftIcon, MessageCircleIcon } from 'lucide-react';
import type { FeedbackRecord } from '@linearbits/shared/feedback/types';
import { feedbackStatusLabel } from '@linearbits/shared/feedback/types';
import { cn } from '@linearbits/shared/ui/cn';
import { AdminTabs } from '@admin/shell/AdminTabs';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { DETAIL_TABS, feedbackAppLabel, type FeedbackDetailTab } from './feedbackPresentation';

export function FeedbackReportPane({
  reportRef,
  reportBodyRef,
  selected,
  detailTab,
  linkLoading,
  linkError,
  reportContent,
  contextContent,
  onReturnToInbox,
  onDetailTabChange,
  onRetryLink,
}: {
  reportRef: RefObject<HTMLElement | null>;
  reportBodyRef: RefObject<HTMLDivElement | null>;
  selected: FeedbackRecord | null;
  detailTab: FeedbackDetailTab;
  linkLoading: boolean;
  linkError: string;
  reportContent: ReactNode;
  contextContent: ReactNode;
  onReturnToInbox: () => void;
  onDetailTabChange: (tab: FeedbackDetailTab) => void;
  onRetryLink: () => void;
}) {
  return (
    <section
      className="flex min-h-[30rem] min-w-0 flex-col overflow-y-auto rounded-lg border border-edge bg-panel @min-[50rem]/workbench:min-h-0"
      data-testid="panel-report"
      ref={reportRef}
      tabIndex={-1}
      aria-label="Report workspace"
    >
      <div className="shrink-0 border-b border-edge p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            tabIndex={0}
            type="button"
            className={cn(btnCls, '@min-[50rem]/workbench:hidden')}
            onClick={onReturnToInbox}
          >
            <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
            Back to inbox
          </button>
          <h2 className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">
            Report
            {selected ? (
              <span className="ms-2 text-[11px] font-normal text-ink3">
                {feedbackStatusLabel(selected.status)} · {feedbackAppLabel(selected.app)}
              </span>
            ) : null}
          </h2>
          {selected ? (
            <AdminTabs
              id="feedback-detail"
              label="Report detail"
              tabs={DETAIL_TABS}
              value={detailTab}
              onValueChange={onDetailTabChange}
              className="max-w-full"
            />
          ) : null}
        </div>
      </div>
      <div ref={reportBodyRef} className="min-h-0 flex-1 overflow-y-auto p-3">
        {linkLoading && !selected ? (
          <LoadingLine>Opening report…</LoadingLine>
        ) : linkError && !selected ? (
          <ErrorRetry
            message={`Report ${linkError} could not be opened — it may have been deleted, or your role cannot read it.`}
            onRetry={onRetryLink}
          />
        ) : selected ? (
          <>
            {reportContent}
            <div
              id="feedback-detail-panel-context"
              role="tabpanel"
              aria-labelledby="feedback-detail-tab-context"
              hidden={detailTab !== 'context'}
              data-testid="panel-context"
            >
              {contextContent}
            </div>
          </>
        ) : (
          <div className={consoleChrome.empty}>
            <MessageCircleIcon className="h-5 w-5 text-ink3" aria-hidden="true" />
            <p className="text-xs font-semibold text-ink2">Select a report</p>
            <p className="text-[11px] text-ink3">
              Open a row for its conversation, workflow, and context.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
