/**
 * Builds `localDepthRoomSpecs.generated.ts`, the index from a served depth room to
 * its current v3.1 spec (see `src/surfaces/learning/learn/memory-room/localDepthRoomSpecs.ts`).
 * Archived and pre-v3.1 specs are left out; a key that two specs claim fails.
 */
import { resolve } from 'node:path';
import prettier from 'prettier';
import type {
  DepthRoomSpecIndex,
  DepthRoomSpecRecord,
} from '../../src/surfaces/learning/learn/memory-room/localDepthRoomSpecs';
import { plateStem } from '../../src/surfaces/learning/learn/memory-room/depthRoomTypes';
import type { MemoryRoomSpecFile } from './memoryRoomSpecSources.mts';

export const DEPTH_ROOM_SPEC_INDEX_PATH = resolve(
  'src/surfaces/learning/learn/memory-room/localDepthRoomSpecs.generated.ts',
);

const text = (value: unknown, field: string, stem: string): string => {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${stem}: \`${field}\` must be nonempty text`);
  }
  return value.trim().replace(/\s+/g, ' ');
};

const optText = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim().replace(/\s+/g, ' ') : undefined;

const parseWorkedTrace = (value: unknown): DepthRoomSpecRecord['worked_trace'] => {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Record<string, unknown>;
  const input = optText(raw.input);
  const stages = Array.isArray(raw.three_stages)
    ? raw.three_stages.map(optText).filter((s): s is string => Boolean(s))
    : [];
  if (!input || stages.length === 0) return undefined;
  return { input, three_stages: stages };
};

const parseExtraInferences = (value: unknown): DepthRoomSpecRecord['extra_inferences'] => {
  if (!Array.isArray(value)) return undefined;
  const rows = value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const raw = entry as Record<string, unknown>;
      const id = optText(raw.id);
      const question = optText(raw.question);
      const visual_cue = optText(raw.visual_cue);
      const rule = optText(raw.rule);
      const bug_prevented = optText(raw.bug_prevented);
      if (!id || !question || !visual_cue || !rule || !bug_prevented) return null;
      return { id, question, visual_cue, rule, bug_prevented };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);
  return rows.length > 0 ? rows : undefined;
};

const parseEdgeCaseProbes = (value: unknown): DepthRoomSpecRecord['edge_case_probes'] => {
  if (!Array.isArray(value)) return undefined;
  const rows = value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const raw = entry as Record<string, unknown>;
      const edgeCase = optText(raw.case);
      const trace = optText(raw.trace);
      const lesson = optText(raw.lesson);
      if (!edgeCase || !trace || !lesson) return null;
      return { case: edgeCase, trace, lesson };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);
  return rows.length > 0 ? rows : undefined;
};

const parseRecallProbe = (value: unknown): DepthRoomSpecRecord['recall_probe'] => {
  if (!Array.isArray(value)) return undefined;
  const rows = value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const raw = entry as Record<string, unknown>;
      const q = optText(raw.q);
      const a = optText(raw.a);
      if (!q || !a) return null;
      return { q, a };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);
  return rows.length > 0 ? rows : undefined;
};

export function buildDepthRoomSpecIndex(files: readonly MemoryRoomSpecFile[]): DepthRoomSpecIndex {
  const specs: Record<string, DepthRoomSpecRecord> = {};
  const keys: Record<string, string> = {};
  const claim = (key: string, stem: string) => {
    const held = keys[key];
    if (held && held !== stem) throw new Error(`${key} is claimed by both ${held} and ${stem}`);
    keys[key] = stem;
  };
  for (const file of files) {
    const room = file.room;
    if (!room || room.grammar !== 'v3.1') continue;
    const publication = room.publication_state;
    if (publication === 'archived') continue;
    if (publication !== 'published' && publication !== 'test') {
      throw new Error(`${file.stem}: publication_state must be test, published or archived`);
    }
    const ci = (room.causal_inference ?? {}) as Record<string, unknown>;
    const counterfactual = (ci.counterfactual ?? {}) as Record<string, unknown>;
    const worked_trace = parseWorkedTrace(room.worked_trace);
    const extra_inferences = parseExtraInferences(room.extra_inferences);
    const edge_case_probes = parseEdgeCaseProbes(room.edge_case_probes);
    const recall_probe = parseRecallProbe(room.recall_probe);
    specs[file.stem] = {
      publication,
      temporal_mode: text(
        room.temporal_mode,
        'temporal_mode',
        file.stem,
      ) as DepthRoomSpecRecord['temporal_mode'],
      style_mode: text(
        room.style_mode,
        'style_mode',
        file.stem,
      ) as DepthRoomSpecRecord['style_mode'],
      causal_inference: {
        visual_paradox: text(ci.visual_paradox, 'causal_inference.visual_paradox', file.stem),
        constraint_question: text(
          ci.constraint_question,
          'causal_inference.constraint_question',
          file.stem,
        ),
        invariant_rule: text(ci.invariant_rule, 'causal_inference.invariant_rule', file.stem),
        code_mapping: text(ci.code_mapping, 'causal_inference.code_mapping', file.stem),
        counterfactual: {
          scenario: text(
            counterfactual.scenario,
            'causal_inference.counterfactual.scenario',
            file.stem,
          ),
          consequence: text(
            counterfactual.consequence,
            'causal_inference.counterfactual.consequence',
            file.stem,
          ),
        },
      },
      ...(worked_trace ? { worked_trace } : {}),
      ...(extra_inferences ? { extra_inferences } : {}),
      ...(edge_case_probes ? { edge_case_probes } : {}),
      ...(recall_probe ? { recall_probe } : {}),
    };
    claim(`id:${file.stem}`, file.stem);
    if (typeof room.id === 'string' && room.id !== file.stem) claim(`id:${room.id}`, file.stem);
    for (const plate of [room.reviewed_preview_asset, room.draft_preview_asset]) {
      if (typeof plate === 'string' && plate.trim())
        claim(`plate:${plateStem(plate.trim())}`, file.stem);
    }
  }
  const sorted = <T,>(record: Record<string, T>) =>
    Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
  return { specs: sorted(specs), keys: sorted(keys) };
}

export async function renderDepthRoomSpecIndex(index: DepthRoomSpecIndex): Promise<string> {
  const raw = `// AUTO-GENERATED by scripts/generators/export-depth-rooms.mts from
// linear-memory-language/docs/memory-room-specs — do not edit.
// Run \`npm --prefix web run export-depth-rooms\` after changing a room spec.
import type { DepthRoomSpecIndex } from './localDepthRoomSpecs';

export const DEPTH_ROOM_SPEC_INDEX: DepthRoomSpecIndex = ${JSON.stringify(index)};
`;
  return prettier.format(raw, {
    ...(await prettier.resolveConfig(DEPTH_ROOM_SPEC_INDEX_PATH)),
    filepath: DEPTH_ROOM_SPEC_INDEX_PATH,
  });
}

type ServedCard = Readonly<{
  id: string;
  depthScene: Readonly<{
    grammar?: string;
    status?: string;
    plateAlignment?: string;
    publicationState?: string;
    causal_inference?: Readonly<Record<string, unknown>>;
  }>;
}>;

const CHAIN = ['visual_paradox', 'constraint_question', 'invariant_rule', 'code_mapping'] as const;

/** Why each served room may not ship, and how many come from published and test specs. */
export function checkServedDepthRooms(cards: readonly ServedCard[]): Readonly<{
  problems: readonly string[];
  published: number;
  unreviewed: number;
}> {
  const problems: string[] = [];
  const unique = new Map(cards.map((card) => [card.id, card]));
  let published = 0;
  let unreviewed = 0;
  for (const { id, depthScene: scene } of unique.values()) {
    const chain = scene.causal_inference;
    if (
      scene.grammar === 'v3.1' &&
      !CHAIN.every((field) => typeof chain?.[field] === 'string' && chain[field].trim())
    ) {
      problems.push(`${id}: a v3.1 card without its causal_inference chain`);
    }
    if (!scene.publicationState) {
      problems.push(`${id}: no v3.1 spec names this room id or its plate`);
      continue;
    }
    if (scene.publicationState === 'published') published += 1;
    else unreviewed += 1;
    if (
      scene.publicationState !== 'published' &&
      (scene.status === 'verified' || scene.plateAlignment === 'aligned')
    ) {
      problems.push(`${id}: labelled verified, but its spec is ${scene.publicationState}`);
    }
  }
  return { problems, published, unreviewed };
}
