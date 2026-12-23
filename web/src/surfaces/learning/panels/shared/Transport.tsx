import type { KeyboardEvent } from 'react';
import {
  BookmarkIcon,
  BookmarkPlusIcon,
  CircleDotIcon,
  GaugeIcon,
  ListOrderedIcon,
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  RewindIcon,
  RotateCcwIcon,
  SkipBackIcon,
  SkipForwardIcon,
  Volume2Icon,
  VolumeXIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { nodeIconGlyph, nodeText, RADIUS_CTRL } from '@linearbits/design/ui/typography';
import { useCanvasFrame, useCanvasStatic } from '@/surfaces/collaboration/canvas/CanvasContext';
import { useWorkspaceAppearance } from '@/store/workspace';
import { useNarrationEnabled } from '@/hooks/useNarration';
import { cn } from '@/lib/utils/cn';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { CHROME_BTN } from '../../../../shell/chromeMetrics';
import { moveToneChipClass } from './frameChips';
import { useDesignHybridHidesTransport } from '@/shell/design/designHybridState';
import {
  TRANSPORT_KEYBOARD_HINT,
  isTransportSpaceActivator,
  resolveTransportKeyAction,
} from '@/lib/canvas/transportKeyboard';
import { FrameCommentsBlock } from './FrameCommentsBlock';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import {
  isClassroomModeEnabled,
  isPlaybackReadOnly,
  prefsFromCollabRuntime,
} from '@/surfaces/collaboration/collab/classroomMode';

const SPEEDS = [0.25, 0.5, 1, 1.5, 2, 4];

export function Transport() {
  const { player, frame } = useCanvasFrame();
  const { plugin } = useCanvasStatic();
  const { tweaks, toggleTweak } = useWorkspaceAppearance();
  const collab = useCanvasCollabOptional();
  const hybridHidesTransport = useDesignHybridHidesTransport(plugin.meta.designHybrid);
  const narrationEnabled = useNarrationEnabled();
  if (plugin.meta.static || hybridHidesTransport) return null;

  const classroomOn = isClassroomModeEnabled({
    hasHost: !!collab?.isHost || !!collab?.isCollaborating,
    isCollaborating: !!collab?.isCollaborating,
  });
  const playbackLocked =
    classroomOn &&
    isPlaybackReadOnly(
      prefsFromCollabRuntime({
        isHost: !!collab?.isHost,
        hostFollow: !!collab?.session?.interviewRuntime?.hostFollow,
        hostFrameFollow: !!collab?.session?.interviewRuntime?.hostFrameFollow,
      }),
    );

  const bookmarked = player.bookmarks.has(player.index);
  const hasBreakpoint = player.breakpoints.has(player.index);
  const frameType = frame.move?.type ?? 'frame';
  const frameToneClass = moveToneChipClass(frame.move?.tone);
  const playBadge = player.isPlaying
    ? 'text-good border-good/60 bg-goodbg/30'
    : 'text-ink3 border-edge/65 bg-panel2/80';
  const toggleBookmark = () => {
    if (bookmarked) player.removeBookmark(player.index);
    else player.setBookmark(player.index, frame.move.note);
  };
  const btn = `transport-icon-btn nodrag grid ${CHROME_BTN} place-items-center p-1 text-ink2 transition-colors enabled:hover:bg-panel2 enabled:hover:text-ink disabled:opacity-30 ${RADIUS_CTRL}`;
  const { loopStart, loopEnd } = player;
  const looping = loopStart !== null || loopEnd !== null;

  const setA = () => {
    if (playbackLocked) return;
    player.setLoopStart(player.index);
    if (loopEnd !== null && loopEnd < player.index) player.setLoopEnd(null);
  };
  const setB = () => {
    if (playbackLocked) return;
    player.setLoopEnd(player.index);
    if (loopStart !== null && loopStart > player.index) player.setLoopStart(null);
  };
  const scrubMax = Math.max(player.total - 1, 0);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (isEditableTarget(e.target) || playbackLocked) return;
    const action = resolveTransportKeyAction(e.key, {
      spaceOnActivator: isTransportSpaceActivator(e.target),
    });
    if (action === 'none') return;
    e.preventDefault();
    e.stopPropagation();
    switch (action) {
      case 'prev':
        player.prev();
        break;
      case 'next':
        player.next();
        break;
      case 'toggle-play':
        player.togglePlay();
        break;
      case 'first':
        player.goTo(0);
        break;
      case 'last':
        player.goTo(player.total - 1);
        break;
    }
  };

  return (
    <div
      className="transport-panel flex flex-col gap-2 outline-none focus-visible:ring-1 focus-visible:ring-accent/50"
      role="toolbar"
      tabIndex={0}
      aria-label={`Playback transport. ${TRANSPORT_KEYBOARD_HINT}`}
      data-transport=""
      onKeyDown={onKeyDown}
    >
      <div className="transport-primary-row flex items-center gap-1">
        <button
          tabIndex={0}
          onClick={player.prev}
          disabled={playbackLocked || player.index === 0 || scrubMax === 0}
          className={btn}
          aria-label="previous move"
        >
          <SkipBackIcon className={nodeIconGlyph} />
        </button>
        <Tooltip label={player.reversed ? 'playing backward' : 'play backward'}>
          <button
            tabIndex={playbackLocked ? -1 : 0}
            onClick={player.toggleReverse}
            disabled={playbackLocked}
            className={cn(
              `transport-icon-btn nodrag grid ${CHROME_BTN} place-items-center p-1 transition-colors enabled:hover:bg-panel2 ${RADIUS_CTRL}`,
              player.reversed ? 'text-accent' : 'text-ink2 hover:text-ink',
            )}
            // A control is named for what it DOES. "playing backward" described
            // the current state, so the button announced itself as a status.
            aria-label={player.reversed ? 'Play forward' : 'Play backward'}
          >
            <RewindIcon className={nodeIconGlyph} />
          </button>
        </Tooltip>
        <button
          tabIndex={playbackLocked ? -1 : 0}
          onClick={player.togglePlay}
          disabled={playbackLocked}
          className={cn(
            `transport-icon-btn transport-play-btn nodrag grid ${CHROME_BTN} place-items-center p-1 transition-colors ${RADIUS_CTRL}`,
            player.isPlaying ? 'text-ink3 hover:bg-panel2 hover:text-ink' : 'bg-accent text-ink',
          )}
          aria-label={player.isPlaying ? 'pause' : 'play'}
        >
          {player.isPlaying ? (
            <PauseIcon className={nodeIconGlyph} />
          ) : (
            <PlayIcon className={nodeIconGlyph} />
          )}
        </button>
        <button
          tabIndex={0}
          onClick={player.next}
          disabled={playbackLocked || player.index === player.total - 1 || scrubMax === 0}
          className={btn}
          aria-label="next move"
        >
          <SkipForwardIcon className={nodeIconGlyph} />
        </button>
        <button
          tabIndex={playbackLocked ? -1 : 0}
          onClick={player.reset}
          disabled={playbackLocked}
          className={btn}
          aria-label="reset"
        >
          <RotateCcwIcon className={nodeIconGlyph} />
        </button>
        <span className={cn('transport-frame-count ml-1 font-mono text-ink3', nodeText.xs)}>
          {player.index + 1}/{player.total}
        </span>
        <div className="flex-1" />
        <Tooltip
          label={
            hasBreakpoint ? 'clear breakpoint on this frame' : 'breakpoint — pause when reached'
          }
        >
          <button
            tabIndex={0}
            onClick={() => player.toggleBreakpoint(player.index)}
            className={cn(
              `transport-icon-btn nodrag grid ${CHROME_BTN} place-items-center p-1 transition-colors hover:bg-panel2 ${RADIUS_CTRL}`,
              hasBreakpoint ? 'text-warn' : 'text-ink3',
            )}
            aria-label={
              hasBreakpoint ? 'clear breakpoint on this frame' : 'breakpoint — pause when reached'
            }
            aria-pressed={hasBreakpoint}
          >
            <CircleDotIcon className={cn(nodeIconGlyph, hasBreakpoint && 'fill-current')} />
          </button>
        </Tooltip>
        <Tooltip label={bookmarked ? 'remove bookmark' : 'bookmark this frame'}>
          <button
            tabIndex={0}
            onClick={toggleBookmark}
            className={cn(
              `transport-icon-btn nodrag grid ${CHROME_BTN} place-items-center p-1 transition-colors hover:bg-panel2 ${RADIUS_CTRL}`,
              bookmarked ? 'text-accent' : 'text-ink3',
            )}
            aria-label={bookmarked ? 'remove bookmark' : 'bookmark this frame'}
          >
            {bookmarked ? (
              <BookmarkIcon className={cn(nodeIconGlyph, 'fill-current')} />
            ) : (
              <BookmarkPlusIcon className={nodeIconGlyph} />
            )}
          </button>
        </Tooltip>
        {narrationEnabled ? (
          <Tooltip label={tweaks.narrate ? 'mute narration' : 'narrate captions'}>
            <button
              tabIndex={0}
              onClick={() => toggleTweak('narrate')}
              className={cn(
                `transport-icon-btn nodrag grid ${CHROME_BTN} place-items-center p-1 transition-colors hover:bg-panel2 ${RADIUS_CTRL}`,
                tweaks.narrate ? 'text-accent' : 'text-ink3',
              )}
              aria-label={tweaks.narrate ? 'mute narration' : 'narrate captions'}
            >
              {tweaks.narrate ? (
                <Volume2Icon className={nodeIconGlyph} />
              ) : (
                <VolumeXIcon className={nodeIconGlyph} />
              )}
            </button>
          </Tooltip>
        ) : null}
        <Tooltip label={tweaks.moveLog ? 'hide moves' : 'show moves'}>
          <button
            tabIndex={0}
            onClick={() => toggleTweak('moveLog')}
            className={cn(
              `transport-icon-btn nodrag grid ${CHROME_BTN} place-items-center p-1 transition-colors hover:bg-panel2 ${RADIUS_CTRL}`,
              tweaks.moveLog ? 'text-accent' : 'text-ink3',
            )}
            aria-label={tweaks.moveLog ? 'hide moves' : 'show moves'}
          >
            <ListOrderedIcon className={nodeIconGlyph} />
          </button>
        </Tooltip>
      </div>

      <div className="transport-status-row flex items-center gap-1.5 text-[length:var(--fs-tight)] text-ink3">
        <span className={cn('transport-badge shrink-0 rounded-full px-2 py-0.5', playBadge)}>
          {player.isPlaying ? 'Playing' : 'Paused'}
        </span>
        <span
          className={cn('transport-badge shrink-0 rounded-full border px-2 py-0.5', frameToneClass)}
        >
          {frameType}
        </span>
        {looping && (
          <span className="transport-badge shrink-0 rounded-full border border-edge/70 bg-panel2 px-2 py-0.5 text-ink3">
            Loop {loopStart !== null ? `A:${loopStart + 1}` : 'A:—'} to{' '}
            {loopEnd !== null ? `B:${loopEnd + 1}` : 'B:—'}
          </span>
        )}
        {hasBreakpoint && (
          <span className="transport-badge shrink-0 rounded-full border border-warn/60 bg-warnbg/40 px-2 py-0.5 text-warn">
            Breakpoint
          </span>
        )}
        <div className="flex-1" />
        {player.speed !== 1 && (
          <span className="transport-badge shrink-0 rounded-full border border-edge px-2 py-0.5 text-ink2">
            {player.speed}×
          </span>
        )}
        {bookmarked && (
          <span className="transport-badge shrink-0 rounded-full border border-accent bg-accentbg px-2 py-0.5 text-accent">
            Bookmarked
          </span>
        )}
      </div>

      <input
        type="range"
        min={0}
        max={scrubMax}
        value={player.index}
        onChange={(e) => player.goTo(Number(e.target.value))}
        disabled={playbackLocked || scrubMax === 0}
        className="transport-scrubber nodrag h-1.5 w-full cursor-pointer appearance-none rounded-full bg-panel2 accent-[var(--accent)] disabled:opacity-35"
        aria-label="scrubber"
        aria-valuemin={0}
        aria-valuemax={scrubMax}
        aria-valuenow={player.index}
        aria-valuetext={`Frame ${player.index + 1} of ${player.total}`}
      />

      {playbackLocked && (
        <p className={cn('text-ink3', nodeText.xs)}>
          Instructor drives playback — scrubber is read-only.
        </p>
      )}

      <FrameCommentsBlock />

      <div className="transport-loop-row flex items-center gap-1.5">
        <GaugeIcon className={cn(nodeIconGlyph, 'text-ink3')} />
        <select
          value={player.speed}
          onChange={(e) => player.setSpeed(Number(e.target.value))}
          disabled={playbackLocked}
          className={cn(
            `transport-speed-select nodrag border border-edge bg-panel2 px-1 py-0.5 text-ink outline-none focus:border-accent ${RADIUS_CTRL}`,
            nodeText.xs,
          )}
          aria-label="playback speed"
        >
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
        <div className="flex-1" />
        <RepeatIcon className={cn(nodeIconGlyph, looping ? 'text-accent' : 'text-ink3')} />
        <Tooltip label="set loop start (A)">
          <button
            tabIndex={0}
            onClick={setA}
            className={cn(
              `transport-loop-btn nodrag px-1 py-0.5 text-ink2 hover:bg-panel2 ${RADIUS_CTRL}`,
              nodeText.xs,
            )}
            aria-label="set loop start (A)"
          >
            A{loopStart !== null ? `:${loopStart + 1}` : ''}
          </button>
        </Tooltip>
        <Tooltip label="set loop end (B)">
          <button
            tabIndex={0}
            onClick={setB}
            className={cn(
              `transport-loop-btn nodrag px-1 py-0.5 text-ink2 hover:bg-panel2 ${RADIUS_CTRL}`,
              nodeText.xs,
            )}
            aria-label="set loop end (B)"
          >
            B{loopEnd !== null ? `:${loopEnd + 1}` : ''}
          </button>
        </Tooltip>
        {looping && (
          <Tooltip label="clear loop">
            <button
              tabIndex={0}
              onClick={player.clearLoop}
              className={cn(
                `transport-loop-btn nodrag px-1 py-0.5 text-bad hover:bg-badbg ${RADIUS_CTRL}`,
                nodeText.xs,
              )}
              aria-label="clear loop"
            >
              ✕
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  );
}
