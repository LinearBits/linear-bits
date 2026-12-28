import {
  AlertTriangleIcon,
  Loader2Icon,
  MonitorIcon,
  RefreshCwIcon,
  SmartphoneIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import type { PreviewWidth } from './useTemplatesModel';

/**
 * The rendered email, in a sandboxed iframe.
 *
 * `sandbox` with no allow-* tokens is the point rather than a precaution: this
 * is a full HTML document assembled from template copy, rendered inside an
 * authenticated admin session. A frame with no permissions cannot run script,
 * cannot navigate the console away, and cannot read its parent — so the worst a
 * bad template can do is look wrong.
 *
 * `srcDoc` rather than a blob URL, because a blob inherits the page's origin,
 * which is the exact thing the sandbox is there to withhold.
 */
export function TemplatePreview({
  html,
  title,
  loading,
  error,
  width,
  onWidthChange,
  onRetry,
  actions,
}: {
  /** Row-level actions shown beside the width switch once a render is up. */
  actions?: ReactNode;
  html: string;
  title: string;
  loading: boolean;
  error: string;
  width: PreviewWidth;
  onWidthChange: (width: PreviewWidth) => void;
  onRetry: () => void;
}) {
  if (loading) {
    return (
      <div
        role="status"
        className="flex h-full items-center justify-center gap-2 text-xs text-ink3"
      >
        <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden="true" />
        Rendering {title}…
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center"
      >
        <AlertTriangleIcon className="h-5 w-5 text-bad" aria-hidden="true" />
        <p className="text-xs text-ink2">Could not render this preview.</p>
        <p className="text-[11px] text-ink3">{error}</p>
        <button tabIndex={0} type="button" className={btnCls} onClick={onRetry}>
          <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Try again
        </button>
      </div>
    );
  }

  if (!html) {
    // Reached only between selecting a row and its render arriving. The old copy
    // here said "Select a template to preview it", which contradicts the row the
    // operator just clicked and the details panel already describing it.
    return (
      <div className={cn(consoleChrome.empty, 'h-full')}>
        <span>Nothing rendered for {title} yet.</span>
        <button tabIndex={0} type="button" className={btnCls} onClick={onRetry}>
          <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Render it
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        {actions}
        <div role="group" aria-label="Preview width" className="flex items-center gap-1">
          <WidthButton
            active={width === 'desktop'}
            label="Desktop width"
            icon={MonitorIcon}
            onClick={() => onWidthChange('desktop')}
          />
          <WidthButton
            active={width === 'mobile'}
            label="Phone width"
            icon={SmartphoneIcon}
            onClick={() => onWidthChange('mobile')}
          />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 justify-center overflow-auto rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-2">
        <iframe
          // Keyed on the document so switching rows remounts the frame instead
          // of leaving the previous mail on screen while the new one paints.
          key={`${title}:${html.length}`}
          title={`${title} preview`}
          srcDoc={html}
          sandbox=""
          referrerPolicy="no-referrer"
          className={cn(
            'h-full rounded-lg border border-edge bg-white',
            width === 'mobile' ? 'w-[24rem] max-w-full' : 'w-full',
          )}
        />
      </div>
    </div>
  );
}

function WidthButton({
  active,
  label,
  icon: Icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: LucideIcon;
  onClick: () => void;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        consoleChrome.ctrlTiny,
        'border',
        active
          ? 'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent'
          : 'border-edge bg-panel text-ink3 hover:text-ink',
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}
