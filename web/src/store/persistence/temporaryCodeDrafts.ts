const drafts = new Map<string, string>();

export function loadTemporaryCodeDraft(key: string): string {
  return drafts.get(key) ?? '';
}

export function saveTemporaryCodeDraft(key: string, value: string): void {
  if (value) drafts.set(key, value);
  else drafts.delete(key);
}

export function clearTemporaryCodeDrafts(): void {
  drafts.clear();
}
