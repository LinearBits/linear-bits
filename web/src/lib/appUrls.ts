/** URL helpers for products that share this deployment (same origin). */
import { companyAppUrl, gamesAppUrl } from '@linearbits/shared/api/config';
import { siteExtensionFlags } from '@/lib/extensions/siteFlags';

/** Whether the `/erp` app is open on this site (the route table gates it on `erp`). */
export function isErpAppEnabled(): boolean {
  return siteExtensionFlags.isFlagEnabled('erp');
}

/** Whether the arcade (`/games`) is open on this site. */
export function isGamesEnabled(): boolean {
  return siteExtensionFlags.isFlagEnabled('games');
}

/**
 * The arcade (`/games`, or a room at `/games/room/<code>`), or null while the
 * `games` flag is off so callers fall back to the dojo hub instead of a
 * disabled route.
 */
export function getGamesUrl(roomCode?: string | null, enabled = isGamesEnabled()): string | null {
  if (!enabled) return null;
  const room = roomCode?.trim();
  return gamesAppUrl(room ? `/games/room/${encodeURIComponent(room)}` : '/games');
}

/** The company site, served by Learn at `/company` (`/company/<page>` lands on a section). */
export function getCompanyUrl(path = ''): string {
  const rest = path && path !== '/' ? (path.startsWith('/') ? path : `/${path}`) : '';
  return companyAppUrl(`/company${rest}`);
}
