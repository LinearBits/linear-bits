import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Every synced store must thread the engine's `opts` into its push, or say why not.
 *
 * `flush(final)` passes `{ keepalive: true }` so the write survives unload. A
 * store that declares `push: (data) => …` silently drops it and the request
 * becomes an ordinary fetch the browser cancels as the tab closes. Bookmarks
 * shipped that way and lost the last toggle before close; nothing caught it,
 * because the transport already accepted the argument and a narrower callback
 * still typechecks. The defect lives in the shape of the declaration rather than
 * in any behaviour one store's tests would exercise, so this scans the source.
 *
 * Some stores genuinely cannot be keepalive — a push that does a dependent read
 * before its write cannot complete during unload. Those opt out by name below,
 * which keeps the exemption a decision someone made rather than an oversight.
 */
const PERSISTENCE_DIR = join(import.meta.dirname, '..');

const KEEPALIVE_EXEMPT: Record<string, string> = {
  'learnProfile.ts':
    'mergeUserSettings sends the merge-patch PUT through the serialized settings queue, which has no keepalive option.',
  'dailyChallenge.ts': 'Read-only mirror — its push is a no-op that resolves SYNC_OK.',
  'typeAlongPrefs.ts':
    'mergeUserSettingsResult sends the merge-patch PUT through the same serialized settings queue, which has no keepalive option.',
  'xp.ts': 'Server-derived; the client never pushes, so its push is a no-op that resolves SYNC_OK.',
};

/** Extract each `push:` config value, following braces/parens so multi-line bodies are whole. */
function pushDeclarations(source: string): string[] {
  const declarations: string[] = [];
  const marker = /(^|\n)\s*push:\s*/g;
  let match: RegExpExecArray | null;
  while ((match = marker.exec(source)) != null) {
    let depth = 0;
    let index = match.index + match[0].length;
    const start = index;
    for (; index < source.length; index += 1) {
      const char = source[index];
      if (char === '(' || char === '{' || char === '[') depth += 1;
      else if (char === ')' || char === '}' || char === ']') {
        if (depth === 0) break;
        depth -= 1;
      } else if (char === ',' && depth === 0) break;
    }
    declarations.push(source.slice(start, index).trim());
  }
  return declarations;
}

/**
 * Passing the transport by reference (`push: pushCanonicalReviews`) forwards every
 * argument the engine supplies, so only arrow/function forms need checking.
 */
function threadsOpts(declaration: string): boolean {
  const arrow = declaration.indexOf('=>');
  if (arrow === -1) return true;
  const params = declaration.slice(0, arrow);
  const body = declaration.slice(arrow);
  return /\bopts\b/.test(params) && /\bopts\b/.test(body);
}

const files = readdirSync(PERSISTENCE_DIR)
  .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
  .map((name) => ({ name, source: readFileSync(join(PERSISTENCE_DIR, name), 'utf8') }))
  .filter(({ source }) => source.includes('createServerSync'));

describe('synced store push declarations', () => {
  it('finds the synced stores', () => {
    expect(files.length).toBeGreaterThan(3);
  });

  it.each(files.map(({ name }) => name))('%s forwards keepalive opts to its push', (name) => {
    const source = files.find((file) => file.name === name)!.source;
    const offenders = pushDeclarations(source).filter((d) => !threadsOpts(d));
    if (KEEPALIVE_EXEMPT[name]) {
      expect(offenders.length, `${name} now threads opts — drop its exemption`).toBeGreaterThan(0);
      return;
    }
    expect(offenders, `${name} drops the engine's keepalive opts`).toEqual([]);
  });
});
