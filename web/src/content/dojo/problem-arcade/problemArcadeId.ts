import { prefixedGameId } from '../prefixedGameId';

const PROBLEM_ARCADE_GAME_ID_PREFIX = 'problem-arcade:' as const;

const identity = prefixedGameId(PROBLEM_ARCADE_GAME_ID_PREFIX, 'Problem arcade');

export const tryProblemArcadeGameIdForPlugin = identity.tryForPlugin;
export const problemArcadeGameIdForPlugin = identity.forPlugin;
export const isProblemArcadeGameId = identity.is;
export const pluginIdFromProblemArcadeGameId = identity.pluginIdFrom;
