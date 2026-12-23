import type { ReactNode } from 'react';
import { BookOpenIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { cn } from '@/lib/utils/cn';

interface RunQuickActionsDockProps {
  puzzleMode: boolean;
  reference: string;
  /**
   * The server withholds the reference from this viewer (resolved lock), so it
   * is always empty: Reference stays clickable, wears the small Pro lock, and
   * `onToggleReference` opens the locked-practice prompt instead of the peek.
   */
  referenceLocked?: boolean | undefined;
  referenceOpen: boolean;
  onToggleReference?: (() => void) | undefined;
  studyTools?: ReactNode | undefined;
  editorTools?: ReactNode | undefined;
}

/**
 * The rail beside the editor: panels a learner opens to read something (the
 * reference, the outline, past runs, notes), with editor settings at its foot.
 * Things that act on the code sit on the bar above; switches live in settings.
 */
export function RunQuickActionsDock({
  puzzleMode,
  reference,
  referenceLocked = false,
  referenceOpen,
  onToggleReference,
  studyTools,
  editorTools,
}: RunQuickActionsDockProps) {
  const showReference = !puzzleMode && Boolean(onToggleReference);
  if (!showReference && !studyTools && !editorTools) return null;

  const tooltip = referenceLocked
    ? `Peek reference & diff${PRO_LOCK_SR_SUFFIX}`
    : !reference.trim()
      ? 'Reference solution not loaded'
      : referenceOpen
        ? 'Hide reference & diff'
        : 'Peek reference & diff';

  return (
    <div className="tal-run__rail ws-scroll" role="toolbar" aria-label="Code studio actions">
      {showReference ? (
        <Tooltip label={tooltip} side="left">
          <button
            tabIndex={0}
            type="button"
            className={cn(
              'tal-run__popover-trigger',
              referenceOpen && 'tal-run__popover-trigger--active',
            )}
            aria-label={`Quick peek solution${referenceLocked ? PRO_LOCK_SR_SUFFIX : ''}`}
            aria-pressed={referenceOpen}
            disabled={!referenceLocked && !reference.trim()}
            onClick={onToggleReference}
          >
            <ProLockGlyph locked={referenceLocked}>
              <BookOpenIcon aria-hidden />
            </ProLockGlyph>
            <span className="tal-run__dock-label" aria-hidden>
              Reference
            </span>
          </button>
        </Tooltip>
      ) : null}
      {studyTools}
      {editorTools ? (
        <>
          <span className="tal-run__rail-spacer" aria-hidden />
          {editorTools}
        </>
      ) : null}
    </div>
  );
}
