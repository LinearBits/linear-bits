/**
 * ta-section region — the "Map": one card per semantic section (the sidebar
 * labels the target picture points arrows at). Each card shows the section
 * title, kind, a syntax-coloured mini snippet, and its micro-steps; the active
 * section is highlighted. Clicking a card asks the code surface to scroll to it.
 */
import { memo, useCallback, useEffect, useMemo, useRef, type Ref } from 'react';
import { EyeOffIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { CodeSection } from '@linearbits/typealong/typeAlongSections';
import {
  useTypeAlongPrefs,
  useTypeAlongSession,
  type TaSession,
} from '@/store/typealong/typeAlongSession';
import type { TypeAlongPrefs } from '@/store/typealong/typeAlongStats';
import { MiniCode, SECTION_META, useTypeAlongDerived, withInlineCode } from './typeAlongView';
import { prefersReducedMotion } from './typeAlongViewHelpers';

type MapLines = ReturnType<typeof useTypeAlongDerived>['lines'];

export function TypeAlongSectionMap({
  sessionId,
  onJump,
}: {
  sessionId: string;
  /** Ask the code surface to scroll section `si` into view. */
  onJump?: (si: number) => void;
}) {
  const session = useTypeAlongSession(sessionId);
  const prefs = useTypeAlongPrefs();
  if (!session) return null;
  return <MapInner session={session} prefs={prefs} onJump={onJump} />;
}

function MapInner({
  session,
  prefs,
  onJump,
}: {
  session: TaSession;
  prefs: TypeAlongPrefs;
  onJump?: ((si: number) => void) | undefined;
}) {
  const { sections, activeSectionIndex, lines, hidePending } = useTypeAlongDerived(session, prefs);
  const activeRef = useRef<HTMLButtonElement>(null);
  // Both hosts pass a fresh onJump each render; routing it through a ref keeps
  // the cards' prop stable so ordinary keystrokes skip every card.
  const onJumpRef = useRef(onJump);
  onJumpRef.current = onJump;
  const jump = useCallback((si: number) => onJumpRef.current?.(si), []);
  const sectionLines = useMemo(
    () => sections.map((sec) => lines.slice(sec.startLine, sec.endLine + 1)),
    [sections, lines],
  );

  // Keep the current section's card in view as the caret moves.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      activeRef.current?.scrollIntoView({
        block: 'nearest',
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeSectionIndex]);

  return (
    <div className="tal-map">
      {sections.map((sec, si) => {
        const isActive = si === activeSectionIndex;
        return (
          <MapCard
            key={si}
            sec={sec}
            index={si}
            lines={sectionLines[si]!}
            active={isActive}
            hidePending={hidePending}
            onJump={jump}
            {...(isActive ? { activeRef } : {})}
          />
        );
      })}
    </div>
  );
}

const MapCard = memo(function MapCard({
  sec,
  index,
  lines,
  active,
  hidePending,
  onJump,
  activeRef,
}: {
  sec: CodeSection;
  index: number;
  lines: MapLines;
  active: boolean;
  hidePending: boolean;
  onJump: (si: number) => void;
  activeRef?: Ref<HTMLButtonElement>;
}) {
  const Icon = SECTION_META[sec.kind].icon;
  return (
    <button
      tabIndex={0}
      type="button"
      ref={activeRef}
      onClick={() => onJump(index)}
      data-kind={sec.kind}
      className={cn('tal-map__item', active && 'tal-map__item--active')}
    >
      <div className="tal-map__head">
        <span className="tal-map__idx">
          <Icon className="h-3.5 w-3.5" />
        </span>
        <span className="tal-map__title">{sec.title}</span>
        <span className="tal-map__kind">{SECTION_META[sec.kind].word}</span>
      </div>
      {hidePending ? (
        <div className="tal-map__masked">
          <EyeOffIcon className="h-3 w-3" /> hidden in blind mode
        </div>
      ) : (
        <>
          <MiniCode lines={lines} />
          {sec.steps.length > 0 && (
            <ol className="tal-map__steps">
              {sec.steps.map((s, i) => (
                <li key={i}>{withInlineCode(s)}</li>
              ))}
            </ol>
          )}
        </>
      )}
    </button>
  );
});
