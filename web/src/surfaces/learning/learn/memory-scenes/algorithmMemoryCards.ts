import type { Item } from '@/content/types';
import { curatedGistFor, gistFor } from '@/content/gists';
import { briefFor } from '@/content/problemBriefs';
import type { ProblemMemoryCard } from '@/content/problemMemoryCards';
import { splitBriefRecipeSteps } from '@/content/problemBriefStructure';
import type { AlgorithmMemoryDistrict, AlgorithmMemoryFamily } from './memoryHubTypes';

type AlgorithmMemoryRecipeStep = {
  label: string;
  body: string;
};

export type AlgorithmMemoryCardContent = {
  cue: string;
  invariant: string;
  recipe: readonly [
    AlgorithmMemoryRecipeStep,
    AlgorithmMemoryRecipeStep,
    AlgorithmMemoryRecipeStep,
    AlgorithmMemoryRecipeStep,
  ];
  checks: readonly string[];
  pitfall: string;
  /** One-line real use, when the reviewed card authored one. */
  applications?: string;
  memoryHook: string;
  /** Primary-solution bound; only reviewed cards carry one. */
  complexity?: string;
  /** Problem-specific scene sentence; only reviewed cards carry one. */
  story?: string;
  /** True when every field above was reviewed for this problem (no family template). */
  reviewed?: true;
};

function compactSentence(value: string | undefined, fallback: string): string {
  const normalized = value?.replace(/\s+/g, ' ').trim();
  return normalized || fallback;
}

function compactBeat(value: string | undefined, fallback: string): string {
  const normalized = value?.replace(/\s+/g, ' ').trim();
  if (
    !normalized ||
    normalized.length < 14 ||
    /[,;:]$/.test(normalized) ||
    /animation|watch how state evolves|step by step/i.test(normalized)
  ) {
    return fallback;
  }
  return normalized;
}

function nameRecall(itemTitle: string, value: string): string {
  return value.toLowerCase().includes(itemTitle.toLowerCase()) ? value : `${itemTitle} — ${value}`;
}

function itemAwareRitualBeat(itemTitle: string, ritualStep: string): string {
  const lowered = `${ritualStep.charAt(0).toLowerCase()}${ritualStep.slice(1)}`;
  return `${itemTitle}: ${lowered}`;
}

function recipeBeat(
  value: string | undefined,
  itemTitle: string,
  ritualStep: string,
  ritual: readonly string[],
): string {
  const fallback = itemAwareRitualBeat(itemTitle, ritualStep);
  const beat = compactBeat(value, fallback);
  return ritual.includes(beat) ? itemAwareRitualBeat(itemTitle, beat) : beat;
}

function invariantFor(
  item: Item,
  candidate: string | undefined,
  district: AlgorithmMemoryDistrict,
): string {
  if (item.title.toLowerCase() === 'bubble sort') {
    return 'After each pass, the largest unsorted value is fixed at the right edge.';
  }
  if (/animation|watch how state evolves|step by step/i.test(candidate ?? '')) {
    return nameRecall(item.title, district.description);
  }
  return compactSentence(candidate, nameRecall(item.title, district.description));
}

function proceduralBeats(value: string | undefined): string[] {
  const authored = value ? splitBriefRecipeSteps(value) : [];
  if (authored.length > 1) return authored;

  return (value ?? '')
    .split(/\s*(?:;|,\s+then\b|\.\s+Then\b|\s+→\s+)\s*/i)
    .map((beat) => beat.trim())
    .filter(Boolean);
}

function caseLabel(label: string, note: string | undefined, output: unknown): string {
  const expected =
    typeof output === 'string' || typeof output === 'number' || typeof output === 'boolean'
      ? `expect ${String(output)}`
      : undefined;
  const detail = note ?? expected;
  return detail ? `${label}: ${detail}` : label;
}

/**
 * `reviewed` is the item's reviewed card, if any. Problem panels load it with
 * `loadProblemMemoryCard` so they never pull in the merged all-families table.
 */
export function algorithmMemoryCardContent(
  item: Item,
  family: AlgorithmMemoryFamily,
  district: AlgorithmMemoryDistrict,
  reviewed: ProblemMemoryCard | undefined,
): AlgorithmMemoryCardContent {
  if (reviewed) {
    const [first, second, third] = reviewed.moves;
    return {
      cue: reviewed.recognitionCue,
      invariant: reviewed.invariant,
      recipe: [
        { label: 'Set the scene', body: first },
        { label: 'Make the move', body: second },
        { label: 'Protect the rule', body: third },
        { label: 'Memory anchor', body: reviewed.anchor },
      ],
      checks: reviewed.edgeChecks,
      pitfall: reviewed.pitfall,
      ...(reviewed.applications ? { applications: reviewed.applications } : {}),
      memoryHook: reviewed.anchor,
      complexity: reviewed.complexity,
      ...(reviewed.story ? { story: reviewed.story } : {}),
      reviewed: true,
    };
  }
  const brief = briefFor(item);
  const cue = compactSentence(
    curatedGistFor(item) ?? brief.statements[0] ?? gistFor(item),
    item.title,
  );
  const invariant = invariantFor(item, brief.pattern ?? brief.statements[1], district);
  const beats = proceduralBeats(brief.recipe ?? brief.statements[1]);
  const ritual = family.ritual.steps;
  const firstMove = recipeBeat(beats[0], item.title, ritual[0], ritual);
  const secondMove = recipeBeat(beats[1], item.title, ritual[1], ritual);
  const thirdMove = recipeBeat(beats[2], item.title, ritual[2], ritual);
  const memoryHook = nameRecall(item.title, compactSentence(brief.equation, district.mnemonic));
  const checks = brief.cases
    .slice(0, 3)
    .map((testCase) => caseLabel(testCase.label, testCase.note, testCase.output));

  return {
    cue,
    invariant,
    recipe: [
      { label: 'Set the scene', body: firstMove },
      { label: 'Make the move', body: secondMove },
      { label: 'Protect the rule', body: thirdMove },
      { label: 'Memory anchor', body: memoryHook },
    ],
    checks:
      checks.length > 0
        ? checks
        : ['empty or smallest input', 'one decisive boundary', 'duplicate or tied values'],
    pitfall: nameRecall(
      item.title,
      compactSentence(
        brief.pitfall,
        `Do not break the ${district.shortTitle.toLowerCase()} invariant while advancing.`,
      ),
    ),
    memoryHook,
  };
}
