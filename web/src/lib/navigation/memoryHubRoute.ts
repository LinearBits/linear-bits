import { decodeRoutePart, getAppBasePath, getHashBody, pathnameRest } from './appRoute';

export type MemoryHubTab = 'grammar' | 'rooms' | 'worlds' | 'recall' | 'code-to-pattern';

export interface MemoryHubTabMeta {
  readonly id: MemoryHubTab;
  readonly label: string;
  readonly description: string;
}

export const MEMORY_HUB_TABS: readonly MemoryHubTabMeta[] = [
  {
    id: 'grammar',
    label: 'Grammar',
    description: 'BigO City Decoder, 15 chapters, code pillars, cast & grammar spec',
  },
  {
    id: 'rooms',
    label: 'Rooms & Scenes',
    description: 'Split foyer queue, illustrated problem rooms & active recall workspace',
  },
  {
    id: 'worlds',
    label: '2D/3D Worlds',
    description: '3D BigO City districts, 3D Rooms Studio & 2D walkable memory palaces',
  },
  {
    id: 'recall',
    label: 'Mind Maps & Alphabet',
    description: 'Multi-column pattern mind maps & personal 0–9 / A–Z peg studio',
  },
  {
    id: 'code-to-pattern',
    label: 'Code to Pattern',
    description: 'Paste code to identify the algorithmic pattern and matching Memory House room',
  },
] as const;

export interface MemoryHubLocation {
  readonly tab: MemoryHubTab;
  readonly chapterId?: string;
  readonly drawer?: 'grammar';
  readonly roomSlug?: string;
  readonly worldId?: string;
  readonly chamberId?: string;
  readonly worldKind?: '2d' | '3d';
  readonly recallView?: 'mind-maps' | 'alphabet';
  readonly mapId?: string;
}

export function memoryHubPath(tab: MemoryHubTab = 'grammar'): string {
  const base = `${getAppBasePath()}/learn/memory`;
  return tab === 'grammar' ? base : `${base}/${tab}`;
}

export function parseMemoryHubLocation(pathname: string, search = ''): MemoryHubLocation | null {
  const rest = pathnameRest(pathname);
  if (rest !== 'learn/memory' && !rest.startsWith('learn/memory/')) return null;

  const tail = rest === 'learn/memory' ? [] : rest.slice('learn/memory/'.length).split('/');
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const sub = tail[0] ?? '';

  if (sub === 'rooms') {
    const roomSlug = tail[1] ? decodeRoutePart(tail[1]) : undefined;
    return { tab: 'rooms', ...(roomSlug ? { roomSlug } : {}) };
  }

  if (sub === 'worlds') {
    const worldId =
      (tail[1] ? decodeRoutePart(tail[1]) : undefined) ??
      (params.get('world')?.trim() || params.get('palace')?.trim() || undefined);
    const chamberId = params.get('chamber')?.trim() || undefined;
    const rawKind = params.get('kind');
    const worldKind = rawKind === '2d' || rawKind === '3d' ? rawKind : undefined;
    return {
      tab: 'worlds',
      ...(worldId ? { worldId } : {}),
      ...(chamberId ? { chamberId } : {}),
      ...(worldKind ? { worldKind } : {}),
    };
  }

  if (sub === 'recall') {
    const mapFromPath = tail[1] ? decodeRoutePart(tail[1]) : undefined;
    const mapId = mapFromPath ?? (params.get('map')?.trim() || undefined);
    const rawView = params.get('view');
    const recallView =
      rawView === 'alphabet' || rawView === 'mind-maps' ? rawView : mapId ? 'mind-maps' : undefined;
    return {
      tab: 'recall',
      ...(recallView ? { recallView } : {}),
      ...(mapId ? { mapId } : {}),
    };
  }

  if (sub === 'code-to-pattern') {
    return { tab: 'code-to-pattern' };
  }

  if (sub === '' || sub === 'grammar') {
    const chapterFromPath = sub === 'grammar' && tail[1] ? decodeRoutePart(tail[1]) : undefined;
    const chapterId = chapterFromPath ?? (params.get('chapter')?.trim() || undefined);
    const drawer = params.get('drawer') === 'grammar' ? ('grammar' as const) : undefined;
    return {
      tab: 'grammar',
      ...(chapterId ? { chapterId } : {}),
      ...(drawer ? { drawer } : {}),
    };
  }

  return { tab: 'grammar' };
}

export function isMemoryRoomsPath(pathname: string): boolean {
  const rest = pathnameRest(pathname);
  return (
    rest === 'learn/memory/rooms' ||
    rest.startsWith('learn/memory/rooms/') ||
    rest === 'learn/memory-rooms'
  );
}

export function isMemoryRecallPath(pathname: string): boolean {
  const rest = pathnameRest(pathname);
  return (
    rest === 'learn/memory/recall' ||
    rest.startsWith('learn/memory/recall/') ||
    rest === 'learn/memory-alphabet'
  );
}

export interface LegacyProblemResolution {
  readonly itemId: string;
  readonly hasRoom: boolean;
}

function appendQueryAndHash(path: string, params: URLSearchParams, hash: string): string {
  const qs = params.toString();
  const hashBody = getHashBody(hash);
  return `${path}${qs ? `?${qs}` : ''}${hashBody ? `#${hashBody}` : ''}`;
}

/**
 * Resolves any retired Memory / Visual Learning URL to its canonical location
 * inside `/learn/memory` (or `/learn/studio` for statement-only problem links).
 * Returns `null` when `pathname` is already canonical or belongs elsewhere.
 */
export function legacyMemoryRedirectTarget(
  pathname: string,
  search = '',
  hash = '',
  resolveProblemTarget?: (slug: string) => LegacyProblemResolution | undefined,
): string | null {
  const base = getAppBasePath();
  const rest = pathnameRest(pathname);
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const hashBody = getHashBody(hash);
  const prefixed = (path: string) => `${base}${path}`;

  if (rest === 'learn/memory-language') {
    return appendQueryAndHash(prefixed('/learn/memory'), params, hashBody);
  }
  if (rest.startsWith('learn/memory-language/')) {
    const chapter = decodeRoutePart(rest.slice('learn/memory-language/'.length));
    const target = chapter
      ? `/learn/memory/grammar/${encodeURIComponent(chapter)}`
      : '/learn/memory';
    return appendQueryAndHash(prefixed(target), params, hashBody);
  }

  if (rest === 'learn/pattern-verse') {
    const nextHash = hashBody && !hashBody.startsWith('c/') ? hashBody : 'cast';
    return appendQueryAndHash(prefixed('/learn/memory'), params, nextHash);
  }

  if (rest === 'learn/memory/city' || rest === 'erp/big-o-city') {
    params.set('world', 'big-o-city');
    return appendQueryAndHash(prefixed('/learn/memory/worlds'), params, hashBody);
  }
  if (rest === 'learn/memory/city/rooms' || rest === 'erp/big-o-city/rooms') {
    return appendQueryAndHash(prefixed('/learn/memory/rooms'), params, hashBody);
  }
  if (rest.startsWith('learn/memory/city/rooms/') || rest.startsWith('erp/big-o-city/rooms/')) {
    const slug = decodeRoutePart(
      rest.slice(
        rest.startsWith('learn/memory/city/rooms/')
          ? 'learn/memory/city/rooms/'.length
          : 'erp/big-o-city/rooms/'.length,
      ),
    );
    const target = slug ? `/learn/memory/rooms/${encodeURIComponent(slug)}` : '/learn/memory/rooms';
    return appendQueryAndHash(prefixed(target), params, hashBody);
  }
  if (rest === 'learn/memory/city/grammar' || rest === 'erp/big-o-city/grammar') {
    params.set('drawer', 'grammar');
    return appendQueryAndHash(prefixed('/learn/memory'), params, hashBody);
  }

  if (rest === 'learn/rooms-studio') {
    const palace = params.get('palace');
    if (palace) {
      params.set('world', palace);
      params.delete('palace');
    }
    return appendQueryAndHash(prefixed('/learn/memory/worlds'), params, hashBody);
  }

  if (rest === 'learn/memory/palaces' || rest === 'erp/palaces') {
    if (!params.has('world')) params.set('kind', '2d');
    return appendQueryAndHash(prefixed('/learn/memory/worlds'), params, hashBody);
  }
  if (rest.startsWith('learn/memory/palaces/play/') || rest.startsWith('erp/palaces/play/')) {
    const worldId = decodeRoutePart(
      rest.slice(
        rest.startsWith('learn/memory/palaces/play/')
          ? 'learn/memory/palaces/play/'.length
          : 'erp/palaces/play/'.length,
      ),
    );
    params.set('kind', '2d');
    const target = worldId
      ? `/learn/memory/worlds/${encodeURIComponent(worldId)}`
      : '/learn/memory/worlds';
    return appendQueryAndHash(prefixed(target), params, hashBody);
  }

  if (rest === 'learn/memory-rooms' || rest === 'learn/scenes' || rest === 'showcase') {
    return appendQueryAndHash(prefixed('/learn/memory/rooms'), params, hashBody);
  }

  if (rest === 'learn/problems') {
    return appendQueryAndHash(prefixed('/learn/memory/rooms'), params, hashBody);
  }
  if (rest.startsWith('learn/problems/')) {
    const slug = decodeRoutePart(rest.slice('learn/problems/'.length));
    if (!slug) return appendQueryAndHash(prefixed('/learn/memory/rooms'), params, hashBody);
    const resolved = resolveProblemTarget?.(slug);
    if (resolved && !resolved.hasRoom) {
      params.set('item', resolved.itemId);
      params.set('focus', 'problem');
      return appendQueryAndHash(prefixed('/learn/studio'), params, hashBody);
    }
    const roomId = resolved?.itemId ?? slug;
    return appendQueryAndHash(
      prefixed('/learn/memory/rooms'),
      params,
      hashBody || `p/${encodeURIComponent(roomId)}`,
    );
  }

  if (
    rest === 'learn/mind-maps' ||
    rest === 'big-o-atlas' ||
    rest === 'experiments/mind-map-atlas'
  ) {
    return appendQueryAndHash(prefixed('/learn/memory/recall'), params, hashBody);
  }
  if (rest.startsWith('learn/mind-maps/')) {
    const tabId = decodeRoutePart(rest.slice('learn/mind-maps/'.length));
    const target = tabId
      ? `/learn/memory/recall/${encodeURIComponent(tabId)}`
      : '/learn/memory/recall';
    return appendQueryAndHash(prefixed(target), params, hashBody);
  }
  if (rest.startsWith('experiments/mind-map-atlas/')) {
    const tabId = decodeRoutePart(rest.slice('experiments/mind-map-atlas/'.length));
    const target = tabId
      ? `/learn/memory/recall/${encodeURIComponent(tabId)}`
      : '/learn/memory/recall';
    return appendQueryAndHash(prefixed(target), params, hashBody);
  }

  if (rest === 'learn/memory-alphabet') {
    params.set('view', 'alphabet');
    const normalizedHash = hashBody === 'room' || hashBody === 'classic-board' ? '' : hashBody;
    return appendQueryAndHash(prefixed('/learn/memory/recall'), params, normalizedHash);
  }

  return null;
}
