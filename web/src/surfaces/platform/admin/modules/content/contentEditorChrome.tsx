import type { ReactNode } from 'react';
import { RefreshCwIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, LoadingLine, Pager } from '@admin/shell/forms/adminFormUi';

export function editorFailureMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function ContentRefreshError({ error }: { error: string | null | undefined }) {
  if (!error) return null;
  return (
    <p role="alert" className={cn('text-xs text-bad')}>
      Refresh failed: {error}
    </p>
  );
}

export function ContentEditorLoadFailure({
  error,
  fallback,
  onRetry,
}: {
  error: string | null | undefined;
  fallback: string;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-3 p-1">
      <p role="alert" className="text-xs text-bad">
        {error || fallback}
      </p>
      <button tabIndex={0} type="button" className={btnCls} onClick={onRetry}>
        <RefreshCwIcon className="h-3.5 w-3.5" /> Retry
      </button>
    </div>
  );
}

export function ContentEditorToolbar({
  children,
  error,
}: {
  children: ReactNode;
  error?: string | null;
}) {
  return (
    <div className="shrink-0 space-y-3">
      {children}
      <ContentRefreshError error={error} />
    </div>
  );
}

export function ContentEditorLoading({ label }: { label: string }) {
  return (
    <div className="flex h-full items-center justify-center">
      <LoadingLine>{label}</LoadingLine>
    </div>
  );
}

export function ContentEditorEmpty({ children }: { children: ReactNode }) {
  return <p className={cn(consoleChrome.empty, 'p-5')}>{children}</p>;
}

export function ContentEditorShell({
  toolbar,
  overlay,
  children,
  pager,
  footer,
}: {
  toolbar: ReactNode;
  overlay?: ReactNode;
  children: ReactNode;
  pager?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-hidden">
      {toolbar}
      {overlay}
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">{children}</div>
      {pager}
      {footer}
    </div>
  );
}

export function ContentEditorPagerBar({
  total,
  page,
  pageSize,
  onPage,
}: {
  total: number;
  page: number;
  pageSize: number;
  onPage: (page: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex shrink-0 items-center justify-between border-t border-edge pt-2 text-[11px] text-ink3">
      <span>{total.toLocaleString()} problems</span>
      <Pager
        className="flex items-center gap-2"
        page={page}
        pageSize={pageSize}
        total={total}
        onPage={onPage}
        previous="Previous"
        next="Next"
      >
        <span>
          {Math.min(page + 1, pageCount)} / {pageCount}
        </span>
      </Pager>
    </div>
  );
}
