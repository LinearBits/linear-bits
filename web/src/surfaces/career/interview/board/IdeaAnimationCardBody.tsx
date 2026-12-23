/**
 * Animation node — a problem's Studio replay playing on the Ideas board, the
 * same board, frames and transport as the problem page's replay dialog. The
 * card shares which example input it plays and the current frame through
 * `meta`, so a room steps through the walk together: editors drive, everyone
 * else follows (and may wander on their own until the driver moves again).
 * Access follows the problem: a locked replay shows only a lock line.
 */
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenTextIcon,
  ClapperboardIcon,
  FilmIcon,
  Link2Icon,
  LogInIcon,
  PlayIcon,
  RotateCcwIcon,
  ShuffleIcon,
  SkipForwardIcon,
  SparklesIcon,
  SquareArrowOutUpRightIcon,
} from 'lucide-react';
import { getLiveCatalog, useCatalogItem } from '@/content/catalogStore';
import type { Item } from '@/content/types';
import type { Frame, ProblemPlugin } from '@/core/types';
import { usePlayer, type Player } from '@/core/usePlayer';
import { useWorkspacePlugin } from '@/hooks/useWorkspacePlugin';
import {
  buildFrameContextValue,
  CanvasFrameProvider,
  CanvasStaticProvider,
  useInputFrameCounts,
  type CanvasStatic,
} from '@/lib/canvas';
import { AnimationTransport } from '@/surfaces/learning/panels/problem/AnimationTransport';
import { listProblemAnimations } from '@/content/problemAnimations';
import { recordWorkspaceFrames } from '@/hooks/useWorkspaceRuntime';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { WorkspaceNavigationContext } from '@/store/workspace/workspaceContextStore';
import { ensureReactFlowCssLoadedWithRetry } from '@/styles/ensureWorkspaceCss';
import { copyTextToClipboard } from '../interviewControls';
import { lockedLine, useAppEntityAccess } from './appEntities/appEntityAccess';
import {
  ANIMATION_CARD_SIZE,
  nextAnimationId,
  resolveAnimationId,
  stepToFollow,
} from './ideaAnimationNode';
import type { IdeaNote } from './ideaBoardDocument';
import { problemReplayUrl } from './ideaBoardLinks';
import { publishReplayFrame } from './ideaReplayFrames';
import { candidatePolicy } from './ideaBoardViewer';
import { useSharedNoteMeta } from './ideaCardBodyKit';
import { AnimationSettings } from './IdeaAnimationSettings';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import '@/surfaces/learning/panels/problem/ProblemAnimationDialog.css';
import './idea-node-animation.css';

// Lazy so the board chunk never absorbs the deferred viz body.
const VizPanelBody = lazy(() =>
  import('@/surfaces/learning/panels/visualize/VizPanelBody').then((module) => ({
    default: module.VizPanelBody,
  })),
);

const EMPTY_FRAMES: Frame<any>[] = [];
const isString = (value: unknown): value is string => typeof value === 'string';

// ---- live players, so the card's actions (toolbar, menus) reach the stage ----

interface LivePlayer {
  player: Player;
  inputs: readonly { id: string; label?: string | undefined }[];
  inputId: string;
  setInputId: (id: string) => void;
}
const LIVE_PLAYERS_TOKEN = createRuntimeToken<Map<string, LivePlayer>>(
  'career/animation-live-players',
);
/** Replay cards this viewer may not open: their transport actions stay off. */
const LOCKED_REPLAYS_TOKEN = createRuntimeToken<Set<string>>('career/animation-locked-replays');
const livePlayersOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(LIVE_PLAYERS_TOKEN, () => new Map());
const lockedReplaysOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(LOCKED_REPLAYS_TOKEN, () => new Set());

function openInNewTab(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function animationHref(note: Pick<IdeaNote, 'meta' | 'referenceId'>): string | null {
  if (!note.referenceId) return null;
  const animation = typeof note.meta.animation === 'string' ? note.meta.animation : null;
  return problemReplayUrl(note.referenceId, animation);
}

// ---- the stage ----

/**
 * Memoised: replay cards re-render on every board edit (their toolbar reads
 * other cards), and the viz under the stage is the heaviest thing on a card.
 * The stage itself changes only with its own note or the viewer's edit rights.
 */
const ReplayStage = memo(function ReplayStage({
  item,
  animationId,
  note,
  board,
  canEdit,
}: {
  item: Item;
  animationId: string;
  note: IdeaNote;
  board: IdeaBoardApi;
  canEdit: boolean;
}) {
  const { plugin, pluginLoading, pluginError } = useWorkspacePlugin(animationId);
  const [wantedInputId, setInputId] = useSharedNoteMeta(note, board, 'input', '', isString);
  const inputId = useMemo(() => {
    if (!plugin) return '';
    if (plugin.inputs.some((entry) => entry.id === wantedInputId)) return wantedInputId;
    return plugin.inputs[0]?.id ?? '';
  }, [plugin, wantedInputId]);
  const sample = plugin?.inputs.find((entry) => entry.id === inputId);
  // A custom input typed inside the viz is this viewer's own exploration: it
  // replaces the example locally and is never shared with the room.
  const [customInput, setCustomInput] = useState<unknown>(null);
  const exploring = customInput !== null && customInput !== undefined;
  const sampleValue = exploring ? customInput : (sample?.value ?? null);
  const chooseInput = useCallback(
    (id: string) => {
      setCustomInput(null);
      setInputId(id);
    },
    [setInputId],
  );

  const [recorded, setRecorded] = useState<{
    plugin: ProblemPlugin<any, any>;
    input: unknown;
    frames: Frame<any>[];
    runtimeError: string | null;
  } | null>(null);
  useEffect(() => {
    setRecorded(null);
    if (!plugin) return;
    // Off the render path: recording a walk can take a few frames' worth of work.
    // Clearing the timeout guarantees cleanup cancels the queued work.
    const timer = window.setTimeout(() => {
      const result = recordWorkspaceFrames(plugin, sampleValue);
      setRecorded({ plugin, input: sampleValue, ...result });
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [plugin, sampleValue]);
  const settled =
    recorded != null && recorded.plugin === plugin && Object.is(recorded.input, sampleValue);
  const frames = settled ? recorded.frames : EMPTY_FRAMES;
  const runtimeError = settled ? recorded.runtimeError : null;
  const player = usePlayer(Math.max(frames.length, 1), frames);
  const frame = frames[player.index] ?? frames[0];
  const inputFrameCounts = useInputFrameCounts(settled ? plugin : null, inputId);
  const [selectedNode, setSelectedNode] = useState<number | null>(null);
  // The board page sits in the Studio's "visualize" mode, where the viz sizes
  // itself to the viewport; inside a card it must fit the card, as on the
  // problem page ("learn").
  const navigation = useOptionalWorkspaceNavigation();
  const cardNavigation = useMemo(
    () => (navigation ? { ...navigation, mode: 'learn' as const } : null),
    [navigation],
  );

  useEffect(() => {
    // Graph boards draw with React Flow; the board page never loaded its stylesheet.
    void ensureReactFlowCssLoadedWithRetry();
  }, []);

  // ---- the shared frame: editors publish, everyone follows ----
  const sharedStep = note.meta.step;
  const lastWritten = useRef<number | null>(null);
  const total = frames.length;
  useEffect(() => {
    // Exploring a custom input is a different walk: the room's step means nothing there.
    if (exploring) return;
    const step = stepToFollow(sharedStep, player.index, total, lastWritten.current);
    if (step === null) return;
    // Someone else moved the room: our last write is history now, so the room
    // coming back to that same frame later is followed too.
    lastWritten.current = null;
    player.goTo(step);
    // Follow when the room's step (or the walk itself) changes, never on our own stepping.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedStep, total]);
  useEffect(() => {
    if (!settled || !canEdit || exploring) return;
    // A pending follow (the room moved, we have not caught up yet) is not ours to publish.
    if (stepToFollow(sharedStep, player.index, total, lastWritten.current) !== null) return;
    // Nothing to say while everyone sits on the setup frame.
    if ((typeof sharedStep === 'number' ? sharedStep : 0) === player.index) return;
    lastWritten.current = player.index;
    board.setNoteMeta(note.id, { step: player.index }, { untracked: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.index, settled]);

  // The animation-code card beside this one lights the line of the frame on screen.
  const runtime = useAppRuntime();
  useEffect(() => {
    if (settled)
      publishReplayFrame(
        note.id,
        { animationId, move: frame?.move, index: player.index, total },
        runtime,
      );
  }, [note.id, animationId, settled, frame, player.index, total, runtime]);
  useEffect(() => () => publishReplayFrame(note.id, null, runtime), [note.id, runtime]);

  useEffect(() => {
    if (!plugin) return;
    const livePlayers = livePlayersOf(runtime)!;
    livePlayers.set(note.id, { player, inputs: plugin.inputs, inputId, setInputId: chooseInput });
    return () => {
      livePlayers.delete(note.id);
    };
  }, [note.id, player, plugin, inputId, chooseInput, runtime]);

  const staticValue = useMemo((): CanvasStatic | null => {
    if (!plugin) return null;
    return {
      plugin,
      item,
      inputId,
      setInputId: chooseInput,
      customInput,
      setCustomInput,
      selectedPatternLessonId: null,
      inputFrameCounts,
      selectedNode,
      setSelectedNode,
    };
  }, [plugin, item, inputId, chooseInput, customInput, inputFrameCounts, selectedNode]);
  const frameValue = useMemo(
    () => buildFrameContextValue(frames, player, frame),
    [frames, player, frame],
  );

  if (pluginLoading || (plugin && !settled)) {
    return (
      <p className="idea-anim__status" role="status" aria-busy="true">
        Loading replay…
      </p>
    );
  }
  const error = pluginError ?? runtimeError;
  if (error || !plugin || !staticValue) {
    return (
      <p className="idea-anim__status" data-tone="error" role="alert">
        {error || 'Replay unavailable.'}
      </p>
    );
  }

  const hidesTransport = Boolean(plugin.meta.static);
  const caption = frame?.move.caption?.trim() ?? '';
  const cost = plugin.meta.timeComplexity;

  const stage = (
    <CanvasStaticProvider value={staticValue}>
      <CanvasFrameProvider value={frameValue}>
        <div className="idea-anim" data-testid={`idea-animation-stage-${note.id}`}>
          <div className="idea-anim__bar nodrag">
            {plugin.inputs.length > 1 ? (
              <select
                className="idea-anim__input"
                aria-label="Example input"
                value={inputId}
                onChange={(event) => chooseInput(event.target.value)}
              >
                {plugin.inputs.map((entry, index) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label || `Example ${index + 1}`}
                  </option>
                ))}
              </select>
            ) : (
              <span className="idea-anim__subject">{sample?.label ?? plugin.meta.title}</span>
            )}
            <span className="idea-anim__step" aria-live="off">
              step {player.index} / {Math.max(0, total - 1)}
            </span>
            {cost ? (
              <span className="idea-anim__cost" title={`Time: ${cost}`}>
                {cost}
              </span>
            ) : null}
          </div>
          <div className="anim-replay idea-anim__replay" data-focus="animation">
            <section className="anim-replay__board idea-anim__board">
              <div className="problem-animation-dialog__stage idea-anim__stage">
                <Suspense fallback={null}>
                  <VizPanelBody
                    showTransport={false}
                    stretchStage={false}
                    maxFitUpscale={2.5}
                    fitPad={6}
                    showDeltaStrip={false}
                  />
                </Suspense>
              </div>
              {hidesTransport ? null : (
                <p
                  className="anim-replay__caption idea-anim__caption"
                  aria-live={player.isPlaying ? 'off' : 'polite'}
                  title={caption.length > 120 ? caption : undefined}
                >
                  {caption}
                </p>
              )}
              {hidesTransport ? null : (
                <AnimationTransport
                  player={player}
                  noun="replay"
                  compact
                  className="idea-anim__transport nodrag"
                />
              )}
            </section>
          </div>
        </div>
      </CanvasFrameProvider>
    </CanvasStaticProvider>
  );
  return cardNavigation ? (
    <WorkspaceNavigationContext.Provider value={cardNavigation}>
      {stage}
    </WorkspaceNavigationContext.Provider>
  ) : (
    stage
  );
});

function AnimationBody(props: IdeaNodeBodyProps) {
  const { note, board, far, onStage = true } = props;
  const item = useCatalogItem(note.referenceId);
  const access = useAppEntityAccess(item ? { type: 'catalog', itemId: item.id } : null);
  const animations = useMemo(() => (item ? listProblemAnimations(item) : []), [item]);
  const animationId = resolveAnimationId(note, animations);
  const variant = animations.find((entry) => entry.id === animationId);
  const runtime = useAppRuntime();
  const locked = !!item && !access.read;
  useEffect(() => {
    if (!locked) return;
    const lockedReplays = lockedReplaysOf(runtime)!;
    lockedReplays.add(note.id);
    return () => {
      lockedReplays.delete(note.id);
    };
  }, [locked, note.id, runtime]);

  if (!note.referenceId || !item) {
    return (
      <p className="idea-anim__status">
        {note.referenceId ? 'Not in this catalog.' : 'This card is not tied to a problem.'}
      </p>
    );
  }
  if (!animationId) {
    return <p className="idea-anim__status">This problem has no replay yet.</p>;
  }
  if (!access.read) {
    const Icon = access.reason === 'sign-in' ? LogInIcon : SparklesIcon;
    return (
      <p className="idea-anim__status idea-anim__locked" data-lock={access.reason}>
        <Icon size={12} aria-hidden />
        <span>{lockedLine(access.reason ?? 'plan', 'replay', access.pending)}</span>
      </p>
    );
  }
  if (far || !onStage) {
    // Far out or off the canvas: no sense recording a walk nobody can see.
    return (
      <p className="idea-anim__status">
        <FilmIcon size={12} aria-hidden /> {variant?.variant ?? variant?.title ?? 'Replay'}
      </p>
    );
  }
  return (
    <ReplayStage
      key={animationId}
      item={item}
      animationId={animationId}
      note={note}
      board={board}
      canEdit={board.canEdit}
    />
  );
}

function AnimationBadge({ note }: IdeaNodeBodyProps) {
  const item = useCatalogItem(note.referenceId);
  const access = useAppEntityAccess(item ? { type: 'catalog', itemId: item.id } : null);
  const animations = item ? listProblemAnimations(item) : [];
  const variant = animations.find((entry) => entry.id === resolveAnimationId(note, animations));
  return (
    <>
      <span className="idea-node__chip idea-anim__type" title="Studio replay">
        {variant?.variant ?? 'Replay'}
      </span>
      {access.reason ? (
        <span
          className="idea-node__chip idea-anim__lock"
          title={access.reason === 'sign-in' ? 'Sign in to open' : 'Part of Pro'}
        >
          {access.reason === 'sign-in' ? (
            <LogInIcon size={10} aria-label="Sign in to open" />
          ) : (
            <SparklesIcon size={10} aria-label="Pro" />
          )}
        </span>
      ) : null}
    </>
  );
}

function findProblemCard(notes: readonly IdeaNote[], ref: string): IdeaNote | undefined {
  return notes.find((other) => other.kind === 'problem' && other.referenceId === ref);
}

/**
 * The card's actions are built when the card renders, but the stage's player
 * lives below it and plays, pauses and loads without re-rendering the card.
 * Transport actions therefore look the player up when they run, and their
 * labels never claim a state (playing, paused, which example) that may be stale.
 */
function animationActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board, env, far } = props;
  const ref = note.referenceId;
  const item = ref ? getLiveCatalog().getItem(ref) : undefined;
  const animations = item ? listProblemAnimations(item) : [];
  const animationId = resolveAnimationId(note, animations);
  const title = (item?.title ?? note.title) || 'Replay';
  const href = candidatePolicy(env).hideSolutions ? null : animationHref(note);
  const problemCard = ref ? findProblemCard(board.notes, ref) : undefined;
  const nextVariant = nextAnimationId(animationId, animations);
  // Far out (or walled) the stage is not mounted; a loaded player with one example stays so.
  const noStage = far || !animationId || !!lockedReplaysOf(env.runtime)?.has(note.id);
  const known = livePlayersOf(env.runtime)?.get(note.id);
  const withPlayer = (act: (live: LivePlayer) => void) => () => {
    const live = livePlayersOf(env.runtime)?.get(note.id);
    if (live) act(live);
    else env.notify('The replay is still loading');
  };

  const actions: IdeaNodeAction[] = [
    {
      id: 'play',
      label: 'Play or pause replay',
      icon: PlayIcon,
      group: 'edit',
      primary: true,
      disabled: noStage,
      run: withPlayer((live) => live.player.togglePlay()),
    },
    {
      id: 'step',
      label: 'Next step',
      icon: SkipForwardIcon,
      group: 'edit',
      primary: true,
      disabled: noStage,
      run: withPlayer((live) => live.player.next()),
    },
    {
      id: 'restart',
      label: 'Restart replay',
      icon: RotateCcwIcon,
      group: 'edit',
      disabled: noStage,
      run: withPlayer((live) => live.player.reset()),
    },
    {
      id: 'next-input',
      label: 'Next example',
      icon: ShuffleIcon,
      group: 'edit',
      disabled: noStage || (!!known && known.inputs.length < 2),
      run: withPlayer((live) => {
        if (live.inputs.length < 2) return;
        const index = live.inputs.findIndex((entry) => entry.id === live.inputId);
        const next = live.inputs[(index + 1) % live.inputs.length];
        if (next) live.setInputId(next.id);
      }),
    },
    {
      id: 'variant',
      label: nextVariant
        ? `Switch replay · ${animations.find((entry) => entry.id === nextVariant)?.variant ?? 'next'}`
        : 'Only one replay',
      icon: ClapperboardIcon,
      group: 'edit',
      disabled: !nextVariant || !board.canEdit,
      run: () => {
        if (!nextVariant) return;
        board.checkpoint();
        board.setNoteMeta(note.id, { animation: nextVariant, step: null, input: null });
      },
    },
    {
      id: 'problem',
      label: problemCard ? 'Show the problem card' : 'Add the problem card',
      icon: BookOpenTextIcon,
      group: 'create',
      primary: true,
      disabled: !ref || (!problemCard && !board.canEdit),
      run: () => {
        // The label may be a render old: look again, so the card is never added twice.
        const existing = ref ? findProblemCard(env.board().notes, ref) : undefined;
        if (existing) {
          env.select(existing.id);
          env.reveal(existing.id);
        } else if (ref && board.canEdit) {
          env.addLinked(
            note.id,
            { kind: 'problem', title: title.slice(0, 100), referenceId: ref, color: 'sky' },
            { side: 'left', label: 'problem', direction: 'into' },
          );
        }
      },
    },
  ];
  if (href) {
    actions.push(
      {
        id: 'open-replay',
        label: 'Open the full replay',
        icon: SquareArrowOutUpRightIcon,
        group: 'app',
        run: () => openInNewTab(href),
      },
      {
        id: 'copy-replay-link',
        label: 'Copy replay link',
        icon: Link2Icon,
        group: 'share',
        run: () => {
          void copyTextToClipboard(new URL(href, window.location.origin).toString()).then((ok) =>
            env.notify(ok ? 'Replay link copied' : 'Could not reach the clipboard'),
          );
        },
      },
    );
  }
  return actions;
}

export const ANIMATION_NODE: IdeaNodeKindModule = {
  kind: 'animation',
  label: 'Animation',
  icon: FilmIcon,
  size: ANIMATION_CARD_SIZE,
  minSize: { width: 440, height: 480 },
  Body: AnimationBody,
  Badge: AnimationBadge,
  Settings: AnimationSettings,
  actions: animationActions,
  edit: 'none',
  href: animationHref,
  summary: (note) => {
    const item = note.referenceId ? getLiveCatalog().getItem(note.referenceId) : undefined;
    const animations = item ? listProblemAnimations(item) : [];
    const variant = animations.find((entry) => entry.id === resolveAnimationId(note, animations));
    return [item ? `${item.title} replay` : 'Replay', variant?.variant ?? '']
      .filter(Boolean)
      .join(' · ');
  },
  skin: () => 'notebook',
};
