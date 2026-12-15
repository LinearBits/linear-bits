import { normalizeEditorLanguage } from './languageAliases';

export type FuncLineTone = 'hl-line-entry' | 'hl-line-func';

/** Classify a line as main entry signature vs nested/helper func signature. */
export function funcLineTone(trimmed: string, lang: string): FuncLineTone | null {
  // Resolve aliases (`golang`, `python3`, `jsx`, …) so DB content tagged with one
  // still gets signature styling instead of falling through to null.
  const l = normalizeEditorLanguage(lang);
  if (l === 'go') {
    if (/^func\s+(?:\([^)]*\)\s*)?\w+\s*\(/.test(trimmed)) return 'hl-line-entry';
    if (/\bfunc\s*\(/.test(trimmed)) return 'hl-line-func';
    return null;
  }
  if (l === 'js' || l === 'javascript' || l === 'ts' || l === 'typescript') {
    if (/^function\s+\w+\s*\(/.test(trimmed)) return 'hl-line-entry';
    if (/\bfunction\s*\(/.test(trimmed) || /^const\s+\w+\s*=\s*\(/.test(trimmed))
      return 'hl-line-func';
    return null;
  }
  if (l === 'py' || l === 'python') {
    if (/^def\s+\w+\s*\(/.test(trimmed)) return 'hl-line-entry';
    return null;
  }
  if (l === 'java') {
    if (/^(public|private|protected|static|final)[\w\s<>\[\],]*\s+\w+\s*\(/.test(trimmed))
      return 'hl-line-entry';
    if (
      /^[\w<>\[\],]+\s+\w+\s*\(/.test(trimmed) &&
      !/^(return|new|if|for|while|switch)\b/.test(trimmed)
    )
      return 'hl-line-func';
    return null;
  }
  if (l === 'rust' || l === 'rs') {
    if (/^(?:pub\s+)?fn\s+\w+\s*\(/.test(trimmed)) return 'hl-line-entry';
    if (/\bfn\s*\(/.test(trimmed)) return 'hl-line-func';
    return null;
  }
  return null;
}

/** True when any line is a top-level function signature (for tray border styling). */
export function pieceHasEntrySignature(code: string, lang: string): boolean {
  const normalizedLang = lang.trim();
  return code
    .split('\n')
    .some((line) => funcLineTone(line.trim(), normalizedLang) === 'hl-line-entry');
}

export const ENTRY_SIG =
  /^(?:func\s+(?:\([^)]*\)\s*)?(\w+)|function\s+(\w+)|def\s+(\w+)|(?:pub\s+)?fn\s+(\w+))([\s\S]*)$/;
