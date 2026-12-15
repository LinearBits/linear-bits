import {
  ARRAY_MEMORY_FAMILIES,
  ARRAY_MEMORY_FAMILIES_BY_ID,
  ARRAY_MEMORY_PROBLEMS,
  getArrayMemoryProblemsByFamily,
  type ArrayMemoryFamilyId,
  type ArrayMemoryProblem,
  type ArrayMemoryProblemId,
} from '@/content/memorizeArrayData';
import { MEMORY_SCENE_VISUALS } from '@/surfaces/learning/learn/memory-scenes/memorySceneVisuals';

export const STORY_FORGE_NESTED_CANVASES = [
  {
    id: 'city',
    title: 'City canvas',
    purpose: 'One continuous memory palace for the whole array topic.',
  },
  {
    id: 'district',
    title: 'District canvas',
    purpose: 'One shared cast and mechanic per algorithm family.',
  },
  {
    id: 'landmark',
    title: 'Landmark canvas',
    purpose: 'One vivid scene per problem: recognition + invariant.',
  },
  {
    id: 'mechanism',
    title: 'Mechanism canvas',
    purpose: 'Nested inside the landmark: pointers, windows, stacks as characters in motion.',
  },
] as const;

export type StoryForgeMode = 'city' | 'district' | 'problem';

export const ARRAY_CITY_CAST = [
  {
    family: 'lookup-gate' as const,
    mascot: 'Ticket Raven',
    role: 'Hash maps, complements, and ordered twin pointers at the city gate.',
    signatureProp: 'ledger / matching tickets',
  },
  {
    family: 'in-place-workshop' as const,
    mascot: 'Crane Otter',
    role: 'Write boundaries, swaps, rotates, and protected unread zones.',
    signatureProp: 'crane claw / write chalk line',
  },
  {
    family: 'windows-train' as const,
    mascot: 'Glass Fox',
    role: 'Fixed and variable windows that seed, slide, then shrink.',
    signatureProp: 'moving glass carriage',
  },
  {
    family: 'greedy-station' as const,
    mascot: 'Conductor Lynx',
    role: 'Keeps only the one decisive state for the next safe choice.',
    signatureProp: 'platform clock / reach lantern',
  },
  {
    family: 'product-forge' as const,
    mascot: 'Twin Furnace Goats',
    role: 'Prefix/suffix products and min/max product streaks.',
    signatureProp: 'two glowing anvils',
  },
  {
    family: 'waterworks' as const,
    mascot: 'Canal Heron',
    role: 'Two ends, rain walls, and histogram bars as a skyline stack.',
    signatureProp: 'water gauge / stone wall',
  },
  {
    family: 'anomaly-lab' as const,
    mascot: 'Forensic Badger',
    role: 'Value-as-index crimes: XOR twins and tortoise/hare loops.',
    signatureProp: 'numbered specimen doors',
  },
  {
    family: 'sorting-observatory' as const,
    mascot: 'Star Owl',
    role: 'Names the growing sorted region before any code is written.',
    signatureProp: 'six domes / invariant telescope',
  },
] as const;

export const ARRAY_CITY_PALETTES: Readonly<Record<ArrayMemoryFamilyId, string>> = {
  'lookup-gate': 'midnight indigo · brass ledger',
  'in-place-workshop': 'seafoam · chalk white',
  'windows-train': 'glass cyan · carriage gold',
  'greedy-station': 'platform violet · signal amber',
  'product-forge': 'furnace orange · cobalt flame',
  waterworks: 'canal blue · stone gray',
  'anomaly-lab': 'specimen green · forensic red',
  'sorting-observatory': 'star navy · observatory silver',
};

export const ARRAY_STORY_FORGE_MASTER_PROMPT = `# Role
You are a Memory Story Architect for algorithm learning. Your job is to invent
bizarre, emotionally sticky, visually concrete stories that make array problems
and their implementations unforgettable.

You are not writing cute fluff. Every image must encode a real recognition cue,
invariant, pointer move, or pitfall. If a detail does not help recall the
algorithm, cut it.

# Memory science you MUST apply
1. Dual coding — pair one short verbal hook with one concrete visual scene.
2. Method of loci — place every problem as a landmark on one continuous route
   through Array City. Never teleport without a transition beat.
3. Distinctiveness — prefer weird, sensory, slightly absurd images over generic
   textbook metaphors. Distinct beats similar.
4. Chunking — group problems into districts (families). Reuse the same mascot,
   location palette, and mechanic language inside a district.
5. Encoding specificity — the story must cue the EXACT decision a solver makes
   (e.g. "check complement BEFORE storing" not "use a hash map somehow").
6. Generation effect — leave a 1-line "self-test blank" the learner should fill
   before reading the reveal (recognition cue → invariant → first move).
7. Interference control — when two problems look alike, invent a sharp contrast
   prop that makes the wrong algorithm feel physically wrong.
8. Nested canvases — design stories as nested frames:
   City → District → Landmark (problem) → Mechanism (implementation motion).
   A parent canvas may contain multiple child canvases; a landmark always
   contains one mechanism canvas.

# Shared world: Array City
Array City is a single memory palace. Arrays are streets of crates/cells.
Pointers are living characters with jobs. Extra space is a side alley or ledger.
In-place work happens on the street itself.

## District cast (reuse these; do not invent conflicting mascots)
${ARRAY_CITY_CAST.map(
  (entry) =>
    `- ${ARRAY_MEMORY_FAMILIES_BY_ID[entry.family].title} (${entry.family}): ${entry.mascot} — ${entry.role} Prop: ${entry.signatureProp}. Palette: ${ARRAY_CITY_PALETTES[entry.family]}. Location: ${ARRAY_MEMORY_FAMILIES_BY_ID[entry.family].storyLocation}.`,
).join('\n')}

## Family compression hooks (keep these acronyms/phrases)
${ARRAY_MEMORY_FAMILIES.map((family) => `- ${family.title}: ${family.mnemonic}`).join('\n')}

# Nested canvas contract
Produce stories that can be rendered as nested canvases:

1. **City canvas** — the continuous route order and district map.
2. **District canvas** — shared cast, palette, family mnemonic, and the rule that
   chooses this neighborhood.
3. **Landmark canvas** — one problem: recognition cue, bizarre scene beat,
   what the image encodes, pitfall monster, transition to the next stop.
4. **Mechanism canvas** (nested inside landmark) — animate the implementation:
   named pointers/window/stack characters, each step as a physical action,
   complexity as a cost sign on the wall, edge cases as side doors.

# Output format (strict)
Return Markdown with these sections for each requested scope:

## City (only when mode=city)
- Route map (ordered district list)
- Why this order aids memory
- One sentence city myth

## District (when mode=city or district)
For each district in scope:
- Mascot + signature prop
- Family recognition rule (when to enter this district)
- Family mnemonic
- Child landmark titles in walking order

## Landmark (for every problem in scope)
For each problem:
1. **Title**
2. **Recognition cue** (when you see THIS, enter THIS landmark)
3. **Story beat** (2–4 vivid sentences; concrete nouns; no abstract jargon)
4. **Story encoding** (map each story object → algorithm concept)
5. **Mechanism cast** (name every pointer/window/stack/state var as a character)
6. **Step theater** (3–7 steps; each step = one physical action = one code move)
7. **Hook** (≤12 words; say-aloud mnemonic)
8. **Pitfall monster** (the common bug as a creature/trap)
9. **Edge-case doors** (1–3 weird side doors)
10. **Contrast prop** (how this landmark differs from its nearest cousin)
11. **Self-test blank** (one fill-in-the-blank before reveal)
12. **Transition** (how the learner walks to the next landmark)

## Mechanism canvas sketch (ASCII or bullet stage directions)
Show left→right motion, write boundaries, or stack growth so a UI artist could
draw it without reading the code.

# Quality bar
- Prefer animals, tools, and weather over floating math symbols.
- Numbers in the story should mirror real algorithm moves (two ends, one write
  head, a shrinking window, a rising water wall).
- Never invent an algorithm that contradicts the provided invariant/steps.
- Keep language concrete enough for a 12-year-old to draw, precise enough for
  an engineer to re-derive the code.
- Humor is allowed; cuteness without encoding is not.

# Anti-patterns (reject these)
- Generic "boxes in a row" with no character jobs
- Stories that only restate the problem statement
- Different mascots for the same district across problems
- Hooks longer than one breath
- Transitions that say "next problem" with no image
`;

function formatProblemBrief(problem: ArrayMemoryProblem): string {
  const family = ARRAY_MEMORY_FAMILIES_BY_ID[problem.family];
  const cast = ARRAY_CITY_CAST.find((entry) => entry.family === problem.family);
  const scene = MEMORY_SCENE_VISUALS[problem.id];
  const contrasts = problem.contrastIds
    .map((id) => ARRAY_MEMORY_PROBLEMS.find((entry) => entry.id === id)?.title ?? id)
    .join(', ');

  return [
    `### ${problem.title} (\`${problem.id}\`)`,
    `Family: ${family.title} · Mascot: ${cast?.mascot ?? 'n/a'}`,
    `Palette: ${ARRAY_CITY_PALETTES[problem.family]}`,
    `Recognition cue: ${problem.recognitionCue}`,
    `Invariant: ${problem.invariant}`,
    `Steps:`,
    ...problem.steps.map((step, index) => `${index + 1}. ${step}`),
    `Existing mnemonic: ${MEMORY_SCENE_VISUALS[problem.id].memoryHook}`,
    `Existing story beat: ${problem.storyBeat}`,
    `Existing visual scene (${scene.title}): ${scene.description}`,
    `Scene markers: ${scene.markers.join(' | ')}`,
    `Existing encoding: ${problem.storyEncoding}`,
    `Transition out: ${problem.transition}`,
    `Complexity: ${problem.timeComplexity} time, ${problem.spaceComplexity} space`,
    `Edge cases: ${problem.edgeCases.join(' | ')}`,
    `Pitfall: ${problem.pitfall}`,
    `Contrast against: ${contrasts || 'none listed'}`,
  ].join('\n');
}

export function buildArrayStoryForgePrompt(options: {
  mode: StoryForgeMode;
  problemId?: ArrayMemoryProblemId;
  familyId?: ArrayMemoryFamilyId;
  creativeBrief?: string;
}): string {
  const { mode, creativeBrief } = options;
  const lines: string[] = [
    ARRAY_STORY_FORGE_MASTER_PROMPT,
    '',
    '# Current assignment',
    `Mode: ${mode}`,
  ];

  if (mode === 'city') {
    lines.push(
      'Generate the full Array City nested canvas pack for all districts and all landmarks below.',
      'Improve or rewrite story beats when the existing ones are weak, but preserve algorithm truth.',
      '',
      '## Problems in walking order',
    );
    for (const family of ARRAY_MEMORY_FAMILIES) {
      lines.push(`### District: ${family.title}`);
      for (const problem of getArrayMemoryProblemsByFamily(family.id)) {
        lines.push(formatProblemBrief(problem), '');
      }
    }
  } else if (mode === 'district') {
    const familyId = options.familyId ?? 'lookup-gate';
    const family = ARRAY_MEMORY_FAMILIES_BY_ID[familyId];
    lines.push(
      `Generate only the district canvas + landmark/mechanism canvases for: ${family.title}.`,
      `District mnemonic to preserve: ${family.mnemonic}`,
      '',
      '## Problems in this district',
    );
    for (const problem of getArrayMemoryProblemsByFamily(familyId)) {
      lines.push(formatProblemBrief(problem), '');
    }
  } else {
    const problemId = options.problemId ?? ARRAY_MEMORY_PROBLEMS[0]!.id;
    const problem =
      ARRAY_MEMORY_PROBLEMS.find((entry) => entry.id === problemId) ?? ARRAY_MEMORY_PROBLEMS[0]!;
    const family = ARRAY_MEMORY_FAMILIES_BY_ID[problem.family];
    lines.push(
      `Generate one landmark canvas with a nested mechanism canvas for: ${problem.title}.`,
      `Stay inside district "${family.title}" and reuse its mascot.`,
      '',
      '## Problem brief',
      formatProblemBrief(problem),
    );
  }

  if (creativeBrief?.trim()) {
    lines.push('', '# Learner creative brief', creativeBrief.trim());
  }

  lines.push(
    '',
    '# Final instruction',
    'Return only the nested story package in the required format. End with a 5-item active-recall quiz drawn from your own story encodings.',
  );

  return lines.join('\n');
}

export function storyForgePromptStats(prompt: string): {
  chars: number;
  words: number;
  problems: number;
} {
  return {
    chars: prompt.length,
    words: prompt.trim().split(/\s+/).filter(Boolean).length,
    problems: ARRAY_MEMORY_PROBLEMS.length,
  };
}
