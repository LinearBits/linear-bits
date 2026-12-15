import { fnv1a32 } from '@/lib/utils/fnv1a';
import { problemDojoGameIdForPlugin, type ProblemDojoGameId } from './problemDojoGameId';
import { cleanText, firstText } from './text';
import {
  PROBLEM_DOJO_LEVEL_COUNT,
  type ProblemDojoCatalogDescriptor,
  type ProblemDojoDefinition,
  type ProblemDojoLevel,
  type ProblemDojoLevelId,
  type ProblemDojoLevelKind,
  type ProblemDojoLevels,
  type ProblemDojoOption,
  type ProblemDojoOptionId,
  type ProblemDojoOptions,
  type ProblemDojoGroup,
} from './problemDojoTypes';
import {
  buildProblemDojoTrainingModel,
  type ProblemDojoTrainingBrief,
  type ProblemDojoTrainingGate,
  type ProblemDojoTrainingModel,
  type ProblemDojoTrainingSource,
} from './problemDojoTraining';

export interface ProblemDojoDefinitionSeed extends ProblemDojoTrainingSource {
  difficulty: 'Easy' | 'Medium' | 'Hard';
  group: ProblemDojoGroup;
  training?: ProblemDojoTrainingModel;
}

export interface ProblemDojoBriefSeed extends ProblemDojoTrainingBrief {}

interface LearningSignals {
  title: string;
  summary: string;
  pattern: string;
  timeComplexity: string;
  spaceComplexity: string;
  training: ProblemDojoTrainingModel;
}

function uniqueTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of tags) {
    const normalized = cleanText(tag)?.toLowerCase();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }
  return result.length ? result : ['problem-solving'];
}

function learningSignals(
  meta: ProblemDojoDefinitionSeed,
  brief?: ProblemDojoBriefSeed,
): LearningSignals {
  const title = firstText(meta.title, meta.id) ?? 'Algorithm problem';
  const training = meta.training ?? buildProblemDojoTrainingModel(meta, brief);
  return {
    title,
    summary: training.statement,
    pattern: training.pattern,
    timeComplexity: training.complexity.time,
    spaceComplexity: training.complexity.space,
    training,
  };
}

function opaqueOptionToken(levelId: ProblemDojoLevelId, sourceIndex: number): string {
  const first = fnv1a32(`problem-dojo-option:v1:${levelId}:${sourceIndex}`)
    .toString(36)
    .padStart(7, '0');
  const second = fnv1a32(`problem-dojo-option:v1:${sourceIndex}:${levelId}`)
    .toString(36)
    .padStart(7, '0');
  return `${first}${second}`;
}

function distinctLabels(
  labels: readonly [string, string, string, string],
): [string, string, string, string] {
  const seen = new Set<string>();
  return labels.map((rawLabel, index) => {
    const base = cleanText(rawLabel) ?? `Reasoned option ${index + 1}`;
    let candidate = base;
    let suffix = 2;
    while (seen.has(candidate.toLowerCase())) {
      candidate = `${base} (${suffix})`;
      suffix += 1;
    }
    seen.add(candidate.toLowerCase());
    return candidate;
  }) as [string, string, string, string];
}

function deterministicOptions(
  levelId: ProblemDojoLevelId,
  labels: readonly [string, string, string, string],
): { options: ProblemDojoOptions; answerId: ProblemDojoOptionId } {
  const distinct = distinctLabels(labels);
  const source = distinct.map((label, index) => ({
    id: `${levelId}:option:${opaqueOptionToken(levelId, index)}` as ProblemDojoOptionId,
    label,
  }));
  const answerId = source[0]!.id;
  let seed = fnv1a32(levelId);
  for (let index = source.length - 1; index > 0; index -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    // Draw from the HIGH bits. An LCG with a power-of-two modulus has
    // near-degenerate low bits, and `seed % 4` / `% 2` read exactly those: it
    // parked the answer in slot 1 for 33% of gates and slot 2 for only 17%,
    // and the ids are deterministic, so every learner saw the same bias forever.
    const swapIndex = Math.floor((seed / 0x1_0000_0000) * (index + 1));
    [source[index], source[swapIndex]] = [source[swapIndex]!, source[index]!];
  }
  const [first, second, third, fourth] = source as ProblemDojoOption[];
  if (!first || !second || !third || !fourth) {
    throw new Error(`Problem Dojo level ${levelId} must have exactly four options`);
  }
  return { options: [first, second, third, fourth], answerId };
}

function levelCopy(kind: ProblemDojoLevelKind, signals: LearningSignals): ProblemDojoTrainingGate {
  return signals.training.gates[kind];
}

function buildLevel(
  gameId: ProblemDojoGameId,
  kind: ProblemDojoLevelKind,
  signals: LearningSignals,
): ProblemDojoLevel {
  const id = `${gameId}:${kind}` as ProblemDojoLevelId;
  const copy = levelCopy(kind, signals);
  const { options, answerId } = deterministicOptions(id, [copy.correct, ...copy.distractors]);
  return {
    id,
    kind,
    title: copy.title,
    objective: copy.objective,
    prompt: copy.prompt,
    options,
    answerId,
    explanation: copy.explanation,
  };
}

export function buildProblemDojoDescriptor(
  meta: ProblemDojoDefinitionSeed,
  brief?: ProblemDojoBriefSeed,
): ProblemDojoCatalogDescriptor {
  const signals = learningSignals(meta, brief);
  return descriptorFromSignals(meta, signals);
}

function descriptorFromSignals(
  meta: ProblemDojoDefinitionSeed,
  signals: LearningSignals,
): ProblemDojoCatalogDescriptor {
  const gameId = problemDojoGameIdForPlugin(meta.id);
  return {
    gameId,
    pluginId: gameId.slice('problem:'.length),
    title: signals.title,
    summary: signals.summary,
    concept: signals.pattern,
    difficulty: meta.difficulty,
    tags: uniqueTags(meta.tags),
    group: meta.group,
    timeComplexity: signals.timeComplexity,
    spaceComplexity: signals.spaceComplexity,
    levelCount: PROBLEM_DOJO_LEVEL_COUNT,
  };
}

export function buildProblemDojoDefinition(
  meta: ProblemDojoDefinitionSeed,
  brief?: ProblemDojoBriefSeed,
): ProblemDojoDefinition {
  const signals = learningSignals(meta, brief);
  const descriptor = descriptorFromSignals(meta, signals);
  const levels = [
    buildLevel(descriptor.gameId, 'recognize', signals),
    buildLevel(descriptor.gameId, 'invariant', signals),
    buildLevel(descriptor.gameId, 'move', signals),
    buildLevel(descriptor.gameId, 'guardrail', signals),
    buildLevel(descriptor.gameId, 'proof', signals),
  ] as ProblemDojoLevels;
  return { descriptor, levels };
}
