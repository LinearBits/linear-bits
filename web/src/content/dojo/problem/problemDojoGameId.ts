import { prefixedGameId } from '../prefixedGameId';

const PROBLEM_DOJO_GAME_ID_PREFIX = 'problem:' as const;

export type ProblemDojoGameId = `${typeof PROBLEM_DOJO_GAME_ID_PREFIX}${string}`;

const identity = prefixedGameId(PROBLEM_DOJO_GAME_ID_PREFIX, 'Problem Dojo');

export const tryProblemDojoGameIdForPlugin = identity.tryForPlugin;
export const problemDojoGameIdForPlugin = identity.forPlugin;
export const isProblemDojoGameId = identity.is;
export const pluginIdFromProblemDojoGameId = identity.pluginIdFrom;
