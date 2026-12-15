import { knownAppOrigins, memoryAppUrl } from '@linearbits/shared';

export function resolveAuthReturnUrl(
  currentHref: string,
  memoryHref = memoryAppUrl(),
  allowedOrigins: readonly string[] = knownAppOrigins(),
): string | null {
  try {
    const current = new URL(currentHref);
    const value = current.searchParams.get('return_to');
    const app = current.searchParams.get('return_app');
    if (!value || (app !== null && app !== 'memory')) return null;
    if ([...value].some((character) => character.charCodeAt(0) <= 32 || character === '\\')) {
      return null;
    }
    if (value.startsWith('//')) return null;
    if (!value.startsWith('/') && !/^https?:\/\//i.test(value)) return null;

    const base = app === 'memory' ? new URL(memoryHref).origin : current.origin;
    const target = new URL(value, base);
    if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) {
      return null;
    }
    if (target.origin !== current.origin && !allowedOrigins.includes(target.origin)) return null;
    return target.href === current.href ? null : target.href;
  } catch {
    return null;
  }
}
