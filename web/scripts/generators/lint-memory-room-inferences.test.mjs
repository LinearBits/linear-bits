import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const learnRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixtureDir = mkdtempSync(join(tmpdir(), 'memory-room-lint-'));
after(() => rmSync(fixtureDir, { recursive: true, force: true }));

const validSpec = `# Sample room

\`\`\`yaml
room:
  problem: sample
  id: sample-v2
  grammar: v3.1
  asset_version: v2
  publication_state: test
  difficulty: Easy
  complexity:
    time: O(n)
    space: O(n)
    friction_model: One walk along the pantry aisle with direct hook lookups.
  palace_wing: The Sunlit Linear Pantry & Workshop Runways
  setting: pantry-run
  setting_line: A walkable pantry has a straight aisle and direct-access cabinet.
  temporal_mode: three-zone-depth
  style_mode: hybrid-lore
  depth_layout:
    foreground: An input tray waits.
    midground: One hook lifts.
    background: A result tray waits.
  causal_inference:
    visual_paradox: The hook lifts against gravity.
    constraint_question: Why does only this hook lift?
    invariant_rule: A stored complement answers the arriving value.
    code_mapping: if complement in seen, return its index.
    counterfactual:
      scenario: What if the complement is absent?
      consequence: The arrival is stored and the walk continues.
  anchor:
    technique: hash-map
    performer: prof-quest
    action: Quest watches the hook lift.
  data:
    representation: Numbered wooden tags on hooks.
    input_sample: "[2, 7], target 9"
    solution_target: "[0, 1]"
  visible_motion: The stored 2-hook lifts on one cord.
  sensory_tells:
    - The brass rim vibrates in a visible blur.
    - Wood dust rises from the hook.
  event_effects:
    - event: Stored 2 answers arriving 7.
      evidence: The two tags meet at the cabinet.
      effect: Their index pouches form the answer.
\`\`\`
`;

function lint(source, filename = 'sample-v2.md') {
  const file = join(fixtureDir, filename);
  writeFileSync(file, source);
  const result = spawnSync('npm', ['run', 'lint-memory-room-inferences', '--', file], {
    cwd: learnRoot,
    encoding: 'utf8',
  });
  assert.equal(result.error, undefined);
  return { status: result.status, output: result.stdout + result.stderr };
}

test('current v3.1 spec with evidence-backed fields passes', () => {
  const result = lint(validSpec);
  assert.equal(result.status, 0, result.output);
});

test('a variant may inherit its wing, setting line, difficulty, and complexity', () => {
  const variant = validSpec
    .replace('  asset_version: v2\n', '  source_room_id: sample-v1\n  asset_version: v2\n')
    .replace('  palace_wing: The Sunlit Linear Pantry & Workshop Runways\n', '')
    .replace(
      '  setting_line: A walkable pantry has a straight aisle and direct-access cabinet.\n',
      '',
    )
    .replace('  difficulty: Easy\n', '')
    .replace(
      '  complexity:\n    time: O(n)\n    space: O(n)\n    friction_model: One walk along the pantry aisle with direct hook lookups.\n',
      '',
    );
  const result = lint(variant);
  assert.equal(result.status, 0, result.output);
});

test('a named wing must match the canonical Palace Wing title', () => {
  const result = lint(
    validSpec.replace(
      '  palace_wing: The Sunlit Linear Pantry & Workshop Runways\n',
      '  palace_wing: A Generic Room\n',
    ),
  );
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /ten canonical Palace Wings/);
});

test('a present witness needs a performer, reaction, and target of gaze', () => {
  const invalid = validSpec.replace(
    '  data:\n',
    '  witness:\n    performer: leo\n    target_of_gaze: " "\n  data:\n',
  );
  const result = lint(invalid);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /`witness` must specify `performer` and `reaction`/);
  assert.match(result.output, /witness.target_of_gaze/);
});

test('an empty event-effects array is valid when no effect is supported', () => {
  const withoutEffects = validSpec.replace(
    '  event_effects:\n    - event: Stored 2 answers arriving 7.\n      evidence: The two tags meet at the cabinet.\n      effect: Their index pouches form the answer.\n',
    '  event_effects: []\n',
  );
  const result = lint(withoutEffects);
  assert.equal(result.status, 0, result.output);
});

test('current v3.1 spec rejects missing and malformed authoring evidence', () => {
  const invalid = validSpec
    .replace('  asset_version: v2\n', '')
    .replace('  publication_state: test\n', '  publication_state: draft\n')
    .replace('  palace_wing: The Sunlit Linear Pantry & Workshop Runways\n', '')
    .replace(
      '  setting_line: A walkable pantry has a straight aisle and direct-access cabinet.\n',
      '',
    )
    .replace('  difficulty: Easy\n', '')
    .replace(
      '  complexity:\n    time: O(n)\n    space: O(n)\n    friction_model: One walk along the pantry aisle with direct hook lookups.\n',
      '',
    )
    .replace('  visible_motion: The stored 2-hook lifts on one cord.\n', '')
    .replace('    performer: prof-quest\n', '    performer: " "\n')
    .replace('    representation: Numbered wooden tags on hooks.\n', '')
    .replace(
      '  sensory_tells:\n    - The brass rim vibrates in a visible blur.\n    - Wood dust rises from the hook.\n',
      '  sensory_tells: A brass ring and dust.\n',
    )
    .replace('      evidence: The two tags meet at the cabinet.\n', '')
    .replace(
      '      effect: Their index pouches form the answer.\n',
      '      effect: Their index pouches form the answer.\n      counterfactual: wrong\n',
    );
  const result = lint(invalid);
  assert.equal(result.status, 1, result.output);
  for (const field of [
    'asset_version',
    'publication_state',
    'palace_wing',
    'setting_line',
    'difficulty',
    'complexity.time',
    'anchor',
    'visible_motion',
    'data.representation',
    'sensory_tells',
    'event_effects[0].evidence',
    'event_effects[0].counterfactual',
  ]) {
    assert.match(result.output, new RegExp(field.replaceAll('[', '\\[').replaceAll(']', '\\]')));
  }
});

test('a non-v3 grammar version cannot bypass the v3.1 authoring gate', () => {
  const result = lint(validSpec.replace('  grammar: v3.1\n', '  grammar: v2.19\n'));
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /Grammar version/);
});

test('historical filename outside the canonical spec directory does not bypass the gate', () => {
  const invalid = validSpec.replace('  visible_motion: The stored 2-hook lifts on one cord.\n', '');
  const result = lint(invalid, 'two-sum-v2.md');
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /visible_motion/);
});

test('alternate methods need their own complexity and causal stage handoffs', () => {
  const alternate = validSpec
    .replace(
      '  asset_version: v2\n',
      '  source_room_id: sample-v1\n  source_solution_approach_id: alternate-method\n  asset_version: v2\n',
    )
    .replace(
      '  complexity:\n    time: O(n)\n    space: O(n)\n    friction_model: One walk along the pantry aisle with direct hook lookups.\n',
      '',
    )
    .replace(
      '  causal_inference:\n',
      `  implementation_sequence:
    performer: prof-quest
    stages:
      - zone: foreground
        label: Store tags
        height_ratio: 0.4
        width_ratio: 0.4
        code_mapping: seen := map[int]int{}
        visible_proof: A cabinet holds earlier tags.
        handoff: 'Store tags: A cabinet holds earlier tags.'
      - zone: background
        label: Find answer
        height_ratio: 1
        width_ratio: 1
        code_mapping: return answer
        visible_proof: A matching hook lifts.
        handoff: 'Find answer: A matching hook lifts.'
  worked_trace:
    three_stages:
      - 'Store tags: A cabinet holds earlier tags.'
      - 'Find answer: A matching hook lifts.'
  causal_inference:
`,
    );
  const result = lint(alternate, 'sample-alternate-v3.md');
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /complexity.time/);
  assert.match(result.output, /complexity.space/);
  assert.match(result.output, /complexity.friction_model/);
  assert.match(result.output, /handoff repeats its visual proof/);
  assert.match(result.output, /worked trace must record concrete state changes/);
  assert.match(result.output, /worked trace needs a concrete input/);
  assert.match(result.output, /worked trace needs three concrete stage states/);
});

test('default discovery includes current v4 room specs', () => {
  const discoveryDir = join(fixtureDir, 'discovery');
  mkdirSync(discoveryDir);
  writeFileSync(join(discoveryDir, 'sample-depth-v4.md'), validSpec);
  const result = spawnSync('npm', ['run', 'lint-memory-room-inferences', '--', '--verbose'], {
    cwd: learnRoot,
    encoding: 'utf8',
    env: { ...process.env, MEMORY_ROOM_SPECS_DIR: discoveryDir },
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /sample-depth-v4\.md/);
});

function discover(files) {
  const dir = mkdtempSync(join(fixtureDir, 'select-'));
  for (const [name, source] of Object.entries(files)) writeFileSync(join(dir, name), source);
  const result = spawnSync('npm', ['run', 'lint-memory-room-inferences', '--', '--verbose'], {
    cwd: learnRoot,
    encoding: 'utf8',
    env: { ...process.env, MEMORY_ROOM_SPECS_DIR: dir },
  });
  return { status: result.status, output: result.stdout + result.stderr };
}

test('default discovery selects specs by their grammar field, not their filename', () => {
  const broken = validSpec.replace('  visible_motion: The stored 2-hook lifts on one cord.\n', '');
  const result = discover({
    'sample-shared-cabinet-v1-2026-11-08.md': validSpec,
    'sample-second-solution.md': broken,
  });
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /PASS: \[sample-v2\] .*sample-shared-cabinet-v1-2026-11-08\.md/);
  assert.match(result.output, /FAIL: \[sample-v2\] .*sample-second-solution\.md/);
});

test('legacy specs must be archived: v3.0 is linted, older grammars are skipped', () => {
  const v30 = validSpec
    .replace('  grammar: v3.1\n', '  grammar: v3.0\n')
    .replace('  publication_state: test\n', '');
  const v219 = '# Old\n\n```yaml\nroom:\n  id: old\n  grammar: v2.19\n```\n';
  const unmarked = discover({ 'a-v3.md': v30, 'b.md': v219 });
  assert.equal(unmarked.status, 1, unmarked.output);
  assert.match(unmarked.output, /v3\.0 spec predates the v3\.1 fields/);
  assert.match(unmarked.output, /grammar 'v2\.19' predates v3/);

  const archive = (source, after) =>
    source.replace(after, `${after}  publication_state: archived\n`);
  const marked = discover({
    'a-v3.md': archive(v30, '  grammar: v3.0\n'),
    'b.md': archive(v219, '  grammar: v2.19\n'),
  });
  assert.equal(marked.status, 0, marked.output);
  assert.match(marked.output, /Skipped 1 archived pre-v3 spec/);
});
