// Shared upstream HTTPS URL validation for edge Workers.

function isDisallowedUpstreamHost(hostname) {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split('.').map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  if (host.includes(':')) {
    if (
      host === '::' ||
      host === '::1' ||
      /^fe[89ab][0-9a-f]:/.test(host) ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:')
    ) {
      return true;
    }
  }
  return false;
}

export function configuredHttpsUrl(value, { allowPath = false } = {}) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      isDisallowedUpstreamHost(url.hostname) ||
      url.href !== url.origin + url.pathname ||
      (!allowPath && url.pathname !== '/')
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}
