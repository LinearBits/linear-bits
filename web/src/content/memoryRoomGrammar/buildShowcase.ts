import type { MemoryLanguageShowcase, MemoryRoomGrammar } from './types';
import { selectInferences } from './selectInferences';
import { buildGrammarModel, stripMd } from './grammarModel';

/**
 * Derives the public showcase manifest from the grammar: plain text, short,
 * no section references — what a learner needs to *recognise* the city, not
 * study it. Run by `scripts/build-memory-room-grammar.mts`.
 */

/** Strip markdown and `(§3.2)`-style references; collapse whitespace. */
export function plain(text: string): string {
  return stripMd(text)
    .replace(/\s*\([^()]*§[^()]*\)/g, '')
    .replace(
      /\s*\(?§\s?\d+[a-z]?(?:\.\d+)?(?:\([a-z]\))?(?:[,;]?\s*§\s?\d+[a-z]?(?:\.\d+)?(?:\([a-z]\))?)*\)?/g,
      '',
    )
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Abbreviations whose trailing full stop must not end a clause ("Mr. Null"). */
const ABBREVIATION = /\b(Mr|Mrs|Ms|Dr|St|vs|e\.g|i\.e|cf)\.\s+(?=[A-Z])/g;

/** End of the first clause at bracket depth 0, or the whole text. */
function firstClauseEnd(text: string): number {
  const breakAt = /\s+—\s+|;\s+|\.\s+(?=[A-Z])/g;
  for (const match of text.matchAll(breakAt)) {
    const before = text.slice(0, match.index);
    const open = (before.match(/[([]/g) ?? []).length;
    const close = (before.match(/[)\]]/g) ?? []).length;
    if (open <= close) return match.index;
  }
  return text.length;
}

/** The first clause of a cell: up to the first " — ", ";" or ". " outside brackets — capped. */
export function firstClause(text: string, max = 140): string {
  const plainText = plain(text);
  // A separator left in front by the bold-lead split (", floor to…", ": a
  // board…") is not content; the clause starts at the next word.
  const lead = /^[\s,:;—–-]+/.exec(plainText)?.[0] ?? '';
  const body = plainText.slice(lead.length);
  const started = lead.trim() ? body.charAt(0).toUpperCase() + body.slice(1) : body;
  // A private-use glyph stands in for the abbreviation's space while splitting.
  const p = started.replace(ABBREVIATION, (m) => m.replace(/\.\s+$/, '.\uE000'));
  // Breaks inside brackets do not end the clause: cutting at the dash in
  // "(usually nested — …)" left the bracket open.
  const cut = p.slice(0, firstClauseEnd(p)).replace(/\uE000/g, ' ');
  const clause = cut.replace(/[.:]\s*$/, '');
  return clause.length > max ? `${clause.slice(0, max - 1).trimEnd()}…` : clause;
}

/** The whole cell, plain, capped at a sentence-ish length. */
function whole(text: string, max = 240): string {
  const p = plain(text);
  return p.length > max ? `${p.slice(0, max - 1).trimEnd()}…` : p;
}

function boldLead(cell: string): string {
  const m = /\*\*([^*]+)\*\*/.exec(cell);
  return plain(m ? m[1]! : cell);
}

export function buildShowcase(grammar: MemoryRoomGrammar): MemoryLanguageShowcase {
  const model = buildGrammarModel(grammar);
  return {
    version: grammar.version,
    owners: model.owners.map((o) => ({
      key: o.key,
      name: o.name,
      emoji: o.emoji,
      role: boldLead(o.owns),
      look: firstClause(o.recognize, 160),
    })),
    humans: model.humans.map((h) => ({
      key: h.key,
      name: h.name,
      emoji: h.emoji,
      role: firstClause(h.range, 120),
      look: firstClause(h.look, 160),
    })),
    beacons: model.beaconFamilies.flatMap((family) =>
      family.beacons.map((b) => ({
        id: b.id,
        name: plain(b.name),
        family: family.key,
        meaning: plain(b.meaning),
      })),
    ),
    modifiers: model.modifiers.map((m) => ({
      name: plain(m.name),
      cue: firstClause(m.cue, 150),
      infers: whole(m.infers, 200),
      guard: whole(m.guard, 240),
    })),
    inferences: selectInferences(grammar).map((rule) => ({
      id: rule.id,
      name: plain(rule.name),
      meaning: plain(rule.meaning),
      observation: plain(rule.observation),
      inference: plain(rule.inference),
      hops: rule.hops,
      code: plain(rule.code),
      when: plain(rule.when),
      guard: plain(rule.guard),
      budget: plain(rule.budget),
      prompt: plain(rule.prompt),
      question: plain(rule.question),
      hint: plain(rule.hint),
      nearMiss: plain(rule.nearMiss),
      nearMissRequires: plain(rule.nearMissRequires),
    })),
    settings: model.settings.map((s) => ({
      structure: plain(s.structure),
      room: plain(s.room),
      detail: firstClause(s.detail, 140),
    })),
    props: model.propGroups.flatMap((g) =>
      g.props.map((p) => ({
        id: p.id,
        idea: firstClause(p.idea, 120),
        rooms: whole(p.rooms, 160),
      })),
    ),
    states: model.stateEvents.map((state) => ({
      event: plain(state.event),
      meaning: plain(state.codeEvent),
      cue: whole(state.recipe, 260),
      carriedBy: whole(state.carriedBy, 200),
    })),
    tones: model.tones.map((t) => ({
      register: plain(t.register),
      feels: firstClause(t.feels, 120),
    })),
    difficulties: model.difficulties.map((difficulty) => ({
      difficulty: plain(difficulty.difficulty),
      color: plain(difficulty.color),
      stripes: plain(difficulty.stripes),
    })),
    climbs: model.climbs.map((climb) => ({
      complexity: plain(climb.complexity),
      cue: plain(climb.cue),
    })),
    counts: {
      sections: grammar.sections.length,
      examples: model.stats.examples,
      climbs: model.stats.climbs,
    },
  };
}
