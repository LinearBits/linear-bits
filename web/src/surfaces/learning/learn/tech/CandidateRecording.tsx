import { useEffect, useRef, useState } from 'react';
import {
  describeMicError,
  fmtRecClock,
  pickMimeType,
  recorderSupported,
} from '@/lib/interview/audioRecorderHelpers';
import { setPendingRecordingRisk } from '@/lib/navigation/pendingRecordingGuard';

const maxSeconds = 120;
const maxBytes = 10 * 1024 * 1024;

export function AudioPreview({ audio }: { audio: Blob }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(audio);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [audio]);
  return url ? <audio className="max-w-full" controls src={url} preload="metadata" /> : null;
}

export function CandidateRecording({
  audio,
  onChange,
  onBusy,
}: {
  audio: Blob | undefined;
  onChange: (audio: Blob | undefined) => void;
  onBusy: (active: boolean) => void;
}) {
  const [error, setError] = useState('');
  const [status, setStatus] = useState<'idle' | 'requesting' | 'recording' | 'stopping'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const cancel = useRef<(() => void) | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);

  async function start() {
    if (cancel.current) return;
    if (!recorderSupported() || !pickMimeType()) {
      setError('Recording is unavailable in this browser. Type your answer instead.');
      return;
    }
    setError('');
    setElapsed(0);
    setStatus('requesting');
    onBusy(true);
    setPendingRecordingRisk('take-home', true);
    let active = true;
    let stream: MediaStream | undefined;
    let recorder: MediaRecorder | undefined;
    let clock: number | undefined;
    const release = () => {
      active = false;
      window.clearInterval(clock);
      stream?.getTracks().forEach((track) => track.stop());
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      cancel.current = null;
      stop.current = null;
      setPendingRecordingRisk('take-home', false);
      onBusy(false);
    };
    cancel.current = release;
    const finish = (message: string) => {
      release();
      setStatus('idle');
      setError(message);
    };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const capture = new MediaRecorder(stream, {
        mimeType: pickMimeType(),
        audioBitsPerSecond: 64000,
      });
      recorder = capture;
      const chunks: Blob[] = [];
      let bytes = 0;
      capture.ondataavailable = ({ data }) => {
        if (!active || !data.size) return;
        bytes += data.size;
        if (bytes > maxBytes) finish('Recording exceeded 10 MB. Try a shorter answer.');
        else chunks.push(data);
      };
      capture.onerror = () => {
        if (active) finish('Recording stopped. Try again or type your answer.');
      };
      capture.onstop = () => {
        if (!active) return;
        if (bytes) onChange(new Blob(chunks, { type: capture.mimeType }));
        finish(bytes ? '' : 'No audio captured. Try again or type your answer.');
      };
      capture.start(1000);
      setStatus('recording');
      stop.current = () => {
        if (capture.state === 'inactive') return;
        setStatus('stopping');
        window.clearInterval(clock);
        capture.stop();
      };
      const started = performance.now();
      clock = window.setInterval(() => {
        const seconds = Math.floor((performance.now() - started) / 1000);
        setElapsed(seconds);
        if (seconds >= maxSeconds) stop.current?.();
      }, 250);
    } catch (cause) {
      if (active) finish(describeMicError(cause));
    }
  }

  return (
    <div className="space-y-2">
      {audio && <AudioPreview audio={audio} />}
      <div className="flex flex-wrap items-center gap-2">
        {status === 'idle' ? (
          <>
            <button
              tabIndex={0}
              type="button"
              className="tech-chip-btn"
              onClick={() => void start()}
            >
              {audio ? 'Record again' : 'Record answer'}
            </button>
            {audio && (
              <button
                tabIndex={0}
                type="button"
                className="tech-chip-btn"
                onClick={() => onChange(undefined)}
              >
                Delete recording
              </button>
            )}
            <span className="text-xs text-ink3">Up to 2 minutes · 10 MB</span>
          </>
        ) : status === 'recording' ? (
          <button
            tabIndex={0}
            type="button"
            className="tech-chip-btn text-bad"
            onClick={() => stop.current?.()}
          >
            Stop recording · {fmtRecClock(elapsed)}
          </button>
        ) : (
          <span role="status">
            {status === 'requesting' ? 'Waiting for microphone permission…' : 'Saving recording…'}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
