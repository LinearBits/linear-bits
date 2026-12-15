import type { DepthRoom } from './localAuthorBeastDepthRooms';

type Stage = Readonly<{
  id: string;
  slot: 'data' | 'anchor' | 'turn';
  label: string;
  value: string;
  detail: string;
  code: string;
  x: number;
  y: number;
}>;

type Seed = Omit<DepthRoom, 'facts' | 'hotspots'> &
  Readonly<{ stages: readonly [Stage, Stage, Stage] }>;

function build(seed: Seed): DepthRoom {
  const { stages, ...room } = seed;
  return {
    ...room,
    facts: stages.map(({ id, slot, label, value, detail, code }) => ({
      id,
      slot,
      label,
      value,
      detail,
      code,
    })),
    hotspots: stages.map(({ id, label, value, code, x, y }) => ({
      id,
      label,
      x,
      y,
      detail: value,
      characterId: room.performer,
      factId: id,
      placement: 'authored' as const,
      code,
    })),
  };
}

export const remainingDepthRoomsD: Readonly<Record<string, DepthRoom>> = {
  'prep-strings-count-words-obtained-after-adding-a-letter': build({
    roomId: 'strings-count-words-added-letter-depth-v3-2026-10-27',
    canonicalName: 'Count Words Obtained After Adding a Letter',
    domain: 'Strings · bitmask hash set',
    imagePath:
      '/assets/memory-scene-previews/strings-count-words-added-letter-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer lifts K out of the TACK tray; the remaining T, A, and C can match start word ACT in any order.',
    performer: 'buffer',
    mode: 'remove-one-letter mask lookup',
    action: 'Buffer removes one K tile from the target tray.',
    stages: [
      {
        id: 'start-masks',
        slot: 'data',
        label: 'Store each start-word set',
        value:
          'The ACT card owns the same three letter kinds as the target tray after one removal.',
        detail:
          'Full sample: startWords=[ant,act,tack], targetWords=[tack,act,acti]. One 26-bit mask represents each word because letters do not repeat within a word.',
        code: "mask := 0; for _, ch := range word { mask |= 1 << (ch - 'a') }; startMasks[mask] = true",
        x: 22,
        y: 78,
      },
      {
        id: 'remove-letter',
        slot: 'anchor',
        label: 'Remove exactly one target letter',
        value: 'The K tile comes free from TACK; T, A, C remain, matching ACT despite their order.',
        detail:
          'For each target mask, clear one of its set bits and look for the remainder among start masks.',
        code: "remainder := targetMask &^ (1 << (ch - 'a')); if startMasks[remainder] { found = true; break }",
        x: 65,
        y: 58,
      },
      {
        id: 'count-targets',
        slot: 'turn',
        label: 'Count each target once',
        value: 'TACK and ACTI get green tickets; ACT fails because it has no added letter.',
        detail:
          'The verified sample returns 2. Break after the first matching removed letter so a target is counted at most once.',
        code: 'if found { answer++ }; return answer',
        x: 86,
        y: 39,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with a cedar start-word rack, target tray, and result tickets',
      who: 'canonical Buffer removing K, with Bruno watching from the rear',
      impossible:
        'TACK becomes equivalent to ACT when exactly one tile disappears, although its remaining letters sit in another order.',
      means: 'Letter-set masks ignore order; removing one target bit must leave a start-word mask.',
    },
  }),
  'prep-strings-custom-sort-string': build({
    roomId: 'strings-custom-sort-string-depth-v3-2026-10-27',
    canonicalName: 'Custom Sort String',
    domain: 'Strings · frequency counting',
    imagePath:
      '/assets/memory-scene-previews/strings-custom-sort-string-depth-v5-rug-2026-11-04.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer sets the C tile in front of B and A, following the overhead C-B-A precedence rail.',
    performer: 'buffer',
    mode: 'frequency count then custom-order emission',
    action: 'Buffer slides the C tile into the first output slot.',
    stages: [
      {
        id: 'count',
        slot: 'data',
        label: 'Count the input tiles',
        value:
          'An empty source bowl retains four tile impressions while the four real tiles move to the output rail.',
        detail: 'Full sample: order="cba", s="abcd"; input has one each of a, b, c, d.',
        code: "var count [26]int; for _, ch := range s { count[ch-'a']++ }",
        x: 17,
        y: 64,
      },
      {
        id: 'ordered',
        slot: 'anchor',
        label: 'Emit in the given precedence',
        value: 'The brass rail forces C before B before A, even though the input arrived A-B-C-D.',
        detail: 'For each letter in order, append every counted copy and reduce its count to zero.',
        code: "for _, ch := range order { for count[ch-'a'] > 0 { out = append(out, byte(ch)); count[ch-'a']-- } }",
        x: 65,
        y: 36,
      },
      {
        id: 'leftovers',
        slot: 'turn',
        label: 'Place unconstrained leftovers',
        value: 'D remains outside the C-B-A rule and waits in a separate final basket.',
        detail:
          'Appending the leftover d yields one valid output, "cbad"; its exact place among ordered groups is otherwise unconstrained.',
        code: "for i, n := range count { for n > 0 { out = append(out, byte(i)+'a'); n-- } }; return string(out)",
        x: 91,
        y: 65,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with a brass precedence rail and four-slot output ribbon',
      who: 'canonical Buffer placing one carved tile',
      impossible: 'The output changes the input order but never changes the number of any letter.',
      means:
        'Count every input character, emit ordered characters by that count, then emit remaining characters.',
    },
  }),
  'prep-strings-find-all-subset-words': build({
    roomId: 'strings-find-all-subset-words-depth-v3-2026-10-27',
    canonicalName: 'Find All Subset Words',
    domain: 'Strings · multiset matching',
    imagePath:
      '/assets/memory-scene-previews/strings-find-all-subset-words-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer tries to fill a third A slot, but the source tray offers only two A tiles.',
    performer: 'buffer',
    mode: 'independent word frequency checks',
    action: 'Buffer holds a blank placeholder over the impossible third A slot.',
    stages: [
      {
        id: 'supply',
        slot: 'data',
        label: 'Count the source letters',
        value: 'The fixed tray contains A, A, B, B, C and no third A.',
        detail:
          'Concrete trace: text="aabbc", candidate words=["abc","aab","aaa"]. Each candidate checks against the full source independently.',
        code: 'var supply [256]int; for i := 0; i < len(text); i++ { supply[text[i]]++ }',
        x: 18,
        y: 62,
      },
      {
        id: 'check',
        slot: 'anchor',
        label: 'Reject a shortage',
        value: 'The red AAA card has an empty third slot despite two A tiles fitting.',
        detail:
          'Track a fresh need count for each word; reject as soon as a letter count exceeds its supply.',
        code: 'need[word[i]]++; if need[word[i]] > supply[word[i]] { ok = false; break }',
        x: 51,
        y: 67,
      },
      {
        id: 'accept',
        slot: 'turn',
        label: 'Keep each fitting word',
        value:
          'The green ABC and AAB cards fit; the source tray is reset for each independent check.',
        detail:
          'The concrete trace returns ["abc","aab"]. The source brief also expects these two words for its aabbc example.',
        code: 'if ok { result = append(result, word) }; return result',
        x: 79,
        y: 72,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with a five-tile source tray and felt candidate cards',
      who: 'canonical Buffer counting letter tiles',
      impossible: 'Two A tiles can satisfy AAB, but cannot fill all three A slots of AAA.',
      means:
        'A candidate is a multiset subset only if each letter’s required count is at most the count in text.',
    },
  }),
  'prep-strings-find-and-replace-in-string': build({
    roomId: 'strings-find-and-replace-depth-v3-2026-10-27',
    canonicalName: 'Find and Replace in String',
    domain: 'Strings · indexed replacement',
    imagePath: '/assets/memory-scene-previews/strings-find-and-replace-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer lowers the grouped FFFF replacement into the new output rail while the original ABCD stays sealed.',
    performer: 'buffer',
    mode: 'validate against original then rebuild',
    action: 'Buffer places one FFFF bundle into the final empty output slots.',
    stages: [
      {
        id: 'original',
        slot: 'data',
        label: 'Test sources on the original',
        value: 'The original A-B-C-D rail remains untouched behind glass.',
        detail:
          'Full sample: s="abcd", indices=[0,2], sources=["a","cd"], targets=["eee","ffff"]. Both sources match the original at their indexed starts.',
        code: 'if idx >= 0 && idx <= len(s) && strings.HasPrefix(s[idx:], sources[j]) { valid[idx] = j }',
        x: 42,
        y: 39,
      },
      {
        id: 'scan',
        slot: 'anchor',
        label: 'Walk original positions',
        value: 'The new rail already holds E-E-E-B while the glass still protects A-B-C-D.',
        detail:
          'At a valid start, write its target and jump over the original source length; otherwise copy one original byte.',
        code: 'if j, ok := valid[i]; ok { out.WriteString(targets[j]); i += len(sources[j]) } else { out.WriteByte(s[i]); i++ }',
        x: 42,
        y: 66,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Finish the separate string',
        value: 'The grouped FFFF bundle fills the last four slots after E-E-E-B.',
        detail:
          'The verified output is "eeebffff". Later operation indices never shift because each was checked against original s.',
        code: 'return out.String()',
        x: 73,
        y: 61,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with a sealed original rail and separate output rail',
      who: 'canonical Buffer placing one replacement bundle',
      impossible: 'Two replacements expand the result, yet the second keeps its original index.',
      means:
        'Validate all sources against the unchanged original, then scan original positions to build a separate output.',
    },
  }),
  'prep-strings-find-first-unique-character': build({
    roomId: 'strings-first-unique-character-depth-v3-2026-10-27',
    canonicalName: 'First Unique Character in a String',
    domain: 'Strings · frequency map',
    imagePath:
      '/assets/memory-scene-previews/strings-first-unique-character-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer turns a brass pointer onto the first N tile after checking the frequency cabinet.',
    performer: 'buffer',
    mode: 'count pass then original-order scan',
    action: 'Buffer points to the first unique N tile.',
    stages: [
      {
        id: 'count',
        slot: 'data',
        label: 'Count every character',
        value: 'The cabinet holds three pegs under O and one under N.',
        detail:
          'Full sample: s="notebook". It contains n once and o three times; all counts are known before choosing a position.',
        code: "var count [26]int; for _, ch := range s { count[ch-'a']++ }",
        x: 60,
        y: 30,
      },
      {
        id: 'scan',
        slot: 'anchor',
        label: 'Scan in original order',
        value: 'The wooden NOTEBOOK rail preserves each character’s position.',
        detail:
          'The second pass tests the original sequence left to right; a frequency map alone cannot choose the first position.',
        code: "for i := 0; i < len(s); i++ { if count[s[i]-'a'] == 1 { return i } }",
        x: 54,
        y: 59,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Choose the earliest singleton',
        value: 'Buffer’s pointer lands on N with the zero index plate beneath it.',
        detail:
          'The verified answer is index 0. For aabb, every character repeats and the answer is -1.',
        code: "if count[s[i]-'a'] == 1 { return i }; return -1",
        x: 28,
        y: 59,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with a position rail and brass frequency cabinet',
      who: 'canonical Buffer at the leftmost letter',
      impossible:
        'One O appears early but cannot be chosen because two matching O tiles appear later.',
      means:
        'Count the entire string first, then return the first original index whose total count is one.',
    },
  }),
  'prep-strings-find-repeated-substrings-size-k': build({
    roomId: 'strings-repeated-substrings-size-k-depth-v3-2026-10-27',
    canonicalName: 'Find Repeated Substrings of Size K',
    domain: 'Strings · fixed window hash map',
    imagePath:
      '/assets/memory-scene-previews/strings-repeated-substrings-size-k-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer slides the second three-slot frame to the final ANA, overlapping the earlier ANA at one A tile.',
    performer: 'buffer',
    mode: 'length-k substring tally',
    action: 'Buffer moves one three-slot frame rightward across BANANA.',
    stages: [
      {
        id: 'window',
        slot: 'data',
        label: 'Fix the window length',
        value: 'A single B-A-N-A-N-A rail sits below two three-slot frames.',
        detail:
          'Full sample: s="banana", k=3. A window takes exactly three consecutive bytes at each possible start.',
        code: 'for i := 0; i+k <= len(s); i++ { sub := s[i:i+k] }',
        x: 36,
        y: 54,
      },
      {
        id: 'count',
        slot: 'anchor',
        label: 'Count even overlapping views',
        value:
          'The second ANA frame overlaps the first on one A; the counter receives its second peg.',
        detail:
          'Sliding one position at a time permits overlapping occurrences: banana has ANA at starts 1 and 3.',
        code: 'seen[sub]++; if seen[sub] == 2 { result = append(result, sub) }',
        x: 61,
        y: 54,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Emit each repeated substring once',
        value: 'The ANA drawer shows two pegs, but only one output ticket is needed.',
        detail:
          'The verified result is ["ana"]. Emitting only when a count first reaches two avoids duplicate results.',
        code: 'return result',
        x: 18,
        y: 22,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with one letter rail, two brass three-slot frames, and a tally drawer',
      who: 'canonical Buffer sliding one frame',
      impossible:
        'Two matching three-letter views share a physical letter yet count as separate occurrences.',
      means:
        'Check every length-k slice, including overlaps, and emit a substring exactly when its tally reaches two.',
    },
  }),
};
