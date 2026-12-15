/**
 * Lint and validate Memory Room specifications against the v3 Human Inference standard.
 *
 * Checks:
 *   1. First-class causal_inference block (visual_paradox, constraint_question, invariant_rule, code_mapping, counterfactual).
 *   2. Valid temporal_mode (three-zone-depth, before-after-echo, kinetic-vector, continuous-narrative).
 *   3. Valid style_mode (hybrid-lore, grounded-physical, surreal-mnemonic, dual-layer-posture).
 *   4. Depth layout integrity (foreground, midground, background).
 *   5. For current v3.1 specs: one described motion, two sensory tells, and
 *      evidence-backed event effects.
 *   6. Legacy specs (v3.0 and older grammars) are archived references:
 *      `publication_state: archived`.
 *
 * With no path, every spec in the directory is selected by its YAML `grammar:`
 * (v3.0 or v3.1), whatever its filename; older-grammar specs must be archived.
 *
 * Usage:
 *   npm --prefix web run lint-memory-room-inferences -- [optional-path-to-spec.md] [--verbose]
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { memoryLanguagePath, skipWithoutMemoryLanguage } from '../lib/memoryLanguage.mjs';
import {
  HUMAN_INFERENCE_GRAMMARS,
  readMemoryRoomSpecDir,
  readMemoryRoomSpecFile,
  specGrammar,
  type MemoryRoomSpecFile,
} from './memoryRoomSpecSources.mts';

export { extractYamlBlock } from './memoryRoomSpecSources.mts';

const ALLOWED_TEMPORAL_MODES = new Set([
  'three-zone-depth',
  'before-after-echo',
  'kinetic-vector',
  'continuous-narrative',
]);

const ALLOWED_STYLE_MODES = new Set([
  'hybrid-lore',
  'grounded-physical',
  'surreal-mnemonic',
  'dual-layer-posture',
]);

const CANONICAL_PALACE_WINGS = new Set([
  'The Deep Subterranean Stone Vaults',
  'The Catacomb Maze Tunnels',
  'The Sunlit Linear Pantry & Workshop Runways',
  'The Grand Spiral Stairwells',
  'The Arched Bridge Catacombs',
  'The Foundry Crucible',
  'The Tile Weaver’s Gallery',
  'The High-Stakes Trading Floor',
  'The Obsidian Mirror Crypt & Prismatic Prisms',
  'The Skyway Relay Towers & Celestial Clock Synchrony',
]);

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export interface CausalInferenceBlock {
  visual_paradox: string;
  constraint_question: string;
  invariant_rule: string;
  code_mapping: string;
  counterfactual: {
    scenario: string;
    consequence: string;
  };
}

export interface V3RoomSpec {
  problem: string;
  id: string;
  grammar: string;
  source_room_id?: string;
  source_solution_approach_id?: string;
  asset_version?: string;
  publication_state?: string;
  difficulty?: string;
  complexity?: {
    time?: string;
    space?: string;
    friction_model?: string;
  };
  temporal_mode?: string;
  style_mode?: string;
  setting: string;
  palace_wing?: string;
  setting_line?: string;
  depth_layout?: {
    foreground?: string;
    midground?: string;
    background?: string;
  };
  implementation_sequence?: {
    performer: string;
    stages: Array<{
      zone: string;
      label?: string;
      height_ratio: number;
      width_ratio: number;
      code_mapping: string;
      visible_proof: string;
      handoff: string;
    }>;
  };
  worked_trace?: {
    input?: string;
    three_stages?: string[];
  };
  causal_inference?: CausalInferenceBlock;
  visible_motion?: string;
  sensory_tells?: string[];
  event_effects?: Array<{
    event: string;
    evidence: string;
    effect: string;
    counterfactual?: boolean;
  }>;
  anchor: {
    technique: string;
    performer: string;
    action: string;
    apparatus?: string;
    expression?: string;
  };
  witness?: {
    performer: string;
    reaction: string;
    target_of_gaze: string;
  } | null;
  data: {
    representation: string;
    input_sample: string;
    solution_target: string;
  };
  trap?: {
    wrong_approach: string;
    manifestation: string;
  };
}

export interface LintResult {
  file: string;
  problemId: string;
  passed: boolean;
  errors: string[];
  warnings: string[];
}

export function lintV3RoomSpec(spec: unknown, filePath: string): LintResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (
    !spec ||
    typeof spec !== 'object' ||
    !('room' in spec) ||
    !(spec as { room?: unknown }).room ||
    typeof (spec as { room?: unknown }).room !== 'object'
  ) {
    return {
      file: filePath,
      problemId: 'unknown',
      passed: false,
      errors: ['Spec does not contain root `room:` property.'],
      warnings: [],
    };
  }

  const room = (spec as { room: V3RoomSpec }).room;
  const problemId = room.id || room.problem || 'unknown';

  // 1. Grammar version check
  if (room.grammar !== 'v3.0' && room.grammar !== 'v3.1') {
    errors.push(
      `Grammar version is '${room.grammar}', expected 'v3.0' or 'v3.1' for human inference validation.`,
    );
  }
  if (room.grammar === 'v3.0' && room.publication_state !== 'archived') {
    errors.push(
      'A v3.0 spec predates the v3.1 fields: mark it `publication_state: archived` or upgrade it to v3.1.',
    );
  }

  if (room.grammar === 'v3.1') {
    if (!hasText(room.asset_version)) {
      errors.push('Missing `asset_version` for a current v3.1 room.');
    }
    if (room.publication_state !== 'test' && room.publication_state !== 'published') {
      errors.push('`publication_state` must be `test` or `published`.');
    }
    if (!hasText(room.setting)) {
      errors.push('`setting` must identify the walkable room.');
    }
    if (!hasText(room.palace_wing) && !hasText(room.source_room_id)) {
      errors.push('`palace_wing` is required unless this variant names `source_room_id`.');
    } else if (hasText(room.palace_wing) && !CANONICAL_PALACE_WINGS.has(room.palace_wing)) {
      errors.push('`palace_wing` must name one of the ten canonical Palace Wings.');
    }
    if (!hasText(room.source_room_id)) {
      if (!hasText(room.setting_line)) {
        errors.push('`setting_line` must describe the walkable interior.');
      }
      if (!['Easy', 'Medium', 'Hard'].includes(room.difficulty ?? '')) {
        errors.push('`difficulty` must be Easy, Medium, or Hard.');
      }
      for (const field of ['time', 'space', 'friction_model'] as const) {
        if (!hasText(room.complexity?.[field])) {
          errors.push(`\`complexity.${field}\` must be nonempty.`);
        }
      }
    }
    if (hasText(room.source_solution_approach_id)) {
      for (const field of ['time', 'space', 'friction_model'] as const) {
        if (!hasText(room.complexity?.[field])) {
          errors.push(`Alternate methods need their own \`complexity.${field}\`.`);
        }
      }
    }
    if (!hasText(room.visible_motion)) {
      errors.push('`visible_motion` must name the one active motion in the frozen instant.');
    }
    for (const field of ['representation', 'input_sample', 'solution_target'] as const) {
      if (!hasText(room.data?.[field])) {
        errors.push(`\`data.${field}\` must be nonempty.`);
      }
    }
    const tells = room.sensory_tells;
    if (
      !Array.isArray(tells) ||
      tells.length < 2 ||
      !tells.every(hasText) ||
      new Set(tells.map((tell) => tell.trim().toLowerCase())).size < 2
    ) {
      errors.push(
        '`sensory_tells` must contain at least two distinct, nonempty visualized sensory cues.',
      );
    }
    if (!Array.isArray(room.event_effects)) {
      errors.push('`event_effects` must be an array; use [] when no supported effect is depicted.');
    } else {
      room.event_effects.forEach((effect, index) => {
        for (const field of ['event', 'evidence', 'effect'] as const) {
          if (!effect || !hasText(effect[field])) {
            errors.push(`\`event_effects[${index}].${field}\` must be nonempty.`);
          }
        }
        if (
          effect &&
          effect.counterfactual !== undefined &&
          typeof effect.counterfactual !== 'boolean'
        ) {
          errors.push(`\`event_effects[${index}].counterfactual\` must be a boolean.`);
        }
      });
    }
  }

  // 2. Temporal mode check
  if (!room.temporal_mode) {
    errors.push(
      'Missing required `temporal_mode` (three-zone-depth | before-after-echo | kinetic-vector | continuous-narrative).',
    );
  } else if (!ALLOWED_TEMPORAL_MODES.has(room.temporal_mode)) {
    errors.push(
      `Invalid temporal_mode '${room.temporal_mode}'. Must be one of: ${[...ALLOWED_TEMPORAL_MODES].join(', ')}.`,
    );
  }

  // 3. Style mode check
  if (!room.style_mode) {
    errors.push(
      'Missing required `style_mode` (hybrid-lore | grounded-physical | surreal-mnemonic | dual-layer-posture).',
    );
  } else if (!ALLOWED_STYLE_MODES.has(room.style_mode)) {
    errors.push(
      `Invalid style_mode '${room.style_mode}'. Must be one of: ${[...ALLOWED_STYLE_MODES].join(', ')}.`,
    );
  }

  // 4. Depth layout
  if (!room.depth_layout) {
    errors.push('Missing `depth_layout` block (foreground, midground, background).');
  } else {
    if (!hasText(room.depth_layout.foreground)) errors.push('`depth_layout.foreground` is empty.');
    if (!hasText(room.depth_layout.midground)) errors.push('`depth_layout.midground` is empty.');
    if (!hasText(room.depth_layout.background)) errors.push('`depth_layout.background` is empty.');
  }

  // 5. Causal inference block
  const ci = room.causal_inference;
  if (!ci) {
    errors.push('Missing first-class `causal_inference` block.');
  } else {
    if (!hasText(ci.visual_paradox)) {
      errors.push(
        '`causal_inference.visual_paradox` must describe the impossible oddity that demands an explanation.',
      );
    }
    if (!hasText(ci.constraint_question)) {
      errors.push(
        '`causal_inference.constraint_question` must state the "Why?" question connecting paradox to physical limits.',
      );
    }
    if (!hasText(ci.invariant_rule)) {
      errors.push('`causal_inference.invariant_rule` must state the algorithmic invariant.');
    }
    if (!hasText(ci.code_mapping)) {
      errors.push(
        '`causal_inference.code_mapping` must provide the exact code line enforcing the invariant.',
      );
    }
    if (!ci.counterfactual) {
      errors.push('`causal_inference.counterfactual` is required for adversarial verification.');
    } else {
      if (!hasText(ci.counterfactual.scenario)) {
        errors.push(
          '`causal_inference.counterfactual.scenario` must propose a "What if X changed?" probe.',
        );
      }
      if (!hasText(ci.counterfactual.consequence)) {
        errors.push(
          '`causal_inference.counterfactual.consequence` must state the resulting failure or state change.',
        );
      }
    }
  }

  // 6. Anchor & Witness
  if (
    !room.anchor ||
    !hasText(room.anchor.technique) ||
    !hasText(room.anchor.performer) ||
    !hasText(room.anchor.action)
  ) {
    errors.push('`anchor` must specify `technique`, `performer`, and `action`.');
  }
  if (room.witness) {
    if (!hasText(room.witness.performer) || !hasText(room.witness.reaction)) {
      errors.push('`witness` must specify `performer` and `reaction` when present.');
    }
    if (!hasText(room.witness.target_of_gaze)) {
      errors.push('`witness.target_of_gaze` must reference the visual paradox or anchor action.');
    }
  }

  const sequence = room.implementation_sequence;
  if (sequence) {
    if (sequence.performer !== room.anchor?.performer) {
      errors.push('`implementation_sequence.performer` must match `anchor.performer`.');
    }
    const stages = sequence.stages;
    if (!Array.isArray(stages) || stages.length < 2 || stages.length > 3) {
      errors.push('`implementation_sequence.stages` must contain two or three stages.');
    } else {
      const expectedZones =
        stages.length === 3
          ? ['foreground', 'midground', 'background']
          : ['foreground', 'background'];
      stages.forEach((stage, index) => {
        if (stage.zone !== expectedZones[index]) {
          errors.push(`Implementation stage ${index + 1} must use zone '${expectedZones[index]}'.`);
        }
        for (const dimension of ['height_ratio', 'width_ratio'] as const) {
          const value = stage[dimension];
          if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1) {
            errors.push(`Implementation stage ${index + 1} needs a ${dimension} in (0, 1].`);
          } else if (index > 0 && value <= stages[index - 1]![dimension]) {
            errors.push(`Implementation stage ${index + 1} must grow in ${dimension}.`);
          }
        }
        for (const field of ['code_mapping', 'visible_proof', 'handoff'] as const) {
          if (typeof stage[field] !== 'string' || !stage[field].trim()) {
            errors.push(`Implementation stage ${index + 1} needs ${field}.`);
          }
        }
        if (
          hasText(room.source_solution_approach_id) &&
          hasText(stage.label) &&
          hasText(stage.visible_proof) &&
          stage.handoff?.trim() === `${stage.label}: ${stage.visible_proof}`
        ) {
          errors.push(`Implementation stage ${index + 1} handoff repeats its visual proof.`);
        }
      });
      if (
        hasText(room.source_solution_approach_id) &&
        room.worked_trace?.three_stages?.length === stages.length &&
        room.worked_trace.three_stages.every((trace, index) => trace === stages[index]?.handoff)
      ) {
        errors.push(
          'Alternate worked trace must record concrete state changes, not repeat handoffs.',
        );
      }
      if (hasText(room.source_solution_approach_id)) {
        if (!hasText(room.worked_trace?.input)) {
          errors.push('Alternate worked trace needs a concrete input.');
        }
        if (
          !Array.isArray(room.worked_trace?.three_stages) ||
          room.worked_trace.three_stages.length !== 3 ||
          room.worked_trace.three_stages.some((trace) => !hasText(trace))
        ) {
          errors.push('Alternate worked trace needs three concrete stage states.');
        }
      }
      const final = stages.at(-1)!;
      if (final.height_ratio !== 1 || final.width_ratio !== 1) {
        errors.push(
          'The final implementation stage must show the full-size owner (height and width 1).',
        );
      }
    }
  }

  return {
    file: filePath,
    problemId,
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

export function main() {
  const cliArgs = process.argv.slice(2);
  const verbose = cliArgs.includes('--verbose');
  const args = cliArgs.filter((arg) => arg !== '--verbose' && arg !== '--');
  let specs: MemoryRoomSpecFile[] = [];
  const archived: MemoryRoomSpecFile[] = [];
  const unmarkedLegacy: MemoryRoomSpecFile[] = [];

  if (args.length > 0) {
    specs = args.map((p) => readMemoryRoomSpecFile(resolve(process.cwd(), p)));
  } else {
    if (
      !process.env.MEMORY_ROOM_SPECS_DIR &&
      skipWithoutMemoryLanguage('lint-memory-room-inferences')
    ) {
      process.exit(0);
    }
    const specsDir = resolve(
      process.env.MEMORY_ROOM_SPECS_DIR ?? memoryLanguagePath('docs/memory-room-specs'),
    );
    for (const spec of existsSync(specsDir) ? readMemoryRoomSpecDir(specsDir) : []) {
      if (!spec.room || HUMAN_INFERENCE_GRAMMARS.has(specGrammar(spec))) specs.push(spec);
      else if (spec.room.publication_state === 'archived') archived.push(spec);
      else unmarkedLegacy.push(spec);
    }
  }

  if (specs.length === 0 && unmarkedLegacy.length === 0) {
    console.log('No v3.0 / v3.1 memory room specs found to lint.');
    process.exit(0);
  }

  console.log(
    `\n🔍 Linting ${specs.length} Memory Room Spec(s) against v3.0 / v3.1 Human Inference Standard...\n`,
  );

  let allPassed = true;

  for (const spec of specs) {
    const { file } = spec;
    if (!spec.room) {
      allPassed = false;
      console.log(`❌ FAIL: ${file}`);
      console.log(`   ⛔ Parse Error: ${spec.error}`);
      continue;
    }
    const result = lintV3RoomSpec({ room: spec.room }, file);
    if (result.passed) {
      if (verbose || result.warnings.length > 0) {
        console.log(`✅ PASS: [${result.problemId}] ${file}`);
      }
      result.warnings.forEach((w) => console.log(`   ⚠️  Warning: ${w}`));
    } else {
      allPassed = false;
      console.log(`❌ FAIL: [${result.problemId}] ${file}`);
      result.errors.forEach((e) => console.log(`   ⛔ Error: ${e}`));
      result.warnings.forEach((w) => console.log(`   ⚠️  Warning: ${w}`));
    }
  }
  for (const spec of unmarkedLegacy) {
    allPassed = false;
    console.log(`❌ FAIL: ${spec.file}`);
    console.log(
      `   ⛔ Error: grammar '${specGrammar(spec) || 'none'}' predates v3; mark it \`publication_state: archived\` or upgrade it to v3.1.`,
    );
  }
  if (archived.length) {
    console.log(`Skipped ${archived.length} archived pre-v3 spec(s).`);
    if (verbose) archived.forEach((spec) => console.log(`   🗄️  ${spec.file}`));
  }

  console.log(`\nChecked ${specs.length} Memory Room specification(s).`);
  console.log('------------------------------------------------------------');
  if (allPassed) {
    console.log('🎉 All v3.0 / v3.1 Human Inference specifications passed validation!\n');
    process.exit(0);
  } else {
    console.log('💥 Some specifications failed validation. Please correct the errors above.\n');
    process.exit(1);
  }
}

// Execute CLI when run directly
main();
