import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { BookOpenIcon, CheckIcon, LockIcon, RotateCcwIcon, StarIcon, XIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { pageTitle } from '@/lib/seo';
import { playDojoClick } from '@/store/dojo/dojoAudio';
import {
  activateShortcut,
  compactShortcutHelp,
  pressableShortcuts,
  type DojoStep,
} from '../DojoControlDock';
import { MuteButton } from '../DojoMuteButton';
import { DojoRouteHeader } from '../DojoRouteHeader';
import { briefClauses, briefRuleText, resolveBriefNote } from '../DojoPlayBrief';
import { DojoGuidedActionContext, type DojoGuidedAction } from '../DojoStage';
import { StarRating, starsForMoves } from '../shared';
import type { DojoNavLevel } from '../dojoNav';
import {
  dojoFrameToneStyle,
  useDojoDocumentTitle,
  useDojoFrameIdentity,
} from '../dojoFrameIdentity';
import { useArenaBoardFit } from './useArenaBoardFit';
import './dojo-arena.css';

interface DojoArenaLevel {
  title: string;
  objective: string;
  lesson: string;
  par: number;
}

export interface DojoArenaProps {
  gameId: string;
  levels: DojoNavLevel[];
  activeLevelId: string;
  onSelectLevel: (id: string) => void;
  totalStars: number;
  maxStars: number;
  level: DojoArenaLevel;
  /** The level's one rule, published by the game's intro card. */
  detail?: string | undefined;
  actions: number;
  complete: boolean;
  /** The game's own counters beyond moves, which the controller's meter shows. */
  status: ReactNode;
  board: ReactNode;
  message: ReactNode;
  controls: DojoStep[];
  guidedAction?: DojoGuidedAction | null | undefined;
  onKey: (key: string) => void;
  onRestart: () => void;
  /** The key that also restarts, named on the restart button; null when it is a move. */
  restartKey?: string | null;
  /** The game shell's shake root. */
  stageRef?: Ref<HTMLDivElement>;
  /**
   * `surface` (default) sets the board on a card and fits it to the stage.
   * `canvas` gives a full-bleed board (Vim's flow canvas) the whole playfield
   * and leaves its sizing to the board.
   */
  variant?: 'surface' | 'canvas';
  /** Overlays above the arena — the outcome card. */
  children?: ReactNode;
}

function sameKey(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * A mouse click leaves focus on the button, which then takes the next Enter or
 * Space from the game. Keyboard activation (`detail` 0) keeps its focus.
 */
function releaseClickFocus(event: MouseEvent<HTMLButtonElement>): void {
  if (event.detail > 0) event.currentTarget.blur();
}

/** The key the learner just pressed or clicked, held long enough to light its cap. */
function useHotKey(): { hot: string | null; flash: (key: string) => void } {
  const [hot, setHot] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flash = useCallback((key: string) => {
    setHot(key);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setHot(null), 240);
  }, []);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      flash(event.key);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timerRef.current);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [flash]);
  return { hot, flash };
}

function ArenaLevels({
  levels,
  activeLevelId,
  onSelectLevel,
  totalStars,
  maxStars,
}: Pick<DojoArenaProps, 'levels' | 'activeLevelId' | 'onSelectLevel' | 'totalStars' | 'maxStars'>) {
  const trackRef = useRef<HTMLOListElement>(null);

  // A long ladder scrolls; keep the level on screen in the middle of the track.
  useEffect(() => {
    const track = trackRef.current;
    const active = track?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!track || !active || track.scrollWidth <= track.clientWidth) return;
    const trackBox = track.getBoundingClientRect();
    const activeBox = active.getBoundingClientRect();
    track.scrollLeft += activeBox.left + activeBox.width / 2 - (trackBox.left + trackBox.width / 2);
  }, [activeLevelId]);

  return (
    <nav
      className="dojo-arena__levels"
      aria-label="Levels"
      data-long={levels.length > 6 || undefined}
    >
      <ol ref={trackRef} className="dojo-arena__level-track">
        {levels.map((level, position) => {
          const active = level.id === activeLevelId;
          const chapterStart =
            position > 0 &&
            level.chapter !== undefined &&
            level.chapter !== levels[position - 1]?.chapter;
          const state = active
            ? 'active'
            : level.completed
              ? 'done'
              : level.unlocked
                ? 'open'
                : 'locked';
          const name = level.chapter ? `${level.chapter} · ${level.title}` : level.title;
          const label = level.unlocked
            ? `Level ${level.index + 1}: ${name}`
            : `Level ${level.index + 1} — clear the level before it`;
          return (
            <li key={level.id} data-state={state} data-chapter-start={chapterStart || undefined}>
              <Tooltip label={label}>
                <button
                  tabIndex={!level.unlocked ? -1 : 0}
                  type="button"
                  className="dojo-arena__level"
                  aria-label={label}
                  aria-current={active ? 'step' : undefined}
                  disabled={!level.unlocked}
                  onClick={(event) => {
                    releaseClickFocus(event);
                    if (active) return;
                    playDojoClick();
                    onSelectLevel(level.id);
                  }}
                >
                  <span className="dojo-arena__level-num">
                    {!level.unlocked ? (
                      <LockIcon aria-hidden />
                    ) : level.completed && !active ? (
                      <CheckIcon aria-hidden />
                    ) : (
                      level.index + 1
                    )}
                  </span>
                  <span className="dojo-arena__level-stars" aria-hidden>
                    {[0, 1, 2].map((index) => (
                      <i key={index} data-on={index < level.stars || undefined} />
                    ))}
                  </span>
                </button>
              </Tooltip>
            </li>
          );
        })}
      </ol>
      <span className="dojo-arena__star-total tabular-nums" title="Stars earned in this dojo">
        <StarIcon aria-hidden />
        {totalStars}
        <span>/{maxStars}</span>
      </span>
    </nav>
  );
}

function ArenaMission({
  levelNum,
  levelCount,
  level,
  detail,
  guideOpen,
  guideId,
  onToggleGuide,
  onRestart,
  restartKey,
  children,
}: {
  levelNum: number;
  levelCount: number;
  level: DojoArenaLevel;
  detail?: string | undefined;
  guideOpen: boolean;
  guideId: string;
  onToggleGuide: () => void;
  onRestart: () => void;
  restartKey: string | null;
  children: ReactNode;
}) {
  const { note } = resolveBriefNote(detail, level.lesson);
  const clauses = briefClauses(note);
  const rule = clauses ? undefined : briefRuleText(note);

  return (
    <section
      className="dojo-arena__mission"
      aria-label={`Level ${levelNum} of ${levelCount}: ${level.title}`}
    >
      <div className="dojo-arena__mission-copy">
        <div className="dojo-arena__headline">
          <span className="dojo-arena__level-chip tabular-nums">
            Level {levelNum}
            <span>/{levelCount}</span>
          </span>
          <h2 className="dojo-arena__title">{level.title}</h2>
        </div>
        <p className="dojo-arena__goal">{level.objective}</p>
        {clauses ? (
          <ul className="dojo-arena__clauses dojo-scribble" title={note}>
            {clauses.map((clause) => (
              <li key={clause.name}>
                <span className="dojo-arena__clause-name">{clause.name}</span>
                <span className="dojo-scribble__line">{clause.value}</span>
              </li>
            ))}
          </ul>
        ) : rule ? (
          <p className="dojo-arena__rule dojo-scribble" title={rule}>
            <span className="dojo-scribble__line">{rule}</span>
          </p>
        ) : null}
      </div>
      <div className="dojo-arena__mission-side">
        {children}
        <div className="dojo-arena__tools">
          <button
            tabIndex={0}
            type="button"
            className="dojo-arena__tool dojo-arena__tool--guide"
            aria-expanded={guideOpen}
            aria-controls={guideId}
            onClick={(event) => {
              releaseClickFocus(event);
              playDojoClick();
              onToggleGuide();
            }}
          >
            <BookOpenIcon aria-hidden />
            <span className="dojo-arena__tool-text">How to play</span>
          </button>
          <MuteButton />
          <Tooltip label={restartKey ? `Restart level · ${restartKey}` : 'Restart level'}>
            <button
              tabIndex={0}
              type="button"
              className="dojo-arena__tool"
              aria-label="Restart level"
              onClick={(event) => {
                releaseClickFocus(event);
                playDojoClick();
                onRestart();
              }}
            >
              <RotateCcwIcon aria-hidden />
            </button>
          </Tooltip>
        </div>
      </div>
    </section>
  );
}

function ArenaGuide({
  id,
  level,
  detail,
  steps,
  onClose,
}: {
  id: string;
  level: DojoArenaLevel;
  detail?: string | undefined;
  steps: DojoStep[];
  onClose: () => void;
}) {
  const { fullText } = resolveBriefNote(detail, level.lesson);
  return (
    <aside id={id} className="dojo-arena__guide" aria-label="How to play">
      <header className="dojo-arena__guide-head">
        <p className="dojo-arena__guide-title">
          <BookOpenIcon aria-hidden />
          How to play
        </p>
        <button
          tabIndex={0}
          type="button"
          className="dojo-arena__tool"
          aria-label="Close how to play"
          onClick={onClose}
        >
          <XIcon aria-hidden />
        </button>
      </header>
      {fullText ? <p className="dojo-arena__guide-lesson">{fullText}</p> : null}
      <dl className="dojo-arena__guide-keys">
        {steps.map(([key, help]) => (
          <div key={`${key}-${help}`}>
            <dt>
              {pressableShortcuts(key).length > 4 ? (
                <kbd>{key}</kbd>
              ) : (
                pressableShortcuts(key).map((press) => <kbd key={press.key}>{press.label}</kbd>)
              )}
            </dt>
            <dd>{help}</dd>
          </div>
        ))}
      </dl>
      <p className="dojo-arena__guide-foot">
        Every move counts. Finish at or under par for three stars.
      </p>
    </aside>
  );
}

function ArenaMoves({ actions, par }: { actions: number; par: number }) {
  const twoStarLimit = Math.ceil(par * 1.5);
  const scale = Math.max(par + 1, twoStarLimit + 1);
  const projected = starsForMoves(actions, par);
  const percent = (value: number) => `${Math.min(100, (value / scale) * 100)}%`;

  return (
    <div
      className="dojo-arena__moves"
      data-stars={projected}
      aria-label={`${actions} moves, par ${par}. On pace for ${projected} of 3 stars.`}
    >
      <div className="dojo-arena__moves-row">
        <span className="dojo-arena__moves-count tabular-nums">{actions}</span>
        <span className="dojo-arena__moves-par tabular-nums">
          / {par}
          <span> par</span>
        </span>
        <StarRating stars={projected} className="dojo-arena__moves-stars" />
      </div>
      <div className="dojo-arena__meter" aria-hidden>
        <span className="dojo-arena__meter-fill" style={{ width: percent(actions) }} />
        <span className="dojo-arena__meter-mark" style={{ left: percent(par) }} />
        <span className="dojo-arena__meter-mark" style={{ left: percent(twoStarLimit) }} />
      </div>
    </div>
  );
}

function ArenaController({
  steps,
  guidedKey,
  actions,
  par,
  onKey,
}: {
  steps: DojoStep[];
  guidedKey?: string | undefined;
  actions: number;
  par: number;
  onKey: (key: string) => void;
}) {
  const { hot, flash } = useHotKey();
  const controls = useMemo(
    () =>
      steps.map(([key, help], index) => ({
        id: `${key}-${index}`,
        short: compactShortcutHelp(help),
        help,
        presses: pressableShortcuts(key),
      })),
    [steps],
  );

  return (
    <footer className="dojo-arena__controller" aria-label="Moves and controls">
      <ArenaMoves actions={actions} par={par} />
      <p className="dojo-arena__keys-head" aria-hidden="true">
        Keys
      </p>
      <div
        className="dojo-arena__keys"
        role="group"
        aria-label="Controls — press the key or click it"
      >
        {controls.map((control) => {
          const guided =
            guidedKey !== undefined &&
            control.presses.some((press) => sameKey(press.key, guidedKey));
          return (
            <div
              key={control.id}
              className="dojo-arena__control"
              data-guided={guided || undefined}
              title={control.help}
            >
              <span
                className="dojo-arena__caps"
                data-many={control.presses.length > 3 || undefined}
              >
                {control.presses.map((press) => (
                  <button
                    tabIndex={0}
                    key={press.key}
                    type="button"
                    className="dojo-arena__cap"
                    data-hot={(hot !== null && sameKey(hot, press.key)) || undefined}
                    data-guided={(guided && sameKey(press.key, guidedKey!)) || undefined}
                    aria-label={`${press.label} — ${control.short}`}
                    onClick={(event) => {
                      flash(press.key);
                      activateShortcut(press.key, event.currentTarget, onKey);
                    }}
                  >
                    {press.label}
                  </button>
                ))}
              </span>
              <span className="dojo-arena__control-label">{control.short}</span>
            </div>
          );
        })}
      </div>
    </footer>
  );
}

/**
 * The arena layout of a dojo game: one mission card (level, goal, rule, level
 * stepper), the board at full size in the middle, and a controller along the
 * bottom with the moves-against-par meter and every key as a clickable cap.
 * Nothing the learner needs to play sits behind a toggle.
 */
export function DojoArena({
  gameId,
  levels,
  activeLevelId,
  onSelectLevel,
  totalStars,
  maxStars,
  level,
  detail,
  actions,
  complete,
  status,
  board,
  message,
  controls,
  guidedAction,
  onKey,
  onRestart,
  restartKey = 'r',
  stageRef,
  variant = 'surface',
  children,
}: DojoArenaProps) {
  const { dialogOpen, resolved, title, c1, c2 } = useDojoFrameIdentity(gameId);
  const [guideOpen, setGuideOpen] = useState(false);
  const guideId = useId();
  const levelIndex = levels.findIndex((entry) => entry.id === activeLevelId);
  const levelNum = Math.max(1, levelIndex + 1);
  const tone = useMemo(() => dojoFrameToneStyle(c1, c2), [c1, c2]);
  const guided = complete ? null : guidedAction;
  const guidedContext = useMemo(
    () => ({ guidedAction: guided, onExecuteGuidedAction: onKey }),
    [guided, onKey],
  );
  const toggleGuide = useCallback(() => setGuideOpen((open) => !open), []);
  const playfieldRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  useArenaBoardFit(playfieldRef, boardRef, activeLevelId);

  useDojoDocumentTitle(dialogOpen, pageTitle(`${level.title} · ${title}`));

  return (
    <div
      className="dojo-arena"
      data-variant={variant}
      style={tone}
      data-complete={complete || undefined}
      data-game-id={gameId}
    >
      {dialogOpen ? null : (
        <h1 className="sr-only">
          {title} — {level.title}
        </h1>
      )}
      {dialogOpen ? null : <DojoRouteHeader gameId={gameId} identity={resolved} />}
      <ArenaMission
        levelNum={levelNum}
        levelCount={levels.length}
        level={level}
        detail={detail}
        guideOpen={guideOpen}
        guideId={guideId}
        onToggleGuide={toggleGuide}
        onRestart={onRestart}
        restartKey={restartKey}
      >
        <ArenaLevels
          levels={levels}
          activeLevelId={activeLevelId}
          onSelectLevel={onSelectLevel}
          totalStars={totalStars}
          maxStars={maxStars}
        />
      </ArenaMission>
      <div ref={stageRef} className="dojo-arena__stage">
        {status ? <div className="dojo-arena__status">{status}</div> : null}
        <div
          ref={playfieldRef}
          data-dojo-scroll-region
          tabIndex={0}
          role="region"
          aria-label="Dojo playfield"
          className="dojo-arena__playfield"
          onKeyDown={(event) => {
            const field = event.currentTarget;
            if (event.target !== field) return;
            // A click anywhere on the board focuses the playfield; while the
            // fitted board has nothing to scroll, Space is the game's move.
            const scrolls =
              field.scrollHeight > field.clientHeight || field.scrollWidth > field.clientWidth;
            if (scrolls && [' ', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) {
              event.stopPropagation();
            }
          }}
        >
          <DojoGuidedActionContext.Provider value={guidedContext}>
            {variant === 'canvas' ? (
              <div className="dojo-arena__canvas">{board}</div>
            ) : (
              <div ref={boardRef} className="dojo-board-surface dojo-arena__board">
                {board}
              </div>
            )}
          </DojoGuidedActionContext.Provider>
        </div>
        <div className="dojo-arena__feedback">
          {guided ? (
            <button
              tabIndex={0}
              type="button"
              className="dojo-arena__next"
              onClick={(event) => {
                playDojoClick();
                onKey(guided.key);
                event.currentTarget.blur();
              }}
            >
              <span className="dojo-arena__next-label">Next</span>
              <span className="dojo-arena__next-action">{guided.action}</span>
              <kbd>{guided.label || guided.key}</kbd>
            </button>
          ) : null}
          <div className="dojo-arena__message">{message}</div>
        </div>
        {guideOpen ? (
          <ArenaGuide
            id={guideId}
            level={level}
            detail={detail}
            steps={controls}
            onClose={() => setGuideOpen(false)}
          />
        ) : null}
      </div>
      <ArenaController
        steps={controls}
        guidedKey={guided?.key}
        actions={actions}
        par={level.par}
        onKey={onKey}
      />
      {children}
    </div>
  );
}
