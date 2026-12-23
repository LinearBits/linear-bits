import {
  SkipBackIcon,
  SkipForwardIcon,
  PlayIcon,
  PauseIcon,
  RewindIcon,
  RotateCcwIcon,
  NotebookTextIcon,
  ImageDownIcon,
  FilmIcon,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useWorkspaceChrome } from '@/store/workspace';
import { useCanvasFrame, useCanvasStatic } from '../CanvasContext';
import { captureElementPng, exportRunSnapshot } from '@/lib/export';
import { decodeExportBitmap } from '@/lib/export/gifSnapshot';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  downloadMp4Blob,
  exportRunAsMp4,
  isMp4ExportAvailable,
  waitForExportPaint,
} from '@/lib/export/mp4Export';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { CHROME_BTN } from '../../../../shell/chromeMetrics';
import { ChromeHint } from '../../../../shell/chromeUi';
import { HudBtn } from './CanvasTools';
import { useDesignHybridHidesTransport } from '@/shell/design/designHybridState';
import {
  TRANSPORT_KEYBOARD_HINT,
  isTransportSpaceActivator,
  resolveTransportKeyAction,
} from '@/lib/canvas/transportKeyboard';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import {
  isClassroomModeEnabled,
  isPlaybackReadOnly,
  prefsFromCollabRuntime,
} from '@/surfaces/collaboration/collab/classroomMode';
import { FrameCommentsBlockSlot } from '@/components/shared/surfaceSlots';

const icon = 'h-2.5 w-2.5';

function vizTarget(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>('[data-panel-kind="workbench"]') ??
    document.querySelector<HTMLElement>('.react-flow__viewport') ??
    document.querySelector<HTMLElement>('.algo-canvas')
  );
}

export function TransportBar({
  className,
  compact,
  minimal,
  vertical,
}: {
  className?: string;
  compact?: boolean;
  minimal?: boolean;
  vertical?: boolean;
}) {
  const { frames, player } = useCanvasFrame();
  const { item, plugin } = useCanvasStatic();
  const { setTracePreviewOpen } = useWorkspaceChrome();
  const collab = useCanvasCollabOptional();
  const [exportError, setExportError] = useState<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const stepLabel = frames.length ? `${player.index + 1}/${frames.length}` : '0/0';

  useEffect(
    () => () => {
      const controller = exportAbortRef.current;
      exportAbortRef.current = null;
      controller?.abort();
    },
    [],
  );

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

  const onTransportKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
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
    },
    [player, playbackLocked],
  );

  const onExportSnapshot = useCallback(async () => {
    setExportError(null);
    const target = vizTarget();
    if (!target) return;
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    const slug = item.title.replace(/[^\w.-]+/g, '-').toLowerCase() || 'frame';
    try {
      await exportRunSnapshot(target, 'gif', {
        filename: `${slug}-step-${player.index + 1}`,
        backgroundColor:
          getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#061615',
        signal: controller.signal,
      });
    } catch (err) {
      if (!controller.signal.aborted) {
        reportCrash(err, { where: 'canvas-export-gif' });
        setExportError('GIF export failed');
      }
    } finally {
      if (exportAbortRef.current === controller) exportAbortRef.current = null;
    }
  }, [item.title, player.index]);

  const runtime = useAppRuntime();
  const onExportMp4 = useCallback(async () => {
    setExportError(null);
    if (!isMp4ExportAvailable(runtime)) {
      setExportError('Video export needs MediaRecorder — use GIF instead.');
      return;
    }
    const target = vizTarget();
    if (!target || frames.length === 0) return;
    const exportTarget = target;
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    const slug = item.title.replace(/[^\w.-]+/g, '-').toLowerCase() || 'run';
    const start = player.index;
    try {
      const bg =
        getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#061615';
      const maxFrames = Math.min(frames.length, 48);
      async function* captureFrames(): AsyncGenerator<ImageBitmap> {
        for (let i = 0; i < maxFrames; i += 1) {
          controller.signal.throwIfAborted();
          player.goTo(i);
          await waitForExportPaint(controller.signal);
          const png = await captureElementPng(exportTarget, {
            backgroundColor: bg,
            pixelRatio: 1,
            signal: controller.signal,
          });
          const bitmap = await decodeExportBitmap(png, controller.signal);
          if (controller.signal.aborted) {
            bitmap.close();
            controller.signal.throwIfAborted();
          }
          yield bitmap;
        }
      }
      const blob = await exportRunAsMp4({
        frames: captureFrames(),
        fps: 6,
        signal: controller.signal,
        closeFrames: true,
        runtime,
      });
      downloadMp4Blob(blob, `${slug}-run`);
    } catch (err) {
      if (!controller.signal.aborted) {
        reportCrash(err, { where: 'canvas-export-mp4' });
        setExportError('Video export failed — try a shorter clip');
      }
    } finally {
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
        player.goTo(start);
      }
    }
  }, [frames.length, item.title, player, runtime]);

  const hybridHidesTransport = useDesignHybridHidesTransport(plugin.meta.designHybrid);
  if (plugin.meta.static || hybridHidesTransport) return null;

  const stepBackButton = (disableAtBoundary = false) => (
    <HudBtn
      nodrag
      variant="solid"
      onClick={player.prev}
      title="Step back"
      disabled={playbackLocked || (disableAtBoundary && player.index <= 0)}
    >
      <SkipBackIcon className={icon} aria-hidden />
    </HudBtn>
  );

  const playButton = (
    <Tooltip label={player.isPlaying ? 'Pause (Space)' : 'Play (Space)'}>
      <button
        tabIndex={playbackLocked ? -1 : 0}
        type="button"
        onClick={player.togglePlay}
        disabled={playbackLocked}
        aria-label={player.isPlaying ? 'Pause playback (Space)' : 'Play playback (Space)'}
        aria-pressed={player.isPlaying}
        className={cn(
          'transport-bar__play nodrag grid place-items-center rounded-full bg-accent text-[var(--accent-contrast)] shadow-theme-sm transition hover:scale-105 hover:shadow-theme-md active:scale-95 active:translate-y-px motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100 motion-reduce:active:translate-y-0 disabled:opacity-40',
          CHROME_BTN,
        )}
      >
        {player.isPlaying ? (
          <PauseIcon className={icon} aria-hidden />
        ) : (
          <PlayIcon className={icon} aria-hidden />
        )}
      </button>
    </Tooltip>
  );

  const stepForwardButton = (disableAtBoundary = false) => (
    <HudBtn
      nodrag
      variant="solid"
      onClick={player.next}
      title="Step forward"
      disabled={playbackLocked || (disableAtBoundary && player.index >= player.total - 1)}
    >
      <SkipForwardIcon className={icon} aria-hidden />
    </HudBtn>
  );

  const transportBtns = (
    <>
      <HudBtn
        nodrag
        variant="solid"
        onClick={player.reset}
        title="Reset to start"
        disabled={playbackLocked}
      >
        <RewindIcon className={icon} aria-hidden />
      </HudBtn>
      {stepBackButton()}
      {playButton}
      {stepForwardButton()}
      <HudBtn
        nodrag
        variant="solid"
        onClick={() => player.goTo(player.total - 1)}
        title="Jump to end"
        disabled={playbackLocked}
      >
        <RotateCcwIcon className={cn(icon, 'rotate-180')} aria-hidden />
      </HudBtn>
    </>
  );

  const minimalTransportBtns = (
    <>
      {stepBackButton(true)}
      {playButton}
      {stepForwardButton(true)}
    </>
  );

  const speedControl = (
    <label
      className={cn(
        'transport-bar__speed nodrag flex px-0.5',
        vertical ? 'flex-col items-center gap-1' : 'items-center gap-0.5',
      )}
    >
      <span className="sr-only">Playback speed</span>
      <ChromeHint mono className="text-ink3" aria-hidden>
        {player.speed.toFixed(1)}×
      </ChromeHint>
      <input
        type="range"
        min={0.25}
        max={4}
        step={0.25}
        value={player.speed}
        disabled={playbackLocked}
        onChange={(e) => player.setSpeed(Number(e.target.value))}
        aria-valuemin={0.25}
        aria-valuemax={4}
        aria-valuenow={player.speed}
        aria-valuetext={`${player.speed.toFixed(1)} times speed`}
        aria-label="Playback speed"
        className={cn(
          'transport-bar__range cursor-pointer accent-[var(--accent)] disabled:opacity-40',
          vertical ? 'h-12 w-1 appearance-none rounded-full bg-panel2' : 'h-0.5',
          !vertical && (compact ? 'w-8' : 'w-10'),
        )}
      />
    </label>
  );

  const stepCounter = (
    <ChromeHint
      mono
      className="transport-bar__counter px-0.5 text-ink2"
      aria-live="polite"
      aria-atomic="true"
    >
      {stepLabel}
    </ChromeHint>
  );

  const minimalStepCounter = (
    <ChromeHint
      mono
      className="transport-bar__counter px-0.5 text-ink2"
      aria-live="polite"
      aria-atomic="true"
    >
      {frames.length
        ? `${String(player.index + 1).padStart(2, '0')} / ${String(frames.length).padStart(2, '0')}`
        : '00 / 00'}
    </ChromeHint>
  );

  const scrubber = frames.length > 1 && (
    <input
      type="range"
      min={0}
      max={Math.max(frames.length - 1, 0)}
      value={player.index}
      disabled={playbackLocked}
      onChange={(e) => player.goTo(Number(e.target.value))}
      aria-label="Scrub timeline"
      aria-valuemin={0}
      aria-valuemax={Math.max(frames.length - 1, 0)}
      aria-valuenow={player.index}
      aria-valuetext={`Frame ${player.index + 1} of ${frames.length}`}
      className={cn(
        'transport-bar__scrubber nodrag h-1 w-full cursor-pointer appearance-none rounded-full bg-panel2 accent-[var(--accent)] disabled:opacity-40',
        vertical ? 'mt-1' : '',
      )}
    />
  );

  const traceBtn = (
    <HudBtn
      nodrag
      variant="solid"
      onClick={() => setTracePreviewOpen(true)}
      title="Generated trace preview"
    >
      <NotebookTextIcon className={icon} aria-hidden />
    </HudBtn>
  );

  const exportBtn = (
    <HudBtn
      nodrag
      variant="solid"
      onClick={() => void onExportSnapshot()}
      title="Export current frame as GIF"
    >
      <ImageDownIcon className={icon} aria-hidden />
    </HudBtn>
  );

  const mp4Btn = (
    <HudBtn
      nodrag
      variant="solid"
      onClick={() => void onExportMp4()}
      title={
        isMp4ExportAvailable(runtime)
          ? 'Export run as video (WebM/MP4)'
          : 'Video export unavailable — MediaRecorder missing'
      }
    >
      <FilmIcon className={icon} aria-hidden />
    </HudBtn>
  );

  const toolbarProps = {
    role: 'toolbar' as const,
    tabIndex: 0,
    'aria-label': `Visualization transport. ${TRANSPORT_KEYBOARD_HINT}`,
    'data-transport': '',
    onKeyDown: onTransportKeyDown,
  };

  const exportErr = exportError ? (
    <ChromeHint className="px-1 text-bad" aria-live="polite">
      {exportError}
    </ChromeHint>
  ) : null;

  if (minimal) {
    return (
      <div
        {...toolbarProps}
        className={cn(
          'transport-bar transport-bar--minimal flex min-w-0 items-center gap-2 outline-none focus-visible:ring-1 focus-visible:ring-accent/50',
          className,
        )}
      >
        {minimalTransportBtns}
        {scrubber}
        {minimalStepCounter}
      </div>
    );
  }

  if (vertical) {
    return (
      <div
        {...toolbarProps}
        className={cn(
          'transport-bar transport-bar--vertical flex flex-col items-center gap-[var(--gap)] py-[var(--pad)] outline-none focus-visible:ring-1 focus-visible:ring-accent/50',
          className,
        )}
      >
        {transportBtns}
        <span className="my-[var(--gap)] h-px w-full bg-edge" aria-hidden />
        {!compact && speedControl}
        {!compact && scrubber}
        {!compact && stepCounter}
        {!compact && <FrameCommentsBlockSlot className="w-full px-1" />}
        {traceBtn}
        {exportBtn}
        {mp4Btn}
        {exportErr}
      </div>
    );
  }

  if (compact) {
    return (
      <div
        {...toolbarProps}
        className={cn(
          'transport-bar transport-bar--compact flex min-h-[var(--row)] w-full flex-col gap-1 rounded-2xl border border-edge bg-[var(--surface-glass)] px-[var(--gap)] py-1 shadow-theme-md backdrop-blur-xl outline-none focus-visible:ring-1 focus-visible:ring-accent/50',
          className,
        )}
      >
        <div className="flex items-center justify-center gap-[var(--gap)]">
          {transportBtns}
          {traceBtn}
          {exportBtn}
          {mp4Btn}
        </div>
        {scrubber}
        <FrameCommentsBlockSlot />
        {exportErr}
      </div>
    );
  }

  return (
    <div
      {...toolbarProps}
      className={cn(
        'transport-bar flex min-h-[var(--row)] flex-col gap-1 rounded-full border border-edge bg-[var(--surface-glass)] px-2 py-1 shadow-theme-lg backdrop-blur-xl outline-none focus-visible:ring-1 focus-visible:ring-accent/50',
        className,
      )}
    >
      <div className="flex items-center gap-[var(--gap)]">
        {transportBtns}
        <span className="mx-0.5 h-3 w-px bg-edge" aria-hidden />
        {speedControl}
        <span className="mx-0.5 h-3 w-px bg-edge" aria-hidden />
        {stepCounter}
        {traceBtn}
        {exportBtn}
        {mp4Btn}
      </div>
      {scrubber}
      <FrameCommentsBlockSlot className="px-1" />
      {exportErr}
    </div>
  );
}
