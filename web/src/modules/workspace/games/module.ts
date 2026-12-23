import { Gamepad2Icon } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

/**
 * The LinearBits arcade: party games, board classics, and team tools played in
 * live rooms on the Pad realtime server (`backend/internal/domains/learning/games`).
 * The arcade is Learn's `/games` surface (`surfaces/collaboration/games`); this
 * manifest lists it, so the ERP and the app launcher link there. Planning
 * Poker lives on the interview board (`/interview?tool=poker`).
 */
export default defineModule({
  id: 'games',
  suite: 'kernel',
  title: 'Games',
  description:
    'Multiplayer party games, board classics, and a shared timer in live rooms with cursors, chat, and leaderboards.',
  icon: Gamepad2Icon,
  category: 'Workspace',
  order: 90,
  scope: 'both',
  featureFlag: 'games',
  backendModules: [],
  pages: [{ path: '', href: '/games', title: 'Games', icon: Gamepad2Icon, featureFlag: 'games' }],
});
