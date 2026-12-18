export function toLinkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // `localhost:5173/x` and `example.com:8080` name a port, not a scheme; a bare
  // address is an email, which `https://` would have turned into a login on a host.
  const hostPort = /^(?:localhost|[a-z\d-]+(?:\.[a-z\d-]+)+):\d+(?:[/?#]|$)/i.test(trimmed);
  const candidate =
    !hostPort && /^[a-z][a-z\d+.-]*:/i.test(trimmed)
      ? trimmed
      : /^[^\s/@:]+@[^\s/@:]+\.[^\s/@:]+$/.test(trimmed)
        ? `mailto:${trimmed}`
        : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    return ['http:', 'https:', 'mailto:'].includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
}
