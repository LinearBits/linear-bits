import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';

const LANGUAGE_ALIASES: Readonly<Record<string, string>> = {
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  py3: 'python',
  rb: 'ruby',
  rs: 'rust',
  'c++': 'cpp',
  cxx: 'cpp',
  cc: 'cpp',
  cs: 'csharp',
  'c#': 'csharp',
  golang: 'go',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  md: 'markdown',
  kt: 'kotlin',
};

function normalizeEditorLanguage(raw: string): string {
  const key = raw.trim().toLowerCase();
  return LANGUAGE_ALIASES[key] ?? key;
}

interface DetectedCodeLanguage {
  lang: string;
  confidence: number;
}

export type CodeLanguageDetector = (code: string) => Promise<DetectedCodeLanguage | null>;

export const CodeLanguageDetectorContext = createContext<CodeLanguageDetector | null>(null);

export function useCodeLanguageDetectorContext(): CodeLanguageDetector | null {
  return useContext(CodeLanguageDetectorContext);
}

const PASTE_MIN_LINES = 3;
const PASTE_MIN_CHARS = 80;
const PASTE_MIN_CONFIDENCE = 0.8;
export const PASTE_DEBOUNCE_MS = 350;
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
  from: string;
}

export function usePasteLanguageSuggestion({
  lang,
  languages,
  detect,
  onSwitch,
}: {
  lang: string;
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
      <span
        className="ml-badge"
        title="Language detected by a LinearBits machine-learning model"
        aria-label="ML"
      >
        ML
      </span>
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
