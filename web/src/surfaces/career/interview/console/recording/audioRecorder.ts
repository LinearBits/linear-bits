/** Interview audio recorder — host-mic MediaRecorder store mirrored with sessionTimeline. */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { setPendingRecordingRisk } from '@/lib/navigation/pendingRecordingGuard';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { getSessionTimeline } from '../sessionTimeline';
import {
  describeMicError,
  describeRecorderError,
  fmtRecClock,
  listMicrophones,
  pickMimeType,
  recorderSupported,
  takeFilename,
} from './audioRecorderHelpers';

export { fmtRecClock, listMicrophones, recorderSupported, takeFilename };

type RecorderStatus = 'idle' | 'requesting' | 'recording' | 'paused';

interface RecordingTake {
  url: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  beatOffsetSec: number;
  endedAt: number;
}

export interface RecorderState {
  status: RecorderStatus;
  elapsedSec: number;
  deviceId: string | null;
  take: RecordingTake | null;
  error: string | null;
}

const IDLE_STATE: RecorderState = {
  status: 'idle',
  elapsedSec: 0,
  deviceId: null,
  take: null,
  error: null,
};

const DEFAULT_MAX_AUDIO_DURATION_SEC = 3 * 60 * 60;
const DEFAULT_MAX_AUDIO_BYTES = 128 * 1024 * 1024;

export interface AudioRecorderStore {
  subscribe: (l: () => void) => () => void;
  subscribeLevel: (l: () => void) => () => void;
  getState: () => RecorderState;
  getLevel: () => number;
  setDevice: (deviceId: string | null) => void;
  start: () => Promise<boolean>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  discardTake: () => void;
  discardTakeIfEndedAt: (endedAt: number) => void;
  dispose: () => void;
  clearError: () => void;
  resetForTests: () => void;
  setLimitsForTests: (options: { durationSec?: number; bytes?: number }) => void;
}

const AUDIO_RECORDER_TOKEN = createRuntimeToken<AudioRecorderStore>('career/audio-recorder');

function createAudioRecorderStore(runtime: AppRuntime): AudioRecorderStore {
  const timeline = getSessionTimeline(runtime);
  let state: RecorderState = { ...IDLE_STATE };
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  let level = 0;
  const levelListeners = new Set<() => void>();
  const setLevel = (next: number): void => {
    if (next === level) return;
    level = next;
    levelListeners.forEach((l) => l());
  };

  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let chunks: Blob[] = [];
  let tickTimer: number | null = null;
  let capturedSec = 0;
  let segmentStartedAt = 0;
  let takeBeatOffset = 0;
  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let levelTimer: number | null = null;
  let engineEpoch = 0;
  let maxAudioDurationSec = DEFAULT_MAX_AUDIO_DURATION_SEC;
  let maxAudioBytes = DEFAULT_MAX_AUDIO_BYTES;
  let bufferedBytes = 0;
  let limitError: string | null = null;
  let takeMimeType = '';
  let stopPending = false;
  let disposeAfterStop = false;

  const syncNavigationRisk = () =>
    setPendingRecordingRisk(
      'audio-recorder',
      state.status === 'requesting' ||
        state.status === 'recording' ||
        state.status === 'paused' ||
        state.take != null,
    );

  const patch = (partial: Partial<RecorderState>) => {
    const changed = (Object.keys(partial) as (keyof RecorderState)[]).some(
      (key) => partial[key] !== state[key],
    );
    if (!changed) return;
    state = { ...state, ...partial };
    syncNavigationRisk();
    emit();
  };

  const currentElapsed = () => {
    const live = state.status === 'recording' ? (performance.now() - segmentStartedAt) / 1000 : 0;
    return Math.floor(capturedSec + live);
  };

  const stopTicking = () => {
    if (tickTimer != null) window.clearInterval(tickTimer);
    tickTimer = null;
  };

  const stopLevelMeter = () => {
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
  };

  const startLevelMeter = (s: MediaStream) => {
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
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 2.6));
      }, 120);
    } catch {
      stopLevelMeter();
    }
  };

  const cleanupEngine = () => {
    stopTicking();
    stopLevelMeter();
    recorder = null;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    chunks = [];
    bufferedBytes = 0;
  };

  const finalizeTake = () => {
    stopPending = false;
    if (disposeAfterStop) {
      disposeAfterStop = false;
      engineEpoch += 1;
      cleanupEngine();
      limitError = null;
      if (timeline.getRecording()) timeline.stopRecording();
      if (state.take) URL.revokeObjectURL(state.take.url);
      state = { ...IDLE_STATE };
      setLevel(0);
      syncNavigationRisk();
      emit();
      return;
    }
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
    if (timeline.getRecording()) timeline.stopRecording();
    limitError = null;
    patch({ status: 'idle', elapsedSec: 0, take, error: stoppedForLimit });
  };

  const requestStop = (): boolean => {
    const activeRecorder = recorder;
    if (!activeRecorder || activeRecorder.state === 'inactive') return false;
    stopPending = true;
    try {
      activeRecorder.stop();
      return true;
    } catch {
      stopPending = false;
      return false;
    }
  };

  const stopForLimit = (message: string) => {
    if (limitError) return;
    limitError = message;
    timeline.recordEvent('session', message);
    if (timeline.getRecording()) timeline.stopRecording();
    if (recorder && !stopPending && !requestStop()) finalizeTake();
  };

  const startTicking = () => {
    stopTicking();
    tickTimer = window.setInterval(() => {
      const elapsedSec = currentElapsed();
      if (elapsedSec >= maxAudioDurationSec) {
        stopForLimit(
          `Recording stopped at the ${fmtRecClock(maxAudioDurationSec)} duration limit.`,
        );
        return;
      }
      patch({ elapsedSec });
    }, 500);
  };

  const discardTake = () => {
    if (state.take) URL.revokeObjectURL(state.take.url);
    if (state.take || state.error) patch({ take: null, error: null });
  };

  const dispose = () => {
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
    if (timeline.getRecording()) timeline.stopRecording();
    if (state.take) URL.revokeObjectURL(state.take.url);
    state = { ...IDLE_STATE };
    setLevel(0);
    syncNavigationRisk();
    emit();
  };

  registerAccountSessionReset(dispose);
  onAccountStateCleared(dispose);
  runtime.onAccountReset(dispose);

  return {
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    subscribeLevel: (l) => {
      levelListeners.add(l);
      return () => levelListeners.delete(l);
    },
    getState: () => state,
    getLevel: () => level,
    setDevice: (deviceId) => patch({ deviceId }),
    start: async () => {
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
        if (requestEpoch !== engineEpoch || recorder !== ownedRecorder) return;
        finalizeTake();
      };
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
      const beatsAlreadyRunning = timeline.getRecording();
      takeBeatOffset = beatsAlreadyRunning ? timeline.currentBeatSeconds() : 0;
      if (!beatsAlreadyRunning) timeline.startRecording();
      timeline.recordEvent('session', 'Audio recording started');
      return true;
    },
    pause: () => {
      if (state.status !== 'recording' || !recorder) return;
      capturedSec += (performance.now() - segmentStartedAt) / 1000;
      segmentStartedAt = performance.now();
      try {
        recorder.pause();
      } catch {
        return;
      }
      stopTicking();
      stopLevelMeter();
      patch({ status: 'paused', elapsedSec: currentElapsed() });
      timeline.recordEvent('session', 'Recording paused');
    },
    resume: () => {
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
      timeline.recordEvent('session', 'Recording resumed');
    },
    stop: () => {
      if (stopPending) return;
      if (state.status !== 'recording' && state.status !== 'paused') return;
      if (state.status === 'recording') {
        capturedSec += (performance.now() - segmentStartedAt) / 1000;
        segmentStartedAt = performance.now();
      }
      timeline.recordEvent('session', 'Audio recording stopped');
      if (timeline.getRecording()) timeline.stopRecording();
      if (!requestStop()) finalizeTake();
    },
    discardTake,
    discardTakeIfEndedAt: (endedAt) => {
      if (state.take?.endedAt === endedAt) discardTake();
    },
    dispose,
    clearError: () => {
      if (state.error) patch({ error: null });
    },
    resetForTests: () => {
      stopPending = false;
      disposeAfterStop = false;
      dispose();
      engineEpoch = 0;
      maxAudioDurationSec = DEFAULT_MAX_AUDIO_DURATION_SEC;
      maxAudioBytes = DEFAULT_MAX_AUDIO_BYTES;
    },
    setLimitsForTests: (options) => {
      if (options.durationSec != null) maxAudioDurationSec = options.durationSec;
      if (options.bytes != null) maxAudioBytes = options.bytes;
    },
  };
}

function getAudioRecorder(runtime: AppRuntime): AudioRecorderStore {
  return runtime.get(AUDIO_RECORDER_TOKEN, createAudioRecorderStore);
}

export function useRecorderLevel(): number {
  const store = getAudioRecorder(useAppRuntime());
  return useSyncExternalStore(store.subscribeLevel, store.getLevel, () => 0);
}

export function subscribeRecorder(
  l: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  return getAudioRecorder(runtime).subscribe(l);
}

export function getRecorderState(runtime: AppRuntime = currentAppRuntime()): RecorderState {
  return getAudioRecorder(runtime).getState();
}

export function useRecorderStatus(): RecorderState['status'] {
  const store = getAudioRecorder(useAppRuntime());
  const read = useCallback(() => store.getState().status, [store]);
  return useSyncExternalStore(store.subscribe, read, () => 'idle');
}

export function useRecorderTake(): RecorderState['take'] {
  const store = getAudioRecorder(useAppRuntime());
  const read = useCallback(() => store.getState().take, [store]);
  return useSyncExternalStore(store.subscribe, read, () => null);
}

export function useRecorderElapsedSec(): number {
  const store = getAudioRecorder(useAppRuntime());
  const read = useCallback(() => store.getState().elapsedSec, [store]);
  return useSyncExternalStore(store.subscribe, read, () => 0);
}

export function useRecorderDeviceId(): RecorderState['deviceId'] {
  const store = getAudioRecorder(useAppRuntime());
  const read = useCallback(() => store.getState().deviceId, [store]);
  return useSyncExternalStore(store.subscribe, read, () => null);
}

export function useRecorderError(): RecorderState['error'] {
  const store = getAudioRecorder(useAppRuntime());
  const read = useCallback(() => store.getState().error, [store]);
  return useSyncExternalStore(store.subscribe, read, () => null);
}

export function setRecorderDevice(
  deviceId: string | null,
  runtime: AppRuntime = currentAppRuntime(),
) {
  getAudioRecorder(runtime).setDevice(deviceId);
}

export function startAudioRecording(runtime: AppRuntime = currentAppRuntime()): Promise<boolean> {
  return getAudioRecorder(runtime).start();
}

export function pauseAudioRecording(runtime: AppRuntime = currentAppRuntime()) {
  getAudioRecorder(runtime).pause();
}

export function resumeAudioRecording(runtime: AppRuntime = currentAppRuntime()) {
  getAudioRecorder(runtime).resume();
}

export function stopAudioRecording(runtime: AppRuntime = currentAppRuntime()) {
  getAudioRecorder(runtime).stop();
}

export function discardTake(runtime: AppRuntime = currentAppRuntime()) {
  getAudioRecorder(runtime).discardTake();
}

export function discardTakeIfEndedAt(
  endedAt: number,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  getAudioRecorder(runtime).discardTakeIfEndedAt(endedAt);
}

export function disposeAudioRecorder(runtime: AppRuntime = currentAppRuntime()): void {
  getAudioRecorder(runtime).dispose();
}

export function clearRecorderError(runtime: AppRuntime = currentAppRuntime()) {
  getAudioRecorder(runtime).clearError();
}

export function __resetRecorderForTests(runtime: AppRuntime = currentAppRuntime()) {
  getAudioRecorder(runtime).resetForTests();
}

export function __setAudioRecordingLimitsForTests(
  options: { durationSec?: number; bytes?: number },
  runtime: AppRuntime = currentAppRuntime(),
): void {
  getAudioRecorder(runtime).setLimitsForTests(options);
}
