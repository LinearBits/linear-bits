export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const LANGUAGE_ALIASES: Readonly<Record<string, string>> = {
  golang: 'go',
  node: 'javascript',
  jsx: 'javascript',
  js: 'javascript',
  tsx: 'typescript',
  ts: 'typescript',
  python3: 'python',
  py: 'python',
};

export function normalizeEditorLanguage(lang?: string): string {
  const normalized = (lang ?? '').trim().toLowerCase();
  return LANGUAGE_ALIASES[normalized] ?? normalized;
}
