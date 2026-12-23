/**
 * Transport record cluster — one Record button for the whole session.
 * Recording captures the HOST microphone (never the candidate) and drives the
 * beat timeline underneath, so markers, notes, and audio share one clock.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CircleIcon,
  DownloadIcon,
  FlagIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
  SquareIcon,
  Trash2Icon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useAuthOptional } from '@/platform/session/authContext';
import { chromeText } from '@/shell/chromeUi';
import { realtimeIdentityEpoch } from '@/surfaces/collaboration/collab/realtimeIdentityEpoch';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { StudioMetaLabel } from '@/shell/studioPrimitives';
import { ConsolePopover } from './overlays';
import { useFeatureEnabled } from './consoleConfig';
import { useClockTick } from './TransportClock';
import {
  currentBeatSeconds,
  getTimelineEvents,
  recordEvent,
  startRecording,
  stopRecording,
  useTimelineRecording,
} from './sessionTimeline';
import { useStudioSessionActions, useStudioSessionData } from './StudioSessionProvider';
import {
  clearRecorderError,
  discardTake,
  discardTakeIfEndedAt,
  disposeAudioRecorder,
  fmtRecClock,
  listMicrophones,
  pauseAudioRecording,
  recorderSupported,
  resumeAudioRecording,
  setRecorderDevice,
  startAudioRecording,
  stopAudioRecording,
  takeFilename,
  useRecorderDeviceId,
  useRecorderElapsedSec,
  useRecorderError,
  useRecorderLevel,
  useRecorderStatus,
  useRecorderTake,
} from './recording/audioRecorder';
import {
  deleteTake,
  discardFailedTake,
  ensureFailedTakeUrl,
  ensureTakeUrl,
  getFailedRecordingTakes,
  loadMoreRecordingTakes,
  recordingLibrarySupported,
  retryFailedTake,
  saveTake,
  setRecordingScope,
  setTakePlaybackActive,
  triggerDownload,
  useRecordingLibraryHasMore,
  useFailedRecordingTakes,
  useSavedTakes,
} from './recording/recordingLibrary';

/** Compact timestamp for a saved take, e.g. "Jul 15, 2:14 PM". */
function fmtTakeTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

/** Rooms whose host confirmed telling the candidate before the first take. */
const consentConfirmedRooms = new Set<string>();

const ACTION =
  'inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-theme border border-border bg-secondary font-medium text-ink2 transition-colors hover:bg-muted hover:text-ink disabled:opacity-40';

/**
 * Subscribes to the level itself rather than taking it as a prop: the level
 * moves ~8x a second, and this is the only thing on the page that shows it.
 */
function LevelMeter({ active }: { active: boolean }) {
  const level = useRecorderLevel();
  return (
    <div
      className="flex h-8 items-end gap-[3px] rounded-theme border border-border bg-secondary px-2 py-1.5"
      role="img"
      aria-label={active ? 'Microphone level' : 'Microphone idle'}
    >
      {Array.from({ length: 12 }, (_, i) => {
        const on = active && level * 12 >= i + 0.5;
        return (
          <span
            key={i}
            className={cn('w-[3px] rounded-full transition-all duration-100', on ? '' : 'bg-edge')}
            style={{
              height: `${28 + i * 6}%`,
              background: on ? (i > 8 ? 'var(--warn)' : 'var(--good)') : undefined,
            }}
          />
        );
      })}
    </div>
  );
}

function SavedTakeAudio({
  id,
  url,
  onStart,
  onStop,
}: {
  id: string;
  url: string;
  onStart: (audio: HTMLAudioElement) => void;
  onStop: (audio: HTMLAudioElement) => void;
}) {
  const activeAudio = useRef<HTMLAudioElement | null>(null);
  useEffect(
    () => () => {
      setTakePlaybackActive(id, false);
      if (activeAudio.current) onStop(activeAudio.current);
    },
    [id, onStop],
  );
  const stop = (audio: HTMLAudioElement) => {
    setTakePlaybackActive(id, false);
    if (activeAudio.current === audio) activeAudio.current = null;
    onStop(audio);
  };
  if (!url) {
    return (
      <button
        tabIndex={0}
        type="button"
        onClick={() => void ensureTakeUrl(id)}
        className={cn(ACTION, 'w-full', chromeText.xs)}
      >
        Load audio
      </button>
    );
  }
  return (
    <audio
      controls
      src={url}
      className="h-8 w-full"
      preload="none"
      onPlay={(event) => {
        activeAudio.current = event.currentTarget;
        onStart(event.currentTarget);
        setTakePlaybackActive(id, true);
      }}
      onPause={(event) => stop(event.currentTarget)}
      onEnded={(event) => stop(event.currentTarget)}
    />
  );
}

function FailedTakeAudio({ id, url }: { id: string; url: string }) {
  useEffect(() => {
    if (!url) ensureFailedTakeUrl(id);
  }, [id, url]);
  return <audio controls src={url || undefined} className="h-8 w-full" preload="metadata" />;
}

/**
 * The ticking take/beat clock as a leaf: reading `elapsedSec` (or the beat tick)
 * in RecordMenu re-rendered the whole menu, saved-takes list included, per tick.
 */
function RecElapsedClock({ source }: { source: 'audio' | 'beats' }) {
  const elapsedSec = useRecorderElapsedSec();
  // Beats-only mode has no per-tick recorder clock, so drive one here — otherwise
  // the transport chip freezes on the last beat's timestamp between events.
  useClockTick(source === 'beats');
  return <>{fmtRecClock(source === 'audio' ? elapsedSec : currentBeatSeconds())}</>;
}

export function RecordMenu() {
  const rec = {
    status: useRecorderStatus(),
    take: useRecorderTake(),
    deviceId: useRecorderDeviceId(),
    error: useRecorderError(),
  };
  const beatsRecording = useTimelineRecording();
  const { sessionId: liveSessionId } = useStudioSessionActions();
  const { brief } = useStudioSessionData();
  const auth = useAuthOptional();
  const audioEnabled = useFeatureEnabled('audioRecording');
  const libraryEnabled = useFeatureEnabled('recordingLibrary');
  const savedTakes = useSavedTakes();
  const failedTakes = useFailedRecordingTakes();
  const hasMoreSavedTakes = useRecordingLibraryHasMore();
  const [open, setOpen] = useState(false);
  const activeSavedAudio = useRef<HTMLAudioElement | null>(null);
  const onSavedStart = useCallback((audio: HTMLAudioElement) => {
    if (activeSavedAudio.current && activeSavedAudio.current !== audio) {
      activeSavedAudio.current.pause();
    }
    activeSavedAudio.current = audio;
  }, []);
  const onSavedStop = useCallback((audio: HTMLAudioElement) => {
    if (activeSavedAudio.current === audio) activeSavedAudio.current = null;
  }, []);
  const [mics, setMics] = useState<{ deviceId: string; label: string }[]>([]);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [consentPending, setConsentPending] = useState(false);

  const audioActive = rec.status === 'recording' || rec.status === 'paused';
  const collab = useCanvasCollabOptional();
  const liveRoom =
    collab?.isCollaborating && collab.isHost && collab.session.kind === 'interview'
      ? collab.room
      : null;
  const patchRuntime = collab?.patchInterviewRuntime;
  // Guests see a REC badge while the host's mic is live.
  useEffect(() => {
    if (!liveRoom || !patchRuntime) return;
    patchRuntime((r) => (!!r.recording === audioActive ? r : { ...r, recording: audioActive }));
  }, [liveRoom, patchRuntime, audioActive]);
  const startMic = () => {
    setConsentPending(false);
    clearRecorderError();
    void startAudioRecording().then((ok) => ok && setOpen(false));
  };
  const anyRecording = audioActive || beatsRecording;
  const beatsOnly = beatsRecording && !audioActive;

  const sessionId = liveSessionId ?? null;
  const identityEpoch = auth
    ? realtimeIdentityEpoch({
        userId: auth.userId,
        isAnonymous: auth.isAnonymous,
        impersonating: auth.impersonating,
      })
    : 'providerless';
  const recordingScopeKey = sessionId ? `${identityEpoch}\u0000${sessionId}` : null;
  const recordingScopeKeyRef = useRef(recordingScopeKey);
  recordingScopeKeyRef.current = recordingScopeKey;
  const libraryReady = libraryEnabled && recordingLibrarySupported();
  const currentSaved = !!rec.take && savedTakes.some((t) => t.createdAt === rec.take!.endedAt);
  const currentFailed =
    !!rec.take &&
    failedTakes.some(
      (t) => t.createdAt === rec.take!.endedAt && (!sessionId || t.sessionId === sessionId),
    );
  const showLastTake = !!rec.take && !audioActive && !currentSaved && !currentFailed;
  const recordingBudgetBlocked = failedTakes.length > 0 || rec.take != null;

  useEffect(() => {
    if (!open || !audioEnabled) return;
    let current = true;
    void listMicrophones()
      .then((list) => {
        if (current) setMics(list);
      })
      .catch(() => {
        if (current) setMics([]);
      });
    return () => {
      current = false;
    };
  }, [open, audioEnabled]);

  // Point the library at the live session (or clear it) so saved takes are
  // scoped per interview. Scope only: prep → live flips `sessionId` from null
  // to an id, and disposing the recorder here killed a mic rehearsal in flight.
  useEffect(() => {
    setLibraryError(null);
    setOpen(false);
    setRecordingScope(libraryReady && sessionId ? { sessionId, identityEpoch } : null);
  }, [identityEpoch, libraryReady, sessionId]);

  // The recorder belongs to one identity: tear it down when the account
  // changes or the transport unmounts, never on a session or library flip.
  useEffect(() => () => disposeAudioRecorder(), [identityEpoch]);
  useEffect(() => () => setRecordingScope(null), []);

  // Persist each finished take once (best-effort — the blob-URL take remains as
  // a fallback until it lands in the library).
  const savedEndedAtRef = useRef<number | null>(null);
  useEffect(() => {
    const t = rec.take;
    if (!t || !libraryReady || !sessionId) return;
    if (savedEndedAtRef.current === t.endedAt) return;
    savedEndedAtRef.current = t.endedAt;
    let activeScope = true;
    void saveTake({
      sessionId,
      identityEpoch,
      blob: t.blob,
      mimeType: t.mimeType,
      sizeBytes: t.sizeBytes,
      durationSec: t.durationSec,
      beatOffsetSec: t.beatOffsetSec,
      createdAt: t.endedAt,
    }).then((saved) => {
      if (!activeScope) return;
      if (saved) {
        discardTakeIfEndedAt(t.endedAt);
        return;
      }
      const retained = getFailedRecordingTakes().some(
        (take) => take.sessionId === sessionId && take.createdAt === t.endedAt,
      );
      setLibraryError(
        retained
          ? 'This take could not be saved. Retry, download it, or discard it.'
          : 'This take could not enter recovery memory. Download it before leaving or discard it.',
      );
      setOpen(true);
    });
    return () => {
      activeScope = false;
    };
  }, [rec.take, identityEpoch, libraryReady, sessionId]);

  const dropMarker = () => {
    const markers = getTimelineEvents().filter((e) => e.kind === 'marker').length;
    recordEvent('marker', `Marker ${markers + 1}`);
  };

  const stopAll = () => {
    if (audioActive) stopAudioRecording();
    else if (beatsRecording) stopRecording();
  };

  const removeSavedTake = async (id: string) => {
    const actionScope = recordingScopeKey;
    setLibraryError(null);
    const deleted = await deleteTake(id);
    if (recordingScopeKeyRef.current !== actionScope) return;
    if (!deleted) {
      setLibraryError('Could not delete this saved take. Try again.');
    }
  };

  const retryTake = async (id: string) => {
    const actionScope = recordingScopeKey;
    setLibraryError(null);
    const failed = failedTakes.find((take) => take.id === id);
    const retried = await retryFailedTake(id);
    if (recordingScopeKeyRef.current !== actionScope) return;
    if (retried) {
      if (failed) discardTakeIfEndedAt(failed.createdAt);
      return;
    }
    setLibraryError('This take still could not be saved. Download a copy before leaving.');
  };

  const discardUnsavedTake = (id: string) => {
    const failed = failedTakes.find((take) => take.id === id);
    discardFailedTake(id);
    if (failed) discardTakeIfEndedAt(failed.createdAt);
    setLibraryError(null);
  };

  return (
    <div className="relative flex shrink-0 items-center gap-1">
      <button
        tabIndex={0}
        type="button"
        data-testid="studio-record-button"
        aria-label={
          anyRecording
            ? 'Recording — open controls'
            : failedTakes.length > 0
              ? 'Unsaved recording — open recovery controls'
              : 'Record the interview'
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex h-7 items-center gap-1.5 rounded-full border px-2.5 font-semibold transition-colors',
          chromeText.xs,
          anyRecording || failedTakes.length > 0
            ? 'border-bad/40 bg-[color-mix(in_srgb,var(--bad)_14%,transparent)] text-bad'
            : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-ink',
          rec.status === 'recording' && 'studio-record--live',
          rec.status === 'paused' && 'border-warn/50 text-warn',
        )}
      >
        <CircleIcon
          className={cn(
            'h-2.5 w-2.5',
            anyRecording && 'fill-current',
            rec.status === 'recording' && 'animate-pulse',
          )}
        />
        {anyRecording ? (
          <span className="font-mono tabular-nums">
            <RecElapsedClock source={audioActive ? 'audio' : 'beats'} />
          </span>
        ) : (
          <span>Rec</span>
        )}
      </button>

      {anyRecording ? (
        <Tooltip label="Drop a marker">
          <button
            tabIndex={0}
            type="button"
            aria-label="Drop a timeline marker"
            onClick={dropMarker}
            className="grid h-7 w-7 place-items-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-primary"
          >
            <FlagIcon className="h-3 w-3" />
          </button>
        </Tooltip>
      ) : null}

      <ConsolePopover
        open={open}
        onClose={() => setOpen(false)}
        align="center"
        width="w-[19rem]"
        label="Recording controls"
      >
        <div className="flex flex-col gap-2.5" data-testid="studio-record-menu">
          <div className="flex items-center justify-between gap-2">
            <StudioMetaLabel>Recording</StudioMetaLabel>
            <span className={cn('font-mono text-muted-foreground', chromeText['2xs'])}>
              {audioActive
                ? rec.status === 'paused'
                  ? 'Paused'
                  : 'Mic live'
                : beatsRecording
                  ? 'Beats only'
                  : 'Off'}
            </span>
          </div>

          {audioActive ? (
            <>
              <div className="flex items-center gap-2">
                <LevelMeter active={rec.status === 'recording'} />
                <div className="min-w-0 flex-1 leading-tight">
                  <span className="block font-mono text-lg font-semibold tabular-nums text-ink">
                    <RecElapsedClock source="audio" />
                  </span>
                  <span className={cn('block text-muted-foreground', chromeText['2xs'])}>
                    Your microphone — guests see a REC badge while it runs.
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {rec.status === 'recording' ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={pauseAudioRecording}
                    className={cn(ACTION, chromeText.xs)}
                  >
                    <PauseIcon className="h-3.5 w-3.5" /> Pause
                  </button>
                ) : (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={resumeAudioRecording}
                    className={cn(ACTION, chromeText.xs)}
                  >
                    <PlayIcon className="h-3.5 w-3.5" /> Resume
                  </button>
                )}
                <button
                  tabIndex={0}
                  type="button"
                  onClick={dropMarker}
                  className={cn(ACTION, chromeText.xs)}
                >
                  <FlagIcon className="h-3.5 w-3.5" /> Marker
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={stopAudioRecording}
                  className={cn(
                    'inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-theme bg-bad font-medium text-bad-foreground transition-opacity hover:opacity-90',
                    chromeText.xs,
                  )}
                >
                  <SquareIcon className="h-3 w-3 fill-current" /> Stop
                </button>
              </div>
            </>
          ) : (
            <>
              {audioEnabled && recorderSupported() ? (
                <>
                  {mics.length > 0 ? (
                    <select
                      value={rec.deviceId ?? ''}
                      onChange={(e) => setRecorderDevice(e.target.value || null)}
                      aria-label="Microphone"
                      className={cn(
                        'h-8 w-full rounded-theme border border-border bg-secondary px-2 text-ink outline-none focus:border-[var(--focus-ring)]',
                        chromeText.xs,
                      )}
                    >
                      <option value="">Default microphone</option>
                      {mics.map((m) => (
                        <option key={m.deviceId} value={m.deviceId}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => {
                      if (recordingBudgetBlocked) return;
                      if (liveRoom && !consentConfirmedRooms.has(liveRoom)) {
                        setConsentPending(true);
                        return;
                      }
                      startMic();
                    }}
                    disabled={rec.status === 'requesting' || recordingBudgetBlocked}
                    className={cn(
                      'inline-flex h-9 w-full items-center justify-center gap-2 rounded-theme bg-bad font-semibold text-bad-foreground transition-opacity hover:opacity-90 disabled:opacity-60',
                      chromeText.sm,
                    )}
                  >
                    <MicIcon className="h-3.5 w-3.5" />
                    {rec.status === 'requesting'
                      ? 'Requesting microphone…'
                      : failedTakes.length > 0
                        ? 'Recover the unsaved take first'
                        : rec.take
                          ? libraryReady
                            ? 'Save or discard the last take first'
                            : 'Download or discard the last take first'
                          : 'Record with microphone'}
                  </button>
                  {consentPending ? (
                    <div
                      role="alertdialog"
                      aria-label="Tell the candidate before recording"
                      className={cn(
                        'flex flex-col gap-1.5 rounded-theme border border-warn/50 bg-warnbg px-2 py-1.5 text-warn',
                        chromeText.xs,
                      )}
                    >
                      <p>
                        Your microphone can pick up the candidate’s voice. Tell them before you
                        record — they see a REC badge while it runs.
                      </p>
                      <span className="flex gap-1.5">
                        <button
                          tabIndex={0}
                          type="button"
                          onClick={() => {
                            if (liveRoom) consentConfirmedRooms.add(liveRoom);
                            startMic();
                          }}
                          className="rounded-theme border border-warn/50 px-2 py-0.5 font-semibold"
                        >
                          I’ve told them — record
                        </button>
                        <button
                          tabIndex={0}
                          type="button"
                          onClick={() => setConsentPending(false)}
                          className="rounded-theme px-2 py-0.5 text-ink2"
                        >
                          Cancel
                        </button>
                      </span>
                    </div>
                  ) : null}
                </>
              ) : null}
              {/* Beats-only has its own Stop below; a second toggle here read
                  as two different actions for one thing. */}
              {!beatsRecording ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => {
                    startRecording();
                    setOpen(false);
                  }}
                  className={cn(ACTION, 'w-full', chromeText.xs)}
                >
                  <FlagIcon className="h-3.5 w-3.5" />
                  Beats only — no audio
                </button>
              ) : null}
              <p className={cn('text-muted-foreground', chromeText['2xs'])}>
                Recording captures your microphone and stamps every marker, question, and note on
                one shared timeline. Nothing is uploaded — takes stay on this device.
              </p>
            </>
          )}

          {beatsOnly ? (
            <button
              tabIndex={0}
              type="button"
              onClick={stopAll}
              className={cn(ACTION, 'w-full', chromeText.xs)}
            >
              <SquareIcon className="h-3 w-3" /> Stop the beat timeline
            </button>
          ) : null}

          {rec.error ? (
            <p
              role="alert"
              className={cn('rounded-theme bg-badbg px-2 py-1.5 text-bad', chromeText.xs)}
            >
              {rec.error}
            </p>
          ) : null}

          {libraryError && failedTakes.length === 0 && savedTakes.length === 0 ? (
            <p
              role="alert"
              className={cn('rounded-theme bg-badbg px-2 py-1.5 text-bad', chromeText.xs)}
            >
              {libraryError}
            </p>
          ) : null}

          {showLastTake && rec.take ? (
            <div className="flex flex-col gap-1.5 rounded-theme border border-border bg-muted/40 p-2">
              <div className="flex items-center justify-between gap-2">
                <StudioMetaLabel>Last take</StudioMetaLabel>
                <span className={cn('font-mono text-muted-foreground', chromeText['2xs'])}>
                  {fmtRecClock(rec.take.durationSec)} ·{' '}
                  {(rec.take.sizeBytes / 1_000_000).toFixed(1)}MB
                </span>
              </div>
              <audio controls src={rec.take.url} className="h-8 w-full" preload="metadata" />
              <div className="flex items-center gap-1.5">
                <a
                  href={rec.take.url}
                  download={takeFilename(brief?.candidate, rec.take.mimeType, rec.take.endedAt)}
                  className={cn(ACTION, chromeText.xs)}
                >
                  <DownloadIcon className="h-3.5 w-3.5" /> Download
                </a>
                <Tooltip label="Discard take">
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={discardTake}
                    aria-label="Discard take"
                    className={cn(
                      'grid h-8 w-9 shrink-0 place-items-center rounded-theme border border-border bg-secondary text-muted-foreground transition-colors hover:bg-badbg hover:text-bad',
                    )}
                  >
                    <Trash2Icon className="h-3.5 w-3.5" />
                  </button>
                </Tooltip>
              </div>
            </div>
          ) : null}

          {failedTakes.length > 0 ? (
            <div className="flex flex-col gap-1.5" data-testid="studio-failed-recordings">
              <p
                role="alert"
                className={cn('rounded-theme bg-badbg px-2 py-1.5 text-bad', chromeText.xs)}
              >
                {libraryError ??
                  'A finished take is not saved. Retry, download a copy, or discard it before closing this tab.'}
              </p>
              {failedTakes.map((take) => (
                <div
                  key={take.id}
                  className="flex flex-col gap-1.5 rounded-theme border border-bad/40 bg-badbg/40 p-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StudioMetaLabel>Unsaved take</StudioMetaLabel>
                    <span className={cn('font-mono text-muted-foreground', chromeText['2xs'])}>
                      {fmtRecClock(take.durationSec)} · {(take.sizeBytes / 1_000_000).toFixed(1)}MB
                    </span>
                  </div>
                  <FailedTakeAudio id={take.id} url={take.url} />
                  <div className="flex items-center gap-1.5">
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => void retryTake(take.id)}
                      className={cn(ACTION, chromeText.xs)}
                    >
                      Retry save
                    </button>
                    <a
                      href={take.url || undefined}
                      download={takeFilename(undefined, take.mimeType, take.createdAt)}
                      onClick={(event) => {
                        if (take.url) return;
                        event.preventDefault();
                        const url = ensureFailedTakeUrl(take.id);
                        if (url) {
                          triggerDownload(
                            url,
                            takeFilename(undefined, take.mimeType, take.createdAt),
                          );
                        }
                      }}
                      className={cn(ACTION, chromeText.xs)}
                    >
                      <DownloadIcon className="h-3.5 w-3.5" /> Download
                    </a>
                    <Tooltip label="Discard unsaved take">
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => discardUnsavedTake(take.id)}
                        aria-label="Discard unsaved take"
                        className="grid h-8 w-9 shrink-0 place-items-center rounded-theme border border-border bg-secondary text-muted-foreground transition-colors hover:bg-badbg hover:text-bad"
                      >
                        <Trash2Icon className="h-3.5 w-3.5" />
                      </button>
                    </Tooltip>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {libraryReady && savedTakes.length > 0 ? (
            <div className="flex flex-col gap-1.5" data-testid="studio-recording-library">
              <div className="flex items-center justify-between gap-2">
                <StudioMetaLabel>Saved takes</StudioMetaLabel>
                <span className={cn('text-muted-foreground', chromeText['2xs'])}>
                  {savedTakes.length}
                </span>
              </div>
              {libraryError && failedTakes.length === 0 ? (
                <p
                  role="alert"
                  className={cn('rounded-theme bg-badbg px-2 py-1.5 text-bad', chromeText.xs)}
                >
                  {libraryError}
                </p>
              ) : null}
              <ul className="nowheel flex max-h-56 flex-col gap-1.5 overflow-auto">
                {savedTakes.map((t) => (
                  <li
                    key={t.id}
                    className="flex flex-col gap-1 rounded-theme border border-border bg-muted/40 p-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn('truncate text-ink2', chromeText['2xs'])}>
                        {fmtTakeTime(t.createdAt)}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 font-mono text-muted-foreground',
                          chromeText['2xs'],
                        )}
                      >
                        {fmtRecClock(t.durationSec)} · {(t.sizeBytes / 1_000_000).toFixed(1)}MB
                      </span>
                    </div>
                    <SavedTakeAudio
                      id={t.id}
                      url={t.url}
                      onStart={onSavedStart}
                      onStop={onSavedStop}
                    />
                    <div className="flex items-center gap-1.5">
                      {/* The object URL is materialized lazily. href="" resolves
                          to the current page, so an anchor rendered before it
                          lands would navigate the SPA away — until then the
                          click loads the Blob and downloads it itself. */}
                      <a
                        href={t.url || undefined}
                        download={takeFilename(brief?.candidate, t.mimeType, t.createdAt)}
                        onClick={(event) => {
                          if (t.url) return;
                          event.preventDefault();
                          const filename = takeFilename(brief?.candidate, t.mimeType, t.createdAt);
                          void ensureTakeUrl(t.id).then((url) => {
                            if (url) triggerDownload(url, filename);
                          });
                        }}
                        className={cn(ACTION, chromeText.xs)}
                      >
                        <DownloadIcon className="h-3.5 w-3.5" /> Download
                      </a>
                      <Tooltip label="Delete take">
                        <button
                          tabIndex={0}
                          type="button"
                          onClick={() => void removeSavedTake(t.id)}
                          aria-label="Delete take"
                          className="grid h-8 w-9 shrink-0 place-items-center rounded-theme border border-border bg-secondary text-muted-foreground transition-colors hover:bg-badbg hover:text-bad"
                        >
                          <Trash2Icon className="h-3.5 w-3.5" />
                        </button>
                      </Tooltip>
                    </div>
                  </li>
                ))}
              </ul>
              {hasMoreSavedTakes ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => void loadMoreRecordingTakes()}
                  className={cn(ACTION, 'w-full', chromeText.xs)}
                >
                  Load 20 more
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </ConsolePopover>
    </div>
  );
}
