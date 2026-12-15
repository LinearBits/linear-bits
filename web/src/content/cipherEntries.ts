import {
  MEMORY_LANGUAGE_CIPHER_ART,
  type MemoryLanguageCipherArtEntry,
} from '@/content/_generated/memoryLanguageCipherArt';
import { MEMORY_LANGUAGE_SHOWCASE } from '@/content/_generated/memoryLanguageShowcase';
import { cipherArtKey, type CipherArtKind } from '@/lib/memory/cipherArtKeys';
import {
  BEACON_GLYPHS,
  FAMILY_GLYPHS,
  settingGlyph,
  stateEventGlyph,
} from '@/lib/memory/memoryLanguageGlyphs';

/**
 * The public cipher as one flat, searchable list: every beacon, body state,
 * modifier, setting, code prop and room code the grammar defines, each with
 * its art, its one-line meaning for the card, and the facts + rule the detail
 * view shows. Text comes from the generated showcase (the grammar doc, made
 * plain) — never from the paid authored room lexicon or this file, so the
 * public cipher cannot expose room-authored prose or drift from
 * `docs/memory-room-grammar.md`.
 */
export type CipherCategory =
  | 'Signals'
  | 'Body states'
  | 'Modifiers'
  | 'Rooms'
  | 'Code props'
  | 'Room codes'
  | 'Inference cues';

export const CIPHER_CATEGORIES: readonly CipherCategory[] = [
  'Signals',
  'Body states',
  'Modifiers',
  'Rooms',
  'Code props',
  'Room codes',
  'Inference cues',
];

interface CipherFact {
  label: string;
  value: string;
  /** Render the value through the inline-markdown renderer (backtick code, bold). */
  md?: boolean;
}

export interface CipherEntry {
  /** Art key, unique across the cipher (`beacon/big-head`). */
  key: string;
  kind: CipherArtKind;
  category: CipherCategory;
  /** Small label over the title: "Signal · Paradigm", "Room · Array / list". */
  kindLabel: string;
  title: string;
  /** One line for the card. */
  meaning: string;
  art: MemoryLanguageCipherArtEntry | undefined;
  /** Fallback when a key has no art. */
  glyph: string;
  facts: readonly CipherFact[];
  /** Lower-cased haystack for search. */
  searchText: string;
}

/** How to read each category — the law that governs it, in one breath. */
export const CIPHER_CATEGORY_RULES: Readonly<
  Record<CipherCategory, { lead: string; rule: string }>
> = {
  Signals: {
    lead: 'Owner-free signs, one stable meaning each.',
    rule: 'A performed beacon is performed by any human; a furniture beacon stands in the room. Either way the sign always means the same technique, the performer’s face is a working face — a second certificate of the verb — and the guard is the one detail that keeps it apart from its false friend.',
  },
  'Body states': {
    lead: 'Faces and postures that are algorithm events.',
    rule: 'A state face belongs to the action — success, failure, comparison, yielding — and is carried by whoever performs that event. Every visible character holds exactly one legible emotion with the whole body; the only sanctioned blank is Mr. Null, who has no face to hold.',
  },
  Modifiers: {
    lead: 'Helper steps, subordinate by design.',
    rule: 'A modifier is drawn into the data, the floor, or the performer’s hands — never a second focal action, never with a performer of its own. It anchors a room only when it is the whole solution, like a pure sort.',
  },
  Rooms: {
    lead: 'The setting is the structure the solution maintains.',
    rule: 'The room encodes the invariant-carrying structure — the one the code keeps or queries. Input structures nest as furniture inside it. No setting binds a human.',
  },
  'Code props': {
    lead: 'Furniture that shows the code’s shape.',
    rule: 'Each prop is an ordinary object that belongs in its room and claims exactly one code idea — a guard, a flag, a temporary. It shows a state (a lid open, a peg at a height), never a second hand at work.',
  },
  'Room codes': {
    lead: 'Three channels every room carries.',
    rule: 'The tone is told by the key light and the air. Countable border stripes on a neutral rug say how hard the problem is: one for Easy, two for Medium, three for Hard. Environmental danger across the room shows the reference solution’s worst-case time, independently of difficulty or tone.',
  },
  'Inference cues': {
    lead: 'Everyday cause and effect, read in one or two steps.',
    rule: 'First say what you can see, then what must have happened, then the code idea. Keep the whole causal chain and the detail that rules out its nearest alternative visible. One glance names the action; the inference adds depth without adding a new owner or replacing the room’s runtime danger.',
  },
};

/**
 * The lexicon quotes the grammar, section references included ("from §3.3",
 * "(structure-star rooms, §4.3)"). A learner's cipher has no sections to jump
 * to, so the references go; the sentence around them stays.
 */
export function withoutSectionRefs(text: string): string {
  return text
    .replace(/\s*\((?:see\s+)?§[^)]*\)/g, '')
    .replace(
      /,?\s*(?:from|see|per|under)\s+§\s?\d+[a-z]?(?:\.\d+)?(?:\([a-z]\))?(?:\s+[A-Z][\w-]+\s+law)?/g,
      '',
    )
    .replace(/\s*§\s?\d+[a-z]?(?:\.\d+)?(?:\([a-z]\))?(?:\s+[A-Z][\w-]+\s+law)?/g, '')
    .replace(/,\s*\)/g, ')')
    .replace(/\s+([,.;:)])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function humanize(id: string): string {
  return id
    .replace(/-/g, ' ')
    .replace(/\bvs\b/g, 'vs.')
    .replace(/^./, (character) => character.toUpperCase());
}

/** "one long run of identical bins" → "One long run of identical bins." */
function sentence(text: string): string {
  const t = text.trim();
  if (!t) return '';
  return `${t.charAt(0).toUpperCase()}${t.slice(1)}${/[.!?…]$/.test(t) ? '' : '.'}`;
}

function stripesLabel(stripes: string): string {
  return `${stripes} border stripe${stripes === '1' ? '' : 's'}`;
}

function entry(
  kind: CipherArtKind,
  key: string,
  category: CipherCategory,
  kindLabel: string,
  title: string,
  meaning: string,
  glyph: string,
  facts: readonly CipherFact[],
): CipherEntry {
  const art = MEMORY_LANGUAGE_CIPHER_ART[key];
  return {
    key,
    kind,
    category,
    kindLabel,
    title,
    meaning,
    art,
    glyph,
    facts,
    searchText: [key, title, meaning, ...facts.map((f) => `${f.label} ${f.value}`)]
      .join(' ')
      .toLowerCase(),
  };
}

export function buildCipherEntries(): CipherEntry[] {
  const d = MEMORY_LANGUAGE_SHOWCASE;
  return [
    ...d.beacons.map((beacon) => {
      return entry(
        'beacon',
        cipherArtKey.beacon(beacon.id),
        'Signals',
        `Signal · ${beacon.family}`,
        beacon.name,
        withoutSectionRefs(beacon.meaning),
        BEACON_GLYPHS[beacon.id] ?? FAMILY_GLYPHS[beacon.family] ?? '◆',
        [
          {
            label: 'Always means',
            value: withoutSectionRefs(beacon.meaning),
            md: true,
          },
          { label: 'Id', value: beacon.id },
        ],
      );
    }),
    ...d.states.map((state) =>
      entry(
        'state',
        cipherArtKey.state(state.event),
        'Body states',
        'Body state',
        state.event,
        state.meaning,
        stateEventGlyph(state.event),
        [
          { label: 'Code event', value: state.meaning },
          { label: 'Face & body', value: state.cue },
          { label: 'Carried by', value: state.carriedBy },
        ],
      ),
    ),
    ...d.modifiers.map((modifier) =>
      entry(
        'modifier',
        cipherArtKey.modifier(modifier.name),
        'Modifiers',
        'Modifier',
        modifier.name,
        modifier.cue,
        modifier.name === 'Sorting' ? '↗' : '◫',
        [
          { label: 'Natural cue', value: modifier.cue },
          ...(modifier.infers ? [{ label: 'You infer', value: modifier.infers, md: true }] : []),
          ...(modifier.guard
            ? [{ label: 'Confusable with → the guard', value: modifier.guard, md: true }]
            : []),
        ],
      ),
    ),
    ...d.settings.map((setting) => {
      return entry(
        'setting',
        cipherArtKey.setting(setting.structure),
        'Rooms',
        `Room · ${setting.structure}`,
        setting.room,
        sentence(setting.detail) || `The ${setting.structure.toLowerCase()} room.`,
        settingGlyph(setting.structure),
        [
          { label: 'Structure', value: setting.structure },
          { label: 'Room', value: setting.room },
        ],
      );
    }),
    ...d.props.map((prop) => {
      return entry(
        'prop',
        cipherArtKey.prop(prop.id),
        'Code props',
        'Code prop',
        humanize(prop.id),
        withoutSectionRefs(prop.idea),
        '◇',
        [
          { label: 'Code idea', value: withoutSectionRefs(prop.idea), md: true },
          { label: 'Lives in', value: prop.rooms },
          { label: 'Id', value: prop.id },
        ],
      );
    }),
    ...d.tones.map((tone) =>
      entry(
        'tone',
        cipherArtKey.tone(tone.register),
        'Room codes',
        'Room code · Tone',
        tone.register,
        tone.feels,
        '◐',
        [
          { label: 'Feels like', value: tone.feels },
          {
            label: 'Told by',
            value:
              'Key-light temperature and light-shape, then the air; never costume, rug stripes or runtime danger.',
          },
        ],
      ),
    ),
    ...d.difficulties.map((difficulty) =>
      entry(
        'difficulty',
        cipherArtKey.difficulty(difficulty.difficulty),
        'Room codes',
        'Room code · Difficulty',
        `${difficulty.difficulty} difficulty`,
        `${difficulty.color} rug, ${stripesLabel(difficulty.stripes)}.`,
        '▱',
        [
          { label: 'Rug material', value: difficulty.color },
          { label: 'Border', value: stripesLabel(difficulty.stripes) },
          {
            label: 'Read the stripes',
            value:
              'Only the countable border stripes encode difficulty. The rug stays neutral; its colour never predicts difficulty or runtime danger.',
          },
        ],
      ),
    ),
    ...d.climbs.map((climb) =>
      entry(
        'climb',
        cipherArtKey.climb(climb.complexity),
        'Room codes',
        'Room code · Runtime danger',
        climb.complexity,
        climb.cue,
        '↗',
        [
          { label: 'Worst-case time', value: climb.complexity },
          { label: 'Environmental signature', value: climb.cue },
        ],
      ),
    ),
    ...d.inferences.map((rule) =>
      entry(
        'inference',
        cipherArtKey.inference(rule.id),
        'Inference cues',
        `Inference cue · ${rule.hops} ${rule.hops === 1 ? 'step' : 'steps'}`,
        rule.name,
        rule.meaning,
        '↪',
        [
          { label: 'You see', value: rule.observation },
          { label: 'You infer', value: rule.inference },
          { label: 'Inference steps', value: String(rule.hops) },
          { label: 'In code', value: rule.code },
          { label: 'Use when', value: rule.when },
          { label: 'Confusable with → the guard', value: rule.guard },
          { label: 'Scene budget', value: rule.budget },
          { label: 'Render recipe', value: rule.prompt },
          { label: 'Recall question', value: rule.question },
          { label: 'Look closer', value: rule.hint },
          { label: 'Nearest alternative', value: rule.nearMiss },
          { label: 'The alternative would require', value: rule.nearMissRequires },
          { label: 'Id', value: rule.id },
        ],
      ),
    ),
  ];
}

export function cipherCategoryCounts(
  entries: readonly CipherEntry[],
): Record<CipherCategory, number> {
  const counts = Object.fromEntries(CIPHER_CATEGORIES.map((c) => [c, 0])) as Record<
    CipherCategory,
    number
  >;
  for (const item of entries) counts[item.category] += 1;
  return counts;
}
