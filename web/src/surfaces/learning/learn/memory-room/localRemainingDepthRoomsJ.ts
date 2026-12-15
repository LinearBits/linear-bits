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

export const remainingDepthRoomsJ: Readonly<Record<string, DepthRoom>> = {
  'prep-strings-minimum-add-to-make-parentheses-valid': build({
    roomId: 'strings-minimum-add-parentheses-depth-v3-2026-10-27',
    canonicalName: 'Minimum Add to Make Parentheses Valid',
    domain: 'Strings · running bracket balance',
    imagePath:
      '/assets/memory-scene-previews/strings-minimum-add-parentheses-depth-v5-rug-2026-11-04.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer slides one copper-rimmed opening bracket before the orphan closing bracket.',
    performer: 'buffer',
    mode: 'unmatched-close count plus open balance',
    action: 'Buffer inserts exactly one new opening bracket into the foundry rail.',
    stages: [
      {
        id: 'original',
        slot: 'data',
        label: 'Start with no open debt',
        value: 'The original three-bracket input is ( ) ); its first pair is already latched.',
        detail:
          'Full verified input: s="())". An insertion may go anywhere; the target minimum count is 1.',
        code: 'open, additions := 0, 0',
        x: 45,
        y: 36,
      },
      {
        id: 'orphan',
        slot: 'anchor',
        label: 'Pay for each unmatched closer',
        value:
          'The final ) cannot use the earlier ( because that opener has already been consumed.',
        detail:
          'Scan left to right: an opener adds one to balance; a closer spends one open or needs a new opener.',
        code: "if ch == '(' { open++ } else if open > 0 { open-- } else { additions++ }",
        x: 73,
        y: 36,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'Add leftover opens too',
        value: 'The new copper-rimmed ( mates with the orphan ); no open bracket remains.',
        detail:
          'For ()), one orphan close and zero leftover opens give 1 insertion. For (((, three leftover opens give 3.',
        code: 'return additions + open',
        x: 86,
        y: 36,
      },
    ],
    probe: {
      room: 'a brass clockwork foundry alcove with a hinged bracket rail',
      who: 'canonical Buffer inserting one copper-rimmed bracket',
      impossible:
        'A visible earlier opener exists, yet the final closer still requires a new opener.',
      means:
        'Earlier matched opens are spent; each orphan close adds one insertion, and each leftover open needs one closer.',
    },
  }),
  'prep-strings-min-insertions-to-form-palin': build({
    roomId: 'strings-min-insertions-palindrome-depth-v3-2026-10-27',
    canonicalName: 'Minimum Insertions to Form a Palindrome',
    domain: 'Strings · interval dynamic programming',
    imagePath:
      '/assets/memory-scene-previews/strings-min-insertions-palindrome-depth-v8-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer presses the final copper-rimmed B mirror tile into the completed M-B-D-A-D-B-M rail.',
    performer: 'buffer',
    mode: 'longest palindromic subsequence complement',
    action: 'Buffer presses the newly inserted B tile opposite the original B across the center A.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Keep the original order',
        value:
          'The sealed source rail reads M-B-A-D-M; no original tile may be reordered or removed.',
        detail:
          'Full verified input: s="mbadm". The longest palindromic subsequence has length 3, and the target is 2 insertions.',
        code: 'n := len(s); if n == 0 { return 0 }; dp := make([][]int, n); for i := range dp { dp[i] = make([]int, n); dp[i][i] = 1 }',
        x: 48,
        y: 19,
      },
      {
        id: 'lps',
        slot: 'anchor',
        label: 'Preserve the longest mirrorable spine',
        value: 'The fixed M-A-M spine mirrors across A; B and D need two new partners.',
        detail:
          'Interval DP grows inward: equal endpoints add two to the inside LPS; unequal endpoints keep the better side.',
        code: 'if s[i] == s[j] { dp[i][j] = dp[i+1][j-1] + 2 } else { dp[i][j] = max(dp[i+1][j], dp[i][j-1]) }',
        x: 50,
        y: 62,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'Pay for unpaired originals',
        value: 'The lower rail reads M-B-D-A-D-B-M; copper rims mark the inserted D and B.',
        detail:
          'The verified count is len(mbadm)-LPS = 5-3 = 2. The completed palindrome is one witness, not a required output string.',
        code: 'return n - dp[0][n-1]',
        x: 74,
        y: 64,
      },
    ],
    probe: {
      room: 'a subterranean stone vault with a cedar mirror rail and brass center seam',
      who: 'canonical Buffer pressing the copper-rimmed B tile',
      impossible:
        'Five original letters become a seven-letter mirror without moving any original tile.',
      means:
        'Preserve a longest palindromic subsequence and insert one mirror for each original character outside it.',
    },
  }),
  'prep-strings-minimum-remove-to-make-valid-parentheses': build({
    roomId: 'strings-minimum-remove-parentheses-depth-v3-2026-10-27',
    canonicalName: 'Minimum Remove to Make Valid Parentheses',
    domain: 'Strings · unmatched-index stack',
    imagePath:
      '/assets/memory-scene-previews/strings-minimum-remove-parentheses-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer lifts the orphan ) into the recycling chute while the later (c) pair stays intact.',
    performer: 'buffer',
    mode: 'mark unmatched brackets then rebuild',
    action: 'Buffer removes one unmatched closing-bracket tile.',
    stages: [
      {
        id: 'original',
        slot: 'data',
        label: 'Track unmatched opening positions',
        value: 'The input rail starts a, ), b, (, c, ), d; letters must never be removed.',
        detail:
          'Full verified input: s="a)b(c)d". The target is any valid string after the fewest parenthesis removals; the sample answer is "ab(c)d".',
        code: 'stack := []int{}; remove := make([]bool, len(s))',
        x: 46,
        y: 61,
      },
      {
        id: 'mark',
        slot: 'anchor',
        label: 'Mark only unmatched brackets',
        value: 'The first ) has no prior unmatched opener; the later (c) pair has a proper match.',
        detail:
          'Push positions of opens; pop on a matching close; mark a close immediately if the stack is empty.',
        code: "if s[i] == '(' { stack = append(stack, i) } else if s[i] == ')' { if len(stack) == 0 { remove[i] = true } else { stack = stack[:len(stack)-1] } }",
        x: 27,
        y: 43,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Omit marked positions',
        value: 'The orphan ) is in the felt chute, leaving a-b-(c)-d on the rail.',
        detail:
          'Mark leftover open positions too, then rebuild while skipping marked indices. Verified output is "ab(c)d" with one removal.',
        code: 'for _, i := range stack { remove[i] = true }; for i := range s { if !remove[i] { out.WriteByte(s[i]) } }; return out.String()',
        x: 76,
        y: 61,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with a cedar bracket rail and felt recycling chute',
      who: 'canonical Buffer discarding the first closing bracket',
      impossible:
        'The rest of the text stays readable even though a bracket is missing from its middle.',
      means:
        'Remove only closes with no available opener and opens left unmatched after the scan; preserve all letters.',
    },
  }),
  'prep-strings-minimum-time-difference': build({
    roomId: 'strings-minimum-time-difference-depth-v3-2026-10-27',
    canonicalName: 'Minimum Time Difference',
    domain: 'Strings · circular sorted gap',
    imagePath:
      '/assets/memory-scene-previews/strings-minimum-time-difference-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer slides a one-minute caliper across the seam from 23:59 to 00:00.',
    performer: 'buffer',
    mode: 'sorted minutes plus midnight wrap',
    action: 'Buffer measures the tiny gap between two adjacent pegs around midnight.',
    stages: [
      {
        id: 'minutes',
        slot: 'data',
        label: 'Convert times to minute positions',
        value:
          'The physical clock carries pegs labeled 23:59 and 00:00 on opposite sides of midnight.',
        detail:
          'Full verified input: timePoints=["23:59","00:00"]. The target is the shortest circular difference in minutes.',
        code: 'hour, _ := strconv.Atoi(t[:2]); minute, _ := strconv.Atoi(t[3:]); positions = append(positions, 60*hour+minute)',
        x: 61,
        y: 39,
      },
      {
        id: 'adjacent',
        slot: 'anchor',
        label: 'Compare sorted neighbors',
        value:
          'A circular dial places the two times next to each other despite their distant numeric labels.',
        detail:
          'Sort minute positions; compare every adjacent difference before considering the wrap edge.',
        code: 'sort.Ints(positions); for i := 1; i < len(positions); i++ { best = min(best, positions[i]-positions[i-1]) }',
        x: 55,
        y: 59,
      },
      {
        id: 'wrap',
        slot: 'turn',
        label: 'Measure across midnight',
        value: 'The caliper crosses a one-minute seam between 23:59 and 00:00.',
        detail: 'Wrap gap = first+1440-last = 0+1440-1439 = 1; the verified answer is 1 minute.',
        code: 'best = min(best, positions[0]+1440-positions[len(positions)-1]); return best',
        x: 74,
        y: 55,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery clock alcove with a full-day circular dial',
      who: 'canonical Buffer measuring the midnight seam',
      impossible:
        '23:59 and 00:00 look numerically far apart yet sit one tiny tick apart on the dial.',
      means:
        'After sorting linear minutes, compare the final-to-first gap across 1440-minute wraparound.',
    },
  }),
  'prep-strings-minimum-time-to-make-rope-colorful': build({
    roomId: 'strings-minimum-time-rope-colorful-depth-v3-2026-10-27',
    canonicalName: 'Minimum Time to Make Rope Colorful',
    domain: 'Strings · greedy equal-color runs',
    imagePath:
      '/assets/memory-scene-previews/strings-minimum-time-rope-colorful-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer grins at the larger red tag 2 kept on the rope while snipping its adjacent tag 1; tag 4 is the other run’s larger keeper.',
    performer: 'buffer',
    mode: 'keep the maximum cost in each color run',
    action: 'Buffer happily keeps the larger red tag 2 and cuts its adjacent cheaper tag 1.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Read adjacent color runs',
        value: 'Five balloons hang red-red-blue-red-red with cost tags 1,2,3,4,1.',
        detail:
          'Full verified input: colors="aabaa", neededTime=[1,2,3,4,1]. The target minimum removal time is 2.',
        code: 'runSum, runMax, total := 0, 0, 0',
        x: 51,
        y: 45,
      },
      {
        id: 'keep',
        slot: 'anchor',
        label: 'Keep the costliest in each run',
        value:
          'Buffer beams at the larger tag 2 over tag 1; tags 2 and 4 remain from their separate red runs.',
        detail:
          'For a same-color run, pay its sum minus its maximum; keeping the costliest minimizes removal cost.',
        code: 'runSum += neededTime[i]; runMax = max(runMax, neededTime[i])',
        x: 39,
        y: 37,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Close each run at a color change',
        value:
          'The last red tag 1 is also expendable; the blue middle balloon separates the two red runs.',
        detail:
          'The verified total is (1+2-2)+(4+1-4)=2. Distinct neighboring colors need no removal.',
        code: 'if i > 0 && colors[i] != colors[i-1] { total += runSum-runMax; runSum, runMax = 0, 0 }; return total+runSum-runMax',
        x: 84,
        y: 44,
      },
    ],
    probe: {
      room: 'a family party workshop with one rope and five time-tagged balloons',
      who: 'canonical Buffer with miniature brass shears',
      impossible: 'Cutting two balloons is cheaper than cutting either of the other red balloons.',
      means:
        'Each same-color run must lose all but one balloon; retaining its maximum removal time minimizes the paid sum.',
    },
  }),
  'prep-strings-number-of-matching-subsequences': build({
    roomId: 'strings-matching-subsequences-depth-v3-2026-10-27',
    canonicalName: 'Number of Matching Subsequences',
    domain: 'Strings · waiting-character buckets',
    imagePath:
      '/assets/memory-scene-previews/strings-matching-subsequences-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer advances the ACE ticket from its C peg toward E while the BB ticket remains stuck.',
    performer: 'buffer',
    mode: 'bucketed word cursors',
    action: 'Buffer slides one waiting ACE cursor to its next needed letter.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Queue each next-needed letter',
        value: 'The master rail is A-B-C-D-E; four tickets read A, BB, ACD, ACE.',
        detail:
          'Full verified input: s="abcde", words=["a","bb","acd","ace"]. Count duplicate input words separately if they occur.',
        code: 'for _, word := range words { buckets[word[0]] = append(buckets[word[0]], Cursor{word: word, pos: 0}) }',
        x: 39,
        y: 26,
      },
      {
        id: 'advance',
        slot: 'anchor',
        label: 'Advance only current waiters',
        value:
          'Only cursors waiting for the current master letter move; ACE skips D while waiting for E.',
        detail:
          'When scanning each byte of s, detach its waiting bucket and advance each cursor exactly one character.',
        code: 'waiting := buckets[s[i]]; buckets[s[i]] = nil; for _, cursor := range waiting { cursor.pos++ }',
        x: 58,
        y: 68,
      },
      {
        id: 'count',
        slot: 'turn',
        label: 'Count completed tickets',
        value: 'A, ACD, and ACE finish; BB cannot because the master rail supplies only one B.',
        detail:
          'The verified answer is 3 matching words out of 4. Requeue unfinished cursors under their next required byte.',
        code: 'if cursor.pos == len(cursor.word) { matched++ } else { next := cursor.word[cursor.pos]; buckets[next] = append(buckets[next], cursor) }; return matched',
        x: 53,
        y: 56,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery mailroom with a master letter rail and waiting-ticket cubbies',
      who: 'canonical Buffer moving one word-ticket cursor',
      impossible:
        'The ACE ticket reaches E by passing over D, while BB cannot use the same B twice.',
      means:
        'Every word cursor advances only when the scanned source character equals its next needed character.',
    },
  }),
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation': build({
    roomId: 'strings-binary-reduction-steps-depth-v3-2026-10-27',
    canonicalName: 'Number of Steps to Reduce a Number in Binary Representation to One',
    domain: 'Strings · right-to-left carry',
    imagePath:
      '/assets/memory-scene-previews/strings-binary-reduction-steps-depth-v5-rug-2026-11-04.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer flips the rightmost odd bit of 1101 and sends one brass carry marble left.',
    performer: 'buffer',
    mode: 'binary parity scan with carry',
    action: 'Buffer turns the final 1 shutter on the four-bit household odometer.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Read bits from the right',
        value: 'The mechanical rail reads 1-1-0-1, with the least significant 1 nearest Buffer.',
        detail:
          'Full verified input: s="1101" (decimal 13). The target reduction count is 6 operations until only 1 remains.',
        code: "carry, steps := 0, 0; for i := len(s)-1; i > 0; i-- { bit := int(s[i]-'0') + carry",
        x: 45,
        y: 55,
      },
      {
        id: 'parity',
        slot: 'anchor',
        label: 'Odd bit pays two steps',
        value:
          'The rightmost 1 triggers a +1 gear and a /2 gear, with a carry marble traveling left.',
        detail:
          'An odd effective bit needs one increment and one halving; an even effective bit needs one halving.',
        code: 'if bit%2 == 1 { steps += 2; carry = 1 } else { steps++ }',
        x: 53,
        y: 47,
      },
      {
        id: 'finish',
        slot: 'turn',
        label: 'Pay the leading carry',
        value: 'The six-notch counter shows 000006 after the carry reaches the leading bit.',
        detail:
          'The verified answer is 6. A final carry makes leading 1 become binary 10, requiring one more halving.',
        code: 'return steps + carry',
        x: 86,
        y: 26,
      },
    ],
    probe: {
      room: 'an obsidian household odometer repair bench with four bit shutters and a carry marble',
      who: 'canonical Buffer turning the rightmost shutter',
      impossible:
        'One flipped low bit forces a brass marble to travel left without parsing the whole binary number.',
      means:
        'Scan bits from right to left with carry; odd effective bits cost increment and divide, even bits divide once.',
    },
  }),
};
