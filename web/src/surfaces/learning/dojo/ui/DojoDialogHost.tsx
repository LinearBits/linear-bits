import { Suspense, useEffect, useId, useMemo, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { SwordsIcon, XIcon } from 'lucide-react';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import { cn } from '@/lib/utils/cn';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { ContentReactionBar } from '@/surfaces/learning/reactions/ContentReactionBar';
import {
  DOJO_GAME_ID_BY_ARCADE_KIND,
  dojoGamesForViewport,
  getDojoGame,
  getDojoGameDefinition,
  isDojoGameAvailableOnMobile,
} from '@/content/dojo/dojoRegistry';
import { problemArcadeEngineForPlugin } from '@/content/dojo/problem-arcade/problemArcadeCatalog';
import {
  isProblemArcadeGameId,
  pluginIdFromProblemArcadeGameId,
} from '@/content/dojo/problem-arcade/problemArcadeId';
import { suspendDojoAudio } from '@/store/dojo/dojoAudio';
import { DojoShellProvider, useDojoShell } from '@/store/dojo/dojoShell';
import { closeDojo, useDojoDialogOpen, useDojoDialogSelector } from '@/store/dojo/dojoDialogStore';
import { useDojoProgressSync } from '@/hooks/useDojoProgressSync';
import { DojoSessionGate } from './DojoTokenGate';
import { DojoGameStarted } from './DojoGameStarted';
import { FeaturePlanGate } from '@/surfaces/learning/learn/premium/FeaturePlanGate';
import { dojoGamePageFor } from '../dojoGamePages';
import { isDojoArenaGame } from './arena/dojoArenaScope';
import { useDojoMobileViewport } from '../useDojoMobileViewport';
import '../dojo-chrome.css';
import { containNativeControlKey } from './dojoModalKeyboard';
import { dojoToneStyle } from './dojoTone';

/** The catalog game a dojo plays: itself, or the game a problem's arcade copies. */
function catalogGameId(gameId: string): string {
  const kind = isProblemArcadeGameId(gameId)
    ? problemArcadeEngineForPlugin(pluginIdFromProblemArcadeGameId(gameId))
    : undefined;
  return (kind && DOJO_GAME_ID_BY_ARCADE_KIND[kind]) || gameId;
}

function sheetSize(gameId: string): 'compact' | 'wide' | 'canvas' {
  // A problem's own instance of a game needs the same room as the game it copies.
  return getDojoGameDefinition(catalogGameId(gameId))?.sheetSize ?? 'wide';
}

const PLAYFIELD = '[data-dojo-scroll-region]';

/**
 * The loading panel stands in as the playfield so the focus trap never settles
 * on the game picker, where a typed move would switch games. This hands focus on
 * once a slow game arrives.
 */
function FocusPlayfieldOnLoad({ panelRef }: { panelRef: RefObject<HTMLElement | null> }): null {
  useEffect(() => {
    panelRef.current?.querySelector<HTMLElement>(PLAYFIELD)?.focus({ preventScroll: true });
  }, [panelRef]);
  return null;
}

function DojoDialogLoading({ restoring = false }: { restoring?: boolean }) {
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-3 text-center outline-none"
      role="status"
      data-dojo-scroll-region
      tabIndex={-1}
    >
      <div className="grid h-14 w-14 place-items-center rounded-3xl border border-edge bg-panel/80 shadow-theme">
        <SwordsIcon className="h-6 w-6 text-accent" />
      </div>
      <p className="text-sm font-medium text-ink2">
        {restoring ? 'Restoring Game Dojo progress…' : 'Loading dojo…'}
      </p>
    </div>
  );
}

function DojoDialogBody() {
  const runtime = useAppRuntime();
  // Field by field and never `levelId`, which changes on every level a game plays:
  // re-rendering the body would re-render the whole game page.
  const open = useDojoDialogSelector((dialog) => dialog.open);
  const mode = useDojoDialogSelector((dialog) => dialog.mode);
  const gameId = useDojoDialogSelector((dialog) => dialog.gameId);
  const identity = useDojoDialogSelector((dialog) => dialog.identity);
  const { density, enterDojo, goHome } = useDojoShell();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const mobile = useDojoMobileViewport();
  const compactChrome = useMediaQuery('(max-width: 767px)');
  const mobileBlocked = Boolean(gameId && mobile && !isDojoGameAvailableOnMobile(gameId));
  const restoringProgress = useDojoProgressSync();

  useFocusTrap(open, panelRef, {
    onEscape: goHome,
    initialFocusSelector: PLAYFIELD,
  });
  useBodyScrollLock(open);
  // Only the dialog plays sound, and it mounts for exactly as long as it is
  // open, so closing it parks the audio clock until the next note.
  useEffect(() => suspendDojoAudio, []);

  const game = gameId ? getDojoGame(gameId) : undefined;
  const c1 = identity?.c1 ?? game?.c1;
  const c2 = identity?.c2 ?? game?.c2 ?? c1;
  const tone = useMemo(() => (c1 && c2 ? dojoToneStyle(c1, c2) : undefined), [c1, c2]);
  const sheet = useMemo(() => (gameId ? sheetSize(gameId) : undefined), [gameId]);
  const arena = isDojoArenaGame(gameId);
  const isolatedProblemDojo = Boolean(gameId && isProblemArcadeGameId(gameId));
  const gameOptions = useMemo(
    () =>
      isolatedProblemDojo
        ? null
        : dojoGamesForViewport(mobile).map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          )),
    [isolatedProblemDojo, mobile],
  );

  // Hub mode and unknown games are not dialog entries.
  useEffect(() => {
    if (!open) return;
    if (mobileBlocked || mode !== 'game' || !gameId || !dojoGamePageFor(gameId)) {
      closeDojo(runtime);
    }
  }, [gameId, mobileBlocked, mode, open, runtime]);

  if (!open || typeof document === 'undefined') return null;
  if (mode !== 'game' || !gameId) return null;
  if (mobileBlocked) return null;

  const GamePage = dojoGamePageFor(gameId);
  if (!GamePage) return null;
  const title = identity?.title ?? game?.title ?? 'Algorithm Dojo';
  const concept = identity?.concept ?? game?.concept ?? 'Dojo';
  // A problem's arcade wears the icon of the game it copies, in the problem's colours.
  const Icon = game?.icon ?? getDojoGame(catalogGameId(gameId))?.icon;

  return createPortal(
    <div
      className="dojo-dialog__scrim"
      data-testid="dojo-dialog"
      onKeyDown={(event) => void containNativeControlKey(event)}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) goHome();
      }}
    >
      <div
        ref={panelRef}
        className={cn('dojo-dialog', 'dojo-dialog--game')}
        data-density={density}
        data-surface="dojo-dialog"
        data-game-id={gameId}
        data-sheet-size={sheet}
        data-layout={arena ? 'arena' : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={tone}
      >
        <header className="dojo-dialog__chrome">
          {Icon ? (
            <span className="dojo-dialog__game-icon" aria-hidden>
              <Icon className="h-[1.125rem] w-[1.125rem]" />
            </span>
          ) : isolatedProblemDojo ? (
            <span className="dojo-dialog__game-icon" aria-hidden>
              <SwordsIcon className="h-[1.125rem] w-[1.125rem]" />
            </span>
          ) : null}
          <div className="dojo-dialog__identity min-w-0 flex-1">
            <h2
              id={titleId}
              className="truncate text-[length:var(--dojo-fs-title,1.0625rem)] font-semibold leading-tight text-ink"
            >
              {title}
            </h2>
            <p className="dojo-dialog__concept truncate text-[length:var(--dojo-fs-meta,0.8125rem)] text-ink3">
              {concept}
            </p>
          </div>
          {compactChrome || arena ? (
            <details className="dojo-dialog__reaction-disclosure">
              <summary>React</summary>
              <ContentReactionBar
                entityType="game"
                entityId={gameId}
                variant="compact"
                label="React to this game"
                className="dojo-dialog__reactions"
              />
            </details>
          ) : (
            <ContentReactionBar
              entityType="game"
              entityId={gameId}
              variant="compact"
              label="React to this game"
              className="dojo-dialog__reactions"
            />
          )}
          {gameOptions ? (
            <>
              <label className="sr-only" htmlFor="dojo-dialog-game">
                Switch dojo
              </label>
              <select
                id="dojo-dialog-game"
                className="dojo-dialog__game-select"
                value={gameId}
                onChange={(event) => enterDojo(event.target.value)}
              >
                {gameOptions}
              </select>
            </>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            aria-label="Close dojo"
            onClick={goHome}
            className="dojo-dialog__close grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-edge text-ink3 transition hover:bg-panel2 hover:text-ink sm:h-8 sm:w-8"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </header>

        <div className="dojo-dialog__body relative isolate min-h-0 flex-1 overflow-clip">
          {/* A game crash stays inside the dialog instead of replacing the app shell,
              and the chrome above stays mounted so the learner can still close. */}
          <ErrorBoundary label={`dojo-${gameId}`} resetKey={gameId}>
            {/* Every way into a game lands here — hub, problem page, board card,
                deep link — so this is where the plan holding it (`games`) is
                checked, each problem's own game included. */}
            <FeaturePlanGate
              feature="games"
              variant="inline"
              onFollowDetails={() => closeDojo(runtime)}
            >
              <DojoSessionGate gameId={gameId} title={title}>
                {restoringProgress ? (
                  <DojoDialogLoading restoring />
                ) : (
                  <Suspense fallback={<DojoDialogLoading />}>
                    {/* A problem's own game sits behind its catalog access too,
                        so its page counts the play past that gate instead. */}
                    {isolatedProblemDojo ? null : <DojoGameStarted gameId={gameId} />}
                    <GamePage key={gameId} />
                    <FocusPlayfieldOnLoad panelRef={panelRef} />
                  </Suspense>
                )}
              </DojoSessionGate>
            </FeaturePlanGate>
          </ErrorBoundary>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Global dojo dialog. Mount once near the app root so problem/pattern buttons
 * and deep links open every game in the same compact surface.
 */
export function DojoDialogHost() {
  const runtime = useAppRuntime();
  const open = useDojoDialogOpen();
  // `dojo` is enforced only in this client, and every way into a game lands
  // here — a `?game=` link, the landing page's game buttons, search, a board
  // card — so the kill switch has to hold here, not only on the launchers.
  const dojoEnabled = useFeatureFlag('dojo');
  useEffect(() => {
    if (open && !dojoEnabled) closeDojo(runtime);
  }, [dojoEnabled, open, runtime]);
  if (!open || !dojoEnabled) return null;
  return (
    <DojoShellProvider>
      <DojoDialogBody />
    </DojoShellProvider>
  );
}
