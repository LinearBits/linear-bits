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

export const remainingDepthRoomsG: Readonly<Record<string, DepthRoom>> = {
  'prep-strings-group-anagrams': build({
    roomId: 'strings-group-anagrams-depth-v3-2026-10-27',
    canonicalName: 'Group Anagrams',
    domain: 'Strings · frequency signature',
    imagePath: '/assets/memory-scene-previews/strings-group-anagrams-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer files ATE beside EAT and TEA because all three cards carry the same A-E-T bead inventory.',
    performer: 'buffer',
    mode: 'hash by letter-count signature',
    action: 'Buffer inserts the ATE card into its matching felt-lined cubby.',
    stages: [
      {
        id: 'words',
        slot: 'data',
        label: 'Read the word cards',
        value: 'Six word cards wait for filing; the ATE card is the one Buffer moves.',
        detail:
          'Full sample input: ["eat","tea","tan","ate","nat","bat"]. Each lowercase word is checked on its own.',
        code: 'groups := map[[26]int][]string{}',
        x: 43,
        y: 35,
      },
      {
        id: 'signature',
        slot: 'anchor',
        label: 'Count letters, ignoring order',
        value: 'EAT, TEA, and ATE carry the same A-E-T beads despite different letter positions.',
        detail:
          'A 26-count array is the map key; word order does not change the signature, but repeated letters do.',
        code: "var key [26]int; for i := 0; i < len(word); i++ { key[word[i]-'a']++ }; groups[key] = append(groups[key], word)",
        x: 56,
        y: 47,
      },
      {
        id: 'groups',
        slot: 'turn',
        label: 'Return one cubby per signature',
        value: 'TAN and NAT share a second cubby; BAT remains alone in a third.',
        detail:
          'Verified output has groups [eat,tea,ate], [tan,nat], [bat], in any outer or inner order.',
        code: 'for _, bucket := range groups { result = append(result, bucket) }; return result',
        x: 81,
        y: 55,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with three cedar filing cubbies and bead-edged word cards',
      who: 'canonical Buffer filing one word card',
      impossible:
        'Cards with visibly different letter order share one cubby while similar-looking BAT stays separate.',
      means:
        'The key is the full letter-count signature, so anagrams share a bucket regardless of order.',
    },
  }),
  'prep-strings-group-shifted-strings': build({
    roomId: 'strings-group-shifted-strings-depth-v3-2026-10-27',
    canonicalName: 'Group Shifted Strings',
    domain: 'Strings · modulo gap signature',
    imagePath:
      '/assets/memory-scene-previews/strings-group-shifted-strings-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer adds XYZ to the ABC and BCD drawer because every strip has two one-step brass bridges.',
    performer: 'buffer',
    mode: 'modulo-26 adjacent-difference grouping',
    action: 'Buffer slides one XYZ strip into the matching cedar drawer.',
    stages: [
      {
        id: 'words',
        slot: 'data',
        label: 'Compare full word strips',
        value: 'ABC, BCD, XYZ, and AZ arrive as separate physical strips.',
        detail:
          'Full sample input: ["abc","bcd","xyz","az"]. A shift changes each letter by the same amount with z wrapping to a.',
        code: 'groups := map[string][]string{}',
        x: 59,
        y: 26,
      },
      {
        id: 'gaps',
        slot: 'anchor',
        label: 'Keep the adjacent gaps',
        value:
          'ABC, BCD, and XYZ have equal short bridges between adjacent letters; AZ has one long bridge.',
        detail:
          'Normalize each adjacent letter difference modulo 26. The absolute starting letter is irrelevant.',
        code: 'delta := (int(word[i]) - int(word[i-1]) + 26) % 26; key = append(key, byte(delta))',
        x: 61,
        y: 48,
      },
      {
        id: 'groups',
        slot: 'turn',
        label: 'File equal gap keys together',
        value: 'The XYZ strip joins ABC and BCD; AZ remains in its own drawer.',
        detail:
          'Verified groups are [abc,bcd,xyz] and [az], in any group order. One-letter strings all share the empty gap key.',
        code: 'groups[string(key)] = append(groups[string(key)], word); for _, bucket := range groups { result = append(result, bucket) }; return result',
        x: 86,
        y: 43,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with bridge-linked word strips and a brass alphabet wheel',
      who: 'canonical Buffer filing XYZ',
      impossible: 'ABC and XYZ sit far apart on the alphabet wheel yet fit the same drawer.',
      means: 'Their adjacent modulo-26 gaps match, so a uniform shift preserves the signature.',
    },
  }),
  'prep-strings-is-anagram': build({
    roomId: 'strings-is-anagram-depth-v3-2026-10-27',
    canonicalName: 'Is Anagram',
    domain: 'Strings · frequency cancellation',
    imagePath: '/assets/memory-scene-previews/strings-is-anagram-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer lowers C onto the balance, leaving unmatched C and T after shared R and A cancel.',
    performer: 'buffer',
    mode: 'paired frequency cancellation',
    action: 'Buffer places one unmatched C tile on the brass balance.',
    stages: [
      {
        id: 'inputs',
        slot: 'data',
        label: 'Check equal lengths',
        value: 'The source rack reads RAT and the target rack reads CAR, each with three tiles.',
        detail:
          'Full verified counterexample: s="rat", t="car"; expected false. Length equality alone cannot prove anagram status.',
        code: 'if len(s) != len(t) { return false }; var counts [26]int',
        x: 19,
        y: 27,
      },
      {
        id: 'cancel',
        slot: 'anchor',
        label: 'Cancel identical letter counts',
        value: 'The shared R and A pairs cancel; C and T remain as different tile kinds.',
        detail:
          'Add source counts and subtract target counts so matching multiplicities reach zero.',
        code: "for i := 0; i < len(s); i++ { counts[s[i]-'a']++; counts[t[i]-'a']-- }",
        x: 55,
        y: 50,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reject any nonzero remainder',
        value: 'The scale holds C on one side and T on the other; cancellation cannot finish.',
        detail:
          'The verified result is false. By contrast, anagram and nagaram cancel every letter and return true.',
        code: 'for _, count := range counts { if count != 0 { return false } }; return true',
        x: 82,
        y: 53,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with two sealed word racks and a cancellation balance',
      who: 'canonical Buffer carrying the unmatched C tile',
      impossible:
        'RAT and CAR are the same length and share R and A, yet one tile remains unmatched on each side.',
      means:
        'Anagrams require every letter count, not merely total length or some shared letters, to cancel to zero.',
    },
  }),
  'prep-strings-is-isomorphic': build({
    roomId: 'strings-is-isomorphic-depth-v3-2026-10-27',
    canonicalName: 'Isomorphic Strings',
    domain: 'Strings · bijective mapping',
    imagePath: '/assets/memory-scene-previews/strings-is-isomorphic-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer pulls the second G-to-D thread taut; both G positions consistently use the same D lock.',
    performer: 'buffer',
    mode: 'two-way character map',
    action: 'Buffer tightens one G-to-D thread while the E-to-A thread stays fixed.',
    stages: [
      {
        id: 'inputs',
        slot: 'data',
        label: 'Align corresponding positions',
        value: 'The top rail is E-G-G and the lower rail is A-D-D.',
        detail:
          'Full verified sample: s="egg", t="add"; expected true. Both strings have equal length and correspond position by position.',
        code: 'if len(s) != len(t) { return false }; forward := map[byte]byte{}; reverse := map[byte]byte{}',
        x: 43,
        y: 31,
      },
      {
        id: 'mapping',
        slot: 'anchor',
        label: 'Require two-way consistency',
        value: 'E owns A and G owns D; the second G cannot choose a different destination lock.',
        detail:
          'Check both forward and reverse maps so one source never forks and two sources never collide.',
        code: 'if v, ok := forward[a]; ok && v != b { return false }; if v, ok := reverse[b]; ok && v != a { return false }',
        x: 51,
        y: 48,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Keep each stable pair',
        value: 'The repeated G threads converge on D without contradicting the E-to-A assignment.',
        detail:
          'The verified answer is true. In foo/bar, the repeated o would need both a and r, so it is false.',
        code: 'forward[a], reverse[b] = b, a; return true',
        x: 76,
        y: 62,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with parallel letter rails and two-way brass locks',
      who: 'canonical Buffer tightening a mapping thread',
      impossible:
        'Two different G positions pull on the same D lock while no other source may claim it.',
      means:
        'A consistent bijection preserves both directions of every observed character mapping.',
    },
  }),
  'prep-strings-longest-common-prefix': build({
    roomId: 'strings-longest-common-prefix-depth-v3-2026-10-27',
    canonicalName: 'Longest Common Prefix',
    domain: 'Strings · vertical scan',
    imagePath:
      '/assets/memory-scene-previews/strings-longest-common-prefix-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer drops the brass divider immediately after the shared F-L columns when O-O-I conflict appears.',
    performer: 'buffer',
    supportingCharacters: [
      {
        id: 'destiny',
        role: 'support',
        mode: 'first-mismatch exit',
        action:
          'Destiny peeks from the right hatch with the saved FL swatch where the O/O/I third column triggers return first[:2].',
      },
    ],
    mode: 'column-by-column prefix scan',
    action: 'Buffer lowers one divider after the L column.',
    stages: [
      {
        id: 'words',
        slot: 'data',
        label: 'Align every word at the start',
        value: 'FLOWER, FLOW, and FLIGHT each start in the same leftmost F-L slots.',
        detail: 'Full verified input: ["flower","flow","flight"]; target output is "fl".',
        code: 'if len(strs) == 0 { return "" }; first := strs[0]',
        x: 42,
        y: 52,
      },
      {
        id: 'column',
        slot: 'anchor',
        label: 'Compare each column',
        value: 'The third column is O, O, I; the first disagreement stops the scan.',
        detail:
          'At each position in the first word, every other word must have that position and the same byte.',
        code: 'if i >= len(word) || word[i] != first[i] { return first[:i] }',
        x: 61,
        y: 52,
      },
      {
        id: 'prefix',
        slot: 'turn',
        label: 'Return the shared front segment',
        value: 'The divider keeps F-L on the common side and leaves every later tile out.',
        detail:
          'The verified longest common prefix is "fl". If all columns of first match, return first.',
        code: 'return first',
        x: 40,
        y: 72,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with three aligned letter ribbons and one brass divider',
      who: 'canonical Buffer at the shared prefix boundary',
      impossible:
        'The top two ribbons continue with O while the third forces all three ribbons to stop after L.',
      means: 'A common prefix ends at the first column missing from or unequal in any word.',
    },
  }),
  'prep-strings-longest-happy-string': build({
    roomId: 'strings-longest-happy-string-depth-v3-2026-10-27',
    canonicalName: 'Longest Happy String',
    domain: 'Strings · greedy construction',
    imagePath:
      '/assets/memory-scene-previews/strings-longest-happy-string-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'An earlier Buffer delights in the tall C pile over the tiny A and B piles; later Buffer raises the last C, but the triple-repeat gate blocks it after the output tail C-C.',
    performer: 'buffer',
    mode: 'highest-safe-count greedy choice',
    action: 'Buffer tries to append one remaining C tile to the output ribbon.',
    stages: [
      {
        id: 'supply',
        slot: 'data',
        label: 'Load three finite letter supplies',
        value:
          'The jars begin with A=1, B=1, C=7; Buffer delights in choosing the largest safe pile, C.',
        detail:
          'Full verified input: a=1, b=1, c=7. The output may use at most those counts and may not contain aaa, bbb, or ccc.',
        code: "letters := []struct{ ch byte; count int }{{'a', a}, {'b', b}, {'c', c}}",
        x: 31,
        y: 36,
      },
      {
        id: 'choose',
        slot: 'anchor',
        label: 'Choose the most abundant safe letter',
        value:
          'The ribbon reads C-C-A-C-C-B-C-C; its last two C tiles close the gate against a third.',
        detail:
          'Re-sort the three piles by remaining count, then choose the highest pile that does not make three equal tail letters.',
        code: 'sort.Slice(letters, func(i, j int) bool { return letters[i].count > letters[j].count }); if len(out) >= 2 && out[len(out)-1] == ch && out[len(out)-2] == ch { continue }',
        x: 65,
        y: 67,
      },
      {
        id: 'stop',
        slot: 'turn',
        label: 'Stop only when no safe tile remains',
        value: 'One C remains in Buffer’s hand, but C-C-C would violate the rule.',
        detail:
          'The verified longest example output is "ccaccbcc" (length 8); the seventh C stays unused.',
        code: 'if !placed { break }; return string(out)',
        x: 75,
        y: 41,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with three supply jars and a spring-loaded triple-repeat gate',
      who: 'canonical Buffer first smiling at the larger C pile, then holding the unsafe leftover C',
      impossible:
        'A supply tile remains, yet adding it would make the valid output worse by breaking the rule.',
      means:
        'Greedy construction takes the largest remaining safe pile and stops when every remaining letter would make three in a row.',
    },
  }),
  'prep-strings-longest-palindromic-substring': build({
    roomId: 'strings-longest-palindromic-substring-depth-v3-2026-10-27',
    canonicalName: 'Longest Palindromic Substring',
    domain: 'Strings · center expansion',
    imagePath:
      '/assets/memory-scene-previews/strings-longest-palindromic-substring-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer opens one mirrored caliper from the middle B-B pair until the outer C and D stop it.',
    performer: 'buffer',
    mode: 'odd-and-even center expansion',
    action: 'Buffer extends the hinged mirror arms outward from the B-B center.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Try both center shapes',
        value: 'The rail reads C-B-B-D, with the center between its two B tiles.',
        detail: 'Full verified input: s="cbbd"; target longest palindromic substring is "bb".',
        code: 'for i := 0; i < len(s); i++ { expand(i, i); expand(i, i+1) }',
        x: 47,
        y: 62,
      },
      {
        id: 'expand',
        slot: 'anchor',
        label: 'Grow while mirrored letters match',
        value: 'The two B tiles match around the even center; the next pair C and D does not.',
        detail:
          'An odd center starts on one tile; an even center starts between two. Keep expanding until bounds or mismatch.',
        code: 'for l >= 0 && r < len(s) && s[l] == s[r] { l--; r++ }',
        x: 50,
        y: 45,
      },
      {
        id: 'best',
        slot: 'turn',
        label: 'Keep the longest matched span',
        value: 'The mirror encloses B-B only; C and D remain outside its matching span.',
        detail:
          'The verified answer is "bb". The matched span after expansion is s[l+1:r], excluding the failed outer pair.',
        code: 'if r-l-1 > bestLen { start, bestLen = l+1, r-l-1 }; return s[start:start+bestLen]',
        x: 77,
        y: 65,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with a four-tile rail and hinged mirror caliper',
      who: 'canonical Buffer opening the mirror arms',
      impossible:
        'Two central B tiles mirror one another even though the surrounding C and D prevent any larger mirror.',
      means:
        'Expand around every odd and even center; stop at mismatch and retain the largest matched span.',
    },
  }),
  'prep-strings-longest-substring-with-unique': build({
    roomId: 'strings-longest-substring-unique-depth-v3-2026-10-27',
    canonicalName: 'Longest Substring With Unique Characters',
    domain: 'Strings · sliding window',
    imagePath:
      '/assets/memory-scene-previews/strings-longest-substring-unique-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer pulls only the left bumper past the first A when the second A enters the right edge.',
    performer: 'buffer',
    mode: 'last-seen index window jump',
    action: 'Buffer slides the left brass bumper one position beyond the retired A.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Track a contiguous window',
        value: 'The single row reads A-B-C-A-B-C-B-B, with the second A at the fixed right marker.',
        detail: 'Full verified input: s="abcabcbb"; target maximum unique-window length is 3.',
        code: 'last := map[byte]int{}; left, best := 0, 0',
        x: 45,
        y: 53,
      },
      {
        id: 'jump',
        slot: 'anchor',
        label: 'Retire the previous duplicate',
        value: 'The second A forces the left bumper past the first A, retaining B-C-A.',
        detail:
          'Move left only if the prior A lies inside the current window; never move the left edge backward.',
        code: 'if prev, ok := last[ch]; ok && prev >= left { left = prev + 1 }',
        x: 34,
        y: 50,
      },
      {
        id: 'best',
        slot: 'turn',
        label: 'Keep the widest unique span',
        value:
          'The window B-C-A has three distinct letters, even after the duplicate forced a jump.',
        detail:
          'Record the current character’s last position and compare the valid span length with best; result is 3.',
        code: 'last[ch] = right; best = max(best, right-left+1); return best',
        x: 62,
        y: 55,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with a cedar letter rail and two brass window bumpers',
      who: 'canonical Buffer moving only the left bumper',
      impossible:
        'The new A arrives at the right, but only the old A is expelled while B and C stay inside.',
      means:
        'The left edge jumps just past a repeated character’s last position when that position is still in the window.',
    },
  }),
};
