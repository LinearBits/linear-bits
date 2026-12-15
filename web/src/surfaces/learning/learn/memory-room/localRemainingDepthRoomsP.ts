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

export const remainingDepthRoomsP: Readonly<Record<string, DepthRoom>> = {
  'prep-strings-swap-adjacent-in-lr-string': build({
    roomId: 'strings-swap-adjacent-lr-depth-v3-2026-10-27',
    canonicalName: 'Swap Adjacent in LR String',
    domain: 'Strings · ordered movers and one-way position constraints',
    imagePath: '/assets/memory-scene-previews/strings-swap-adjacent-lr-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer slides one ceramic L block left into an X recess without changing the mover order.',
    performer: 'buffer',
    mode: 'skip X and compare each mover with its legal direction',
    action: 'Buffer pushes L one slot left into the empty recess.',
    stages: [
      {
        id: 'rails',
        slot: 'data',
        label: 'Match movers, ignore vacancies',
        value: 'The source rail is X L; the requested target rail is L X.',
        detail: 'Full verified input: start="XL", target="LX". The target answer is true.',
        code: "n := len(start); i, j := 0, 0; for i < n && start[i] == 'X' { i++ }; for j < n && target[j] == 'X' { j++ }",
        x: 67,
        y: 20,
      },
      {
        id: 'direction',
        slot: 'anchor',
        label: 'L may move left, never right',
        value: 'The L begins at index 1 and reaches index 0 through the neighboring X recess.',
        detail:
          'Matched non-X movers must stay in order; L requires target index <= source index and R requires target index >= source index.',
        code: "if (i == n) != (j == n) { return false }; if i == n { break }; if start[i] != target[j] || (start[i] == 'L' && i < j) || (start[i] == 'R' && i > j) { return false }",
        x: 50,
        y: 61,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'The legal slide reaches the target',
        value: 'Buffer leaves L X on the lower rail, proving X L can become L X.',
        detail:
          'For start="XL" and target="LX", increment both cursors after their valid match and return true when the loop ends; the reverse LX→XL is forbidden.',
        code: 'return true',
        x: 70,
        y: 61,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery sliding-block workshop with paired brass rails and a ceramic L',
      who: 'canonical Buffer pushing the L block into a vacancy',
      impossible:
        'The vacancy and mover trade places, but the L is allowed to travel only to the left.',
      means:
        'Ignore X while matching mover order; each L target index cannot exceed its start index, and each R cannot move left.',
    },
  }),
  'prep-strings-swap-even-odd': build({
    roomId: 'strings-swap-even-odd-depth-v3-2026-10-27',
    canonicalName: 'Swap Even Odd',
    domain: 'Strings · independent adjacent pairs',
    imagePath: '/assets/memory-scene-previews/strings-swap-even-odd-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer exchanges the final E and F toy blocks inside their copper pair divider.',
    performer: 'buffer',
    mode: 'swap i and i+1 for every even i with a partner',
    action: 'Buffer exchanges only the two blocks in the last pair.',
    stages: [
      {
        id: 'pairs',
        slot: 'data',
        label: 'Divide the source into pairs',
        value: 'The upper shelf reads A B | C D | E F.',
        detail: 'Full verified input: s="abcdef". The target string is "badcfe".',
        code: 'b := []byte(s)',
        x: 35,
        y: 27,
      },
      {
        id: 'swap',
        slot: 'anchor',
        label: 'Swap within each divider',
        value: 'Each pair reverses locally: B A | D C | F E.',
        detail: 'The loop advances by two, so a character never crosses a pair boundary.',
        code: 'for i := 0; i+1 < len(b); i += 2 { b[i], b[i+1] = b[i+1], b[i] }',
        x: 70,
        y: 60,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'Leave an unpaired tail alone',
        value: 'The lower shelf reads B A | D C | F E after the final exchange.',
        detail:
          'For s="abcdef", return "badcfe"; for odd length, the final block has no partner and stays put.',
        code: 'return string(b)',
        x: 35,
        y: 66,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery toy-repair shelf with copper dividers between block pairs',
      who: 'canonical Buffer swapping the last two toy blocks',
      impossible: 'All six blocks change neighbors while none crosses a copper pair divider.',
      means:
        'Swap only even-indexed characters with the next character; step by two and leave an unmatched tail.',
    },
  }),
  'prep-strings-text-justification': build({
    roomId: 'strings-text-justification-depth-v3-2026-10-27',
    canonicalName: 'Text Justification',
    domain: 'Strings · greedy line packing and distributed spaces',
    imagePath:
      '/assets/memory-scene-previews/strings-text-justification-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer smiles at the fuller WHAT··MUST line over a WHAT-only line, then adds its second space slug; Destiny cannot jam BE into the ten-slot frame.',
    performer: 'buffer',
    mode: 'pack maximal words, spread extra spaces left, pad last line right',
    action:
      'Buffer picks the fuller valid two-word line and slides its second space slug into the first gap.',
    stages: [
      {
        id: 'pack',
        slot: 'data',
        label: 'Pack as many words as fit',
        value:
          'The source tray orders WHAT, MUST, BE, DONE; Buffer chooses the fuller WHAT··MUST line over WHAT alone in the ten-slot frame.',
        detail:
          'Full verified input: words=["What","must","be","done"], maxWidth=10. The target is ["What  must","be done   "].',
        code: 'for end < len(words) && letters+len(words[end])+(end-start) <= maxWidth { letters += len(words[end]); end++ }',
        x: 31,
        y: 27,
      },
      {
        id: 'spread',
        slot: 'anchor',
        label: 'Fill the nonfinal line exactly',
        value:
          'WHAT and MUST use eight letters; their one gap receives both remaining space slugs.',
        detail:
          'A nonfinal line spreads maxWidth minus letter count over its gaps; any extra slugs go to the leftmost gaps.',
        code: 'spaces, gaps := maxWidth-letters, end-start-1; base, extra := spaces/gaps, spaces%gaps',
        x: 47,
        y: 47,
      },
      {
        id: 'last',
        slot: 'turn',
        label: 'Pad the last line on the right',
        value: 'The rows read WHAT··MUST and BE·DONE···, each exactly ten cells.',
        detail:
          'For the full input, return ["What  must","be done   "]; the final line uses one interior space plus three trailing spaces.',
        code: 'last := strings.Join(words[start:end], " "); last += strings.Repeat(" ", maxWidth-len(last))',
        x: 47,
        y: 67,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery bookbinder bench with two rigid ten-slot typesetting rails',
      who: 'canonical Buffer smiling at the fuller valid first line',
      impossible:
        'WHAT and MUST need an unusually wide gap while the last line keeps ordinary word spacing and pads at the right.',
      means:
        'Greedily pack words; distribute nonfinal slack across gaps left-first, but left-align and right-pad the last line.',
    },
  }),
  'prep-strings-valid-number': build({
    roomId: 'strings-valid-number-depth-v3-2026-10-27',
    canonicalName: 'Valid Number',
    domain: 'Strings · one-pass numeric grammar flags',
    imagePath: '/assets/memory-scene-previews/strings-valid-number-depth-v6-rug-2026-11-04.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer lowers the exponent gate so a minus token can follow e before the final 3 digit.',
    performer: 'buffer',
    mode: 'track digit, decimal point, exponent, and sign positions',
    action: 'Buffer admits a minus car only immediately after the exponent car.',
    stages: [
      {
        id: 'mantissa',
        slot: 'data',
        label: 'Begin with a digit',
        value: 'The token train reads 2, e, minus, 3 from left to right.',
        detail: 'Full verified input: s="2e-3". The target answer is true.',
        code: 'seenDigit, seenDot, seenExp := false, false, false',
        x: 22,
        y: 48,
      },
      {
        id: 'exponent',
        slot: 'anchor',
        label: 'Exponent resets the digit requirement',
        value: 'The e gate follows the 2; the minus sign is legal immediately after e.',
        detail:
          'An exponent requires a digit before it and a new digit after it; a sign is legal only at index 0 or just after e/E.',
        code: "if c == '+' || c == '-' { if i > 0 && s[i-1] != 'e' && s[i-1] != 'E' { return false } } else if c == 'e' || c == 'E' { if seenExp || !seenDigit { return false }; seenExp, seenDigit = true, false }",
        x: 56,
        y: 49,
      },
      {
        id: 'accept',
        slot: 'turn',
        label: 'Finish on an exponent digit',
        value: 'The final 3 satisfies the fresh digit requirement and the accepted lamp glows.',
        detail:
          'For s="2e-3", return true because both mantissa and exponent have digits; s="1a" returns false.',
        code: "if c >= '0' && c <= '9' { seenDigit = true } else if c == '.' { if seenDot || seenExp { return false }; seenDot = true }; return seenDigit",
        x: 79,
        y: 49,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery calibration alcove with a numeric-token train and exponent gate',
      who: 'canonical Buffer lowering a glass validator gate',
      impossible:
        'A minus sign appears in the middle of a valid number, but only after the exponent marker.',
      means:
        'Signs are legal only initially or after e/E; decimal and exponent flags constrain placement, and each exponent needs digits on both sides.',
    },
  }),
  'prep-strings-word-break': build({
    roomId: 'strings-word-break-depth-v3-2026-10-27',
    canonicalName: 'Word Break',
    domain: 'Strings · reachable prefix dynamic programming',
    imagePath: '/assets/memory-scene-previews/strings-word-break-depth-v8-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer clicks the seam after RAIN, then reaches the end through the BOW stamp.',
    performer: 'buffer',
    mode: 'mark prefix ends reachable through dictionary words',
    action: 'Buffer fastens the seam between the two valid dictionary segments.',
    stages: [
      {
        id: 'banner',
        slot: 'data',
        label: 'Start at an empty reachable prefix',
        value:
          'The single banner spells R A I N B O W; the two dictionary stamps read RAIN and BOW.',
        detail:
          'Full verified input: s="rainbow", wordDict=["rain","bow"]. The target answer is true.',
        code: 'dp := make([]bool, len(s)+1); dp[0] = true',
        x: 48,
        y: 45,
      },
      {
        id: 'seam',
        slot: 'anchor',
        label: 'Mark the next reachable seam',
        value: 'RAIN reaches peg 4 from peg 0; BOW then reaches peg 7 from peg 4.',
        detail:
          'A prefix end i is reachable only when some earlier reachable j is followed by a dictionary word s[j:i].',
        code: 'if dp[j] && dict[s[j:i]] { dp[i] = true }',
        x: 53,
        y: 66,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'End peg is reachable',
        value: 'The lit 0, 4, 7 pegs show RAIN | BOW spans the whole banner.',
        detail:
          'For s="rainbow" and wordDict=["rain","bow"], dp[7] is true; an empty s returns true from dp[0].',
        code: 'return dp[len(s)]',
        x: 83,
        y: 66,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery paint-and-banner alcove with a seven-letter banner and reachable seam pegs',
      who: 'canonical Buffer fastening the middle banner seam',
      impossible:
        'A single RAINBOW banner becomes two valid stamped words without reordering any letter.',
      means:
        'A prefix is reachable when an earlier reachable boundary is followed by a dictionary word.',
    },
  }),
  'prep-strings-word-wrap': build({
    roomId: 'strings-word-wrap-depth-v3-2026-10-27',
    canonicalName: 'Word Wrap',
    domain: 'Strings · dynamic programming over line breaks',
    imagePath: '/assets/memory-scene-previews/strings-word-wrap-depth-v6-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer points to BB CC on the middle shelf after comparing the two paid slack penalties.',
    performer: 'buffer',
    mode: 'choose line breaks minimizing squared slack, with free last line',
    action: 'Buffer chooses the BB CC middle line over a greedily fuller first line.',
    stages: [
      {
        id: 'parcels',
        slot: 'data',
        label: 'Keep parcel order and width',
        value: 'Four word parcels are AAA, BB, CC, DDDDD; every shelf has width six.',
        detail:
          'Full verified input: words=["aaa","bb","cc","ddddd"], maxWidth=6. The target lines are ["aaa","bb cc","ddddd"].',
        code: 'dp := make([]int, len(words)+1); next := make([]int, len(words))',
        x: 46,
        y: 81,
      },
      {
        id: 'cost',
        slot: 'anchor',
        label: 'Pay squared slack except on last line',
        value:
          'AAA leaves 3 spaces and costs 9; BB CC leaves 1 and costs 1; DDDDD is last and costs 0.',
        detail:
          'Chosen total is 10. Greedy AAA BB / CC / DDDDD costs 0+16=16, so a fuller first shelf is worse.',
        code: 'cost := slack * slack; if end == len(words)-1 { cost = 0 }; candidate := cost + dp[end+1]',
        x: 70,
        y: 42,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'Follow the cheaper cuts',
        value: 'The shelves read AAA / BB CC / DDDDD, with total nonfinal penalty 10.',
        detail:
          'For the full input, return ["aaa","bb cc","ddddd"]; no words return [], and an overwide word returns null.',
        code: 'if candidate < dp[i] { dp[i], next[i] = candidate, end+1 }; return reconstruct(words, next)',
        x: 46,
        y: 44,
      },
    ],
    probe: {
      room: 'a Tile Weaver Gallery packing alcove with six-notch shelves and square slack sandbag grids',
      who: 'canonical Buffer choosing the middle parcel line',
      impossible:
        'Leaving more space on the first shelf can lower the total penalty below greedy packing.',
      means:
        'Compare all valid next line breaks with squared nonfinal slack; the last line has zero penalty.',
    },
  }),
};
