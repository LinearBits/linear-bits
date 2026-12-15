/**
 * Helpers the code runner proxy (runner.mjs) and the trusted judge
 * (../judgeServer.mjs) both need. They used to be two hand-kept copies, so a
 * fix to one (the limiter's eviction sweep, the loopback rule) could miss the
 * other. The configuration helpers they share live in config.mjs and are
 * re-exported here for existing callers.
 */
export {
  boundedInteger,
  isConfiguredLearnHost,
  isPublicLearnHost,
  normalizeOrigin,
  productionRuntime,
  resolveRunnerEndpoint,
} from './config.mjs';

export function byteLength(value) {
  return Buffer.byteLength(value, 'utf8');
}

/**
 * Fixed-window per-key limiter. Returns a fresh, independent limiter instance:
 * `consume(key, now?)` answers `{ limited, retryAfterMs }`.
 */
export function createRateLimiter({ windowMs, max }) {
  const hits = new Map();
  let nextSweepAt = 0;

  function consume(key, now = Date.now()) {
    // A key is only ever revisited if that same client comes back, so a botnet
    // — or one bucket per NAT'd learner — left every expired window resident
    // forever and the Map grew until the process ran out of memory. One pass
    // per window is enough: nothing can expire faster than that.
    if (now >= nextSweepAt) {
      for (const [existing, expired] of hits) {
        if (now >= expired.resetAt) hits.delete(existing);
      }
      nextSweepAt = now + windowMs;
    }
    const entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return { limited: false };
    }
    if (entry.count >= max) {
      return { limited: true, retryAfterMs: entry.resetAt - now };
    }
    entry.count += 1;
    return { limited: false };
  }

  // Live bucket count, so the eviction contract above is observable in tests.
  Object.defineProperty(consume, 'size', { get: () => hits.size });
  return consume;
}

/**
 * The file name Piston compiles a submission under. Java needs the public
 * class's name; an explicit, valid `requestedName` wins.
 */
export function sourceFileName(language, source, requestedName) {
  if (language === 'go') return 'main.go';
  if (language === 'python') return 'main.py';
  if (language === 'typescript') return 'main.ts';
  if (/^[A-Za-z_$][\w$]*\.java$/.test(requestedName ?? '')) return requestedName;
  const declared =
    /public\s+(?:final\s+|abstract\s+)*class\s+([A-Za-z_$][\w$]*)/.exec(source)?.[1] ??
    /\bclass\s+([A-Za-z_$][\w$]*)/.exec(source)?.[1];
  return `${declared ?? 'Main'}.java`;
}
