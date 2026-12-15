const LANGUAGE_ALIASES: Readonly<Record<string, string>> = {
  js: 'javascript',
  jsx: 'javascript',
  node: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  py3: 'python',
  python3: 'python',
  golang: 'go',
  rs: 'rust',
};

function normalizeEditorLanguage(raw: string): string {
  const key = raw.trim().toLowerCase();
  return LANGUAGE_ALIASES[key] ?? key;
}

export type FuncLineTone = 'hl-line-entry' | 'hl-line-func';

export function funcLineTone(trimmed: string, lang: string): FuncLineTone | null {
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

export function pieceHasEntrySignature(code: string, lang: string): boolean {
  const normalizedLang = lang.trim();
  return code
    .split('\n')
    .some((line) => funcLineTone(line.trim(), normalizedLang) === 'hl-line-entry');
}
