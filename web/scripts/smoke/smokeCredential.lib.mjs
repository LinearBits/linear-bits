export function parseSmokeCredential(raw, variableName) {
  if (!raw?.trim()) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed.name !== 'string' || typeof parsed.value !== 'string') {
      throw new Error(`${variableName} JSON needs string name and value fields.`);
    }
    return { name: parsed.name, value: parsed.value };
  }
  const split = trimmed.indexOf('=');
  if (split <= 0) throw new Error(`${variableName} must be name=value or JSON.`);
  return { name: trimmed.slice(0, split), value: trimmed.slice(split + 1) };
}
