import {
  BookOpen,
  Braces,
  Check,
  Copy,
  Eye,
  RotateCcw,
  Sparkles,
  WandSparkles,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { CTRL_BTN, nodeText } from './runStudioStyles';

interface RunQuickActionsDockProps {
  puzzleMode: boolean;
  reference: string;
  /**
   * The server withholds the reference from this viewer (resolved lock), so it
   * is always empty: Reference stays clickable, wears the small Pro lock, and
   * `onToggleReference` opens the locked-practice prompt instead of the peek.
   */
  referenceLocked?: boolean | undefined;
  languageAutocompleteEnabled: boolean;
  ghostEnabled: boolean;
  referenceOpen: boolean;
  showHarness: boolean;
  copied?: boolean | undefined;
  studyTools?: ReactNode | undefined;
  editorTools?: ReactNode | undefined;
  onFormat?: (() => void) | undefined;
  onSmartIndent?: (() => void) | undefined;
  onFoldToggle?: (() => void) | undefined;
  onResetSkeleton?: (() => void) | undefined;
  onToggleCompletions?: (() => void) | undefined;
  onToggleGhost?: (() => void) | undefined;
  onToggleReference?: (() => void) | undefined;
  onToggleHarness?: (() => void) | undefined;
  onCopyCode?: (() => void) | undefined;
}

export function RunQuickActionsDock({
  puzzleMode,
  reference,
  referenceLocked = false,
  languageAutocompleteEnabled,
  ghostEnabled,
  referenceOpen,
  showHarness,
  copied = false,
  studyTools,
  editorTools,
  onFormat,
  onResetSkeleton,
  onToggleCompletions,
  onToggleGhost,
  onToggleReference,
  onToggleHarness,
  onCopyCode,
}: RunQuickActionsDockProps) {
  const hasAssistGroup =
    !puzzleMode &&
    Boolean(onToggleReference || onToggleGhost || onToggleCompletions || onToggleHarness);
  const hasCodeGroup = !puzzleMode && Boolean(onFormat || onCopyCode || onResetSkeleton);

  if (!hasAssistGroup && !hasCodeGroup && !studyTools && !editorTools) return null;

  return (
    <div className="tal-run__editor-dock" role="toolbar" aria-label="Code studio actions">
      {hasAssistGroup ? (
        <div className="tal-run__dock-group" role="group" aria-label="Assist tools">
          <span className="tal-run__dock-section-label" aria-hidden>
            Assist
          </span>
          {onToggleReference ? (
            <Tooltip
              label={
                referenceLocked
                  ? `Peek reference & diff${PRO_LOCK_SR_SUFFIX}`
                  : reference.trim()
                    ? referenceOpen
                      ? 'Hide reference & diff'
                      : 'Peek reference & diff'
                    : 'Reference solution not loaded'
              }
              side="left"
            >
              <button
                type="button"
                className={cn(
                  CTRL_BTN,
                  nodeText['2xs'],
                  'tal-run__dock-btn',
                  referenceOpen && 'tal-run__control--active',
                )}
                aria-label={`Quick peek solution${referenceLocked ? PRO_LOCK_SR_SUFFIX : ''}`}
                aria-pressed={referenceOpen}
                disabled={!referenceLocked && !reference.trim()}
                onClick={onToggleReference}
              >
                <ProLockGlyph locked={referenceLocked}>
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden />
                </ProLockGlyph>
                <span className="tal-run__dock-label" aria-hidden>
                  Reference
                </span>
              </button>
            </Tooltip>
          ) : null}
          {onToggleGhost ? (
            <Tooltip
              label={
                reference.trim()
                  ? `Inline ghost: ${ghostEnabled ? 'On' : 'Off'}`
                  : 'Inline ghost unavailable without published solution'
              }
              side="left"
            >
              <button
                type="button"
                className={cn(
                  CTRL_BTN,
                  nodeText['2xs'],
                  'tal-run__dock-btn',
                  ghostEnabled && 'tal-run__control--active',
                )}
                aria-label="Quick inline ghost"
                aria-pressed={ghostEnabled}
                disabled={!reference.trim()}
                onClick={onToggleGhost}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="tal-run__dock-label" aria-hidden>
                  Ghost
                </span>
              </button>
            </Tooltip>
          ) : null}
          {onToggleCompletions ? (
            <Tooltip
              label={`Completions: ${languageAutocompleteEnabled ? 'On' : 'Off'}`}
              side="left"
            >
              <button
                type="button"
                className={cn(
                  CTRL_BTN,
                  nodeText['2xs'],
                  'tal-run__dock-btn',
                  languageAutocompleteEnabled && 'tal-run__control--active',
                )}
                aria-label="Quick code completions"
                aria-pressed={languageAutocompleteEnabled}
                onClick={onToggleCompletions}
              >
                <Braces className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="tal-run__dock-label" aria-hidden>
                  Completions
                </span>
              </button>
            </Tooltip>
          ) : null}
          {onToggleHarness ? (
            <Tooltip
              label={showHarness ? 'Hide runner harness' : 'Inspect runner harness'}
              side="left"
            >
              <button
                type="button"
                className={cn(
                  CTRL_BTN,
                  nodeText['2xs'],
                  'tal-run__dock-btn',
                  showHarness && 'tal-run__control--active',
                )}
                aria-label="Quick peek harness"
                aria-pressed={showHarness}
                onClick={onToggleHarness}
              >
                <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="tal-run__dock-label" aria-hidden>
                  Harness
                </span>
              </button>
            </Tooltip>
          ) : null}
        </div>
      ) : null}
      {hasAssistGroup && (hasCodeGroup || studyTools || editorTools) ? (
        <span className="tal-run__dock-sep" aria-hidden />
      ) : null}
      {hasCodeGroup ? (
        <div className="tal-run__dock-group" role="group" aria-label="Quick code actions">
          <span className="tal-run__dock-section-label" aria-hidden>
            Code
          </span>
          {onFormat ? (
            <Tooltip label="Format code" side="left">
              <button
                type="button"
                className={cn(CTRL_BTN, nodeText['2xs'], 'tal-run__dock-btn')}
                aria-label="Quick format code"
                onClick={onFormat}
              >
                <WandSparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="tal-run__dock-label" aria-hidden>
                  Format
                </span>
              </button>
            </Tooltip>
          ) : null}
          {onCopyCode ? (
            <Tooltip label={copied ? 'Copied code' : 'Copy editor code'} side="left">
              <button
                type="button"
                className={cn(
                  CTRL_BTN,
                  nodeText['2xs'],
                  'tal-run__dock-btn',
                  copied && 'tal-run__control--active',
                )}
                aria-label="Quick copy code"
                onClick={onCopyCode}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden />
                )}
                <span className="tal-run__dock-label" aria-hidden>
                  {copied ? 'Copied' : 'Copy'}
                </span>
              </button>
            </Tooltip>
          ) : null}
          {onResetSkeleton ? (
            <Tooltip label="Reset to function skeleton" side="left">
              <button
                type="button"
                className={cn(CTRL_BTN, nodeText['2xs'], 'tal-run__dock-btn')}
                aria-label="Reset function skeleton"
                onClick={onResetSkeleton}
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="tal-run__dock-label" aria-hidden>
                  Reset
                </span>
              </button>
            </Tooltip>
          ) : null}
        </div>
      ) : null}
      {hasCodeGroup && (studyTools || editorTools) ? (
        <span className="tal-run__dock-sep" aria-hidden />
      ) : null}
      {studyTools}
      {studyTools && editorTools ? (
        <span className="tal-run__dock-sep tal-run__dock-sep--bottom" aria-hidden />
      ) : null}
      {editorTools}
    </div>
  );
}
