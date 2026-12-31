import { Loader2Icon } from 'lucide-react';
import { DialogShortcutHint } from '@linearbits/design/ui/DialogStudio';
import { countLabel } from '@/lib/utils/plural';
import { btnCls, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { Dialog } from '@admin/shell/overlays';
import { cn } from '@linearbits/shared/ui/cn';
import { MAX_REASON, type ChangeLine } from './contentAccessHelpers';

export function ContentAccessReviewDialog({
  open,
  saving,
  reason,
  saveError,
  changeLines,
  totals,
  onClose,
  onReasonChange,
  onSave,
}: {
  open: boolean;
  saving: boolean;
  reason: string;
  saveError: string;
  changeLines: ChangeLine[];
  totals: { free: number; pro: number; problems: number };
  onClose: () => void;
  onReasonChange: (value: string) => void;
  onSave: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Save content access?"
      description="Applies to learners on the next catalog refresh. Only the rows listed here are written."
      width="max-w-lg"
      onSubmitShortcut={!saving && reason.trim() && changeLines.length > 0 ? onSave : undefined}
      shortcutHint={<DialogShortcutHint label="to save" />}
      footer={
        <>
          <button
            tabIndex={saving ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            tabIndex={0}
            type="button"
            className={primaryBtnCls}
            disabled={saving || !reason.trim() || changeLines.length === 0}
            onClick={onSave}
          >
            {saving ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> : null} Save{' '}
            {countLabel(changeLines.length, 'change')}
          </button>
        </>
      }
    >
      <div className="space-y-2 text-xs">
        <ul className="max-h-60 space-y-0.5 overflow-auto text-ink2" aria-label="Pending changes">
          {changeLines.map((line) => (
            <li key={line.key}>
              <span className="text-ink3">{line.kind}:</span> {line.title} —{' '}
              {line.from ? 'Pro' : 'Free'} →{' '}
              <strong className="text-ink">{line.to ? 'Pro' : 'Free'}</strong>
            </li>
          ))}
        </ul>
        <p className="text-ink3">
          After saving: {totals.free} free · {totals.pro} Pro of {totals.problems} problems.
        </p>
        <textarea
          className={cn(inputCls, 'min-h-16 w-full')}
          aria-label="Reason for the audit log"
          placeholder="Reason (required, recorded in the audit log)"
          value={reason}
          maxLength={MAX_REASON}
          onChange={(e) => onReasonChange(e.target.value)}
        />
        {saveError ? (
          <p role="alert" className="text-bad">
            {saveError}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
