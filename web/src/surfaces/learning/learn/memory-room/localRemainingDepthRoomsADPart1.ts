import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { build } from './localRemainingDepthRoomsBuilders';

export const remainingDepthRoomsADPart1: Readonly<Record<string, DepthRoom>> = {
  'prep-math-find-single-number': build({
    roomId: 'math-find-single-number-depth-v3-2026-10-27',
    canonicalName: 'Find Single Number',
    domain: 'XOR duplicate cancellation',
    imagePath: '/assets/memory-scene-previews/math-find-single-number-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'xor duplicate cancellation',
    turn: 'Dex loops twine around matching tokens and holds the unpaired 4.',
    action: 'Dex loops twine around matching tokens and holds the unpaired 4.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'nums=[4,1,2,1,2] → 4. The complete sample remains visible.',
        detail: 'Five tokens contain two perfect pairs but one token stays in Dex’s palm.',
        code: 'acc:=0',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value: 'Pair the two 1 tokens and the two 2 tokens. XOR trace 0^4=4,^1=5,^2=7,^1=6,^2=4.',
        detail:
          'XOR every value; equal tokens cancel because v^v=0, leaving the one unpaired value.',
        code: 'for _,v:=range nums { acc ^= v }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'Only token 4 remains.',
        detail: 'Pair the two 1 tokens and the two 2 tokens. XOR trace 0^4=4,^1=5,^2=7,^1=6,^2=4.',
        code: 'return acc',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'lost-and-found counter with numbered coat tokens',
      who: 'canonical LinearBits dex',
      impossible: 'Five tokens contain two perfect pairs but one token stays in Dex’s palm.',
      means: 'XOR every value; equal tokens cancel because v^v=0, leaving the one unpaired value.',
    },
  }),
  'prep-math-fizzbuzz': build({
    roomId: 'math-fizzbuzz-depth-v3-2026-10-27',
    canonicalName: 'FizzBuzz',
    domain: 'Check combined divisibility first',
    imagePath: '/assets/memory-scene-previews/math-fizzbuzz-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'check combined divisibility first',
    turn: 'Bruno stamps FizzBuzz on stone 15 where the Fizz and Buzz ribbons meet.',
    action: 'Bruno stamps FizzBuzz on stone 15 where the Fizz and Buzz ribbons meet.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value:
          'n=15 → ["1","2","Fizz","4","Buzz","Fizz","7","8","Fizz","Buzz","11","Fizz","13","14","FizzBuzz"]. The complete sample remains visible.',
        detail:
          'Stone 15 carries both ribbons, so the combined rule must win before either single rule.',
        code: 'out := make([]string, n)',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Stones 3,6,9,12 say Fizz; 5,10 say Buzz; 15 is divisible by both and says FizzBuzz.',
        detail:
          'Test divisibility by 15 before 3 or 5, then use the single factors, then print the number.',
        code: 'for i := 1; i <= n; i++ { switch { case i%15 == 0: out[i-1] = "FizzBuzz"; case i%3 == 0: out[i-1] = "Fizz"; case i%5 == 0: out[i-1] = "Buzz"; default: out[i-1] = strconv.Itoa(i) } }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'Stone 15 receives one FizzBuzz tag over both colored ribbons.',
        detail:
          'Stones 3,6,9,12 say Fizz; 5,10 say Buzz; 15 is divisible by both and says FizzBuzz.',
        code: 'return out',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'children’s counting-stone circle with fifteen numbered stones',
      who: 'canonical LinearBits bruno',
      impossible: 'Stone 15 wears both Fizz and Buzz ribbons but receives one combined tag.',
      means:
        'Test divisibility by 15 before 3 or 5, then use the single factors, then print the number.',
    },
  }),
  'prep-math-hamming-distance': build({
    roomId: 'math-hamming-distance-depth-v3-2026-10-27',
    canonicalName: 'Hamming Distance',
    domain: 'Count differing XOR bits',
    imagePath: '/assets/memory-scene-previews/math-hamming-distance-leo-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'count differing xor bits',
    turn: 'Leo switches off the second XOR lamp and the difference counter reaches two.',
    action: 'Leo switches off the second XOR lamp and the difference counter reaches two.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'x=1 (001), y=4 (100) → 2. The complete sample remains visible.',
        detail:
          'Only the two end lamps disagree, while the middle matching lamps vanish from comparison.',
        code: 'different:=x^y; count:=0',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value: 'XOR 001^100=101; clear low set bit to 100 count1; clear again to 000 count2.',
        detail:
          'XOR marks exactly the bit positions that differ; n&(n-1) counts one marked bit per turn.',
        code: 'for different!=0 { different &= different-1; count++ }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'Two lamp positions differ.',
        detail: 'XOR 001^100=101; clear low set bit to 100 count1; clear again to 000 count2.',
        code: 'return count',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'repair bench with two three-lamp panels',
      who: 'canonical LinearBits leo',
      impossible:
        'Only the two end lamps disagree, while the middle matching lamps vanish from comparison.',
      means:
        'XOR marks exactly the bit positions that differ; n&(n-1) counts one marked bit per turn.',
    },
  }),
  'prep-math-integer-to-english-words': build({
    roomId: 'math-integer-to-english-words-depth-v3-2026-10-27',
    canonicalName: 'Integer to English Words',
    domain: 'Three-digit chunk naming',
    imagePath:
      '/assets/memory-scene-previews/math-integer-to-english-words-depth-v7-rug-2026-11-04.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'string construction',
        action: 'Buffer holds the first word tile beside the cheque.',
      },
    ],
    mode: 'three-digit chunk naming',
    turn: 'Ness leaves the thousand ribbon blank and hand-sets Twelve Million before Three Hundred Forty Five.',
    action:
      'Ness leaves the thousand ribbon blank and hand-sets Twelve Million before Three Hundred Forty Five.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value:
          'num=12000345 → "Twelve Million Three Hundred Forty Five". The complete sample remains visible.',
        detail:
          'The cheque has a zero-thousand group, but saying Thousand would add a nonexistent amount.',
        code: 'if num == 0 { return "Zero" }; thousands := []string{"", "Thousand", "Million", "Billion"}; var parts []string; idx := 0',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Split into 12 million, 000 thousand, and 345; skip the zero chunk, spell 12 and 345, then join with the Million scale.',
        detail:
          'Process three-digit groups; spell nonzero groups with their scale and skip zero groups entirely.',
        code: 'for num > 0 { if num%1000 != 0 { s := helper(num%1000); if thousands[idx] != "" { s += " " + thousands[idx] }; parts = append([]string{s}, parts...) }; num /= 1000; idx++ }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The cheque reads Twelve Million Three Hundred Forty Five.',
        detail:
          'Split into 12 million, 000 thousand, and 345; skip the zero chunk, spell 12 and 345, then join with the Million scale.',
        code: 'return strings.Join(parts, " ")',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'charity cheque-writing desk',
      who: 'canonical LinearBits ness',
      impossible:
        'The cheque has a zero-thousand group, but saying Thousand would add a nonexistent amount.',
      means:
        'Process three-digit groups; spell nonzero groups with their scale and skip zero groups entirely.',
    },
  }),
  'prep-math-is-binary': build({
    roomId: 'math-is-binary-depth-v3-2026-10-27',
    canonicalName: 'Is Binary (Power of Two)',
    domain: 'One set bit is a power of two',
    imagePath: '/assets/memory-scene-previews/math-is-binary-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'one set bit is a power of two',
    turn: 'Bruno presses the AND switch for eight and its lone lit bit disappears.',
    action: 'Bruno presses the AND switch for eight and its lone lit bit disappears.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'n=8 → true; n=12 → false; n=0 → false.',
        detail:
          'One coin pile doubles cleanly to eight, while twelve has two set bits and cannot arise from doubling one.',
        code: 'n:=8',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          '8 is 1000 and 7 is 0111, so 8&7=0; 12 is 1100 and 11 is 1011, so 12&11=1000; zero fails n>0.',
        detail: 'A positive integer is a power of two exactly when n&(n-1)==0.',
        code: 'oneBit := (n & (n-1)) == 0',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'Eight passes; twelve and zero fail.',
        detail:
          '8 is 1000 and 7 is 0111, so 8&7=0; 12 is 1100 and 11 is 1011, so 12&11=1000; zero fails n>0.',
        code: 'return n > 0 && (n&(n-1)) == 0',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'family piggy bank coin table',
      who: 'canonical LinearBits bruno',
      impossible:
        'One coin pile doubles cleanly to eight, while twelve has two set bits and cannot arise from doubling one.',
      means: 'A positive integer is a power of two exactly when n&(n-1)==0.',
    },
  }),
  'prep-math-is-odd-number': build({
    roomId: 'math-is-odd-number-depth-v3-2026-10-27',
    canonicalName: 'Is Odd Number',
    domain: 'Inspect the low bit',
    imagePath: '/assets/memory-scene-previews/math-is-odd-number-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'inspect the low bit',
    turn: 'Ness sets the thirteenth card aside as the unpaired one.',
    action: 'Ness sets the thirteenth card aside as the unpaired one.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value:
          'n=13 → true; n=10 → false; n=-3 → true → true for 13. The complete sample remains visible.',
        detail:
          'The last card has no partner even though the rest of the pile forms perfect pairs.',
        code: 'n:=13',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Thirteen cards leave one unpaired; 13&1=1. Ten cards pair fully; 10&1=0. Negative -3 also has low bit1.',
        detail:
          'An integer is odd exactly when its least significant bit is one, including negative odd values.',
        code: 'lastBit:=n&1',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'Thirteen is odd; ten is even; negative three is odd.',
        detail:
          'Thirteen cards leave one unpaired; 13&1=1. Ten cards pair fully; 10&1=0. Negative -3 also has low bit1.',
        code: 'return lastBit==1',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'card-dealing table for two friends',
      who: 'canonical LinearBits ness',
      impossible:
        'The last card has no partner even though the rest of the pile forms perfect pairs.',
      means:
        'An integer is odd exactly when its least significant bit is one, including negative odd values.',
    },
  }),
};
