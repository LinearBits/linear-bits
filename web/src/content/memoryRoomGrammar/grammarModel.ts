import type { GrammarBlock, GrammarListItem, GrammarSection, MemoryRoomGrammar } from './types';

/**
 * Typed views over the generated grammar for the page's bespoke renderers.
 * Every selector is tolerant: when the doc's shape moves, a view comes back
 * empty and the page falls back to rendering that section's blocks generically
 * — the doc stays the source of truth, the page never invents content.
 */

type TableBlock = Extract<GrammarBlock, { kind: 'table' }>;
type ListBlock = Extract<GrammarBlock, { kind: 'list' }>;
type ParagraphBlock = Extract<GrammarBlock, { kind: 'paragraph' }>;

interface TocEntry {
  id: string;
  number: string | null;
  /** Plain-text lead phrase (markdown stripped, subtitle after an em dash dropped). */
  label: string;
  children: TocEntry[];
}

interface OwnerView {
  key: 'badger' | 'gigabyte' | 'buffer' | 'null' | string;
  name: string;
  emoji: string;
  owns: string;
  recognize: string;
  verb: string;
  props: string;
  infers: string;
}

interface BeaconView {
  id: string;
  name: string;
  /** The rest of the first cell after the name and id. */
  description: string;
  meaning: string;
  infers: string;
  face: string;
  guard: string;
}

interface BeaconFamily {
  /** e.g. "Paradigm family", "Data cue", "Validity marker". */
  title: string;
  /** The lead phrase without "family": "Paradigm", "Search & order"… */
  key: string;
  note: string;
  beacons: BeaconView[];
}

interface ModifierView {
  name: string;
  cue: string;
  infers: string;
  rides: string;
  guard: string;
}

interface HumanView {
  /** Registry id: prof-quest, h, ness, tya, leo, ben, link, bruno, dex. */
  key: string;
  name: string;
  emoji: string;
  look: string;
  range: string;
  fit: string;
  notes: string;
}

interface SettingView {
  structure: string;
  /** The bold lead phrase of the room cell, markdown kept. */
  room: string;
  /** Everything after the lead phrase. */
  detail: string;
}

interface PropView {
  id: string;
  /** Extra text in the id cell, e.g. "(absorbs `cross-best-so-far-stool`)". */
  idNote: string;
  rooms: string;
  idea: string;
  staging: string;
  infers: string;
  density: string;
}

interface PropGroup {
  title: string;
  note: string;
  props: PropView[];
}

interface ExampleView {
  title: string;
  subtitle: string;
  difficulty: string;
  bullets: GrammarListItem[];
}

interface StateEventView {
  event: string;
  codeEvent: string;
  recipe: string;
  carriedBy: string;
  distinct: string;
}

interface ToneView {
  register: string;
  intensity: string;
  feels: string;
  algorithms: string;
}

interface DifficultyView {
  difficulty: string;
  color: string;
  stripes: string;
}

interface ComplexityClimbView {
  complexity: string;
  cue: string;
}

export interface GrammarModel {
  version: string;
  title: string;
  sourcePath: string;
  sourceLines: number;
  sections: GrammarSection[];
  toc: TocEntry[];
  intro: {
    lede: string;
    purpose: string;
    contract: string;
    layers: GrammarListItem[];
    freeCast: string;
  };
  owners: OwnerView[];
  beaconFamilies: BeaconFamily[];
  modifiers: ModifierView[];
  humans: HumanView[];
  settings: SettingView[];
  propGroups: PropGroup[];
  stateEvents: StateEventView[];
  tones: ToneView[];
  difficulties: DifficultyView[];
  climbs: ComplexityClimbView[];
  examples: ExampleView[];
  stats: {
    owners: number;
    beacons: number;
    modifiers: number;
    humans: number;
    settings: number;
    props: number;
    examples: number;
    tones: number;
    climbs: number;
  };
}

/* ---------------------------------------------------------------- helpers */

export function stripMd(text: string): string {
  return text
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[\s(])_([^_]+)_(?=[\s).,;:!?]|$)/g, '$1$2')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\\([*_|`])/g, '$1')
    .trim();
}

function leadPhrase(text: string): string {
  return stripMd(text).split(/\s+(?:—|→)\s+/)[0] ?? stripMd(text);
}

const EMOJI_TAIL = /\s*(\p{Extended_Pictographic}[️‍\p{Extended_Pictographic}]*)\s*$/u;

/** "**PROF. QUEST** 🎒" → { name: "Prof. Quest", emoji: "🎒" } */
export function splitNameEmoji(cell: string): { name: string; emoji: string } {
  const emojiMatch = EMOJI_TAIL.exec(cell);
  const emoji = emojiMatch?.[1] ?? '';
  const raw = stripMd(emojiMatch ? cell.slice(0, emojiMatch.index) : cell);
  return { name: titleCase(raw), emoji };
}

export function titleCase(upper: string): string {
  // "PROF. QUEST" → "Prof. Quest"; "H" stays "H"; "MR. NULL" → "Mr. Null"
  return upper
    .split(/(\s+|\.)/)
    .map((part) => (/^[A-Z]{2,}$/.test(part) ? part[0] + part.slice(1).toLowerCase() : part))
    .join('');
}

function findSection(grammar: MemoryRoomGrammar, id: string): GrammarSection | undefined {
  return grammar.sections.find((s) => s.id === id);
}

function tablesOf(section: GrammarSection | undefined): TableBlock[] {
  return (section?.blocks ?? []).filter((b): b is TableBlock => b.kind === 'table');
}

function paragraphsOf(section: GrammarSection | undefined): ParagraphBlock[] {
  return (section?.blocks ?? []).filter((b): b is ParagraphBlock => b.kind === 'paragraph');
}

/** Resolves a `§3.2` / `§5a` / `§8a(b)` reference to a section id, falling back to its parent. */
export function resolveSectionRef(grammar: MemoryRoomGrammar, ref: string): string | null {
  const m = /^§?\s*(\d+[a-z]?)(?:\.(\d+))?/.exec(ref);
  if (!m) return null;
  const [, major, minor] = m;
  const exact = minor ? `${major}-${minor}` : major!;
  if (grammar.sections.some((s) => s.id === exact)) return exact;
  if (grammar.sections.some((s) => s.id === major)) return major!;
  return null;
}

/** First `**bold**` run of a cell (markdown kept), and the remainder. */
function splitBoldLead(cell: string): { lead: string; rest: string } {
  const m = /^\s*\*\*([^*]+)\*\*\s*(?:[:—–-]\s*)?(.*)$/s.exec(cell);
  if (!m) return { lead: cell, rest: '' };
  return { lead: m[1]!, rest: m[2] ?? '' };
}

/* -------------------------------------------------------------- selectors */

function buildToc(sections: GrammarSection[]): TocEntry[] {
  const toc: TocEntry[] = [];
  for (const s of sections) {
    const entry: TocEntry = {
      id: s.id,
      number: s.number,
      label: leadPhrase(s.title),
      children: [],
    };
    if (s.level === 3 && toc.length) toc[toc.length - 1]!.children.push(entry);
    else toc.push(entry);
  }
  return toc;
}

function selectOwners(grammar: MemoryRoomGrammar): OwnerView[] {
  const table = tablesOf(findSection(grammar, '3-1'))[0];
  if (!table) return [];
  return table.rows.map((row) => {
    const { name, emoji } = splitNameEmoji(row[0] ?? '');
    const key = name
      .toLowerCase()
      .replace(/^mr\.?\s*/, '')
      .replace(/[^a-z]/g, '');
    return {
      key,
      name,
      emoji,
      owns: row[1] ?? '',
      recognize: row[2] ?? '',
      verb: row[3] ?? '',
      props: row[4] ?? '',
      infers: row[5] ?? '',
    };
  });
}

function parseBeaconCell(cell: string): { name: string; id: string; description: string } {
  const nameMatch = /\*\*([^*]+)\*\*/.exec(cell);
  const idMatch = /`([a-z0-9-]+)`/.exec(cell);
  const name = nameMatch ? nameMatch[1]! : stripMd(cell);
  const id = idMatch ? idMatch[1]! : '';
  let description = cell;
  if (nameMatch) description = description.replace(nameMatch[0], '');
  if (idMatch) description = description.replace(idMatch[0], '');
  description = description.replace(/^\s*(?:—|–|-|:)\s*/, '').trim();
  return { name, id, description };
}

function selectBeaconFamilies(grammar: MemoryRoomGrammar): BeaconFamily[] {
  const section = findSection(grammar, '3-2');
  if (!section) return [];
  const families: BeaconFamily[] = [];
  let pending: { title: string; key: string; note: string } | null = null;
  for (const block of section.blocks) {
    if (block.kind === 'paragraph') {
      const { lead, rest } = splitBoldLead(block.text);
      if (lead !== block.text && !/selector|thumbnail/i.test(lead)) {
        pending = {
          title: lead.replace(/\s*\(binding\)\s*$/i, ''),
          key: lead.replace(/\s+family$/i, '').replace(/\s*\(binding\)\s*$/i, ''),
          note: rest,
        };
      }
      continue;
    }
    if (block.kind === 'table' && pending && /beacon/i.test(block.header[0] ?? '')) {
      families.push({
        ...pending,
        beacons: block.rows.map((row) => ({
          ...parseBeaconCell(row[0] ?? ''),
          meaning: row[1] ?? '',
          infers: row[2] ?? '',
          face: row[3] ?? '',
          guard: row[4] ?? '',
        })),
      });
      pending = null;
    }
  }
  return families;
}

function selectModifiers(grammar: MemoryRoomGrammar): ModifierView[] {
  const table = tablesOf(findSection(grammar, '3-3'))[0];
  if (!table) return [];
  return table.rows.map((row) => ({
    name: stripMd(row[0] ?? ''),
    cue: row[1] ?? '',
    infers: row[2] ?? '',
    rides: row[3] ?? '',
    guard: row[4] ?? '',
  }));
}

const HUMAN_KEYS: Readonly<Record<string, string>> = {
  'prof. quest': 'prof-quest',
  quest: 'prof-quest',
  h: 'h',
  ness: 'ness',
  tya: 'tya',
  leo: 'leo',
  ben: 'ben',
  link: 'link',
  bruno: 'bruno',
  dex: 'dex',
};

function selectHumans(grammar: MemoryRoomGrammar): HumanView[] {
  const table = tablesOf(findSection(grammar, '3-4'))[0];
  if (!table) return [];
  return table.rows.map((row) => {
    const { name, emoji } = splitNameEmoji(row[0] ?? '');
    const key = HUMAN_KEYS[name.toLowerCase()] ?? name.toLowerCase().replace(/[^a-z]/g, '');
    return {
      key,
      name,
      emoji,
      look: row[1] ?? '',
      range: row[2] ?? '',
      fit: row[3] ?? '',
      notes: row[4] ?? '',
    };
  });
}

function selectSettings(grammar: MemoryRoomGrammar): SettingView[] {
  const table = tablesOf(findSection(grammar, '5'))[0];
  if (!table) return [];
  return table.rows.map((row) => {
    const { lead, rest } = splitBoldLead(row[1] ?? '');
    return { structure: stripMd(row[0] ?? ''), room: lead, detail: rest };
  });
}

function selectPropGroups(grammar: MemoryRoomGrammar): PropGroup[] {
  const section = findSection(grammar, 'implementation-props');
  if (!section) return [];
  const groups: PropGroup[] = [];
  let pending: { title: string; note: string } | null = null;
  for (const block of section.blocks) {
    if (block.kind === 'paragraph') {
      const { lead, rest } = splitBoldLead(block.text);
      if (lead !== block.text) pending = { title: lead, note: rest };
      continue;
    }
    if (block.kind === 'table' && /prop/i.test(block.header[0] ?? '')) {
      groups.push({
        title: pending?.title ?? 'Props',
        note: pending?.note ?? '',
        props: block.rows.map((row) => {
          const idMatch = /`([a-z0-9-]+)`/.exec(row[0] ?? '');
          const id = idMatch?.[1] ?? stripMd(row[0] ?? '');
          const idNote = (row[0] ?? '').replace(idMatch?.[0] ?? '', '').trim();
          return {
            id,
            idNote,
            rooms: row[1] ?? '',
            idea: row[2] ?? '',
            staging: row[3] ?? '',
            infers: row[4] ?? '',
            density: row[5] ?? '',
          };
        }),
      });
      pending = null;
    }
  }
  return groups;
}

function selectStateEvents(grammar: MemoryRoomGrammar): StateEventView[] {
  const table = tablesOf(findSection(grammar, 'faces')).find((t) =>
    /algorithm event/i.test(t.header[0] ?? ''),
  );
  if (!table) return [];
  return table.rows.map((row) => ({
    event: stripMd(row[0] ?? ''),
    codeEvent: row[1] ?? '',
    recipe: row[2] ?? '',
    carriedBy: row[3] ?? '',
    distinct: row[4] ?? '',
  }));
}

function selectTones(grammar: MemoryRoomGrammar): ToneView[] {
  const table = tablesOf(findSection(grammar, 'tone'))[0];
  if (!table) return [];
  return table.rows.map((row) => ({
    register: stripMd(row[0] ?? ''),
    intensity: row[1] ?? '',
    feels: row[2] ?? '',
    algorithms: row[3] ?? '',
  }));
}

function selectDifficulties(grammar: MemoryRoomGrammar): DifficultyView[] {
  const section = findSection(grammar, '7');
  const table = tablesOf(section)[0];
  if (table) {
    return table.rows.map((row) => ({
      difficulty: stripMd(row[0] ?? ''),
      color: stripMd(row[1] ?? ''),
      stripes: stripMd(row[2] ?? ''),
    }));
  }
  const prose = paragraphsOf(section)
    .map((block) => stripMd(block.text))
    .join(' ');
  if (!/\bneutral rug\b/i.test(prose)) return [];
  return [...prose.matchAll(/\b(Easy|Medium|Hard)\s*=\s*(\d+)\b/g)].map((match) => ({
    difficulty: match[1]!,
    color: 'Neutral',
    stripes: match[2]!,
  }));
}

function selectComplexityClimbs(grammar: MemoryRoomGrammar): ComplexityClimbView[] {
  const table = tablesOf(findSection(grammar, '7a'))[0];
  if (!table) return [];
  return table.rows.map((row) => ({
    complexity: stripMd(row[0] ?? ''),
    cue: stripMd(row[1] ?? ''),
  }));
}

function selectExamples(grammar: MemoryRoomGrammar): ExampleView[] {
  const section = findSection(grammar, '11');
  if (!section) return [];
  const out: ExampleView[] = [];
  for (let i = 0; i < section.blocks.length; i += 1) {
    const block = section.blocks[i]!;
    const next = section.blocks[i + 1];
    if (block.kind !== 'paragraph' || !block.text.startsWith('**') || next?.kind !== 'list')
      continue;
    const { lead, rest } = splitBoldLead(block.text);
    const parts = rest.split(/\s+·\s+/);
    const difficulty = parts.length > 1 ? stripMd(parts[parts.length - 1]!) : '';
    const subtitle = parts.length > 1 ? parts.slice(0, -1).join(' · ') : rest;
    out.push({ title: stripMd(lead), subtitle, difficulty, bullets: next.items });
    i += 1;
  }
  return out;
}

/* ------------------------------------------------------------------ model */

export function buildGrammarModel(grammar: MemoryRoomGrammar): GrammarModel {
  const introParagraphs = grammar.intro.filter((b): b is ParagraphBlock => b.kind === 'paragraph');
  const introList = grammar.intro.find((b): b is ListBlock => b.kind === 'list');
  const owners = selectOwners(grammar);
  const beaconFamilies = selectBeaconFamilies(grammar);
  const modifiers = selectModifiers(grammar);
  const humans = selectHumans(grammar);
  const settings = selectSettings(grammar);
  const propGroups = selectPropGroups(grammar);
  const examples = selectExamples(grammar);
  const tones = selectTones(grammar);
  const difficulties = selectDifficulties(grammar);
  const climbs = selectComplexityClimbs(grammar);

  return {
    version: grammar.version,
    title: grammar.title,
    sourcePath: grammar.sourcePath,
    sourceLines: grammar.sourceLines,
    sections: grammar.sections,
    toc: buildToc(grammar.sections),
    intro: {
      lede: introParagraphs[0]?.text ?? '',
      purpose: introParagraphs[1]?.text ?? '',
      contract: introParagraphs[2]?.text ?? '',
      layers: introList?.items ?? [],
      freeCast: introParagraphs[4]?.text ?? '',
    },
    owners,
    beaconFamilies,
    modifiers,
    humans,
    settings,
    propGroups,
    stateEvents: selectStateEvents(grammar),
    tones,
    difficulties,
    climbs,
    examples,
    stats: {
      owners: owners.length,
      beacons: beaconFamilies.reduce((n, f) => n + f.beacons.length, 0),
      modifiers: modifiers.length,
      humans: humans.length,
      settings: settings.length,
      props: propGroups.reduce((n, g) => n + g.props.length, 0),
      examples: examples.length,
      tones: tones.length,
      climbs: climbs.length,
    },
  };
}
