const NS = 'lb.erp.games';

export const STORAGE_KEYS = {
  GAMES_LOCALE: `${NS}.locale`,
  GAMES_NAME: `${NS}.name`,
  GAMES_MUTED: `${NS}.muted`,
  GAMES_GUEST_ID: `${NS}.guest-id`,
  GAMES_PERSONAL_ROOM: `${NS}.personal-room`,
  GAMES_LOCAL_HISTORY: `${NS}.local-history`,
  GAMES_LOBBY_NAME: `${NS}.lobby-name`,
  GAMES_DENSITY: `${NS}.density`,
} as const;
