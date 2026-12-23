/**
 * TypeAlong SESSION CANVAS — densified tutor layout.
 *
 * Full-bleed typing surface with a chrome-less echoes overlay (+ connector arrow)
 * that does not steal layout width. Sections/Concepts open as on-demand popovers
 * on the code area. Owns the session and feeds problem content into the store;
 * region nodes read that same session by id.
 */
import { useEffect, useId, useMemo, useRef } from 'react';
import { PanelRightOpenIcon, XIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { hasTypeAlongCode } from '@/domain/learn/typeAlongGate';
import { useCodeStudioContent } from '../../hooks/useCodeStudio';
import {
  patchPrefs,
  useTypeAlongPrefs,
  type TaSessionInputs,
} from '@/store/typealong/typeAlongSession';
import { clearEchoSelection } from '@/store/patterns/echoSession';
import { OwnedTypeAlongSession } from './useOwnedTypeAlongSession';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { TypeAlongHeaderStats } from '../TypeAlongHeaderStats';
import { TypeAlongSurface } from './TypeAlongSurface';
import { TypeAlongGuidePanel } from './TypeAlongGuidePanel';
import { TypeAlongCodeMenus } from './TypeAlongCodeMenus';
import { TypeAlongLanguageDock } from './TypeAlongLanguageDock';
import { TypeAlongConnector } from './TypeAlongConnector';
import { TypeAlongCommandPalette } from './TypeAlongCommandPalette';
import { codeVariantIdentity } from '@/domain/learn/codeVariants';
import { useProCodeInsights } from '@/surfaces/learning/learn/premium/useProCodeInsights';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';

type TypeAlongSessionCanvasProps = {
  /** Shared session id; defaults to a stable per-instance id. */
  sessionId?: string;
  onNext?: (() => void) | undefined;
  nextLabel?: string | undefined;
  className?: string;
};

export function TypeAlongSessionCanvas(props: TypeAlongSessionCanvasProps) {
  const { canSave: canSavePersonalization } = usePersonalizationAccess();
  const content = useCodeStudioContent();
  const { reference, code, active, timeLabel, spaceLabel } = content;
  const { item } = useCanvasStatic();
  const generatedId = useId();
  const sessionId = props.sessionId ?? generatedId;

  const variantKey = code ? codeVariantIdentity(code, active) : undefined;
  const inputs = useMemo<TaSessionInputs>(
    () => ({
      reference,
      lang: code?.lang,
      itemId: item.id,
      curriculumItemId: item.id,
      langIdx: active,
      variantKey,
      tags: item.tags,
      timeLabel,
      spaceLabel,
      difficulty: item.difficulty,
      savePersonalization: canSavePersonalization,
    }),
    [
      reference,
      code?.lang,
      item.id,
      active,
      variantKey,
      item.tags,
      timeLabel,
      spaceLabel,
      item.difficulty,
      canSavePersonalization,
    ],
  );

  return (
    <OwnedTypeAlongSession sessionId={sessionId} inputs={inputs}>
      <TypeAlongSessionCanvasReady {...props} ownedSessionId={sessionId} content={content} />
    </OwnedTypeAlongSession>
  );
}

function TypeAlongSessionCanvasReady({
  ownedSessionId: sessionId,
  onNext,
  nextLabel,
  className,
  content,
}: TypeAlongSessionCanvasProps & {
  ownedSessionId: string;
  content: ReturnType<typeof useCodeStudioContent>;
}) {
  const { reference, code } = content;
  const canvasRef = useRef<HTMLDivElement>(null);
  const prefs = useTypeAlongPrefs();
  const codeInsights = useProCodeInsights();

  // Mounting is NOT evidence that this item requires type-along — the gate
  // latches on the first keystroke (typeAlongSession) so merely opening the
  // pane cannot revoke a completion the learner already earned.
  // The pinned echo section belongs to this session — it goes with it.
  useEffect(() => () => clearEchoSelection(sessionId), [sessionId]);

  // Zen focus hides the guide — just the learner and the code.
  const guideVisible = prefs.guideOpen && !prefs.zen;
  const statsVisible = prefs.hudRailExpanded && !prefs.zen;

  if (!hasTypeAlongCode(reference, code?.lang)) {
    return (
      <div className={cn('tal-canvas tal-canvas--empty grid place-items-center p-6', className)}>
        <p className="text-ink3 text-[length:var(--fs-sm)]">
          This problem has no solution to type along with.
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'tal-canvas nowheel flex min-h-0 flex-1 flex-col overflow-hidden',
        prefs.zen && 'tal-canvas--zen',
        !guideVisible && 'tal-canvas--focus',
        className,
      )}
    >
      <div
        ref={canvasRef}
        className="tal-canvas__stage relative flex min-h-0 flex-1 overflow-hidden p-0.5"
      >
        <section className="tal-canvas__code tal-node tal-node--code relative flex min-h-0 flex-1 flex-col">
          <TypeAlongSurface sessionId={sessionId} onNext={onNext} nextLabel={nextLabel} />
          <TypeAlongLanguageDock />
          <TypeAlongCodeMenus sessionId={sessionId} />

          {statsVisible && (
            <div className="tal-canvas__stats">
              <TypeAlongHeaderStats sessionId={sessionId} className="tal-canvas__stats-inner" />
            </div>
          )}

          {!prefs.zen && guideVisible && (
            <aside
              className="tal-canvas__guide tal-canvas__guide--overlay"
              style={{ width: prefs.guideWidth }}
              aria-label="Type-along echoes"
            >
              <Tooltip label="Collapse echoes" side="left">
                <button
                  tabIndex={0}
                  type="button"
                  className="tal-canvas__guide-toggle"
                  aria-label="Collapse echoes"
                  onClick={() => patchPrefs({ guideOpen: false })}
                  onPointerDownCapture={(e) => e.stopPropagation()}
                >
                  <XIcon className="h-3.5 w-3.5" aria-hidden />
                </button>
              </Tooltip>
              {codeInsights.allowed ? (
                <TypeAlongGuidePanel sessionId={sessionId} />
              ) : (
                <div className="p-3 text-sm text-ink3">
                  <p>Code echoes and connections are included with {codeInsights.planName}.</p>
                  <button
                    tabIndex={0}
                    type="button"
                    className="mt-2 font-semibold text-accent underline"
                    onClick={codeInsights.requestAccess}
                  >
                    Open with {codeInsights.planName}
                  </button>
                </div>
              )}
            </aside>
          )}

          {!prefs.zen && !guideVisible && (
            <Tooltip label="Show echoes" side="left">
              <button
                tabIndex={0}
                type="button"
                className="tal-canvas__guide-reopen"
                aria-label={`Show echoes${codeInsights.allowed ? '' : PRO_LOCK_SR_SUFFIX}`}
                onClick={
                  codeInsights.allowed
                    ? () => patchPrefs({ guideOpen: true })
                    : codeInsights.requestAccess
                }
                onPointerDownCapture={(e) => e.stopPropagation()}
              >
                <ProLockGlyph locked={!codeInsights.allowed}>
                  <PanelRightOpenIcon className="h-3.5 w-3.5" aria-hidden />
                </ProLockGlyph>
                <span>Echoes</span>
              </button>
            </Tooltip>
          )}
        </section>

        {guideVisible && codeInsights.allowed && (
          <TypeAlongConnector sessionId={sessionId} containerRef={canvasRef} />
        )}
      </div>

      {prefs.commandPalette && <TypeAlongCommandPalette sessionId={sessionId} />}
    </div>
  );
}
