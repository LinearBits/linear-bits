import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { build } from './localRemainingDepthRoomsBuilders';

export const remainingDepthRoomsADPart2: Readonly<Record<string, DepthRoom>> = {
  'prep-math-is-palindromic-number': build({
    roomId: 'math-is-palindromic-number-depth-v3-2026-10-27',
    canonicalName: 'Is Palindromic Number',
    domain: 'Reverse only half the digits',
    imagePath: '/assets/memory-scene-previews/math-is-palindromic-number-leo-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'reverse only half the digits',
    turn: 'Leo peels the center 3 into the mirror’s hinge and compares 12 to 12.',
    action: 'Leo peels the center 3 into the mirror’s hinge and compares 12 to 12.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'n=12321 → true. The complete sample remains visible.',
        detail: 'The middle 3 has no partner, yet both sides of 12321 still mirror each other.',
        code: 'if n<0 || (n%10==0 && n!=0) { return false }; rev:=0',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Peel right digits: rev1,n1232; rev12,n123; rev123,n12. The halves match after dropping middle digit: 12==123/10.',
        detail:
          'Reverse digits from the right until reversed half meets or exceeds the remaining half; compare halves, dropping the center digit when length is odd.',
        code: 'for n>rev { rev=rev*10+n%10; n/=10 }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The door number 12321 is palindromic.',
        detail:
          'Peel right digits: rev1,n1232; rev12,n123; rev123,n12. The halves match after dropping middle digit: 12==123/10.',
        code: 'return n==rev || n==rev/10',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'old hotel door with brass room-number plate',
      who: 'canonical LinearBits leo',
      impossible: 'The middle 3 has no partner, yet both sides of 12321 still mirror each other.',
      means:
        'Reverse digits from the right until reversed half meets or exceeds the remaining half; compare halves, dropping the center digit when length is odd.',
    },
  }),
  'prep-math-is-strobogrammatic-number': build({
    roomId: 'math-is-strobogrammatic-number-depth-v3-2026-10-27',
    canonicalName: 'Is Strobogrammatic Number',
    domain: 'Rotate paired digits by 180 degrees',
    imagePath:
      '/assets/memory-scene-previews/math-is-strobogrammatic-number-depth-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'rotate paired digits by 180 degrees',
    turn: 'Dex rotates the brass-pivoted card and finds the same five digits facing back.',
    action: 'Dex rotates the brass-pivoted card and finds the same five digits facing back.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 's="16891" → true. The complete sample remains visible.',
        detail: 'The digits change orientation and order, yet the whole card still reads the same.',
        code: "pairs:=map[byte]byte{'0':'0','1':'1','6':'9','8':'8','9':'6'}; lo,hi:=0,len(s)-1",
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Outer 1 maps to1; inner 6 maps to9; center 8 maps to8. Rotating the reversed card still reads 16891.',
        detail:
          'Compare inward pairs using only valid 180-degree digit mappings 0↔0,1↔1,6↔9,8↔8,9↔6.',
        code: 'mapped,ok:=pairs[s[lo]]; if !ok || mapped!=s[hi] { return false }; lo++;hi--',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: '16891 remains unchanged under half-turn.',
        detail:
          'Outer 1 maps to1; inner 6 maps to9; center 8 maps to8. Rotating the reversed card still reads 16891.',
        code: 'for lo<=hi { /* compare rotating pair */ }; return true',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'stationery shop with pivoting number card',
      who: 'canonical LinearBits dex',
      impossible:
        'The digits change orientation and order, yet the whole card still reads the same.',
      means: 'Compare inward pairs using only valid 180-degree digit mappings 0↔0,1↔1,6↔9,8↔8,9↔6.',
    },
  }),
  'prep-math-k-closest-points-to-origin': build({
    roomId: 'math-k-closest-points-to-origin-depth-v3-2026-10-27',
    canonicalName: 'K Closest Points to Origin',
    domain: 'Rank by squared Euclidean distance',
    imagePath:
      '/assets/memory-scene-previews/math-k-closest-points-to-origin-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'rank by squared euclidean distance',
    turn: 'Bruno gives a thumbs-up after A and C enter the two-place rescue tray.',
    action: 'Bruno gives a thumbs-up after A and C enter the two-place rescue tray.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'A(3,3), B(5,−1), and C(−2,4) are mapped; the rescue tray has two places.',
        detail: 'Plaques show squared distances 18, 26, and 20 beside the three figures.',
        code: 'points:=[][]int{{3,3},{5,-1},{-2,4}}; k:=2',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Squared distances are 18 for (3,3), 26 for (5,-1), and 20 for (-2,4); sort 18,20,26 and keep first two.',
        detail: 'Compare x²+y²; square roots preserve distance order and are unnecessary.',
        code: 'distance:=func(p []int)int{return p[0]*p[0]+p[1]*p[1]}; sort.Slice(points,func(i,j int)bool{return distance(points[i])<distance(points[j])})',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The selected pair is (3,3) and (-2,4).',
        detail:
          'Squared distances are 18 for (3,3), 26 for (5,-1), and 20 for (-2,4); sort 18,20,26 and keep first two.',
        code: 'return points[:k]',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'town-square rescue coordinate map',
      who: 'canonical LinearBits bruno',
      impossible:
        'The visually farther vertical marker may still be closer in squared distance than the rightward marker.',
      means: 'Compare x²+y²; square roots preserve distance order and are unnecessary.',
    },
  }),
  'prep-math-log-two': build({
    roomId: 'math-log-two-depth-v3-2026-10-27',
    canonicalName: 'Log Two',
    domain: 'Count halving cuts to one',
    imagePath: '/assets/memory-scene-previews/math-log-two-depth-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'count halving cuts to one',
    turn: 'Ness makes the fifth cut and leaves one card on the felt.',
    action: 'Ness makes the fifth cut and leaves one card on the felt.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'The felt holds piles labeled 37,18,9,4,2,1 and five cut arrows.',
        detail: 'A separate hatch shows n=0 as invalid before any halving begins.',
        code: 'if n<=0 { return -1 }; bits:=0',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value: '37→18→9→4→2→1 takes five integer halvings; floor(log2 37)=5.',
        detail:
          'Repeated integer division by two counts how many powers of two fit before n reaches one.',
        code: 'for n>1 { n>>=1; bits++ }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The integer base-two logarithm of 37 is 5.',
        detail: '37→18→9→4→2→1 takes five integer halvings; floor(log2 37)=5.',
        code: 'return bits',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'card table with a thirty-seven-card deck',
      who: 'canonical LinearBits ness',
      impossible:
        'Five cuts reduce thirty-seven cards to one even though thirty-seven is not a power of two.',
      means:
        'Repeated integer division by two counts how many powers of two fit before n reaches one.',
    },
  }),
  'prep-math-maximum-split-of-positive-even-integers': build({
    roomId: 'math-maximum-split-of-positive-even-integers-depth-v3-2026-10-27',
    canonicalName: 'Maximum Split of Positive Even Integers',
    domain: 'Greedy distinct even bags',
    imagePath:
      '/assets/memory-scene-previews/math-maximum-split-of-positive-even-integers-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'greedy distinct even bags',
    turn: "Leo smiles at four distinct even bags instead of the valid two-bag split; Destiny's next ten-marble bag cannot fit the eight marbles left.",
    action: 'Leo secures the final sixteen-marble bag in the larger four-bag yield.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value:
          'A tray holds 28 marbles; one alternative uses 10 and 18, while Leo works with distinct even sacks.',
        detail:
          'A valid 10+18 split yields only two distinct bags; the chosen 2+4+6+16 split yields four from the same twenty-eight marbles.',
        code: 'if finalSum%2!=0 { return []int64{} }; cur,sum:=int64(2),int64(0); res:=[]int64{}',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Take 2,4,6,8 summing20; next 10 would exceed28, so put leftover8 into the last bag to make16.',
        detail:
          'Take the smallest unused positive even values first. The next ten-marble candidate exceeds the eight remaining; Destiny waits behind that guarded exit.',
        code: 'for sum+cur<=finalSum { res=append(res,cur); sum+=cur; cur+=2 }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The four bags contain 2,4,6,16 marbles.',
        detail:
          'Take 2,4,6,8 summing20; next 10 exceeds the eight left, so the last bag grows from eight to sixteen and four distinct bags remain.',
        code: 'res[len(res)-1]+=finalSum-sum; return res',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'a marble-packing worktable with four chosen linen bags, a two-bag alternative, and one subordinate boarded exit door',
      who: 'canonical blond Leo in huge round glasses, olive jacket, and oversized boots',
      impossible:
        'The next ten-marble candidate is blocked by only eight remaining, yet four distinct bags still use all twenty-eight marbles.',
      means:
        'Take the smallest unused positive even values first, then add the leftover even amount to the last chosen value.',
    },
  }),
  'prep-math-maximum-swap': build({
    roomId: 'math-maximum-swap-depth-v3-2026-10-27',
    canonicalName: 'Maximum Swap',
    domain: 'Swap earliest improvable digit with rightmost best',
    imagePath: '/assets/memory-scene-previews/math-maximum-swap-depth-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'swap earliest improvable digit with rightmost best',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'mutable digit buffer',
        action: 'Buffer holds the five-digit 98368 strip while Dex swaps the rightmost 8 with 3.',
      },
    ],
    turn: 'Dex chooses the rightmost 8 over 3 while Destiny offers the weaker later 6 from the guarded safe.',
    action: 'Dex exchanges the 3 tile with the larger rightmost 8 once and returns 98863.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'The five input tiles read 98368; Buffer steadies the original strip.',
        detail: 'Dex holds the 3 and the rightmost 8 while Destiny offers a later 6.',
        code: 's:=[]byte(strconv.Itoa(num)); last:=[10]int{}',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Young Dex delights in choosing the rightmost larger 8 over 3 at position 2; one swap gives 98863 and closes the latch.',
        detail:
          'For each position from left, seek the largest digit with a later occurrence and swap once; use the rightmost occurrence for maximum suffix.',
        code: "for i,c:=range s { last[c-'0']=i }; for i,c:=range s { for d:=9;d>int(c-'0');d-- { if last[d]>i { s[i],s[last[d]]=s[last[d]],s[i]; val,_:=strconv.Atoi(string(s)); return val } } }",
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The new number is 98863.',
        detail:
          'Record last occurrence of digit8 at position4. Scanning left, position2 has digit3 and can swap with that rightmost 8, giving 98863.',
        code: 'val,_:=strconv.Atoi(string(s)); return val',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'safe-lock table with five number tiles',
      who: 'canonical LinearBits dex',
      impossible:
        'Destiny offers the later 6, but Dex chooses the farther 8 to maximize the earliest improvable position.',
      means:
        'For each position from left, seek the largest digit with a later occurrence and swap once; use the rightmost occurrence for maximum suffix.',
    },
  }),
};
