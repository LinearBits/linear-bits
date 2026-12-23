/**
 * Transport record cluster — one Record button for the whole session.
 * Recording captures the HOST microphone (never the candidate) and drives the
 * beat timeline underneath, so markers, notes, and audio share one clock.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CircleIcon, FlagIcon, MicIcon, PauseIcon, PlayIcon, SquareIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { cn } from '@/lib/utils/cn';
import { useAuthOptional } from '@/platform/session/authContext';
import { chromeText } from '@/shell/chromeUi';
import { realtimeIdentityEpoch } from '@/surfaces/collaboration/collab/realtimeIdentityEpoch';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { StudioMetaLabel } from '@/shell/studioPrimitives';
import { ConsolePopover } from './overlays';
import { RECORD_MENU_ACTION, RecordMenuTakesSection } from './RecordMenuTakesSection';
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
  getFailedRecordingTakes,
  recordingLibrarySupported,
  retryFailedTake,
  saveTake,
  setRecordingScope,
  useRecordingLibraryHasMore,
  useFailedRecordingTakes,
  useSavedTakes,
} from './recording/recordingLibrary';

/** Rooms whose host confirmed telling the candidate before the first take. */
const CONSENT_CONFIRMED_ROOMS_TOKEN = createRuntimeToken<Set<string>>(
  'career/record-consent-confirmed-rooms',
);

const ACTION = RECORD_MENU_ACTION;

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
  const runtime = useAppRuntime();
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
    clearRecorderError(runtime);
    void startAudioRecording(runtime).then((ok) => ok && setOpen(false));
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
  const libraryReady = libraryEnabled && recordingLibrarySupported(runtime);
  const currentSaved = !!rec.take && savedTakes.some((t) => t.createdAt === rec.take!.endedAt);
  const currentFailed =
    !!rec.take &&
    failedTakes.some(
      (t) => t.createdAt === rec.take!.endedAt && (!sessionId || t.sessionId === sessionId),
    );
  const showLastTake = !!rec.take && !audioActive && !currentSaved && !currentFailed;
  const recordingBudgetBlocked = failedTakes.length > 0 || rec.take != null;

  const micsQuery = useQuery<{ deviceId: string; label: string }[]>(
    {
      queryKey: ['audio-microphones'],
      enabled: open && audioEnabled,
      staleTime: 0,
      queryFn: async () => {
        try {
          return await listMicrophones();
        } catch {
          return [];
        }
      },
    },
    runtime.queryClient,
  );
  const mics = micsQuery.data ?? [];

  // Point the library at the live session (or clear it) so saved takes are
  // scoped per interview. Scope only: prep → live flips `sessionId` from null
  // to an id, and disposing the recorder here killed a mic rehearsal in flight.
  useEffect(() => {
    setLibraryError(null);
    setOpen(false);
    setRecordingScope(libraryReady && sessionId ? { sessionId, identityEpoch } : null, runtime);
  }, [identityEpoch, libraryReady, runtime, sessionId]);

  // The recorder belongs to one identity: tear it down when the account
  // changes or the transport unmounts, never on a session or library flip.
  useEffect(() => () => disposeAudioRecorder(runtime), [identityEpoch, runtime]);
  useEffect(() => () => setRecordingScope(null, runtime), [runtime]);

  // Persist each finished take once (best-effort — the blob-URL take remains as
  // a fallback until it lands in the library).
  const savedEndedAtRef = useRef<number | null>(null);
  useEffect(() => {
    const t = rec.take;
    if (!t || !libraryReady || !sessionId) return;
    if (savedEndedAtRef.current === t.endedAt) return;
    savedEndedAtRef.current = t.endedAt;
    let activeScope = true;
    void saveTake(
      {
        sessionId,
        identityEpoch,
        blob: t.blob,
        mimeType: t.mimeType,
        sizeBytes: t.sizeBytes,
        durationSec: t.durationSec,
        beatOffsetSec: t.beatOffsetSec,
        createdAt: t.endedAt,
      },
      runtime,
    ).then((saved) => {
      if (!activeScope) return;
      if (saved) {
        discardTakeIfEndedAt(t.endedAt, runtime);
        return;
      }
      const retained = getFailedRecordingTakes(runtime).some(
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
  }, [rec.take, identityEpoch, libraryReady, runtime, sessionId]);

  const dropMarker = () => {
    const markers = getTimelineEvents(runtime).filter((e) => e.kind === 'marker').length;
    recordEvent('marker', `Marker ${markers + 1}`, undefined, runtime);
  };

  const stopAll = () => {
    if (audioActive) stopAudioRecording(runtime);
    else if (beatsRecording) stopRecording(runtime);
  };

  const removeSavedTake = async (id: string) => {
    const actionScope = recordingScopeKey;
    setLibraryError(null);
    const deleted = await deleteTake(id, runtime);
    if (recordingScopeKeyRef.current !== actionScope) return;
    if (!deleted) {
      setLibraryError('Could not delete this saved take. Try again.');
    }
  };

  const retryTake = async (id: string) => {
    const actionScope = recordingScopeKey;
    setLibraryError(null);
    const failed = failedTakes.find((take) => take.id === id);
    const retried = await retryFailedTake(id, runtime);
    if (recordingScopeKeyRef.current !== actionScope) return;
    if (retried) {
      if (failed) discardTakeIfEndedAt(failed.createdAt, runtime);
      return;
    }
    setLibraryError('This take still could not be saved. Download a copy before leaving.');
  };

  const discardUnsavedTake = (id: string) => {
    const failed = failedTakes.find((take) => take.id === id);
    discardFailedTake(id, runtime);
    if (failed) discardTakeIfEndedAt(failed.createdAt, runtime);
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
                    onClick={() => pauseAudioRecording(runtime)}
                    className={cn(ACTION, chromeText.xs)}
                  >
                    <PauseIcon className="h-3.5 w-3.5" /> Pause
                  </button>
                ) : (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => resumeAudioRecording(runtime)}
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
                  onClick={() => stopAudioRecording(runtime)}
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
                      onChange={(e) => setRecorderDevice(e.target.value || null, runtime)}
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
                      if (
                        liveRoom &&
                        !runtime.get(CONSENT_CONFIRMED_ROOMS_TOKEN, () => new Set()).has(liveRoom)
                      ) {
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
                            if (liveRoom)
                              runtime
                                .get(CONSENT_CONFIRMED_ROOMS_TOKEN, () => new Set())
                                .add(liveRoom);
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

          <RecordMenuTakesSection
            showLastTake={showLastTake}
            lastTake={rec.take}
            candidateName={brief?.candidate}
            failedTakes={failedTakes}
            libraryError={libraryError}
            libraryReady={libraryReady}
            savedTakes={savedTakes}
            hasMoreSavedTakes={hasMoreSavedTakes}
            onRetryTake={(id) => void retryTake(id)}
            onDiscardUnsavedTake={discardUnsavedTake}
            onRemoveSavedTake={(id) => void removeSavedTake(id)}
            onSavedStart={onSavedStart}
            onSavedStop={onSavedStop}
          />
        </div>
      </ConsolePopover>
    </div>
  );
}
