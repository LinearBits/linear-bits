import type { DepthRoom } from './localAuthorBeastDepthRooms';

type Stage = Readonly<{
  id: string;
  slot: 'data' | 'anchor' | 'turn';
  label: string;
  value: string;
  detail: string;
  code: string;
  hotspot: string;
  visual: string;
  x: number;
  y: number;
}>;

type RoomInput = Readonly<{
  roomId: string;
  canonicalName: string;
  domain: string;
  imagePath: string;
  turn: string;
  performer: DepthRoom['performer'];
  mode: string;
  action: string;
  stages: readonly [Stage, Stage, Stage];
  probe: DepthRoom['probe'];
}>;

function depthRoom(input: RoomInput): DepthRoom {
  return {
    roomId: input.roomId,
    canonicalName: input.canonicalName,
    domain: input.domain,
    imagePath: input.imagePath,
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: input.turn,
    performer: input.performer,
    mode: input.mode,
    action: input.action,
    facts: input.stages.map(({ id, slot, label, value, detail, code }) => ({
      id,
      slot,
      label,
      value,
      detail,
      code,
    })),
    hotspots: input.stages.map(({ id, hotspot, visual, x, y, code }) => ({
      id,
      label: hotspot,
      x,
      y,
      detail: visual,
      characterId: input.performer,
      factId: id,
      placement: 'authored' as const,
      code,
    })),
    probe: input.probe,
  };
}

export const remainingDepthRoomsC: Readonly<Record<string, DepthRoom>> = {
  'interval-scheduling': depthRoom({
    roomId: 'free-interval-scheduling-depth-v3-2026-10-27',
    canonicalName: 'Interval Scheduling',
    domain: 'Greedy',
    imagePath: '/assets/memory-scene-previews/free-interval-scheduling-depth-v5-2026-10-29.png',
    turn: 'Ben chooses the band ending at 4 over an overlapping band ending at 6, grins at the free space, and lets later accepted bands touch without overlap.',
    performer: 'ben',
    mode: 'earliest-finish greedy selection',
    action:
      'Round Ben accepts the earliest-finish band, rejects the overlapping alternative, and celebrates the remaining free rail.',
    stages: [
      {
        id: 'sort-finish',
        slot: 'data',
        label: 'Order by finish',
        value: 'The earliest finishing band gets first claim on the shared rail.',
        detail: 'Sort by end, then start for the specified tie order; duration is not the key.',
        code: 'sort.Slice(intervals,func(i,j int)bool{ if intervals[i][1]!=intervals[j][1] { return intervals[i][1]<intervals[j][1] }; return intervals[i][0]<intervals[j][0] })',
        hotspot: 'Finish-sorted paper bands',
        visual: 'The rack labels read finish pegs 4,5,6,7,8,9 from left to right.',
        x: 21,
        y: 50,
      },
      {
        id: 'accept',
        slot: 'anchor',
        label: 'Accept the first compatible start',
        value: 'A band fits only when its start is at least the last accepted finish.',
        detail: '[1,4] is chosen; [3,5] overlaps and waits in the reject tray; [5,7] can follow.',
        code: 'lastEnd:=math.MinInt; for _,iv:=range intervals { if iv[0]>=lastEnd { ans=append(ans,iv); lastEnd=iv[1] } }',
        hotspot: 'One accepted band',
        visual: 'Ben checks the next start notch against the finish notch of the accepted row.',
        x: 51,
        y: 48,
      },
      {
        id: 'touch',
        slot: 'turn',
        label: 'A touching start is compatible',
        value: 'Endpoint sharing does not consume another booking slot.',
        detail: 'For [1,4],[3,5],[0,6],[5,7],[3,8],[8,9], return [[1,4],[5,7],[8,9]].',
        code: 'if iv[0]>=lastEnd { ans=append(ans,iv); lastEnd=iv[1] }',
        hotspot: 'The touching final row',
        visual: 'The last paper band begins exactly at the previous finish peg.',
        x: 80,
        y: 59,
      },
    ],
    probe: {
      room: 'a community booking alcove with a finish-sorted rack, accepted rail, and reject tray',
      who: 'canonical round child detective Ben in a blue zip hoodie with yellow crest, black shorts, sneakers, and his pink donut',
      impossible:
        'one band is rejected for overlap while another whose start touches the accepted finish is kept',
      means:
        'sort by finish and accept each interval whose start is at least the last accepted end',
    },
  }),
  'three-sum-core': depthRoom({
    roomId: 'free-three-sum-depth-v3-2026-10-27',
    canonicalName: '3Sum',
    domain: 'Sorting and Two Pointers',
    imagePath: '/assets/memory-scene-previews/free-three-sum-depth-v6-rug-2026-10-29.png',
    turn: 'Leo pins one debt envelope and draws the two end sliders inward until two more envelopes balance it, then files only one copy of that triplet.',
    performer: 'leo',
    mode: 'sorted fixed value and inward two-pointer scan with duplicate skipping',
    action: 'Leo advances the two brass sliders around one fixed envelope.',
    stages: [
      {
        id: 'sort',
        slot: 'data',
        label: 'Order signed values',
        value: 'All debt and credit envelopes lie on one increasing rail.',
        detail: 'Sorting gives each fixed value a low and high partner to scan.',
        code: 'sort.Ints(nums); ans:=[][]int{}',
        hotspot: 'Sorted envelope rail',
        visual: 'Debit envelopes lead toward credit envelopes along the left rail.',
        x: 19,
        y: 48,
      },
      {
        id: 'scan',
        slot: 'anchor',
        label: 'Pin one, move two',
        value:
          'Move the low slider right if the sum is too small, or the high slider left if too large.',
        detail: 'For fixed -1, both (-1,2) and (0,1) can bring the balance to zero.',
        code: 'for i:=0;i<len(nums)-2;i++ { if i>0&&nums[i]==nums[i-1] { continue }; l,r:=i+1,len(nums)-1; for l<r { sum:=nums[i]+nums[l]+nums[r]; if sum<0 { l++ } else if sum>0 { r-- } else { ans=append(ans,[]int{nums[i],nums[l],nums[r]}); l++; r-- } } }',
        hotspot: 'Pinned envelope and two sliders',
        visual: 'Leo compares two moving envelopes against one fixed debt envelope on the scale.',
        x: 51,
        y: 46,
      },
      {
        id: 'unique',
        slot: 'turn',
        label: 'File each triplet once',
        value: 'Identical fixed values or partner values must not produce duplicate answers.',
        detail: '[-1,0,1,2,-1,-4] yields [[-1,-1,2],[-1,0,1]]; four zeroes yield one zero triplet.',
        code: 'for l<r&&nums[l]==nums[l-1] { l++ }; for l<r&&nums[r]==nums[r+1] { r-- }; return ans',
        hotspot: 'One-copy finished tray',
        visual: 'A stop gate keeps duplicate envelope triplets out of the finished tray.',
        x: 81,
        y: 48,
      },
    ],
    probe: {
      room: 'a household budget workshop with signed envelopes, two brass sliders, a balance, and a one-copy tray',
      who: 'canonical short child inventor Leo with black hair, round glasses, an olive jacket, and oversized black boots',
      impossible: 'three envelopes balance while repeated copies cannot enter the answer tray',
      means: 'sort the values, fix one index, scan with two pointers, and skip duplicate values',
    },
  }),
  'merge-intervals-core': depthRoom({
    roomId: 'free-merge-intervals-depth-v3-2026-10-27',
    canonicalName: 'Merge Intervals',
    domain: 'Intervals',
    imagePath: '/assets/memory-scene-previews/free-merge-intervals-depth-v5-rug-2026-10-29.png',
    turn: 'Link sorts booking starts, then chooses the farther red end peg 5 over peg 4 while leaving the later green booking untouched.',
    performer: 'link',
    mode: 'sort by start and extend the last merged closed interval',
    action: 'Link reacts with relief and fastens the touching reservation at its farther end peg.',
    stages: [
      {
        id: 'sort-start',
        slot: 'data',
        label: 'Order booking starts',
        value: 'Reservations enter the day rail from their earliest start.',
        detail: 'After sorting, only the last merged ribbon needs comparison.',
        code: 'sort.Slice(intervals,func(i,j int)bool{ if intervals[i][0]!=intervals[j][0] { return intervals[i][0]<intervals[j][0] }; return intervals[i][1]<intervals[j][1] })',
        hotspot: 'Start-sorted reservations',
        visual: 'Loose paper bookings are arranged by the peg where each begins.',
        x: 19,
        y: 48,
      },
      {
        id: 'fuse',
        slot: 'anchor',
        label: 'Fuse overlap or a shared endpoint',
        value: 'Closed intervals that touch at one endpoint form one continuous booking span.',
        detail: '[1,4] and [4,5] merge to [1,5]; equality at 4 must enter this branch.',
        code: 'last:=&ans[len(ans)-1]; if iv[0]<=(*last)[1] { if iv[1]>(*last)[1] { (*last)[1]=iv[1] } }',
        hotspot: 'Farther-end clasp',
        visual: 'Relieved Link chooses the farther red end peg 5 over the earlier end peg 4.',
        x: 65,
        y: 57,
      },
      {
        id: 'separate',
        slot: 'turn',
        label: 'Start a new span after a gap',
        value: 'A later booking stays separate when its start exceeds the current merged end.',
        detail: '[[1,4],[4,5],[8,10]] becomes [[1,5],[8,10]].',
        code: 'if iv[0]>(*last)[1] { ans=append(ans,iv) }',
        hotspot: 'Distinct far ribbon',
        visual: 'A later green ribbon remains apart from the longer fused span.',
        x: 85,
        y: 59,
      },
    ],
    probe: {
      room: 'a family hotel desk with start-sorted pegs 1, 4, 5, 8, 10, a choice of the shorter and farther booking ends, and a separate later booking',
      who: 'canonical boy maker Link with goggles, green jacket, and belt chains',
      impossible:
        'two bookings touching at peg 4 fuse when Link reacts and chooses the farther end peg 5, while the distant green booking stays separate',
      means:
        'sort by start, extend the last merged end when the new start is at most that end, otherwise append',
    },
  }),
  'powx-n-core': depthRoom({
    roomId: 'free-powx-n-depth-v3-2026-10-27',
    canonicalName: 'Pow(x, n)',
    domain: 'Math',
    imagePath: '/assets/memory-scene-previews/free-powx-n-depth-v4-rug-2026-10-29.png',
    turn: 'Dex flips a reciprocal recipe card, drops a selected factor into the product bowl, and folds the next factor sheet into its square.',
    performer: 'dex',
    mode: 'binary exponentiation by squaring',
    action: 'Dex selects one odd-bit factor before folding the factor sheet into its square.',
    stages: [
      {
        id: 'normalize',
        slot: 'data',
        label: 'Flip a negative power',
        value: 'A negative exponent uses the reciprocal base and a positive count.',
        detail: 'For 2^-3, invert 2 to 1/2 before processing three binary steps.',
        code: 'exp:=int64(n); if exp<0 { x=1/x; exp=-exp }; result:=1.0',
        hotspot: 'Reciprocal recipe cards',
        visual: 'Dex turns over the left paper card before the gear begins.',
        x: 17,
        y: 49,
      },
      {
        id: 'select',
        slot: 'anchor',
        label: 'Multiply only for a set bit',
        value: 'A lit odd gear tooth contributes the current factor to the result.',
        detail: 'For 2^10, select the factors 4 and 256; their product is 1024.',
        code: 'if exp&1==1 { result*=x }',
        hotspot: 'Odd-tooth product bowl',
        visual: 'One factor tile drops into the center bowl when the odd tooth engages.',
        x: 48,
        y: 48,
      },
      {
        id: 'square',
        slot: 'turn',
        label: 'Square, then halve the count',
        value: 'Each fold doubles the represented power while the remaining exponent halves.',
        detail: '2 becomes 4, then 16, then 256; 2^-3 returns 0.125.',
        code: 'x*=x; exp>>=1',
        hotspot: 'Squared paper grid',
        visual: 'A stamped factor sheet folds into its square beside a halved gear.',
        x: 78,
        y: 48,
      },
    ],
    probe: {
      room: 'a family recipe-scaling workshop with reciprocal cards, an odd-tooth gear, and square-folded factor sheets',
      who: 'canonical young code wizard Dex with violet yarn hair, round spectacles, and purple coat',
      impossible:
        'a few selected factor sheets produce a large power without a long chain of single multiplications',
      means:
        'invert for negative exponents, multiply on set bits, square the base, and halve the exponent',
    },
  }),
  'file-line-iterator-core': depthRoom({
    roomId: 'free-file-line-iterator-depth-v3-2026-10-27',
    canonicalName: 'File Line Iterator',
    domain: 'Streams and I/O',
    imagePath: '/assets/memory-scene-previews/free-file-line-iterator-depth-v5-rug-2026-10-29.png',
    turn: 'Buffer peeks twice at the same parked recipe strip without turning the spool, then lifts that strip to reveal a valid blank line waiting next.',
    performer: 'buffer',
    mode: 'one-line lookahead cache over a scanner',
    action: 'Buffer removes exactly one cached paper line from the viewing window.',
    stages: [
      {
        id: 'park',
        slot: 'data',
        label: 'Park exactly one line',
        value: 'The first peek scans only until one line rests in the viewing window.',
        detail: 'The cached flag records presence even if the scanned line text is empty.',
        code: 'if it.cached { return true }; if it.scanner.Scan() { it.line=it.scanner.Text(); it.cached=true; return true }; return false',
        hotspot: 'One-line viewing window',
        visual: 'A single strip from the file spool waits under glass.',
        x: 22,
        y: 49,
      },
      {
        id: 'peek',
        slot: 'anchor',
        label: 'A second peek does not advance',
        value: 'Repeated hasNext calls observe the same parked line.',
        detail: 'For alpha, beta, gamma, two peeks before next must still return alpha.',
        code: 'if it.cached { return true }',
        hotspot: 'Locked feed wheel',
        visual:
          'Buffer looks again while the same line stays in place and the spool remains locked.',
        x: 50,
        y: 48,
      },
      {
        id: 'consume',
        slot: 'turn',
        label: 'Consume, then clear the cache',
        value: 'Next returns one line without a newline and unlocks the following scan.',
        detail:
          'The file "alpha\\n\\nbeta" yields ["alpha","","beta"]; the blank middle line is not EOF.',
        code: 'if !it.hasNext() { return "",false }; line:=it.line; it.cached=false; return line,true',
        hotspot: 'Lifted strip and blank successor',
        visual: 'One paper line leaves the window; a white blank strip remains a valid next line.',
        x: 80,
        y: 48,
      },
    ],
    probe: {
      room: 'a family kitchen file-reader with a paper spool, covered viewing window, and locked feed wheel',
      who: 'canonical old green tortoise Buffer with round glasses and a gray buffering cap',
      impossible:
        'two peeks leave the same strip in place and an empty strip still counts as a line',
      means:
        'cache one successful scan, leave it parked across repeated hasNext calls, and clear the cache only on next',
    },
  }),
};
