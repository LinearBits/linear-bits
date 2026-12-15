import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { memoryLanguagePath, skipWithoutMemoryLanguage } from '../lib/memoryLanguage.mjs';
import { ALL_PEGS } from '../../src/surfaces/learning/learn/memory-alphabet/pegs';
import {
  PEG_SCENE_STORIES,
  type SceneAction,
} from '../../src/surfaces/learning/learn/memory-alphabet/pegSceneStories';

const EXPECTED_STOCK_CHOICES = 318;
const EXPECTED_ALTERNATES = 282;
const check = process.argv.includes('--check');
if (
  check &&
  !process.env.MEMORY_ALPHABET_ASSET_ROOT &&
  skipWithoutMemoryLanguage('check-memory-alphabet-choice-prompts')
) {
  process.exit(0);
}
const designedAssetRoot = resolve(
  process.env.MEMORY_ALPHABET_ASSET_ROOT ?? memoryLanguagePath('catalog', 'designed'),
);
const classicRoot = resolve(designedAssetRoot, 'memory-alphabet');
const outputRoot = resolve(designedAssetRoot, 'memory-alphabet-choice-scenes');
const classic = JSON.parse(readFileSync(resolve(classicRoot, 'index.json'), 'utf8')) as {
  scenes: Array<{
    id: string;
    letter: string;
    character: string;
    address: string;
    image: string;
  }>;
};
const classicIds = new Set(classic.scenes.map((scene) => scene.id));
const classicByPeg = new Map(
  classic.scenes.map((scene) => [scene.id.match(/^(n\d|[a-z])-/)?.[1], scene]),
);
const allOptions = ALL_PEGS.flatMap((peg) => peg.options.map((option) => ({ peg, option })));

if (allOptions.length !== EXPECTED_STOCK_CHOICES || classicIds.size !== 36) {
  throw new Error('Memory alphabet stock or Classic scene count changed.');
}

const actionReaction: Record<SceneAction, (actor: string, object: string) => string> = {
  spin: (actor, object) =>
    `The ${object} over-rotates into a blur, winds ${actor}'s arms around it, and lifts both boots while loose props trace the same spiral.`,
  pop: (actor, object) =>
    `The ${object} releases its stored pressure at contact, snapping ${actor} backward with a wide-eyed flinch while nearby light props jump outward.`,
  squeeze: (actor, object) =>
    `The ${object} visibly compresses, then rebounds through ${actor}'s grip and slides ${actor} backward as its contents or surface react in the same direction.`,
  pull: (actor, object) =>
    `The stuck ${object} suddenly gives way, leaving ${actor} falling backward with both hands still attached as the anchor point and nearby props lurch toward them.`,
  smash: (actor, object) =>
    `The impact cracks or dents the ${object}, kicks the tool back through ${actor}'s arms, and sends only contact-driven fragments across the nearest surface.`,
  stamp: (actor, object) =>
    `The downward strike drives the ${object} into its support, rebounds through ${actor}'s planted body, and ripples the surface directly beneath the hit.`,
  launch: (actor, object) =>
    `The ${object} launches at the instant its tether goes taut, pulling ${actor} off balance while a short trail and displaced props reveal its exact path.`,
  blast: (actor, object) =>
    `A visible pressure or sound wave bursts from the ${object}, folds ${actor}'s clothes and expression backward, and pushes loose objects away from the source.`,
  portal: (actor, object) =>
    `The ${object} finally flies open, releasing a focused gust or spill that yanks ${actor} forward and sweeps nearby props along one readable path.`,
  tickle: (actor, object) =>
    `The ${object} jolts into a huge reflex at the touch, forcing ${actor} to cling on with an astonished reaction while its support skids or bends.`,
  bounce: (actor, object) =>
    `The compressed ${object} rebounds like a spring, launches ${actor}'s feet clear of the floor, and sends one nearby prop bouncing in sympathy.`,
  beam: (actor, object) =>
    `The beam strikes the ${object} and flares back across ${actor}'s face, making ${actor} shield their eyes while the lit dust and props point to the reflection.`,
  stretch: (actor, object) =>
    `The stretched ${object} reaches its limit and snaps back between ${actor}'s hands, pulling the whole pose into a comic recoil and tugging its anchor points inward.`,
  spill: (actor, object) =>
    `The tipped ${object} releases a heavy, directional surge that carries ${actor}'s boots sideways and pushes nearby props along the same flow.`,
  fold: (actor, object) =>
    `The ${object} accordion-folds under pressure, traps or redirects ${actor}'s grip, and makes the connected surface buckle in the same sequence.`,
};

const placeReaction: Readonly<Record<string, string>> = {
  Doorway: 'The doorway rug bunches and the open door swings from that same force.',
  'Left shelf': 'The left shelf flexes and its nearest objects slide toward the contact point.',
  'Back window': 'The window latch rattles and the curtain snaps along the force line.',
  'Right cabinet': 'The cabinet shudders and one drawer or door reacts nearest the impact.',
  'Kitchen counter': 'The counterware hops or skids in a clean trail away from the contact.',
  Fireplace: 'Ash, firelight, and one hearth tool react directly to the force.',
  'Writing desk': 'Paper and one desk tool sweep across the writing surface in the same direction.',
  Bed: 'The bedding creases and pillows lift from the force transmitted through the mattress.',
  'Old trunk': 'The trunk hardware rattles and one stored object tips from the transmitted force.',
  'Center table':
    'The tablecloth, dishes, or desk props jump outward from the exact contact point.',
  'Front rug': 'The front rug ripples, scuffs, or folds beneath the character and object.',
};

const requiredStyle = `[STYLE] Handcrafted 1:12 miniature diorama stop-motion still — soft rounded forms, expressive faces, cinematic
key light from beside and above the doorway raking across the room at 45°, deep focus
(near rug to far wall sharp, no bokeh) — chibi "Big O City" character canon, realistic
human-scale interior, single primary light source (temperature set by [TONE]), eye-level
camera from the doorway, 16:9. No captions, signage, or readable text except numerals,
single letter tiles, arithmetic symbols, small arrowheads, and canonical costume text.`;

function capitalized(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function scenePrompt(scene: {
  id: string;
  symbol: string;
  object: string;
  glyph: string;
  why: string;
  character: string;
  address: string;
  action: SceneAction;
  interaction: string;
  baseImage: string;
}): string {
  const actor = capitalized(scene.character);
  const baseReference = `../../${scene.baseImage}`;
  const standardReference = '../../memory-alphabet/d-drum/room.png';
  const references =
    baseReference === standardReference
      ? `- \`${baseReference}\` — preserve this approved room, camera, character canon, and quality.`
      : `- \`${baseReference}\` — preserve this symbol's exact room, address, camera, and ${actor} design.\n- \`${standardReference}\` — approved quality bar for scale, contact, causality, and reaction.`;
  return `# ${scene.symbol} — ${scene.object}

## Purpose

Choice-dialog memory scene for \`${scene.id}\`. The picture belongs because: **${scene.why}** Retrieval sentence: **${scene.interaction}**

## References

${references}

## Scene and action

Create one coherent memory-room still at **${scene.address}**. Keep the exact room architecture and locus from the symbol reference, but replace its focal object and action with one enormous, instantly recognizable **${scene.object}**. Preserve ${actor}'s canonical face, proportions, hair, clothes, and costume details from the reference.

${scene.interaction}

Make the contact mechanically clear: both relevant hands or body parts touch the object, the pose carries real effort, the face shows a strong immediate reaction, and every secondary motion follows from the same force. Invent one object-specific failure, deformation, spill, recoil, or surprise that could happen only with a ${scene.object}; avoid a generic explosion.

## Camera and light

Match the symbol reference's eye-level doorway camera and its exact **${scene.address}** placement. Use the same warm single key light from beside and above the doorway at 45 degrees, readable silhouette, oversized foreground object, and deep focus from the nearest floor detail to the far wall.

## House style

${requiredStyle}

## Exclusions and acceptance

One ${actor}, one primary ${scene.object}, one continuous room. No collage, split panels, pasted character, generic stand-in, duplicate person, duplicate limbs, disconnected hands, floating props, random destruction, unrelated debris, text, caption, label, logo, or watermark. First glance: **${scene.object}**. Second glance: **${actor}'s hard physical interaction and reaction**. Third glance: **a unique cause-and-effect trail at ${scene.address}**.
`;
}

const scenes = allOptions
  .filter(({ option }) => !classicIds.has(option.id))
  .map(({ peg, option }) => {
    const base = classicByPeg.get(peg.id);
    const story = PEG_SCENE_STORIES[option.glyph as keyof typeof PEG_SCENE_STORIES];
    if (!base || !story) throw new Error(`Missing scene metadata for ${option.id}.`);
    const [action, setup] = story;
    const actor = capitalized(base.character);
    const object = option.name;
    const place = base.address.split(' · ')[1] ?? '';
    const interaction = `${setup.replace('{actor}', actor)} ${actionReaction[action](actor, object)} ${placeReaction[place] ?? 'The nearest room props react along the same force line.'}`;
    return {
      id: option.id,
      pegId: peg.id,
      symbol: peg.symbol,
      object,
      glyph: option.glyph,
      system: option.system,
      why: option.why,
      character: base.character,
      address: base.address,
      action,
      interaction,
      baseImage: `memory-alphabet/${base.image}`,
      image: `${option.id}/room.png`,
      prompt: `${option.id}/prompt.md`,
    };
  });

if (
  scenes.length !== EXPECTED_ALTERNATES ||
  new Set(scenes.map((scene) => scene.id)).size !== scenes.length
) {
  throw new Error('Choice-dialog scene inventory is incomplete or contains duplicate ids.');
}

const index = `${JSON.stringify(
  {
    schemaVersion: 1,
    scope: 'choice-dialog-alternates',
    basedOn: 'memory-alphabet/index.json',
    visualStandard: 'memory-alphabet/d-drum/room.png',
    imageContract: { width: 1376, height: 768, format: 'png', colorModel: 'RGB' },
    scenes,
  },
  null,
  2,
)}\n`;

function writeOrCheck(path: string, content: string, label: string): void {
  if (check) {
    let current = '';
    try {
      current = readFileSync(path, 'utf8');
    } catch {
      throw new Error(`${label} is missing.`);
    }
    if (current !== content) throw new Error(`${label} is stale.`);
    return;
  }
  mkdirSync(resolve(path, '..'), { recursive: true });
  writeFileSync(path, content);
}

writeOrCheck(resolve(outputRoot, 'index.json'), index, 'Choice-dialog scene index');
for (const scene of scenes) {
  writeOrCheck(
    resolve(outputRoot, scene.prompt),
    scenePrompt(scene),
    `Choice-dialog prompt ${scene.id}`,
  );
}

console.log(`memory alphabet choice prompts: ${scenes.length}/${EXPECTED_ALTERNATES} current`);
