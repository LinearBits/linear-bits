/**
 * The app's one speech-synthesis call site.
 *
 * Everything spoken anywhere goes through `useSpokenLine`, because the
 * synthesiser is a single global queue with a single `cancel()`: two hooks
 * each holding their own utterance would silence each other's lines at random.
 * One owner, one cancel.
 *
 * Speech is always an ADDITION to something already on the page. Nothing
 * spoken here belongs in an `aria-live` region as well — a screen-reader user
 * would hear the line twice, once from the page and once from the synthesiser.
 */
import { useEffect, useRef, useState } from 'react';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';

/** A hair above natural pace: quick enough to keep a walk moving, still plain. */
const SPEECH_RATE = 1.05;

type Speech = Readonly<{
  synth: SpeechSynthesis;
  Utterance: typeof SpeechSynthesisUtterance;
}>;

/**
 * Absent on the server, in happy-dom and in older browsers — and a browser can
 * carry `speechSynthesis` without the constructor that feeds it. Both or
 * neither: half an API is the same as none.
 */
function speechApi(): Speech | null {
  if (typeof window === 'undefined') return null;
  const synth = window.speechSynthesis;
  const Utterance = window.SpeechSynthesisUtterance;
  if (!synth || typeof Utterance !== 'function') return null;
  return { synth, Utterance };
}

/** The `narration` switch: off, nothing is spoken and narrate controls hide on it. */
export function useNarrationEnabled(): boolean {
  return useFeatureFlag('narration');
}

export function isNarrationSupported(): boolean {
  return speechApi() !== null;
}

function startSpokenLine(
  speech: Speech,
  line: string,
  setSpeaking: (speaking: boolean) => void,
  onFinished: () => void,
): () => void {
  const utterance = new speech.Utterance(line);
  utterance.rate = SPEECH_RATE;
  // `cancel()` fires `end` on the utterance it kills. Without this latch the
  // cleanup would report a stopped line as a finished one, and a caller that
  // advances on completion would take one more step on its way out.
  let live = true;
  const settle = (finished: boolean) => {
    if (!live) return;
    live = false;
    setSpeaking(false);
    if (finished) onFinished();
  };
  utterance.onend = () => settle(true);
  utterance.onerror = () => settle(false);

  speech.synth.cancel();
  setSpeaking(true);
  speech.synth.speak(utterance);

  // Disabled, changed line, unmounted — all three stop mid-word rather than
  // let the queue finish reading a line nobody is looking at any more.
  return () => {
    settle(false);
    speech.synth.cancel();
  };
}

/**
 * Speaks one line while `enabled`, and says when it finished.
 *
 * The line itself is the identity of the utterance: a line equal to the one
 * being spoken does not start a second reading. Callers whose lines are steps
 * in a sequence must therefore make each step's line its own string (name the
 * cue, not only its value) — a repeat reads as silence, which is the safe way
 * for this to fail.
 */
export function useSpokenLine({
  enabled,
  line,
  onSpoken,
}: Readonly<{
  enabled: boolean;
  line: string | undefined;
  /** Fires when THIS line finishes. A line that was cancelled never finished. */
  onSpoken?: (() => void) | undefined;
}>): { speaking: boolean } {
  const narrationEnabled = useNarrationEnabled();
  const speak = enabled && narrationEnabled;
  const [speaking, setSpeaking] = useState(false);
  // Hosts rebuild this callback on every render; keying the utterance on its
  // identity would restart the line the learner is halfway through hearing.
  const onSpokenRef = useRef(onSpoken);
  onSpokenRef.current = onSpoken;

  useEffect(() => {
    if (!speak || !line) return;
    const speech = speechApi();
    if (!speech) return;
    return startSpokenLine(speech, line, setSpeaking, () => onSpokenRef.current?.());
  }, [speak, line]);

  return { speaking };
}

/** Speaks the current caption via the Web Speech API when narration is enabled. */
export function useNarration(narrate: boolean, caption: string | undefined): void {
  useSpokenLine({ enabled: narrate, line: caption });
}
