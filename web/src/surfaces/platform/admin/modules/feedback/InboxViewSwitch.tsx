import { ArchiveIcon, InboxIcon, LayersIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import type { FeedbackInboxView } from './useFeedbackModel';

const INBOX_VIEWS: readonly {
  id: FeedbackInboxView;
  label: string;
  title: string;
  Icon: typeof InboxIcon;
}[] = [
  { id: 'open', label: 'Open', title: 'Reports that still need someone to act', Icon: InboxIcon },
  {
    id: 'closed',
    label: 'Closed',
    title: 'Resolved, declined and duplicate reports, kept for reference',
    Icon: ArchiveIcon,
  },
  { id: 'all', label: 'All', title: 'Every report, open and closed', Icon: LayersIcon },
];

export type FeedbackInboxViewCounts = Readonly<Record<FeedbackInboxView, number>>;

export function InboxViewSwitch({
  view,
  viewCounts,
  onView,
}: {
  view: FeedbackInboxView | null;
  viewCounts: FeedbackInboxViewCounts | null;
  onView: (view: FeedbackInboxView) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Inbox view"
        className="flex min-w-0 max-w-full flex-wrap gap-x-2 border-b border-edge"
      >
        {INBOX_VIEWS.map(({ id, label, title, Icon }) => {
          const active = view === id;
          return (
            <button
              tabIndex={0}
              key={id}
              type="button"
              aria-pressed={active}
              title={title}
              onClick={() => onView(id)}
              data-testid={`feedback-view-${id}`}
              className={cn(
                '-mb-px inline-flex min-h-8 flex-wrap items-center gap-1.5 border-b-2 px-1.5 py-1 text-xs font-medium transition-colors focus-visible:outline-accent',
                active
                  ? 'border-[var(--studio-active,var(--accent))] text-ink'
                  : 'border-transparent text-ink3 hover:text-ink',
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
              {viewCounts ? (
                <span className="rounded border border-edge bg-panel2 px-1 text-[10px] font-normal tabular-nums text-ink2">
                  {viewCounts[id]}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {view === null ? (
        <span className="text-[11px] text-ink3">The status filter overrides the view.</span>
      ) : null}
    </div>
  );
}
