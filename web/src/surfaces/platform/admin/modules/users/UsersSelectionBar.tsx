import { CopyIcon, DownloadIcon, XIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls } from '@admin/shell/forms/adminFormUi';

export function UsersSelectionBar({
  count,
  exporting,
  onExportChecked,
  onCopyEmails,
  onClear,
}: {
  count: number;
  exporting: boolean;
  onExportChecked: () => void;
  onCopyEmails: () => void;
  onClear: () => void;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Selected accounts"
      className="flex flex-wrap items-center gap-1.5 border-b border-border-brand bg-brand-200/20 px-3 py-1.5 text-[11px]"
    >
      <span className="font-semibold text-ink2">{count.toLocaleString()} selected</span>
      <button
        tabIndex={exporting ? -1 : 0}
        type="button"
        className={btnCls}
        disabled={exporting}
        onClick={onExportChecked}
      >
        <DownloadIcon className="h-3.5 w-3.5" /> Export selected
      </button>
      <button tabIndex={0} type="button" className={btnCls} onClick={onCopyEmails}>
        <CopyIcon className="h-3.5 w-3.5" /> Copy emails
      </button>
      <button tabIndex={0} type="button" className={cn(btnCls, 'ms-auto')} onClick={onClear}>
        <XIcon className="h-3.5 w-3.5" /> Clear selection
      </button>
    </div>
  );
}
