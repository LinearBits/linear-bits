import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import { MlBadge } from '@linearbits/design/components/MlBadge';
import { normalizeEditorLanguage } from '@/lib/editor/languageAliases';

/**
 * "Looks like Python — switch?" after a learner pastes a snippet that does not
 * look like the editor's language. The model call is a product service, so it
 * reaches code editors via `detect`; with no detector — a guest, a closed tools
 * route, a bare harness — nothing is ever asked or shown. The suggestion never
 * switches on its own: the learner chooses Switch or Dismiss.
 */

interface DetectedCodeLanguage {
  lang: string;
  confidence: number;
}

/** Resolves null when there is no answer worth showing (no model, a refusal, a failure). */
export type CodeLanguageDetector = (code: string) => Promise<DetectedCodeLanguage | null>;

/** A paste this small is a token or a line, not a snippet whose language is in doubt. */
const PASTE_MIN_LINES = 3;
const PASTE_MIN_CHARS = 80;
/** Contradicting the learner's own language choice needs a confident model. */
const PASTE_MIN_CONFIDENCE = 0.8;
/** Back-to-back pastes (paste, undo, paste again) ask once, about the last one. */
export const PASTE_DEBOUNCE_MS = 350;
/** Enough of a snippet to name its language; a large paste does not travel whole. */
const PASTE_SAMPLE_CHARS = 4_000;

export function isSubstantialPaste(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return trimmed.length >= PASTE_MIN_CHARS || trimmed.split(/\r\n|\r|\n/).length >= PASTE_MIN_LINES;
}

function pasteSample(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= PASTE_SAMPLE_CHARS) return trimmed;
  const cut = trimmed.lastIndexOf('\n', PASTE_SAMPLE_CHARS);
  return trimmed.slice(0, cut > 0 ? cut : PASTE_SAMPLE_CHARS);
}

export interface PasteLanguageOption {
  id: string;
  label: string;
}

interface Suggestion extends PasteLanguageOption {
  /** The editor language the paste landed in; a manual switch since retires it. */
  from: string;
}

/**
 * Wire `onPaste` to the element that wraps the editor. Each qualifying paste is
 * at most one detector call, debounced; a later paste, a language change or an
 * unmount drops an answer still in flight.
 */
export function usePasteLanguageSuggestion({
  lang,
  languages,
  detect,
  onSwitch,
}: {
  /** The editor's current language id. */
  lang: string;
  /** What the host's language picker offers; a guess outside it is never suggested. */
  languages: readonly PasteLanguageOption[];
  detect: CodeLanguageDetector | null;
  onSwitch: (id: string) => void;
}) {
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tokenRef = useRef(0);
  const latest = useRef({ lang, languages, detect, onSwitch });
  latest.current = { lang, languages, detect, onSwitch };

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      tokenRef.current += 1;
    },
    [],
  );

  const onPaste = useCallback((event: ClipboardEvent<HTMLElement>) => {
    const ask = latest.current.detect;
    if (!ask) return;
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (!isSubstantialPaste(text)) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    const token = ++tokenRef.current;
    const from = normalizeEditorLanguage(latest.current.lang);
    const snippet = pasteSample(text);
    setSuggestion(null);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void ask(snippet)
        .catch(() => null)
        .then((answer) => {
          if (token !== tokenRef.current || !answer) return;
          const { lang: now, languages: options } = latest.current;
          if (normalizeEditorLanguage(now) !== from) return;
          if (!(typeof answer.confidence === 'number' && answer.confidence >= PASTE_MIN_CONFIDENCE))
            return;
          const detected = normalizeEditorLanguage(answer.lang);
          if (!detected || detected === from) return;
          const option = options.find((entry) => normalizeEditorLanguage(entry.id) === detected);
          if (option) setSuggestion({ id: option.id, label: option.label, from });
        });
    }, PASTE_DEBOUNCE_MS);
  }, []);

  // A sign-out (no detector) or a manual language change retires the offer.
  const current =
    detect && suggestion && suggestion.from === normalizeEditorLanguage(lang) ? suggestion : null;

  const dismiss = useCallback(() => {
    tokenRef.current += 1;
    setSuggestion(null);
  }, []);

  const accept = useCallback(() => {
    if (!current) return;
    setSuggestion(null);
    latest.current.onSwitch(current.id);
  }, [current]);

  return {
    onPaste,
    suggestion: current ? { id: current.id, label: current.label } : null,
    accept,
    dismiss,
  };
}

/**
 * The inline offer. Hosts style it to their own chrome; the copy, roles and
 * Escape-to-dismiss stay the same everywhere it appears.
 */
export function PasteLanguageSuggestion({
  suggestion,
  onAccept,
  onDismiss,
  className,
  actionClassName,
}: {
  suggestion: PasteLanguageOption | null;
  onAccept: () => void;
  onDismiss: () => void;
  className?: string | undefined;
  actionClassName?: string | undefined;
}) {
  if (!suggestion) return null;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    onDismiss();
  };
  return (
    <div
      role="group"
      aria-label="Language suggestion"
      className={className}
      onKeyDown={onKeyDown}
      data-paste-language-suggestion=""
    >
      <MlBadge title="Language detected by a LinearBits machine-learning model" />
      <span role="status">Looks like {suggestion.label} — switch?</span>
      <button
        tabIndex={0}
        type="button"
        className={actionClassName}
        aria-label={`Switch the language to ${suggestion.label}`}
        onClick={onAccept}
      >
        Switch
      </button>
      <button
        tabIndex={0}
        type="button"
        className={actionClassName}
        aria-label="Dismiss the language suggestion"
        onClick={onDismiss}
      >
        Dismiss
      </button>
    </div>
  );
}
