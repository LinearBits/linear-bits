import {
  MEMORY_ROOM_CLIMB_RUNS,
  memoryRoomRugLabel,
  type MemoryRoomSpec,
} from '@/lib/memory/roomSpec';
import {
  anchorCharacterId,
  anchorCode,
  anchorCueId,
  anchorDetail,
  anchorHeadline,
  castId,
  castName,
  climbCode,
  modifierCode,
  ownerCode,
  PROBLEM_CODE_CUES,
  titleCase,
  type LexiconLookup,
} from './specDecodeCodeCues';
import type { MemoryRoomCharacterId, MemoryRoomSceneFact } from './types';

/**
 * Fallback coordinates for a plate that has not been measured yet.
 *
 * §9 still orders the read path — door → anchor → data → oddity — and still
 * says what each slot *is*. These numbers are where those objects actually
 * landed on the measured published plates (median of 103 selected rooms),
 * not the left-wall / right-wall guesses that put the pantry setting on the
 * climb frame and the lamp on the boarded door. A plate-specific row in
 * `memoryRoomPlatePlacements.json` still wins.
 *
 * Left/right choices among these stay direction-neutral: a mirrored plate is
 * equally correct, so nothing here encodes a side. They are fixed rather than
 * jittered per room on purpose — in a memory system it is worth something
 * that the rug is always bottom-centre.
 */
const ZONES = {
  setting: { x: 49, y: 38 },
  anchor: { x: 45, y: 38 },
  oddity: { x: 52, y: 46 },
  data: { x: 50, y: 53 },
  turn: { x: 52, y: 49 },
  support: [
    { x: 55, y: 44 },
    { x: 73, y: 45 },
  ],
  witness: { x: 62, y: 38 },
  modifier: [
    { x: 50, y: 51 },
    { x: 36, y: 79 },
    { x: 50, y: 82 },
  ],
  prop: [
    { x: 57, y: 47 },
    { x: 66, y: 50 },
    { x: 22, y: 45 },
    { x: 80, y: 47 },
    { x: 40, y: 86 },
  ],
  tone: { x: 48, y: 16 },
  climb: { x: 74, y: 24 },
  rug: { x: 48, y: 85 },
  trap: { x: 10, y: 46 },
  null: { x: 89, y: 43 },
} as const;

export type FactDraft = MemoryRoomSceneFact & {
  hotspot?: { x: number; y: number; label: string; characterId?: MemoryRoomCharacterId };
};

/**
 * The zone for the nth item of a repeated slot.
 *
 * Overflow is offset, never clamped. Clamping to the last zone put two dots at
 * exactly the same coordinate — the glyphs stacked and only the last-painted
 * one could be hovered or clicked, so a cue the room genuinely stages became
 * unreachable. Today only two rooms carry three modifiers and nothing overflows
 * further, but a spec that grows must degrade to a readable fan rather than a
 * silent overlap.
 */
function zoneAt(zones: readonly { x: number; y: number }[], index: number) {
  const last = zones.length - 1;
  if (index <= last) return zones[index]!;
  const overflow = index - last;
  const base = zones[last]!;
  return {
    x: Math.min(94, Math.max(6, base.x + overflow * 9)),
    y: Math.min(94, Math.max(6, base.y - overflow * 5)),
  };
}

export function buildFacts(spec: MemoryRoomSpec, lexicon: LexiconLookup): FactDraft[] {
  const setting = lexicon.settings.get(spec.setting);
  const facts: FactDraft[] = [];

  // 1 — the door. What structure am I standing in?
  facts.push({
    id: 'setting',
    slot: 'setting',
    label: setting?.name ?? titleCase(spec.setting),
    value: setting?.structure ?? titleCase(spec.setting),
    detail: spec.settingLine,
    ...(setting?.structure ? { code: `the structure in play: ${setting.structure}` } : {}),
    cueId: spec.setting,
    hotspot: { ...ZONES.setting, label: setting?.name ?? titleCase(spec.setting) },
  });

  // 2 — the anchor. What technique is being performed, and by what shape?
  facts.push({
    id: 'anchor',
    slot: 'anchor',
    label: 'Anchor',
    value: anchorHeadline(spec, lexicon),
    detail: anchorDetail(spec, lexicon),
    ...(anchorCode(spec, lexicon) ? { code: anchorCode(spec, lexicon)! } : {}),
    ...(anchorCueId(spec) ? { cueId: anchorCueId(spec)! } : {}),
    hotspot: {
      ...ZONES.anchor,
      label: anchorHeadline(spec, lexicon),
      ...(anchorCharacterId(spec) ? { characterId: anchorCharacterId(spec)! } : {}),
    },
  });

  // 3 — the data. What is it running on?
  facts.push({
    id: 'data',
    slot: 'data',
    label: 'Data',
    value: spec.data,
    hotspot: { ...ZONES.data, label: 'The data, staged' },
  });

  // 4 — the oddity. The one impossible thing, which is the turn made visible.
  facts.push({
    id: 'oddity',
    slot: 'oddity',
    label: 'Oddity',
    value: spec.oddity,
    detail: 'The one impossible detail in the room. It is entangled with the anchor on purpose.',
    hotspot: { ...ZONES.oddity, label: 'The impossible detail' },
  });

  // The turn is what the oddity MEANS back in code — question four of the probe.
  facts.push({
    id: 'turn',
    slot: 'turn',
    label: 'The turn',
    value: spec.turn,
    detail: spec.probe.means,
    code: spec.probe.means,
    hotspot: { ...ZONES.turn, label: spec.turn },
  });

  spec.support.forEach((support, index) => {
    const beacon = support.beacon ? lexicon.beacons.get(support.beacon) : undefined;
    const who = support.owner
      ? castName(lexicon, support.owner)
      : support.performers.map((id) => castName(lexicon, id)).join(' & ');
    const zone = zoneAt(ZONES.support, index);
    const characterId = castId(support.owner ?? support.performers[0]);
    const parenthesesCode =
      spec.id === 'imp-34-generate-parentheses'
        ? index === 0
          ? '`path.push(choice)` before recursion; `path.pop()` after returning'
          : '`if close < open` — only then descend into the closing branch'
        : undefined;
    const anagramCode =
      spec.id === 'prep-strings-is-anagram'
        ? '`count[t[i]]--` beside the matching `count[s[i]]++` scan'
        : undefined;
    const supportCode =
      PROBLEM_CODE_CUES[spec.id]?.support?.[index] ?? parenthesesCode ?? anagramCode;
    facts.push({
      id: `support-${index}`,
      slot: 'support',
      label: beacon?.name ?? (support.owner ? `${who} (owner)` : 'Support'),
      value: support.doing,
      ...(beacon?.meaning ? { detail: beacon.meaning } : {}),
      ...(supportCode
        ? { code: supportCode }
        : beacon?.infers
          ? { code: beacon.infers }
          : support.owner && ownerCode(support.owner)
            ? { code: ownerCode(support.owner) }
            : spec.id === 'prep-trees-is-bst' && index === 0
              ? { code: 'Reject a node outside its inherited open (low, high) value window.' }
              : {}),
      ...(support.beacon
        ? { cueId: support.beacon }
        : support.owner
          ? { cueId: support.owner }
          : {}),
      hotspot: {
        ...zone,
        label: beacon?.name ?? who ?? 'Support',
        ...(characterId ? { characterId } : {}),
      },
    });
  });

  if (spec.witness) {
    const characterId = castId(spec.witness.human);
    facts.push({
      id: 'witness',
      slot: 'witness',
      label: `${castName(lexicon, spec.witness.human)} — witness`,
      value: spec.witness.doing,
      detail:
        spec.witness.face ?? 'Carries the room’s reaction. A retrieval aid, never a technique cue.',
      hotspot: {
        ...ZONES.witness,
        label: `${castName(lexicon, spec.witness.human)}, reacting`,
        ...(characterId ? { characterId } : {}),
      },
    });
  }

  spec.modifiers.forEach((modifier, index) => {
    const zone = zoneAt(ZONES.modifier, index);
    const isSortedInputCue = spec.id === 'binary-search-recursive' && modifier.name === 'sorting';
    const code =
      PROBLEM_CODE_CUES[spec.id]?.modifiers?.[modifier.name] ??
      (isSortedInputCue
        ? 'The input is already sorted; compare `nums[mid]` and discard one half without sorting it again.'
        : spec.id === 'prep-arrays-jump-game' && modifier.name === 'running best'
          ? '`reach = max(reach, i + nums[i])` — extend only from an index with `i <= reach`'
          : spec.id === 'prep-arrays-rotate-array' && modifier.name === 'partitioning'
            ? 'After `k %= n`, reverse the full array, then reverse `[0, k)` and `[k, n)`; the divider is not a pivot.'
            : spec.id === 'prep-strings-is-anagram'
              ? '`count[s[i]]++`; `count[t[i]]--`; all 26 counts must finish at zero'
              : spec.id === 'is-bipartite'
                ? 'if uncolored, assign `color[nb] = 1 - color[node]`; if `color[nb] == color[node]`, reject'
                : modifierCode(modifier.name));
    facts.push({
      id: `modifier-${index}`,
      slot: 'modifier',
      label: isSortedInputCue ? 'Sorted input' : titleCase(modifier.name),
      value: modifier.where,
      detail: isSortedInputCue
        ? 'The given order makes each midpoint comparison decisive; no preprocessing is needed.'
        : 'A helper step, staged on the data — subordinate to the anchor, never a second idea.',
      ...(code ? { code } : {}),
      cueId: `modifier:${modifier.name}`,
      hotspot: { ...zone, label: isSortedInputCue ? 'Sorted input' : titleCase(modifier.name) },
    });
  });

  spec.props.forEach((prop, index) => {
    const known = lexicon.props.get(prop.id);
    const zone = zoneAt(ZONES.prop, index);
    const jumpGameCode =
      spec.id === 'prep-arrays-jump-game'
        ? prop.id === 'high-water-peg'
          ? '`reach = max(reach, i + nums[i])` — the farthest reachable index'
          : prop.id === 'open-lids-behind'
            ? '`i <= reach` — inspect only reachable indices'
            : undefined
        : undefined;
    const anagramCode =
      spec.id === 'prep-strings-is-anagram' && prop.id === 'map-bare-tag-vs-keyed-tag'
        ? '`int[26] count` records each letter difference, not a set of seen letters'
        : undefined;
    const inferredCode =
      PROBLEM_CODE_CUES[spec.id]?.props?.[prop.id] ?? jumpGameCode ?? anagramCode ?? known?.infers;
    facts.push({
      id: `prop-${index}`,
      slot: 'prop',
      label: known?.idea ?? titleCase(prop.id),
      value: prop.where,
      ...(inferredCode ? { detail: inferredCode, code: inferredCode } : {}),
      cueId: prop.id,
      hotspot: { ...zone, label: known?.idea ?? titleCase(prop.id) },
    });
  });

  facts.push({
    id: 'tone',
    slot: 'tone',
    label: 'Register',
    value: `${spec.tone.register} · ${spec.tone.intensity}`,
    detail: spec.tone.light,
    hotspot: { ...ZONES.tone, label: `Light — ${spec.tone.register}` },
  });

  facts.push({
    id: 'climb',
    slot: 'climb',
    label: 'Climb',
    value: spec.climb || spec.climbKey,
    detail: `The framed staircase on the wall: ${MEMORY_ROOM_CLIMB_RUNS[spec.climbKey]}, worst case ${spec.climbKey}.`,
    code: `worst case ${spec.climbKey} — ${climbCode(spec.climbKey)}`,
    hotspot: { ...ZONES.climb, label: `Climb — ${spec.climbKey}` },
  });

  facts.push({
    id: 'rug',
    slot: 'rug',
    label: 'Rug',
    value: memoryRoomRugLabel(spec.rug),
    detail:
      'Count the authored rug’s border stripes: one for Easy, two for Medium, three for Hard. Color does not encode difficulty.',
    hotspot: { ...ZONES.rug, label: `${spec.rug.difficulty} rug` },
  });

  if (spec.trap) {
    facts.push({
      id: 'trap',
      slot: 'trap',
      label: 'Trap door',
      value: spec.trap,
      detail: 'The canonical wrong turn, boarded shut on the wall beside the way you came in.',
      code: `do not: ${spec.trap}`,
      hotspot: { ...ZONES.trap, label: 'The boarded door' },
    });
  }

  if (spec.nullMarker) {
    facts.push({
      id: 'null',
      slot: 'null',
      label: 'Mr. Null',
      value: spec.nullMarker,
      detail: 'The invalid placement, checked and rejected before it is taken.',
      code: lexicon.beacons.get('null-doorway')?.infers ?? ownerCode('mr-null'),
      cueId: 'mr-null',
      hotspot: { ...ZONES.null, label: 'Mr. Null in his doorway' },
    });
  }

  return facts;
}
