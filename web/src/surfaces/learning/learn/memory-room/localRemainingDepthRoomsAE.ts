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
type Seed = Omit<DepthRoom, 'facts' | 'hotspots'> & Readonly<{ stages: readonly Stage[] }>;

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
    hotspots: stages.map(({ id, label, value, x, y, code }) => ({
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

export const remainingDepthRoomsAE: Readonly<Record<string, DepthRoom>> = {
  'prep-math-minimum-cost-to-set-cooking-time': build({
    roomId: 'math-minimum-cost-to-set-cooking-time-depth-v3-2026-10-27',
    canonicalName: 'Minimum Cost to Set Cooking Time',
    domain: 'Compare legal minute-second encodings',
    imagePath:
      '/assets/memory-scene-previews/math-minimum-cost-to-set-cooking-time-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'compare legal minute-second encodings',
    turn: 'Dex presses 7 then moves to 6 while the cost meter stops at six.',
    action: 'Dex presses 7 then moves to 6 while the cost meter stops at six.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value:
          'startAt=0, moveCost=1, pushCost=2, targetSeconds=76 → 6. The complete sample remains visible.',
        detail:
          'The same seventy-six seconds can be typed as 1:16 or 0:76, but the shorter-looking route is not automatically cheapest without finger cost.',
        code: 'if m<0 || m>99 || s<0 || s>99 { return 1<<30 }; var digits []int',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value: '1:16 uses digits 1,1,6 and costs 3+2+3=8; 0:76 uses digits 7,6 and costs 3+3=6.',
        detail:
          'Try both legal minute-second encodings; skip leading zeros and charge moveCost only when the finger changes key, then pushCost for every press.',
        code: 'if m>=10 { digits=append(digits,m/10) }; if m>0 { digits=append(digits,m%10) }; if len(digits)>0 || s>=10 { digits=append(digits,s/10) }; digits=append(digits,s%10); cost,pos:=0,startAt; for _,d:=range digits { if d!=pos { cost+=moveCost; pos=d }; cost+=pushCost }; return cost',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The minimum cost is 6.',
        detail: '1:16 uses digits 1,1,6 and costs 3+2+3=8; 0:76 uses digits 7,6 and costs 3+3=6.',
        code: 'm,s:=targetSeconds/60,targetSeconds%60; c1:=costOf(m,s); c2:=costOf(m-1,s+60); if c1<c2 { return c1 }; return c2',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'kitchen microwave with worn keypad',
      who: 'canonical LinearBits dex',
      impossible:
        'The same seventy-six seconds can be typed as 1:16 or 0:76, but the shorter-looking route is not automatically cheapest without finger cost.',
      means:
        'Try both legal minute-second encodings; skip leading zeros and charge moveCost only when the finger changes key, then pushCost for every press.',
    },
  }),
  'prep-math-minimum-moves-to-equal-array-elements': build({
    roomId: 'math-minimum-moves-to-equal-array-elements-depth-v3-2026-10-27',
    canonicalName: 'Minimum Moves to Equal Array Elements',
    domain: 'Sum excess above minimum',
    imagePath:
      '/assets/memory-scene-previews/math-minimum-moves-to-equal-array-elements-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'sum excess above minimum',
    turn: 'Bruno aligns the three stacks against the shortest stack’s height mark.',
    action: 'Bruno aligns the three stacks against the shortest stack’s height mark.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'nums=[3,1,4] → 5. The complete sample remains visible.',
        detail:
          'Raising two of three stacks per move seems to require simulation, but the relative gaps reveal the answer immediately.',
        code: 'mn,sum:=nums[0],0',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Total is8 and minimum is1; sum of differences (3-1)+(1-1)+(4-1)=5. Raising all but one stack five times reaches [6,6,6].',
        detail:
          'Adding one to all but one stack is equivalent to lowering that one relative to the others; total moves are sum(nums)-n*minimum.',
        code: 'for _,x:=range nums { sum+=x; if x<mn { mn=x } }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'Five legal moves suffice.',
        detail:
          'Total is8 and minimum is1; sum of differences (3-1)+(1-1)+(4-1)=5. Raising all but one stack five times reaches [6,6,6].',
        code: 'return sum-len(nums)*mn',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'coin counter with three uneven stacks',
      who: 'canonical LinearBits bruno',
      impossible:
        'Raising two of three stacks per move seems to require simulation, but the relative gaps reveal the answer immediately.',
      means:
        'Adding one to all but one stack is equivalent to lowering that one relative to the others; total moves are sum(nums)-n*minimum.',
    },
  }),
  'prep-math-multiply-string-numbers': build({
    roomId: 'math-multiply-string-numbers-depth-v3-2026-10-27',
    canonicalName: 'Multiply String Numbers',
    domain: 'Digit-pair place-value slots',
    imagePath: '/assets/memory-scene-previews/math-multiply-string-numbers-depth-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'string iteration',
        action: 'Buffer carries a digit tile beside the product slots.',
      },
    ],
    mode: 'digit-pair place-value slots',
    turn: 'Ness drops the 5×4 marble bundle into the rightmost slot and lifts its carry bead left.',
    action:
      'Ness drops the 5×4 marble bundle into the rightmost slot and lifts its carry bead left.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'num1="25", num2="34" → "850". The complete sample remains visible.',
        detail:
          'The product is larger than either string, but each local digit pair fits into two adjacent place-value slots.',
        code: 'if num1=="0" || num2=="0" { return "0" }; m,n:=len(num1),len(num2); result:=make([]int,m+n)',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Digit pairs fill four slots: 5×4=20→0020; 5×3 adds15→0170; 2×4 adds8→0250; 2×3 adds6→0850. Trim leading zero.',
        detail:
          'For digits at i and j, add their product into result positions i+j+1 and carry into i+j; skip leading zeros but return "0" for an all-zero result.',
        code: "for i:=m-1;i>=0;i-- { for j:=n-1;j>=0;j-- { mul:=int(num1[i]-'0')*int(num2[j]-'0'); sum:=mul+result[i+j+1]; result[i+j+1]=sum%10; result[i+j]+=sum/10 } }",
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The result strip reads 850.',
        detail:
          'Digit pairs fill four slots: 5×4=20→0020; 5×3 adds15→0170; 2×4 adds8→0250; 2×3 adds6→0850. Trim leading zero.',
        code: "start:=0; for start<len(result)-1 && result[start]==0 { start++ }; var out strings.Builder; for ;start<len(result);start++ { out.WriteByte(byte('0'+result[start])) }; return out.String()",
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'marble-order packing table with four result slots',
      who: 'canonical LinearBits ness',
      impossible:
        'The product is larger than either string, but each local digit pair fits into two adjacent place-value slots.',
      means:
        'For digits at i and j, add their product into result positions i+j+1 and carry into i+j; skip leading zeros but return "0" for an all-zero result.',
    },
  }),
  'prep-math-next-greater-element-iii': build({
    roomId: 'math-next-greater-element-iii-depth-v3-2026-10-27',
    canonicalName: 'Next Greater Element III',
    domain: 'Next lexicographic digit permutation',
    imagePath: '/assets/memory-scene-previews/math-next-greater-element-iii-leo-v7-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'next lexicographic digit permutation',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'mutable digit buffer',
        action:
          'Buffer holds the six-digit 534976 strip while Leo swaps the pivot and reverses the suffix.',
      },
    ],
    turn: 'Leo swaps pivot tile 4 with tile 6 and reverses the remaining suffix.',
    action: 'Leo swaps pivot tile 4 with tile 6 and reverses the remaining suffix.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'n=534976 → 536479. The complete sample remains visible.',
        detail:
          'The six tiles can make many larger numbers, but only one is the immediate next arrangement.',
        code: 's:=[]byte(strconv.Itoa(n)); k:=len(s); i:=k-2',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Scan from right: pivot digit4 at index2 is smaller than9; swap with rightmost greater digit6, getting536974; reverse suffix 974 to479, yielding536479.',
        detail:
          'Find the rightmost ascending pivot, swap with the rightmost larger suffix digit, reverse descending suffix, then reject results above 32-bit signed maximum.',
        code: 'for i>=0 && s[i]>=s[i+1] { i-- }; if i<0 { return -1 }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The next greater valid number is 536479.',
        detail:
          'Scan from right: pivot digit4 at index2 is smaller than9; swap with rightmost greater digit6, getting536974; reverse suffix 974 to479, yielding536479.',
        code: 'j:=k-1; for s[j]<=s[i] { j-- }; s[i],s[j]=s[j],s[i]; for l,r:=i+1,k-1;l<r;l,r=l+1,r-1 { s[l],s[r]=s[r],s[l] }; val,_:=strconv.Atoi(string(s)); if val>math.MaxInt32 { return -1 }; return val',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'safe-lock table with six digit tiles',
      who: 'canonical LinearBits leo',
      impossible:
        'The six tiles can make many larger numbers, but only one is the immediate next arrangement.',
      means:
        'Find the rightmost ascending pivot, swap with the rightmost larger suffix digit, reverse descending suffix, then reject results above 32-bit signed maximum.',
    },
  }),
  'prep-math-power-x-of-y': build({
    roomId: 'math-power-x-of-y-depth-v3-2026-10-27',
    canonicalName: 'Power X of Y',
    domain: 'Exponentiation by squaring',
    imagePath: '/assets/memory-scene-previews/math-power-x-of-y-depth-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'exponentiation by squaring',
    turn: 'Dex slides the 256-layer bundle into the press beside earlier 2 and 16 bundles; the result window settles at 8192.',
    action: 'Dex slides the 256-layer bundle into the brass press while 4 and 64 remain unused.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Set the exponent dial',
        value: 'Base 2 starts beside a brass dial set to exponent 13.',
        detail: 'Destiny keeps the negative-exponent token in a separate hatch.',
        code: 'if exp < 0 { return 0 }; result := 1',
        x: 42,
        y: 53,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Join only selected bundles',
        value: 'Dex takes 2, 16, and 256 while 4 and 64 stay on the floor.',
        detail: 'Each loop tests the low exponent bit, squares the base, then shifts the exponent.',
        code: 'if exp&1 == 1 { result *= base }; base *= base; exp >>= 1',
        x: 68,
        y: 42,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Read the finished press',
        value: 'Two to the thirteenth power is 8192.',
        detail: 'The selected factors multiply to 8192; one dark rug stripe marks this Easy room.',
        code: 'return result',
        x: 73,
        y: 52,
      },
    ],
    probe: {
      room: 'a paper-folding workshop with a brass 13 dial, a counting press, and one striped neutral floor rug',
      who: 'canonical LinearBits dex',
      impossible:
        'The 13 dial produces 8192 while only the 2-, 16-, and 256-layer bundles enter the press.',
      means:
        'Square the base each turn and halve the exponent; multiply the running result only when the current exponent bit is one.',
    },
  }),
  'prep-math-prime-number': build({
    roomId: 'math-prime-number-depth-v3-2026-10-27',
    canonicalName: 'Prime Number',
    domain: 'Test divisors only to square root',
    imagePath: '/assets/memory-scene-previews/math-prime-number-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'test divisors only to square root',
    turn: 'Ness lifts the extra cookie from a failed rectangular arrangement of ninety-seven.',
    action: 'Ness lifts the extra cookie from a failed rectangular arrangement of ninety-seven.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'n=97 → true; n=91 → false. The complete sample remains visible.',
        detail:
          'Ninety-seven cookies refuse every nontrivial rectangular tray even though ninety-one fills a 7×13 tray.',
        code: 'if n<2 { return false }; if n%2==0 { return n==2 }',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'For97, trial divisors3,5,7,9 leave remainders1,2,6,7; 11²>97 stops. For91, divisor7 gives 91=7×13 and false.',
        detail:
          'After handling numbers below two and even numbers, test odd divisors while d*d<=n; a larger factor would have a smaller partner.',
        code: 'for i:=3;i*i<=n;i+=2 { if n%i==0 { return false } }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'Ninety-seven is prime; ninety-one is composite.',
        detail:
          'For97, trial divisors3,5,7,9 leave remainders1,2,6,7; 11²>97 stops. For91, divisor7 gives 91=7×13 and false.',
        code: 'return true',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'cookie bakery with rectangular trays',
      who: 'canonical LinearBits ness',
      impossible:
        'Ninety-seven cookies refuse every nontrivial rectangular tray even though ninety-one fills a 7×13 tray.',
      means:
        'After handling numbers below two and even numbers, test odd divisors while d*d<=n; a larger factor would have a smaller partner.',
    },
  }),
  'prep-math-random-number': build({
    roomId: 'math-random-number-depth-v3-2026-10-27',
    canonicalName: 'Random Number',
    domain: 'Seeded inclusive uniform interval',
    imagePath: '/assets/memory-scene-previews/math-random-number-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'seeded inclusive uniform interval',
    turn: 'Bruno swaps the endpoint tags and rolls the seeded die to face six.',
    action: 'Bruno swaps the endpoint tags and rolls the seeded die to face six.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value:
          'minVal=6, maxVal=1, seed=42 → 6 for this seed. The complete sample remains visible.',
        detail:
          'The endpoint cards arrive backward, yet the die must still have six equally likely faces.',
        code: 'rng:=rand.New(rand.NewSource(seed))',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value: 'Swap endpoints to1 and6; width6; a Go RNG with seed42 draws Intn(6)=5, so 1+5=6.',
        detail:
          'Normalize the endpoints, draw one uniformly from width maxVal-minVal+1, then add the lower bound; a fixed seed replays this example.',
        code: 'if minVal>maxVal { minVal,maxVal=maxVal,minVal }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'Seed 42 replays a roll of 6 in the inclusive interval 1..6.',
        detail: 'Swap endpoints to1 and6; width6; a Go RNG with seed42 draws Intn(6)=5, so 1+5=6.',
        code: 'return minVal+rng.Intn(maxVal-minVal+1)',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'board-game table with a six-faced die',
      who: 'canonical LinearBits bruno',
      impossible:
        'The endpoint cards arrive backward, yet the die must still have six equally likely faces.',
      means:
        'Normalize the endpoints, draw one uniformly from width maxVal-minVal+1, then add the lower bound; a fixed seed replays this example.',
    },
  }),
  'prep-math-random-number-not-in-array': build({
    roomId: 'math-random-number-not-in-array-depth-v3-2026-10-27',
    canonicalName: 'Random Number Not in Array',
    domain: 'Uniform rank among unblocked values',
    imagePath:
      '/assets/memory-scene-previews/math-random-number-not-in-array-leo-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'uniform rank among unblocked values',
    turn: 'Leo counts the fifth free compartment and rests his finger on number six.',
    action: 'Leo counts the fifth free compartment and rests his finger on number six.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value:
          'maxVal=9, blocked=[2,5,5,7,12], seed=2 → 6 for this seed. The complete sample remains visible.',
        detail:
          'A repeated blocked ticket and an out-of-range ticket must not remove extra raffle choices.',
        code: 'blockedSet:=make(map[int]bool,len(blocked)); for _,v:=range blocked { if v>=0&&v<=maxVal { blockedSet[v]=true } }',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Valid blocked set is {2,5,7}; seven values remain. Seed2 draws free rank k=4 (zero-based); free walk 0,1,3,4,6 lands on6.',
        detail:
          'Deduplicate in-range blocked values, draw a uniform rank over available values, then scan free values until that rank reaches zero.',
        code: 'available:=maxVal+1-len(blockedSet); if available<=0 { return -1 }; rng:=rand.New(rand.NewSource(seed)); k:=rng.Intn(available)',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'Seed 2 selects number 6 from seven allowed values.',
        detail:
          'Valid blocked set is {2,5,7}; seven values remain. Seed2 draws free rank k=4 (zero-based); free walk 0,1,3,4,6 lands on6.',
        code: 'for v:=0;v<=maxVal;v++ { if blockedSet[v] { continue }; if k==0 { return v }; k-- }; return -1',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'carnival raffle shelf with ten compartments',
      who: 'canonical LinearBits leo',
      impossible:
        'A repeated blocked ticket and an out-of-range ticket must not remove extra raffle choices.',
      means:
        'Deduplicate in-range blocked values, draw a uniform rank over available values, then scan free values until that rank reaches zero.',
    },
  }),
  'prep-math-reverse-number': build({
    roomId: 'math-reverse-number-depth-v3-2026-10-27',
    canonicalName: 'Reverse Number',
    domain: 'Pop decimal digits into reverse',
    imagePath: '/assets/memory-scene-previews/math-reverse-number-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'pop decimal digits into reverse',
    turn: 'Bruno lifts the zero car from the train’s tail and begins the reverse train.',
    action: 'Bruno lifts the zero car from the train’s tail and begins the reverse train.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'n=4730 → 374. The complete sample remains visible.',
        detail:
          'The reversed train starts with a zero car, but numeric value discards a leading zero.',
        code: 'neg:=n<0; if neg { n=-n }; rev:=0',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Pop 0→rev0,n473; pop3→rev3,n47; pop7→rev37,n4; pop4→rev374,n0. Leading zero vanishes.',
        detail:
          'Repeatedly pop the last decimal digit with %10 and append to rev with rev*10+digit; restore sign afterward.',
        code: 'for n>0 { rev=rev*10+n%10; n/=10 }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The reversed number is 374.',
        detail:
          'Pop 0→rev0,n473; pop3→rev3,n47; pop7→rev37,n4; pop4→rev374,n0. Leading zero vanishes.',
        code: 'if neg { return -rev }; return rev',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'model train turntable with digit cars',
      who: 'canonical LinearBits bruno',
      impossible:
        'The reversed train starts with a zero car, but numeric value discards a leading zero.',
      means:
        'Repeatedly pop the last decimal digit with %10 and append to rev with rev*10+digit; restore sign afterward.',
    },
  }),
  'prep-math-square-root': build({
    roomId: 'math-square-root-depth-v3-2026-10-27',
    canonicalName: 'Square Root',
    domain: 'Binary search floor square root',
    imagePath: '/assets/memory-scene-previews/math-square-root-depth-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'binary search floor square root',
    turn: 'Ness slides two leftover tiles beside the complete five-by-five square.',
    action: 'Ness slides two leftover tiles beside the complete five-by-five square.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'x=27 → 5. The complete sample remains visible.',
        detail:
          'Twenty-seven tiles fill a five-by-five square with two spare, but cannot fill a six-by-six square.',
        code: 'if x<2 { return x }; lo,hi,ans:=1,x/2,1',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Try midpoint7 too large (7>27/7); midpoint3 fits; midpoint5 fits; midpoint6 too large, so the last valid side is5. 5²=25≤27<36=6².',
        detail:
          'Binary-search candidates and compare mid with x/mid to avoid multiplication overflow; save the largest fitting midpoint.',
        code: 'for lo<=hi { mid:=lo+(hi-lo)/2; if mid<=x/mid { ans=mid; lo=mid+1 } else { hi=mid-1 } }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The integer square root of 27 is 5.',
        detail:
          'Try midpoint7 too large (7>27/7); midpoint3 fits; midpoint5 fits; midpoint6 too large, so the last valid side is5. 5²=25≤27<36=6².',
        code: 'return ans',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'floor-tile shop with twenty-seven ceramic squares',
      who: 'canonical LinearBits ness',
      impossible:
        'Twenty-seven tiles fill a five-by-five square with two spare, but cannot fill a six-by-six square.',
      means:
        'Binary-search candidates and compare mid with x/mid to avoid multiplication overflow; save the largest fitting midpoint.',
    },
  }),
  'prep-math-sum-of-digits': build({
    roomId: 'math-sum-of-digits-depth-v3-2026-10-27',
    canonicalName: 'Sum of Digits',
    domain: 'Peel sign then add decimal digits',
    imagePath: '/assets/memory-scene-previews/math-sum-of-digits-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'peel sign then add decimal digits',
    turn: 'Dex peels the minus sticker and drops the final 7 coin into the bowl.',
    action: 'Dex peels the minus sticker and drops the final 7 coin into the bowl.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'n=-4907 → 20. The complete sample remains visible.',
        detail:
          'The red minus sticker changes the whole number’s sign but contributes no digit to the sum.',
        code: 'if n<0 { n=-n }; sum:=0',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value: 'Ignore minus sticker; pop digits7,0,9,4 with running sums7,7,16,20.',
        detail:
          'Remove the sign, repeatedly take n%10 and divide by10, adding each decimal digit once.',
        code: 'for n>0 { sum+=n%10; n/=10 }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The four digits sum to 20.',
        detail: 'Ignore minus sticker; pop digits7,0,9,4 with running sums7,7,16,20.',
        code: 'return sum',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'coin-counting desk with digit coins',
      who: 'canonical LinearBits dex',
      impossible:
        'The red minus sticker changes the whole number’s sign but contributes no digit to the sum.',
      means:
        'Remove the sign, repeatedly take n%10 and divide by10, adding each decimal digit once.',
    },
  }),
};
