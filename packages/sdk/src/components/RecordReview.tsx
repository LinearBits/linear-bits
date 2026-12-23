import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { PanelRightCloseIcon } from 'lucide-react';
import { focusRing } from '@linearbits/design/ui/typography';
import { Sheet } from './Sheet';

export function moveReviewFocus(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const row = event.currentTarget.parentElement;
  if (!row) return;
  let next: Element | null | undefined;
  switch (event.key) {
    case 'ArrowDown':
      next = row.nextElementSibling;
      break;
    case 'ArrowUp':
      next = row.previousElementSibling;
      break;
    case 'Home':
      next = row.parentElement?.firstElementChild;
      break;
    case 'End':
      next = row.parentElement?.lastElementChild;
      break;
    default:
      return;
  }
  event.preventDefault();
  next?.querySelector('button')?.focus();
}

export function RecordInspector({
  docked,
  trigger,
  record,
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  readonly docked: boolean;
  readonly trigger: RefObject<HTMLButtonElement | null>;
  readonly record: object;
  readonly title: string;
  readonly subtitle: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly footer: ReactNode;
}) {
  const body = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
    const row = trigger.current;
    if (docked && row?.isConnected && row.offsetWidth === 0) back.current?.focus();
  }, [docked, record, trigger]);
  if (!docked) {
    return (
      <Sheet open title={title} subtitle={subtitle} onClose={onClose} footer={footer}>
        {children}
      </Sheet>
    );
  }
  return (
    <aside
      aria-label={subtitle + ' details'}
      className="@container flex min-w-0 flex-col rounded-lg border border-edge bg-panel"
    >
      <header className="flex items-center justify-between gap-2 border-b border-edge px-4 py-3">
        <div className="min-w-0" aria-live="polite">
          <p className="text-xs text-ink3">{subtitle}</p>
          <h2 className="truncate text-base font-semibold text-ink" title={title}>
            {title}
          </h2>
        </div>
        <button
          tabIndex={0}
          ref={back}
          type="button"
          aria-label="Back to records"
          onClick={onClose}
          className={`grid size-8 shrink-0 place-items-center rounded-md text-ink2 hover:bg-panel2 pointer-coarse:size-11 ${focusRing}`}
        >
          <PanelRightCloseIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        </button>
      </header>
      <div ref={body} className="min-h-0 flex-1 overflow-auto p-4">
        {children}
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t border-edge p-3 empty:hidden">
        {footer}
      </footer>
    </aside>
  );
}
