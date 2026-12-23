import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { BookOpenIcon, CheckIcon, LockIcon, RotateCcwIcon, StarIcon, XIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { playDojoClick } from '@/store/dojo/dojoAudio';
import {
  activateShortcut,
  compactShortcutHelp,
  pressableShortcuts,
  type DojoStep,
} from '../DojoControlDock';
import { MuteButton } from '../DojoMuteButton';
import { briefClauses, briefRuleText, resolveBriefNote } from '../DojoPlayBrief';
import { StarRating, starsForMoves } from '../shared';
import type { DojoNavLevel } from '../dojoNav';

export interface DojoArenaLevel {
  title: string;
  objective: string;
  lesson: string;
  par: number;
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

export function ArenaLevels({
  levels,
  activeLevelId,
  onSelectLevel,
  totalStars,
  maxStars,
}: {
  levels: DojoNavLevel[];
  activeLevelId: string;
  onSelectLevel: (id: string) => void;
  totalStars: number;
  maxStars: number;
}) {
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

export function ArenaMission({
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

export function ArenaGuide({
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

export function ArenaController({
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
