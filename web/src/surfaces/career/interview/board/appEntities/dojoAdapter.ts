/**
 * A problem's own hands-on Dojo game — its arcade instance (Letter Press,
 * Digit Mill…) built on that problem's seed. The card id is the problem's
 * catalog id; the game id is derived from the problem's plugin. Opens in
 * place through the global Dojo dialog host, so the board stays on screen.
 */
import { JoystickIcon } from 'lucide-react';
import { getLiveCatalog } from '@/content/catalogStore';
import {
  isProblemArcadeGameId,
  pluginIdFromProblemArcadeGameId,
  tryProblemArcadeGameIdForPlugin,
} from '@/content/dojo/problem-arcade/problemArcadeId';
import {
  hasProblemArcadeGame,
  problemArcadeEngineForPlugin,
  problemArcadeLevelIdsFor,
} from '@/content/dojo/problem-arcade/problemArcadeCatalog';
import { buildAppUrl } from '@/lib/navigation/appRoute';
import { parseDojoHash } from '@/lib/navigation/dojoRoute';
import { countLabel } from '@/lib/utils/plural';
import { getDojoProgressStore, subscribeDojoProgressEpoch } from '@/store/dojo/dojoProgress';
import type { Item } from '@/content/types';
import type { AppEntityAdapter } from './appEntityTypes';
import { rankByText } from './appEntityText';

const loadRegistry = () => import('@/content/dojo/dojoRegistry');

function problemItem(id: string): Item | undefined {
  const item = getLiveCatalog().getItem(id);
  return item?.kind === 'problem' ? item : undefined;
}

/** The arcade game id a problem card plays, or null when the problem has none. */
export function dojoGameIdForProblem(id: string): string | null {
  const item = problemItem(id);
  if (!item) return null;
  const pluginId = item.pluginId ?? item.id;
  const gameId = tryProblemArcadeGameIdForPlugin(pluginId);
  return gameId && hasProblemArcadeGame(pluginId) ? gameId : null;
}

/** Levels cleared so far on this device, out of the game's ladder. */
function dojoLevelsCleared(gameId: string): { cleared: number; total: number } {
  const levelIds = problemArcadeLevelIdsFor(gameId);
  const progress = getDojoProgressStore(gameId).read();
  const cleared = levelIds.filter((levelId) => progress.levels[levelId]?.completed).length;
  return { cleared, total: levelIds.length };
}

export const dojoAdapter: AppEntityAdapter = {
  type: 'dojo',
  label: 'Problem game',
  icon: JoystickIcon,
  color: 'amber',
  load: async (id) => {
    const item = problemItem(id);
    const gameId = dojoGameIdForProblem(id);
    if (!item || !gameId) return null;
    const { DOJO_GAME_ID_BY_ARCADE_KIND, getDojoGame } = await loadRegistry();
    const kind = problemArcadeEngineForPlugin(item.pluginId ?? id);
    const game = kind ? getDojoGame(DOJO_GAME_ID_BY_ARCADE_KIND[kind] ?? '') : undefined;
    const { cleared, total } = dojoLevelsCleared(gameId);
    return {
      view: {
        title: game ? `${game.title} · ${item.title}` : `${item.title} game`,
        subtitle: `Game Dojo · ${game?.concept ?? 'hands-on drill'}`,
        blurb: game?.tagline,
        facts: [
          total ? `${cleared} of ${countLabel(total, 'level')} cleared` : 'Keyboard game',
          'Plays in place',
        ],
        ...(game ? { accent: game.c1 } : {}),
      },
      // The game walls access on the live catalog item, like the problem itself.
      gate: { type: 'catalog', itemId: item.id },
    };
  },
  href: (id) => {
    const gameId = dojoGameIdForProblem(id);
    return gameId ? buildAppUrl('dojo', `g/${encodeURIComponent(gameId)}`) : null;
  },
  openLabel: 'Play',
  open: (id) => {
    const item = problemItem(id);
    const gameId = dojoGameIdForProblem(id);
    if (!item || !gameId) return false;
    void Promise.all([loadRegistry(), import('@/store/dojo/dojoDialogStore')]).then(
      ([registry, dialog]) => {
        const kind = problemArcadeEngineForPlugin(item.pluginId ?? id);
        const game = kind
          ? registry.getDojoGame(registry.DOJO_GAME_ID_BY_ARCADE_KIND[kind] ?? '')
          : undefined;
        dialog.openDojo({
          gameId,
          identity: {
            title: item.title,
            concept: ['Game Dojo', game?.title, item.difficulty].filter(Boolean).join(' · '),
            ...(game ? { c1: game.c1, c2: game.c2 } : {}),
          },
        });
      },
    );
    return true;
  },
  missingLine: 'This problem has no hands-on game yet.',
  // "N of M cleared" follows a level cleared in the dialog and the account's synced levels.
  watch: subscribeDojoProgressEpoch,
  search: async (query, limit) => {
    if (!query.trim()) return [];
    const problems = getLiveCatalog().items.filter(
      (item) => item.kind === 'problem' && dojoGameIdForProblem(item.id),
    );
    return rankByText(problems, query, (item) => [item.title, item.tags.join(' ')], limit).map(
      (item) => ({
        type: 'dojo' as const,
        id: item.id,
        title: `${item.title} game`,
        detail: 'Game Dojo',
      }),
    );
  },
  // `/learn/dojo#g/problem-arcade:{pluginId}` → the problem that owns the instance.
  parseUrl: (url) => {
    const gameId = parseDojoHash(url.hash, url.pathname)?.gameId;
    if (!gameId || !isProblemArcadeGameId(gameId)) return null;
    const pluginId = pluginIdFromProblemArcadeGameId(gameId);
    const item = getLiveCatalog().items.find(
      (entry) => entry.kind === 'problem' && (entry.pluginId === pluginId || entry.id === pluginId),
    );
    return item?.id ?? null;
  },
};
