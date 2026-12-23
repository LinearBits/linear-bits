import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { build } from './localRemainingDepthRoomsBuilders';

export const remainingDepthRoomsAEPart2: Readonly<Record<string, DepthRoom>> = {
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
