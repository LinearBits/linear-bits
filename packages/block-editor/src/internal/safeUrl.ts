function allowedUrl(raw: unknown, fallback: string): string {
  const value = String(raw ?? '');
  if (!value) return fallback;
  const probe = value.replace(/[\u0000-\u0020\u007f]/g, '').toLowerCase();
  if (probe.startsWith('/') && !probe.startsWith('//') && !probe.startsWith('/\\')) return value;
  if (probe.startsWith('#')) return value;
  if (/^(https?:|mailto:)/.test(probe)) return value;
  return fallback;
}

export function safeHref(raw: unknown): string {
  return allowedUrl(raw, '#');
}

export function safeSrc(raw: unknown): string {
  return allowedUrl(raw, '');
}
