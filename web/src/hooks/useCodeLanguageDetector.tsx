import { useMemo, type ReactNode } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  CodeLanguageDetectorContext,
  type CodeLanguageDetector,
} from '@linearbits/block-editor/pasteLanguageSuggestion';
import { fetchMlTool } from '@/platform/api/mlApi';
import { useMlGate } from './useMlInsight';

/**
 * The pad `codelang` tool as a paste detector for editors, or null when this
 * viewer may not ask (a guest, an unresolved session). A refusal from the tools
 * route resolves null, so an untrained model or a spent meter shows nothing.
 */
export function useCodeLanguageDetector(): CodeLanguageDetector | null {
  const runtime = useAppRuntime();
  const { gate, owner } = useMlGate('tools');
  return useMemo(() => {
    if (gate !== 'open' || !owner) return null;
    return async (code: string) => {
      const outcome = await fetchMlTool('codelang', { code }, runtime);
      if (!outcome.available) return null;
      const { lang, confidence } = outcome.result;
      return typeof lang === 'string' &&
        typeof confidence === 'number' &&
        Number.isFinite(confidence)
        ? { lang, confidence }
        : null;
    };
  }, [gate, owner, runtime]);
}

/**
 * Hands the detector to `@linearbits/block-editor` code blocks below it, which
 * live in a standalone package and cannot reach the ML client themselves.
 */
export function CodeLanguageDetectorProvider({ children }: { children: ReactNode }) {
  const detect = useCodeLanguageDetector();
  return (
    <CodeLanguageDetectorContext.Provider value={detect}>
      {children}
    </CodeLanguageDetectorContext.Provider>
  );
}
