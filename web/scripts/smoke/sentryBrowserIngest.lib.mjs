export function parseBrowserSentryDsn(value) {
  const raw = String(value ?? '').trim();
  if (!raw) throw new Error('browser Sentry DSN is missing');
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('browser Sentry DSN is not a valid URL');
  }
  if (url.protocol !== 'https:') throw new Error('browser Sentry DSN must use HTTPS');
  if (!url.username) throw new Error('browser Sentry DSN is missing its public key');
  const parts = url.pathname.split('/').filter(Boolean);
  const projectId = parts.at(-1);
  if (!projectId || !/^\d+$/.test(projectId)) {
    throw new Error('browser Sentry DSN is missing a numeric project id');
  }
  const prefix = parts.slice(0, -1).join('/');
  const envelopePath = `${prefix ? `/${prefix}` : ''}/api/${projectId}/envelope/`;
  const envelopeUrl = new URL(envelopePath, url.origin);
  envelopeUrl.searchParams.set('sentry_key', decodeURIComponent(url.username));
  envelopeUrl.searchParams.set('sentry_version', '7');
  return {
    dsn: raw,
    origin: url.origin,
    publicKey: decodeURIComponent(url.username),
    projectId,
    envelopeUrl,
  };
}

export function corsAllowsOrigin(headers, appOrigin) {
  const allowedOrigin = headers.get('access-control-allow-origin');
  if (allowedOrigin !== '*' && allowedOrigin !== appOrigin) return false;
  const methods = headers.get('access-control-allow-methods');
  return !methods || methods.split(',').some((method) => method.trim().toUpperCase() === 'POST');
}

export function sentryTestEnvelope(config, { eventId, release, appOrigin, sentAt }) {
  const header = {
    event_id: eventId,
    dsn: config.dsn,
    sent_at: sentAt,
    sdk: { name: 'linear-pad.release-gate', version: '1.0.0' },
  };
  const item = { type: 'event', content_type: 'application/json' };
  const event = {
    event_id: eventId,
    timestamp: sentAt,
    platform: 'javascript',
    level: 'info',
    environment: 'release-gate',
    release,
    message: 'LinearBits browser Sentry CORS release gate',
    tags: { release_gate: 'LP-017', synthetic: 'true' },
    request: { url: `${appOrigin}/__sentry-release-gate` },
  };
  return `${JSON.stringify(header)}\n${JSON.stringify(item)}\n${JSON.stringify(event)}\n`;
}
