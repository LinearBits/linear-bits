/**
 * Typed readers for Vite `import.meta.env` keys. Prefer these over raw
 * `import.meta.env.VITE_*` so call sites stay consistent and testable via
 * `vi.stubEnv`.
 *
 * Vite only statically replaces literal property accesses — keep each reader
 * on a concrete key (no dynamic `import.meta.env[name]` for URL strings).
 */

export type ViteEnvUrlKey = 'VITE_API_SERVER_URL' | 'VITE_HOCUSPOCUS_URL' | 'VITE_PISTON_URL';

function trimOrUndefined(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed ? trimmed : undefined;
}

export function readEnvUrl(key: ViteEnvUrlKey): string | undefined {
  switch (key) {
    case 'VITE_API_SERVER_URL':
      return trimOrUndefined(import.meta.env.VITE_API_SERVER_URL);
    case 'VITE_HOCUSPOCUS_URL':
      return trimOrUndefined(import.meta.env.VITE_HOCUSPOCUS_URL);
    case 'VITE_PISTON_URL':
      return trimOrUndefined(import.meta.env.VITE_PISTON_URL);
  }
}

export type ViteEnvFlagKey =
  | 'VITE_YJS_SHADOW'
  | 'VITE_YJS_SUBDOC_SHADOW'
  | 'VITE_YJS_SUBDOC_TRANSPORT';

/**
 * Boolean flag from env. Accepts the string `"true"` / `"false"` only;
 * anything else (including unset) returns `defaultValue`.
 *
 * Literal accesses only: a computed `import.meta.env[name]` makes Vite inline
 * the entire env object — every build-machine VITE_* value — into the chunk.
 */
export function readEnvFlag(name: ViteEnvFlagKey, defaultValue: boolean): boolean {
  const raw = (() => {
    switch (name) {
      case 'VITE_YJS_SHADOW':
        return import.meta.env.VITE_YJS_SHADOW as unknown;
      case 'VITE_YJS_SUBDOC_SHADOW':
        return import.meta.env.VITE_YJS_SUBDOC_SHADOW as unknown;
      case 'VITE_YJS_SUBDOC_TRANSPORT':
        return import.meta.env.VITE_YJS_SUBDOC_TRANSPORT as unknown;
    }
  })();
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return defaultValue;
}

/**
 * Owner-operated status page (Better Stack), or '' until one exists. The
 * footer omits its link on ''. `env` is injectable for tests.
 */
export function readStatusPageUrl(env: Record<string, unknown> = import.meta.env): string {
  const raw = env.VITE_STATUS_PAGE_URL;
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  return /^https:\/\//.test(trimmed) ? trimmed : '';
}

export function readSourceCodeUrl(env: Record<string, unknown> = import.meta.env): string {
  const raw = env.VITE_SOURCE_CODE_URL;
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const url = new URL(raw.trim());
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    // An unset or invalid URL leaves the source link hidden.
  }
  return '';
}

const PRODUCTION_ORIGIN = 'https://linearbits.com';

function httpOrigin(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The origin of the deployment this code runs on — `https://linearbits.com` in
 * production, the development hub on development — for absolute links a person
 * copies or follows (embed snippets, badges, share links). In-app navigation
 * should stay relative instead. Falls back to the build's VITE_PUBLIC_APP_URL
 * where there is no page (prerender, tests), and to production last. SEO
 * canonicals use CANONICAL_ORIGIN, never this.
 */
export function appOrigin(
  location: { origin?: string } | undefined = typeof window === 'undefined'
    ? undefined
    : window.location,
  publicAppUrl: unknown = import.meta.env.VITE_PUBLIC_APP_URL,
): string {
  return httpOrigin(location?.origin) ?? httpOrigin(publicAppUrl) ?? PRODUCTION_ORIGIN;
}
