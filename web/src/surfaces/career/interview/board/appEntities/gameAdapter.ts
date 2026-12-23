/**
 * Dojo games: the arcade's concept drills. The registry (30 KB with its icons)
 * loads on first use. Open to everyone — the Dojo gates nothing per game.
 */
import { Gamepad2Icon } from 'lucide-react';
import { buildAppUrl } from '@/lib/navigation/appRoute';
import { parseDojoHash } from '@/lib/navigation/dojoRoute';
import { countLabel } from '@/lib/utils/plural';
import type { AppEntityAdapter } from './appEntityTypes';
import { rankByText } from './appEntityText';

const loadDojo = () => import('@/content/dojo/dojoRegistry');

export const gameAdapter: AppEntityAdapter = {
  type: 'game',
  label: 'Dojo game',
  icon: Gamepad2Icon,
  color: 'amber',
  load: async (id) => {
    const game = (await loadDojo()).getDojoGame(id);
    if (!game) return null;
    return {
      view: {
        title: game.title,
        subtitle: `Dojo · ${game.concept}`,
        blurb: game.tagline,
        facts: [
          countLabel(game.levelCount, 'level'),
          game.mobileSupport === 'full' ? 'Plays on phones' : 'Desktop',
        ],
        accent: game.c1,
      },
      gate: { type: 'open' },
    };
  },
  href: (id) => buildAppUrl('dojo', `g/${encodeURIComponent(id)}`),
  search: async (query, limit) =>
    rankByText(
      (await loadDojo()).DOJO_GAMES,
      query,
      (game) => [game.title, game.concept, game.tagline],
      limit,
    ).map((game) => ({
      type: 'game' as const,
      id: game.id,
      title: game.title,
      detail: game.concept,
    })),
  // `/learn/dojo#g/{gameId}[/{levelId}]`
  parseUrl: (url) => parseDojoHash(url.hash, url.pathname)?.gameId ?? null,
};
