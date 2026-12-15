/** Interview audio recorder — host-mic MediaRecorder store mirrored with sessionTimeline. */
import { policyAllows } from '@linearbits/shared/browser/permissionsPolicy';
import { useSyncExternalStore } from 'react';
import { setPendingRecordingRisk } from '@/lib/navigation/pendingRecordingGuard';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import {
  currentBeatSeconds,
  getRecording,
  recordEvent,
  startRecording,
  stopRecording,
} from '../sessionTimeline';

type RecorderStatus = 'idle' | 'requesting' | 'recording' | 'paused';

interface RecordingTake {
  url: string;
  /** The captured audio, for persisting to the recording library. */
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  /** Seconds of captured audio. */
  durationSec: number;
  /**
   * Beat-timeline seconds at which this take began. 0 when audio armed the beat
   * timeline itself; > 0 when beats-only recording started first (R hotkey /
   * "Beats only"), so a beat at `ev.at` maps to take position `ev.at - offset`.
   */
  beatOffsetSec: number;
  endedAt: number;
}

export interface RecorderState {
  status: RecorderStatus;
  /** Seconds captured so far (freezes while paused). */
  elapsedSec: number;
  /** Selected input device (persists across takes in-session). */
  deviceId: string | null;
  /** Last finished take, ready to play/download. */
  take: RecordingTake | null;
  error: string | null;
}

let state: RecorderState = {
  status: 'idle',
  elapsedSec: 0,
  deviceId: null,
  take: null,
  error: null,
};

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/**
 * The input level lives in its own store, deliberately.
 *
 * It changes ~8x a second for the whole length of a take, and it is read by
 * exactly one leaf — the meter inside the record dropdown. Folded into
 * `RecorderState` it would hand every recorder-state subscriber a new
 * snapshot at that rate, re-rendering the timeline, the export panel and every
 * panel that reads a tab sub-label, none of which show a level.
 */
let level = 0;
const levelListeners = new Set<() => void>();

function subscribeRecorderLevel(l: () => void): () => void {
  levelListeners.add(l);
  return () => levelListeners.delete(l);
}

function getRecorderLevel(): number {
  return level;
}

function setLevel(next: number): void {
  if (next === level) return;
  level = next;
  levelListeners.forEach((l) => l());
}

/** Live input level 0..1 while recording. Subscribe from the meter itself. */
export function useRecorderLevel(): number {
  return useSyncExternalStore(subscribeRecorderLevel, getRecorderLevel, () => 0);
}

function syncNavigationRisk(): void {
  setPendingRecordingRisk(
    'audio-recorder',
    state.status === 'requesting' ||
      state.status === 'recording' ||
      state.status === 'paused' ||
      state.take != null,
  );
}

/**
 * No-op when nothing actually moved: the 500ms tick re-reports the same whole
 * second half the time, and reports it forever while paused. A fresh object
 * for either would re-render every subscriber for no visible change.
 */
function patch(partial: Partial<RecorderState>) {
  const changed = (Object.keys(partial) as (keyof RecorderState)[]).some(
    (key) => partial[key] !== state[key],
  );
  if (!changed) return;
  state = { ...state, ...partial };
  syncNavigationRisk();
  emit();
}

export function subscribeRecorder(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getRecorderState(): RecorderState {
  return state;
}

const getRecorderStatus = () => state.status;
const getRecorderTake = () => state.take;

/** Status only — skips the once-a-second `elapsedSec` tick for the whole take. */
export function useRecorderStatus(): RecorderState['status'] {
  return useSyncExternalStore(subscribeRecorder, getRecorderStatus, getRecorderStatus);
}

/** The finished take only; `patch` keeps its reference across ticks. */
export function useRecorderTake(): RecorderState['take'] {
  return useSyncExternalStore(subscribeRecorder, getRecorderTake, getRecorderTake);
}

const getRecorderElapsedSec = () => state.elapsedSec;
const getRecorderDeviceId = () => state.deviceId;
const getRecorderError = () => state.error;

/** The once-a-second take clock — read it from a leaf, not a whole menu. */
export function useRecorderElapsedSec(): number {
  return useSyncExternalStore(subscribeRecorder, getRecorderElapsedSec, getRecorderElapsedSec);
}

export function useRecorderDeviceId(): RecorderState['deviceId'] {
  return useSyncExternalStore(subscribeRecorder, getRecorderDeviceId, getRecorderDeviceId);
}

export function useRecorderError(): RecorderState['error'] {
  return useSyncExternalStore(subscribeRecorder, getRecorderError, getRecorderError);
}

/* ── Engine internals ─────────────────────────────────────────────────────── */

let recorder: MediaRecorder | null = null;
let stream: MediaStream | null = null;
let chunks: Blob[] = [];
let tickTimer: number | null = null;
let capturedSec = 0;
let segmentStartedAt = 0;
/** Beat-timeline seconds at which the current take started (see RecordingTake). */
let takeBeatOffset = 0;
let audioCtx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let sourceNode: MediaStreamAudioSourceNode | null = null;
let levelTimer: number | null = null;
let engineEpoch = 0;
const DEFAULT_MAX_AUDIO_DURATION_SEC = 3 * 60 * 60;
const DEFAULT_MAX_AUDIO_BYTES = 128 * 1024 * 1024;
let maxAudioDurationSec = DEFAULT_MAX_AUDIO_DURATION_SEC;
let maxAudioBytes = DEFAULT_MAX_AUDIO_BYTES;
let bufferedBytes = 0;
let limitError: string | null = null;
/** Container type chosen for the current take; `recorder.mimeType` may be empty in some browsers. */
let takeMimeType = '';
/**
 * `recorder.stop()` has been called and its `stop` event has not landed yet.
 * MediaRecorder delivers the final chunk and the stop event asynchronously, so
 * a teardown in that window (the transport unmounting as the room flips to
 * debrief) must let the take finish instead of nulling `onstop` under it.
 */
let stopPending = false;
/** A dispose arrived during an in-flight stop: release the engine once the take lands. */
let disposeAfterStop = false;

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  return (
    ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) =>
      MediaRecorder.isTypeSupported(t),
    ) ?? ''
  );
}

function currentElapsed(): number {
  const live = state.status === 'recording' ? (performance.now() - segmentStartedAt) / 1000 : 0;
  return Math.floor(capturedSec + live);
}

function startTicking() {
  stopTicking();
  tickTimer = window.setInterval(() => {
    const elapsedSec = currentElapsed();
    if (elapsedSec >= maxAudioDurationSec) {
      stopForLimit(`Recording stopped at the ${fmtRecClock(maxAudioDurationSec)} duration limit.`);
      return;
    }
    patch({ elapsedSec });
  }, 500);
}

function stopTicking() {
  if (tickTimer != null) window.clearInterval(tickTimer);
  tickTimer = null;
}

function startLevelMeter(s: MediaStream) {
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audioCtx = new Ctx();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    sourceNode = audioCtx.createMediaStreamSource(s);
    sourceNode.connect(analyser);
    const buf = new Uint8Array(analyser.frequencyBinCount);
    levelTimer = window.setInterval(() => {
      if (!analyser || state.status !== 'recording') return;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) {
        const d = (v - 128) / 128;
        sum += d * d;
      }
      const rms = Math.sqrt(sum / buf.length);
      setLevel(Math.min(1, rms * 2.6));
    }, 120);
  } catch {
    stopLevelMeter();
  }
}

function stopLevelMeter() {
  if (levelTimer != null) window.clearInterval(levelTimer);
  levelTimer = null;
  setLevel(0);
  try {
    sourceNode?.disconnect();
    analyser?.disconnect();
  } catch {
    /* best-effort */
  }
  sourceNode = null;
  analyser = null;
  if (audioCtx) void audioCtx.close().catch(() => undefined);
  audioCtx = null;
}

function releaseStream() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

function cleanupEngine() {
  stopTicking();
  stopLevelMeter();
  recorder = null;
  releaseStream();
  chunks = [];
  bufferedBytes = 0;
}

/**
 * Seal the captured chunks into a take and return the recorder to idle. Runs
 * from the recorder's `stop` event, or directly when the browser has already
 * put the recorder in `inactive` (a fatal `error` event) and no stop will come.
 */
function finalizeTake(): void {
  stopPending = false;
  const stoppedForLimit = limitError;
  const type = recorder?.mimeType || takeMimeType || 'audio/webm';
  const blob = new Blob(chunks, { type });
  const durationSec = currentElapsed();
  const take: RecordingTake | null =
    blob.size > 0
      ? {
          url: URL.createObjectURL(blob),
          blob,
          mimeType: type,
          sizeBytes: blob.size,
          durationSec,
          beatOffsetSec: takeBeatOffset,
          endedAt: Date.now(),
        }
      : null;
  cleanupEngine();
  if (getRecording()) stopRecording();
  limitError = null;
  patch({ status: 'idle', elapsedSec: 0, take, error: stoppedForLimit });
  if (disposeAfterStop) {
    disposeAfterStop = false;
    releaseEngine();
  }
}

/** Stop the recorder, keeping whatever was captured; `onstop` finalizes the take. */
function requestStop(): boolean {
  const activeRecorder = recorder;
  if (!activeRecorder || activeRecorder.state === 'inactive') return false;
  // Set before `stop()`: a synchronous implementation delivers `onstop`
  // inside the call, and the flag must already be up for it to clear.
  stopPending = true;
  try {
    activeRecorder.stop();
    return true;
  } catch {
    stopPending = false;
    return false;
  }
}

function stopForLimit(message: string): void {
  if (limitError) return;
  limitError = message;
  recordEvent('session', message);
  if (getRecording()) stopRecording();
  const activeRecorder = recorder;
  if (activeRecorder && !stopPending && !requestStop()) finalizeTake();
}

/** Human-readable MediaRecorder `error` event. */
function describeRecorderError(event: unknown): string {
  const err = (event as { error?: { name?: string; message?: string } } | null)?.error;
  const detail = err?.message || err?.name;
  return `Recording stopped after a microphone error${detail ? ` (${detail})` : ''}. The audio captured so far is kept as the take.`;
}

/** Human-readable getUserMedia failure. */
function describeMicError(err: unknown): string {
  const name = (err as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Microphone access was blocked. Allow it in the browser and try again.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No microphone found. Plug one in or pick another input.';
  }
  return 'The microphone could not start. Try again or record beats only.';
}

/* ── Public actions ───────────────────────────────────────────────────────── */

/**
 * Whether recording can be offered at all. The `microphone` permissions policy
 * belongs in this answer rather than in the failure path: where an embedded
 * document forbids it, getUserMedia logs a policy violation and rejects with
 * NotAllowedError — which describeMicError() reads as "you blocked the mic",
 * sending the user to a browser setting that would not have helped.
 */
export function recorderSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined' &&
    policyAllows('microphone')
  );
}

/** List audio inputs (labels appear once permission has been granted). */
export async function listMicrophones(): Promise<{ deviceId: string; label: string }[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Microphone ${i + 1}` }));
  } catch {
    return [];
  }
}

export function setRecorderDevice(deviceId: string | null) {
  patch({ deviceId });
}

/**
 * Start capturing host audio (+ the beat timeline). Resolves true when
 * recording actually started.
 */
export async function startAudioRecording(): Promise<boolean> {
  if (state.status === 'recording' || state.status === 'paused') return true;
  if (state.status === 'requesting') return false;
  if (!recorderSupported()) {
    patch({ error: 'Recording is not supported in this browser.' });
    return false;
  }
  const requestEpoch = ++engineEpoch;
  patch({ status: 'requesting', error: null });
  let requestedStream: MediaStream;
  try {
    requestedStream = await navigator.mediaDevices.getUserMedia({
      audio: state.deviceId ? { deviceId: { exact: state.deviceId } } : true,
    });
  } catch (err) {
    if (requestEpoch !== engineEpoch) return false;
    patch({ status: 'idle', error: describeMicError(err) });
    return false;
  }
  if (requestEpoch !== engineEpoch) {
    requestedStream.getTracks().forEach((track) => track.stop());
    return false;
  }
  stream = requestedStream;
  const mimeType = pickMimeType();
  try {
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  } catch {
    cleanupEngine();
    patch({ status: 'idle', error: 'The recorder could not start with this microphone.' });
    return false;
  }
  chunks = [];
  bufferedBytes = 0;
  limitError = null;
  stopPending = false;
  disposeAfterStop = false;
  takeMimeType = mimeType;
  capturedSec = 0;
  segmentStartedAt = performance.now();
  const ownedRecorder = recorder;
  recorder.ondataavailable = (e: BlobEvent) => {
    if (requestEpoch !== engineEpoch || recorder !== ownedRecorder) return;
    if (!e.data || e.data.size <= 0) return;
    if (bufferedBytes + e.data.size > maxAudioBytes) {
      stopForLimit(
        `Recording stopped at the ${Math.round(maxAudioBytes / (1024 * 1024))} MB memory limit.`,
      );
      return;
    }
    bufferedBytes += e.data.size;
    chunks.push(e.data);
  };
  recorder.onstop = () => {
    // `recorder !== ownedRecorder` once the take is sealed (an error path may
    // finalize before the browser's trailing stop event): nothing left to do.
    if (requestEpoch !== engineEpoch || recorder !== ownedRecorder) return;
    finalizeTake();
  };
  // Without this a device loss mid-take left the UI on "Mic live" forever and
  // the chunks already captured were never sealed into a take.
  recorder.onerror = (event: Event) => {
    if (requestEpoch !== engineEpoch || recorder !== ownedRecorder) return;
    stopForLimit(describeRecorderError(event));
  };
  try {
    recorder.start(1000);
  } catch {
    cleanupEngine();
    patch({ status: 'idle', error: 'The recorder could not start with this microphone.' });
    return false;
  }
  discardTake();
  startLevelMeter(stream);
  startTicking();
  patch({ status: 'recording', elapsedSec: 0 });
  // Anchor the take to the beat timeline: if beats were already rolling, the
  // audio starts partway through that clock — remember the offset so seeks map.
  const beatsAlreadyRunning = getRecording();
  takeBeatOffset = beatsAlreadyRunning ? currentBeatSeconds() : 0;
  if (!beatsAlreadyRunning) startRecording();
  recordEvent('session', 'Audio recording started');
  return true;
}

export function pauseAudioRecording() {
  if (state.status !== 'recording' || !recorder) return;
  capturedSec += (performance.now() - segmentStartedAt) / 1000;
  // Re-anchor before reading, exactly as stopping does. `currentElapsed()` adds
  // the live segment whenever the status still says 'recording', so without
  // this the segment just banked into `capturedSec` is counted twice and the
  // clock jumps a second forward, then rewinds on the next tick.
  segmentStartedAt = performance.now();
  try {
    recorder.pause();
  } catch {
    return;
  }
  stopTicking();
  stopLevelMeter();
  patch({ status: 'paused', elapsedSec: currentElapsed() });
  recordEvent('session', 'Recording paused');
}

export function resumeAudioRecording() {
  if (state.status !== 'paused' || !recorder) return;
  try {
    recorder.resume();
  } catch {
    return;
  }
  segmentStartedAt = performance.now();
  patch({ status: 'recording' });
  if (stream) startLevelMeter(stream);
  startTicking();
  recordEvent('session', 'Recording resumed');
}

/** Stop and finalize the take (also stops the beat timeline). */
export function stopAudioRecording() {
  if (stopPending) return;
  if (state.status !== 'recording' && state.status !== 'paused') return;
  if (state.status === 'recording') {
    capturedSec += (performance.now() - segmentStartedAt) / 1000;
    segmentStartedAt = performance.now();
  }
  recordEvent('session', 'Audio recording stopped');
  if (getRecording()) stopRecording();
  if (!requestStop()) finalizeTake();
}

export function discardTake() {
  if (state.take) URL.revokeObjectURL(state.take.url);
  if (state.take || state.error) patch({ take: null, error: null });
}

/** Revoke only the just-persisted transient URL, without racing a newer take. */
export function discardTakeIfEndedAt(endedAt: number): void {
  if (state.take?.endedAt === endedAt) discardTake();
}

/** Drop the engine and the beat ownership; the finished take (if any) is kept. */
function releaseEngine(): void {
  engineEpoch += 1;
  cleanupEngine();
  limitError = null;
  if (getRecording()) stopRecording();
  setLevel(0);
  syncNavigationRisk();
  emit();
}

/**
 * Route/identity owner teardown. Durable library recordings are untouched.
 *
 * A stop already in flight is finalized rather than cancelled: ending the
 * interview stops the take and flips to debrief in the same tick, so the
 * transport's cleanup used to null `onstop` and clear the chunks before the
 * stop event could seal them — the whole recording vanished. The take is left
 * in place for the library save (or the navigation guard) to pick up.
 */
export function disposeAudioRecorder(): void {
  if (stopPending && recorder && state.status !== 'idle') {
    disposeAfterStop = true;
    return;
  }
  engineEpoch += 1;
  const activeRecorder = recorder;
  if (activeRecorder) {
    activeRecorder.ondataavailable = null;
    activeRecorder.onstop = null;
    activeRecorder.onerror = null;
    if (activeRecorder.state !== 'inactive') {
      try {
        activeRecorder.stop();
      } catch {
        /* best-effort */
      }
    }
  }
  stopPending = false;
  disposeAfterStop = false;
  cleanupEngine();
  limitError = null;
  if (getRecording()) stopRecording();
  if (state.take) URL.revokeObjectURL(state.take.url);
  state = {
    status: 'idle',
    elapsedSec: 0,
    deviceId: null,
    take: null,
    error: null,
  };
  setLevel(0);
  syncNavigationRisk();
  emit();
}
registerAccountSessionReset(disposeAudioRecorder);
onAccountStateCleared(disposeAudioRecorder);

export function clearRecorderError() {
  if (state.error) patch({ error: null });
}

/**
 * Suggested filename for a take. Extension and timestamp come from the take
 * itself (not the recorder's current state) so library rows keep the right
 * extension after a reload and multi-take downloads never collide.
 */
export function takeFilename(
  candidate: string | null | undefined,
  mimeType: string,
  createdAt: number,
): string {
  const base =
    (candidate ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-') || 'interview';
  const ext = mimeType.includes('mp4') ? 'm4a' : 'webm';
  const d = new Date(createdAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `${base}-recording-${stamp}.${ext}`;
}

export const fmtRecClock = (totalSec: number): string => {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

/** Test hook — reset module state between specs. */
export function __resetRecorderForTests() {
  stopPending = false;
  disposeAfterStop = false;
  disposeAudioRecorder();
  engineEpoch = 0;
  maxAudioDurationSec = DEFAULT_MAX_AUDIO_DURATION_SEC;
  maxAudioBytes = DEFAULT_MAX_AUDIO_BYTES;
}

export function __setAudioRecordingLimitsForTests(options: {
  durationSec?: number;
  bytes?: number;
}): void {
  if (options.durationSec != null) maxAudioDurationSec = options.durationSec;
  if (options.bytes != null) maxAudioBytes = options.bytes;
}
