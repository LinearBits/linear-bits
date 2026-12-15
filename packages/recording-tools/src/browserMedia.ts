interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}

export interface Recognizer {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives?: number;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

interface SpeechOptions {
  create(): Recognizer;
  onStart(): void;
  onResult(result: { spoken: string; interim: string; finals: string[] }): void;
  onError(error: string): void;
  onPause(): void;
  restartDelay(attempt: number): number | null;
}

export function createSpeechSession(options: SpeechOptions): { start(): void; stop(): void } {
  let current: Recognizer | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retries = 0;
  const listen = () => {
    timer = undefined;
    const finalized = new Set<number>();
    const startedAt = Date.now();
    let blocked = false;
    try {
      const recognition = options.create();
      current = recognition;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.maxAlternatives = 1;
      recognition.onstart = () => {
        if (current === recognition) options.onStart();
      };
      recognition.onresult = ({ resultIndex, results }) => {
        if (current !== recognition) return;
        retries = 0;
        let spoken = '';
        let interim = '';
        const finals: string[] = [];
        for (let index = resultIndex; index < results.length; index++) {
          const result = results[index];
          const text = result?.[0]?.transcript ?? '';
          if (result?.isFinal) {
            if (finalized.has(index)) continue;
            finalized.add(index);
            finals.push(text);
          } else {
            interim += text;
          }
          spoken += text;
        }
        if (spoken) options.onResult({ spoken, interim, finals });
      };
      recognition.onerror = ({ error = 'unknown' }) => {
        if (current !== recognition) return;
        if (error === 'not-allowed' || error === 'service-not-allowed') blocked = true;
        options.onError(error);
      };
      recognition.onend = () => {
        if (current !== recognition) return;
        current = undefined;
        if (Date.now() - startedAt > 10_000) retries = 0;
        const delay = blocked ? null : options.restartDelay(++retries);
        if (delay === null) options.onPause();
        else timer = setTimeout(listen, delay);
      };
      recognition.start();
    } catch {
      current = undefined;
      options.onError('start-failed');
      options.onPause();
    }
  };
  return {
    start() {
      if (current || timer !== undefined) return;
      retries = 0;
      listen();
    },
    stop() {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      const recognition = current;
      current = undefined;
      try {
        recognition?.stop();
      } catch {
        // A browser can end recognition just before the caller stops it.
      }
    },
  };
}

interface AudioMeterOptions {
  fftSize: number;
  intervalMs?: number;
  resume?: boolean;
  onSample(data: Uint8Array, stream: MediaStream): void;
  onStart?(): void;
  onEnded?(): void;
  onError(error: unknown): void;
}

export interface AudioMeter {
  start(): Promise<void>;
  stop(): void;
  tracks(): MediaStreamTrack[];
}

export function createAudioMeter(options: AudioMeterOptions): AudioMeter {
  let generation = 0;
  let running = false;
  let stream: MediaStream | undefined;
  let audio: AudioContext | undefined;
  let frame: number | undefined;

  function stop() {
    running = false;
    ++generation;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    const previous = stream;
    stream = undefined;
    previous?.getTracks().forEach((track) => track.stop());
    void audio?.close().catch(() => {});
    audio = undefined;
  }

  async function start() {
    if (running) return;
    running = true;
    const attempt = ++generation;
    try {
      const next = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (attempt !== generation) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = next;
      const Audio =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Audio) throw new Error('Web Audio unavailable');
      const context = new Audio();
      audio = context;
      if (options.resume) await context.resume();
      if (attempt !== generation) return;
      const analyser = context.createAnalyser();
      analyser.fftSize = options.fftSize;
      context.createMediaStreamSource(next).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let publishedAt = Number.NEGATIVE_INFINITY;
      const sample = (now: number) => {
        if (generation !== attempt) return;
        if (now - publishedAt >= (options.intervalMs ?? 0)) {
          publishedAt = now;
          analyser.getByteFrequencyData(data);
          options.onSample(data, next);
        }
        if (generation === attempt) frame = requestAnimationFrame(sample);
      };
      for (const track of next.getAudioTracks()) {
        track.addEventListener(
          'ended',
          () => {
            if (generation !== attempt) return;
            stop();
            options.onEnded?.();
          },
          { once: true },
        );
      }
      sample(performance.now());
      if (attempt === generation) options.onStart?.();
    } catch (error) {
      if (attempt !== generation) return;
      stop();
      options.onError(error);
    }
  }
  return { start, stop, tracks: () => stream?.getAudioTracks() ?? [] };
}
