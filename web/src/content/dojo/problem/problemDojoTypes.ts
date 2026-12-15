import type { ProblemDojoGameId } from './problemDojoGameId';

export type ProblemDojoGroup = 'curated' | 'imported' | 'prep';

export const PROBLEM_DOJO_LEVEL_KINDS = [
  'recognize',
  'invariant',
  'move',
  'guardrail',
  'proof',
] as const;

export const PROBLEM_DOJO_LEVEL_COUNT = PROBLEM_DOJO_LEVEL_KINDS.length;

export type ProblemDojoLevelKind = (typeof PROBLEM_DOJO_LEVEL_KINDS)[number];
export type ProblemDojoLevelId = `${ProblemDojoGameId}:${ProblemDojoLevelKind}`;
export type ProblemDojoOptionId = `${ProblemDojoLevelId}:option:${string}`;

interface ProblemDojoBrowseDescriptor {
  gameId: ProblemDojoGameId;
  pluginId: string;
  title: string;
  summary: string;
  concept: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  tags: readonly string[];
  levelCount: typeof PROBLEM_DOJO_LEVEL_COUNT;
}

export interface ProblemDojoCatalogDescriptor extends ProblemDojoBrowseDescriptor {
  group: ProblemDojoGroup;
  timeComplexity: string;
  spaceComplexity: string;
}

export interface ProblemDojoOption {
  id: ProblemDojoOptionId;
  label: string;
}

export type ProblemDojoOptions = readonly [
  ProblemDojoOption,
  ProblemDojoOption,
  ProblemDojoOption,
  ProblemDojoOption,
];

export interface ProblemDojoLevel {
  id: ProblemDojoLevelId;
  kind: ProblemDojoLevelKind;
  title: string;
  objective: string;
  prompt: string;
  options: ProblemDojoOptions;
  answerId: ProblemDojoOptionId;
  explanation: string;
}

export type ProblemDojoLevels = readonly [
  ProblemDojoLevel,
  ProblemDojoLevel,
  ProblemDojoLevel,
  ProblemDojoLevel,
  ProblemDojoLevel,
];

export interface ProblemDojoDefinition {
  descriptor: ProblemDojoCatalogDescriptor;
  levels: ProblemDojoLevels;
}
