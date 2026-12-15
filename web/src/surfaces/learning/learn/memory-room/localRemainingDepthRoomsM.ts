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

export const remainingDepthRoomsM: Readonly<Record<string, DepthRoom>> = {
  'prep-strings-ransom-note': build({
    roomId: 'strings-ransom-note-depth-v3-2026-10-27',
    canonicalName: 'Ransom Note',
    domain: 'Strings · consumable character frequencies',
    imagePath: '/assets/memory-scene-previews/strings-ransom-note-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer presses the final A clipping into a three-letter paper note.',
    performer: 'buffer',
    mode: 'count available magazine letters, then spend each once',
    action: 'Buffer spends one final A clipping from the magazine tray.',
    stages: [
      {
        id: 'stock',
        slot: 'data',
        label: 'Count the available clippings',
        value: 'The magazine tray holds B, A, A; the requested note reads A, A, B.',
        detail: 'Full verified input: note="aab", magazine="baa". The target answer is true.',
        code: 'stock := map[byte]int{}; for i := range magazine { stock[magazine[i]]++ }',
        x: 28,
        y: 50,
      },
      {
        id: 'spend',
        slot: 'anchor',
        label: 'Spend each letter once',
        value: 'The first two A clippings are consumed; Buffer now uses the one B.',
        detail:
          'A letter with zero remaining copies cannot be used again, even if its shape is visible in the completed note.',
        code: 'for i := range note { if stock[note[i]] == 0 { return false }; stock[note[i]]-- }',
        x: 72,
        y: 56,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'All requested letters were paid for',
        value: 'The paper note reads A A B, made from exactly the three available clippings.',
        detail:
          'For note="aab" and magazine="baa", no count goes below zero, so return true; note="aa", magazine="ab" returns false.',
        code: 'return true',
        x: 73,
        y: 76,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery newspaper craft alcove with a clipping tray and paper note',
      who: 'canonical Buffer placing one cut magazine letter',
      impossible:
        'Two identical A shapes appear on the note even though each magazine clipping can be taken only once.',
      means:
        'A frequency count is a consumable supply: spend one copy per note letter and fail at zero.',
    },
  }),
  'prep-strings-reverse-words': build({
    roomId: 'strings-reverse-words-preserve-gaps-depth-v3-2026-10-27',
    canonicalName: 'Reverse Words',
    domain: 'Strings · reverse whole strip, then each word span',
    imagePath:
      '/assets/memory-scene-previews/strings-reverse-words-preserve-gaps-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer rights the GOOD cloth patch after flipping the whole spacer-bearing ribbon.',
    performer: 'buffer',
    mode: 'reverse all bytes, then reverse word spans while retaining gap widths',
    action: 'Buffer rights one stitched word without unpicking the neighboring spacer folds.',
    stages: [
      {
        id: 'strip',
        slot: 'data',
        label: 'Trim the outside only',
        value: 'The source ribbon reads A, two spacer folds, GOOD, three spacer folds, DAY.',
        detail:
          'Full verified input: s="a  good   day". The target is "day   good  a"; both interior gap widths survive.',
        code: "b := []byte(s); start, end := 0, len(b)-1; for start <= end && b[start] == ' ' { start++ }; for end >= start && b[end] == ' ' { end-- }; b = b[start:end+1]",
        x: 40,
        y: 69,
      },
      {
        id: 'flip',
        slot: 'anchor',
        label: 'Flip the whole ribbon',
        value: 'DAY moves before GOOD and A; the three-fold gap now comes before the two-fold gap.',
        detail:
          'Reversing every byte first reverses word order and moves whole runs of spaces without collapsing them.',
        code: 'rev := func(l, r int) { for l < r { b[l], b[r] = b[r], b[l]; l++; r-- } }; rev(0, len(b)-1)',
        x: 58,
        y: 64,
      },
      {
        id: 'right',
        slot: 'turn',
        label: 'Right each word patch',
        value: 'The upper ribbon reads DAY, three folds, GOOD, two folds, A.',
        detail: 'For s="a  good   day", reverse each non-space span and return "day   good  a".',
        code: "for i := 0; i < len(b); { j := i; for j < len(b) && b[j] != ' ' { j++ }; rev(i, j-1); i = j+1 }; return string(b)",
        x: 36,
        y: 26,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery tailoring bench with reversible stitched word ribbon',
      who: 'canonical Buffer righting one cloth word patch',
      impossible: 'The words reverse order while unequal internal spacer folds keep their lengths.',
      means:
        'Reverse the whole trimmed string, then each word span; interior space runs are never thrown away.',
    },
  }),
  'prep-strings-reverse-words-in-a-string': build({
    roomId: 'strings-reverse-words-single-spaces-depth-v3-2026-10-27',
    canonicalName: 'Reverse Words in a String',
    domain: 'Strings · split, reverse, and normalize spaces',
    imagePath:
      '/assets/memory-scene-previews/strings-reverse-words-single-spaces-depth-v5-rug-2026-11-04.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer discards surplus blank biscuit spacers and puts one between WORLD and HELLO.',
    performer: 'buffer',
    mode: 'extract words, reverse them, join with one space',
    action: 'Buffer drops the final extra spacer into the scrap dish.',
    stages: [
      {
        id: 'extract',
        slot: 'data',
        label: 'Keep words, discard blank scraps',
        value: 'The source has two edge gaps and three gaps between HELLO and WORLD.',
        detail:
          'Full verified input: s="  hello   world  ". The target is "world hello" with exactly one interior space.',
        code: 'words := strings.Fields(s)',
        x: 42,
        y: 57,
      },
      {
        id: 'reverse',
        slot: 'anchor',
        label: 'Reverse whole word objects',
        value: 'WORLD is set ahead of HELLO while each stamped word stays intact.',
        detail:
          'Only the two word tokens move. Their source gap widths do not belong to either token.',
        code: 'slices.Reverse(words)',
        x: 69,
        y: 69,
      },
      {
        id: 'join',
        slot: 'turn',
        label: 'Join with one clean spacer',
        value: 'The output tray reads WORLD, one spacer, HELLO and has no edge gaps.',
        detail: 'For s="  hello   world  ", the exact result is "world hello".',
        code: 'return strings.Join(words, " ")',
        x: 42,
        y: 78,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery bakery packing counter with word biscuits and removable blank spacers',
      who: 'canonical Buffer discarding surplus blank biscuits',
      impossible: 'The word order reverses while every uneven source gap disappears.',
      means:
        'Treat words as tokens; Fields removes blank runs, and Join creates exactly one separator.',
    },
  }),
  'prep-strings-rotate-string': build({
    roomId: 'strings-rotate-string-depth-v3-2026-10-27',
    canonicalName: 'Rotate String',
    domain: 'Strings · doubled string membership',
    imagePath: '/assets/memory-scene-previews/strings-rotate-string-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer slides a five-tile brass window across the leather belt seam to reveal C D E A B.',
    performer: 'buffer',
    mode: 'equal lengths and goal substring of s+s',
    action: 'Buffer cranks the letter belt until the target passes through a fixed-length window.',
    stages: [
      {
        id: 'source',
        slot: 'data',
        label: 'One belt has five tiles',
        value: 'The source order is A B C D E and the requested target is C D E A B.',
        detail: 'Full verified input: s="abcde", goal="cdeab". The target answer is true.',
        code: 'if len(s) != len(goal) { return false }',
        x: 29,
        y: 55,
      },
      {
        id: 'double',
        slot: 'anchor',
        label: 'Let the belt cross its seam',
        value:
          'Continuing the belt past E exposes A B again, so a five-tile span can cross the seam.',
        detail:
          'The conceptual doubled order is "abcdeabcde"; its length-five span starting at index 2 is "cdeab".',
        code: 'doubled := s + s',
        x: 53,
        y: 56,
      },
      {
        id: 'match',
        slot: 'turn',
        label: 'Find the target window',
        value: 'The brass frame displays C D E A B, exactly matching the target plaque.',
        detail:
          'For s="abcde" and goal="cdeab", Contains("abcdeabcde", "cdeab") is true; goal="abced" is false.',
        code: 'return strings.Contains(doubled, goal)',
        x: 76,
        y: 25,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery carousel workshop with a seam-crossing leather letter belt',
      who: 'canonical Buffer cranking the belt',
      impossible:
        'A five-tile target begins near the belt end and still continues from its beginning.',
      means: 'Any rotation is a length-n window of s+s, provided source and goal lengths match.',
    },
  }),
  'prep-strings-run-length-encoding': build({
    roomId: 'strings-run-length-encoding-depth-v3-2026-10-27',
    canonicalName: 'Run-Length Encoding',
    domain: 'Strings · maximal adjacent runs',
    imagePath:
      '/assets/memory-scene-previews/strings-run-length-encoding-depth-v5-rug-2026-10-29.png',
    imageWidth: 1672,
    imageHeight: 941,
    plateApproved: true,
    turn: 'Buffer stamps the pending final C1 tag after all six source beads have passed.',
    performer: 'buffer',
    mode: 'scan equal runs and flush each at a boundary and at end',
    action: 'Buffer stamps the last run tag instead of leaving C unreported.',
    stages: [
      {
        id: 'beads',
        slot: 'data',
        label: 'Read all adjacent beads',
        value: 'The source conveyor carries A A A B B C in one fixed order.',
        detail: 'Full verified input: s="aaabbc". The target encoded string is "a3b2c1".',
        code: 'if len(s) == 0 { return "" }; var b []byte; run, c := 1, s[0]',
        x: 38,
        y: 44,
      },
      {
        id: 'groups',
        slot: 'anchor',
        label: 'Flush when the bead changes',
        value: 'Three A beads get A3; two B beads get B2; the last C still waits.',
        detail:
          'On a boundary, write the previous character and its decimal run length, then reset the run to one.',
        code: 'if s[i] == c { run++ } else { b = append(b, c); b = strconv.AppendInt(b, int64(run), 10); c = s[i]; run = 1 }',
        x: 47,
        y: 70,
      },
      {
        id: 'final',
        slot: 'turn',
        label: 'Flush the final run',
        value: 'Buffer stamps C1, making the tag line A3 B2 C1.',
        detail:
          'For s="aaabbc", append the last run after the loop and return "a3b2c1"; empty s returns "".',
        code: 'b = append(b, c); b = strconv.AppendInt(b, int64(run), 10); return string(b)',
        x: 74,
        y: 69,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery packaging bench with grouped alphabet beads and stamping tags',
      who: 'canonical Buffer stamping one last paper tag',
      impossible: 'The last bead has no following change to trigger a tag, yet it must be encoded.',
      means: 'Flush each maximal run at a change and flush once more after the scan.',
    },
  }),
  'prep-strings-shortest-way-to-form-string': build({
    roomId: 'strings-shortest-way-form-string-depth-v3-2026-10-27',
    canonicalName: 'Shortest Way to Form String',
    domain: 'Strings · repeated greedy subsequence sweep',
    imagePath:
      '/assets/memory-scene-previews/strings-shortest-way-form-string-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer smiles and selects the longer A B C first-pass ribbon over a lone A; the second B C pass finishes the target strip.',
    performer: 'buffer',
    mode: 'consume longest target prefix on each left-to-right source sweep',
    action: 'Buffer restarts the reusable source press for the second subsequence.',
    stages: [
      {
        id: 'stencil',
        slot: 'data',
        label: 'Keep source order fixed',
        value: 'The reusable source stencil is A B C; the target strip is A B C B C.',
        detail:
          'Full verified input: source="abc", target="abcbc". The target answer is 2 subsequences.',
        code: 'passes, j := 0, 0',
        x: 49,
        y: 39,
      },
      {
        id: 'sweep',
        slot: 'anchor',
        label: 'Print the longest next piece',
        value:
          'Buffer chooses the larger valid A B C first-pass match over A alone; after a restart the second pass skips A and prints B C.',
        detail:
          'Within each sweep, source advances left to right and the target pointer advances only on matching letters.',
        code: 'for i := 0; i < len(source); i++ { if j < len(target) && source[i] == target[j] { j++ } }',
        x: 68,
        y: 57,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'Count productive sweeps',
        value: 'The joined pass ribbons A B C and B C cover A B C B C exactly.',
        detail:
          'For source="abc", target="abcbc", two productive sweeps return 2; a sweep with no progress returns -1.',
        code: 'if j == before { return -1 }; passes++; if j == len(target) { return passes }',
        x: 49,
        y: 76,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery letterpress station with one reusable A B C stencil and two print ribbons',
      who: 'canonical Buffer smiling at the longer first-pass ribbon',
      impossible:
        'A B C B C is longer than the A B C stencil, yet two ordered passes can print it.',
      means:
        'Consume the longest remaining target prefix in each source sweep; every productive restart costs one subsequence.',
    },
  }),
  'prep-strings-strings-differ-by-one-character': build({
    roomId: 'strings-differ-one-character-depth-v3-2026-10-27',
    canonicalName: 'Strings Differ by One Character',
    domain: 'Strings · one-position wildcard signature',
    imagePath:
      '/assets/memory-scene-previews/strings-differ-one-character-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer lowers the same second-column sleeve onto two passports and sees A ? C D twice.',
    performer: 'buffer',
    supportingCharacters: [
      {
        id: 'destiny',
        role: 'support',
        mode: 'duplicate-mask true exit',
        action:
          'Destiny peeks from the right hatch beside A*CD and STOP as the second matching wildcard signature returns true.',
      },
    ],
    mode: 'hash each word with one position masked',
    action: 'Buffer masks the second aligned character column of the passport cards.',
    stages: [
      {
        id: 'cards',
        slot: 'data',
        label: 'Align equal-length cards',
        value: 'Three distinct cards read A B C D, A C B D, and A A C D.',
        detail: 'Full verified input: dict=["abcd","acbd","aacd"]. The target answer is true.',
        code: 'seen := map[string]bool{}',
        x: 47,
        y: 68,
      },
      {
        id: 'mask',
        slot: 'anchor',
        label: 'Hide only one aligned position',
        value: 'Masking column 1 makes the first and third cards both read A ? C D.',
        detail:
          'The cards are distinct, so an identical wildcard signature at the same position means exactly one differing character.',
        code: 'key := word[:i] + "*" + word[i+1:]',
        x: 56,
        y: 44,
      },
      {
        id: 'duplicate',
        slot: 'turn',
        label: 'A repeated silhouette proves one difference',
        value: 'A B C D and A A C D differ only in the second letter; the other two columns match.',
        detail:
          'For dict=["abcd","acbd","aacd"], repeated key "a*cd" returns true; ["ab","cd","yz"] returns false.',
        code: 'if seen[key] { return true }; seen[key] = true',
        x: 52,
        y: 73,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery post office desk with aligned word passports and a paper masking sleeve',
      who: 'canonical Buffer masking one passport column',
      impossible: 'Two distinct passports become identical when just one aligned column is hidden.',
      means:
        'A repeated one-position wildcard signature proves all other positions match, so exactly one differs.',
    },
  }),
  'prep-strings-sum-of-prefix-scores-of-strings': build({
    roomId: 'strings-sum-prefix-scores-depth-v3-2026-10-27',
    canonicalName: 'Sum of Prefix Scores of Strings',
    domain: 'Strings · trie prefix visit counts',
    imagePath:
      '/assets/memory-scene-previews/strings-sum-prefix-scores-depth-v5-rug-2026-11-04.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer gathers the A, AB, and ABC branch counters into the ABC score tray.',
    performer: 'buffer',
    mode: 'insert words into trie, then sum counts along each word path',
    action: 'Buffer adds three prefix-counter groups for the ABC word.',
    stages: [
      {
        id: 'words',
        slot: 'data',
        label: 'Plant every complete word',
        value: 'Four hanging word tags are ABC, AB, BC, and B.',
        detail:
          'Full verified input: words=["abc","ab","bc","b"]. The target answer in input order is [5,4,3,2].',
        code: 'type node struct { ch [26]*node; count int }; root := &node{}',
        x: 50,
        y: 38,
      },
      {
        id: 'counts',
        slot: 'anchor',
        label: 'Count each shared prefix node',
        value: 'A has 2 visits, AB has 2, ABC has 1; B has 2 and BC has 1.',
        detail:
          'Every inserted word increments each node it enters, including the node at its own complete spelling.',
        code: "for _, w := range words { cur := root; for i := 0; i < len(w); i++ { c := w[i]-'a'; if cur.ch[c] == nil { cur.ch[c] = &node{} }; cur = cur.ch[c]; cur.count++ } }",
        x: 48,
        y: 53,
      },
      {
        id: 'scores',
        slot: 'turn',
        label: 'Sum a word path, keep input order',
        value: 'ABC gathers 2+2+1=5; AB gets 4; BC gets 3; B gets 2.',
        detail: 'For ["abc","ab","bc","b"], return [5,4,3,2], one score per input word.',
        code: "res := make([]int, len(words)); for i, w := range words { cur := root; for j := 0; j < len(w); j++ { cur = cur.ch[w[j]-'a']; res[i] += cur.count } }; return res",
        x: 51,
        y: 83,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery seedling conservatory with a physical branching prefix tree and score trays',
      who: 'canonical Buffer collecting brass node counters',
      impossible: 'ABC earns five points although it is only one of four complete input words.',
      means:
        'Each prefix scores the number of words sharing its trie node; sum those node counts along the word path.',
    },
  }),
};
