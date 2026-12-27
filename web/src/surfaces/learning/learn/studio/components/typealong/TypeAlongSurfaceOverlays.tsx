import { CheckIcon, KeyboardIcon, StepForwardIcon, TextCursorInputIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { beginPick, startSessionAtLine } from '@/store/typealong/typeAlongSession';
import { fingerHintFor, keyLabel } from './weakKeys';

export function TypeAlongSurfaceOverlays({
  sessionId,
  embed,
  focused,
  done,
  started,
  picking,
  pulse,
  showHintBar,
  netReveal,
  expectedCh,
  sectionFlash,
  lang,
  lineCount,
  sectionCount,
  tracked,
  resumeLine,
  hasRange,
  onClearPulse,
  onClearSectionFlash,
  onFocus,
}: {
  sessionId: string;
  embed: boolean;
  focused: boolean;
  done: boolean;
  started: boolean;
  picking: boolean;
  pulse: { kind: 'miss' | 'combo'; id: number } | null;
  showHintBar: boolean;
  netReveal: boolean;
  expectedCh: string;
  sectionFlash: number;
  lang: string | undefined;
  lineCount: number;
  sectionCount: number;
  tracked: boolean;
  resumeLine: number | null;
  hasRange: boolean;
  onClearPulse: () => void;
  onClearSectionFlash: () => void;
  onFocus: () => void;
}) {
  return (
    <>
      {pulse && (
        <div
          key={pulse.id}
          className={cn('tal-pulse', `tal-pulse--${pulse.kind}`)}
          onAnimationEnd={onClearPulse}
          aria-hidden
        />
      )}

      {showHintBar && (
        <div
          className={cn('tal-hintbar', netReveal && 'tal-hintbar--net')}
          role="status"
          aria-live="polite"
        >
          <kbd className="tal-hintbar__key">{keyLabel(expectedCh)}</kbd>
          <span className="tal-hintbar__note">
            {netReveal ? fingerHintFor(expectedCh) : 'here’s the next key — no rush'}
          </span>
        </div>
      )}

      {sectionFlash > 0 && !done && !embed && (
        <div
          key={sectionFlash}
          className="tal-section-pop pointer-events-none absolute inset-x-0 top-6 grid place-items-center"
          onAnimationEnd={onClearSectionFlash}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-good/40 bg-good-bg/90 px-3 py-1 text-sm font-semibold text-good shadow-lg">
            <CheckIcon className="h-3.5 w-3.5" /> Section complete
          </span>
        </div>
      )}

      {!embed && !focused && !done && !started && !picking && (
        <div className="tal-scrim absolute inset-0 grid place-items-center bg-panel/50 backdrop-blur-[1.5px]">
          <div className="tal-start" role="note">
            <span className="tal-start__key" aria-hidden>
              <KeyboardIcon className="h-4 w-4" />
            </span>
            <span className="tal-start__title">Start typing</span>
            <span className="tal-start__meta">
              {lang && <span className="tal-start__lang">{lang}</span>}
              <span>{countLabel(lineCount, 'line')}</span>
              {sectionCount > 1 && <span>· {countLabel(sectionCount, 'section')}</span>}
            </span>
            <span className="tal-start__hint">
              whitespace optional · <kbd>(</kbd> jumps a name
            </span>
            {tracked && (
              <span className="tal-start__actions">
                {resumeLine != null && resumeLine > 0 && !hasRange && (
                  <button
                    tabIndex={0}
                    type="button"
                    className="tal-start__btn tal-start__btn--primary"
                    // Keep focus off the button: focusing the surface's subtree
                    // drops this card before the click lands.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      startSessionAtLine(sessionId, resumeLine);
                      onFocus();
                    }}
                  >
                    <StepForwardIcon className="h-3 w-3" aria-hidden /> Resume at line{' '}
                    {resumeLine + 1}
                  </button>
                )}
                <button
                  tabIndex={0}
                  type="button"
                  className="tal-start__btn"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    beginPick(sessionId);
                    onFocus();
                  }}
                >
                  <TextCursorInputIcon className="h-3 w-3" aria-hidden /> Start at a line…
                </button>
              </span>
            )}
          </div>
        </div>
      )}

      {!embed && !focused && !done && started && !picking && (
        <div className="tal-scrim absolute inset-0 grid place-items-center bg-panel/30 backdrop-blur-[1px]">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-edge/80 bg-panel/95 px-2.5 py-1 text-[length:var(--fs-2xs)] font-semibold text-ink shadow-sm">
            <KeyboardIcon className="h-3 w-3" /> Click to resume
          </div>
        </div>
      )}
    </>
  );
}
