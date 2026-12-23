import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { build } from './localRemainingDepthRoomsBuilders';

export const remainingDepthRoomsACPart2: Readonly<Record<string, DepthRoom>> = {
  'prep-math-convert-integer-to-roman-numeral': build({
    roomId: 'math-convert-integer-to-roman-numeral-depth-v3-2026-10-27',
    canonicalName: 'Convert Integer to Roman Numeral',
    domain: 'Greedy subtractive numeral carving',
    imagePath:
      '/assets/memory-scene-previews/math-convert-integer-to-roman-numeral-depth-v8-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'Roman numeral string assembly',
        action:
          'Buffer holds an IX pair tile beside the completed MMMDCCXLIX inscription as Ness presses the XL stamp.',
      },
    ],
    mode: 'greedy subtractive numeral carving',
    turn: 'Ness smiles and presses the larger valid XL=40 stamp instead of X=10 after carving MMMDCC.',
    action:
      'Ness chooses the larger valid XL=40 stamp over X=10 and presses it after carving MMMDCC.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'The stone wall labels the task 3749; MMMDCC is carved and 49 remains.',
        detail:
          'Nine is IX rather than VIIII because one smaller stamp before a larger stamp subtracts.',
        code: 'values:=[]int{1000,900,500,400,100,90,50,40,10,9,5,4,1}; symbols:=[]string{"M","CM","D","CD","C","XC","L","XL","X","IX","V","IV","I"}; var out strings.Builder',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'After MMMDCC leaves 49, Ness smiles at the larger valid XL=40 stamp beside X=10; XL leaves 9 for IX.',
        detail:
          'Choose the largest remaining Roman value, including subtractive pairs such as XL and IX, until no value remains.',
        code: 'for num>=v { out.WriteString(symbols[i]); num-=v }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The tablet reads MMMDCCXLIX.',
        detail:
          'Stamp M three times leaving749; D once leaves249; C twice leaves49; XL leaves9; IX leaves0.',
        code: 'for i,v:=range values { for num>=v { out.WriteString(symbols[i]); num-=v } }; return out.String()',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'stone mason workbench with numeral stamps',
      who: 'canonical LinearBits ness',
      impossible:
        'Nine is IX rather than VIIII because one smaller stamp before a larger stamp subtracts.',
      means:
        'Choose the largest remaining Roman value, including subtractive pairs such as XL and IX, until no value remains.',
    },
  }),
  'prep-math-convert-string-to-integer': build({
    roomId: 'math-convert-string-to-integer-depth-v3-2026-10-27',
    canonicalName: 'Convert String to Integer',
    domain: 'Space-sign-digit parse with clamp',
    imagePath:
      '/assets/memory-scene-previews/math-convert-string-to-integer-depth-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'string iteration',
        action: 'Buffer lays a letter tile beside the two leading space slots.',
      },
    ],
    mode: 'space-sign-digit parse with clamp',
    turn: 'Dex stops the pointer at a after copying -42 to the clean tag; Destiny reaches from a small desk hatch for the rejected letters.',
    action: 'Dex stops the pointer at a after copying -42 to the clean tag.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'The damaged tag shows two spaces, then −42ab; Buffer holds the rejected a tile.',
        detail:
          'The trailing letters must not turn the already-read price into zero or more digits.',
        code: "i,n:=0,len(s); for i<n && s[i]==' ' { i++ }; if i==n { return 0 }; sign:=1",
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Skip two leading spaces, read minus sign, accumulate digits 4 then2, stop at a, apply sign to get -42.',
        detail:
          'Read leading spaces, one optional sign, then consecutive digits; stop at first nondigit and clamp before overflow.',
        code: "if s[i]=='-' { sign=-1; i++ } else if s[i]=='+' { i++ }; for i<n && s[i]>='0' && s[i]<='9' { digit:=int(s[i]-'0'); if result>(maxInt-digit)/10 { if sign==1 { return maxInt }; return minInt }; result=result*10+digit; i++ }",
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The cleaned price is -42.',
        detail:
          'Skip two leading spaces, read minus sign, accumulate digits 4 then2, stop at a, apply sign to get -42.',
        code: 'const maxInt=1<<31-1; const minInt=-1<<31; return sign*result',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'shop counter with smudged price tag',
      who: 'canonical LinearBits dex',
      impossible:
        'The trailing letters must not turn the already-read price into zero or more digits.',
      means:
        'Read leading spaces, one optional sign, then consecutive digits; stop at first nondigit and clamp before overflow.',
    },
  }),
  'prep-math-count-set-bits-in-number': build({
    roomId: 'math-count-set-bits-in-number-depth-v3-2026-10-27',
    canonicalName: 'Count Set Bits in Number',
    domain: 'Clear lowest set bit each turn',
    imagePath: '/assets/memory-scene-previews/math-count-set-bits-leo-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'clear lowest set bit each turn',
    turn: 'Leo reaches toward a lit fuse while the trace board shows three clear-lowest-bit steps.',
    action:
      'Leo reaches toward a lit fuse while the trace board shows three clear-lowest-bit steps.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'The fuse board shows 101100 (44), then 101000, 100000, and 000000.',
        detail: 'The displayed transition clears one lit bit at a time.',
        code: 'n:=44; count:=0',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          '101100&(101011)=101000; 101000&(100111)=100000; 100000&(011111)=000000. Three lit bits are removed.',
        detail:
          'Each n&(n-1) clears exactly the rightmost 1, so count one per operation until n becomes zero.',
        code: 'n &= n-1; count++',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'Three lit bits were counted.',
        detail:
          '101100&(101011)=101000; 101000&(100111)=100000; 100000&(011111)=000000. Three lit bits are removed.',
        code: 'for n!=0 { n &= n-1; count++ }; return count',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'electrical fuse board with six lamp bits',
      who: 'canonical LinearBits leo',
      impossible: 'One bit can vanish per switch even when zero bulbs lie between the lit bulbs.',
      means:
        'Each n&(n-1) clears exactly the rightmost 1, so count one per operation until n becomes zero.',
    },
  }),
  'prep-math-factorial-number': build({
    roomId: 'math-factorial-number-depth-v3-2026-10-27',
    canonicalName: 'Factorial Number',
    domain: 'Multiply choices in a photo line',
    imagePath: '/assets/memory-scene-previews/math-factorial-number-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'multiply choices in a photo line',
    turn: 'Bruno shifts the fifth miniature friend into the photo line as the counter jumps to 120.',
    action:
      'Bruno shifts the fifth miniature friend into the photo line as the counter jumps to 120.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'n=5 → 120. The full physical input stays visible.',
        detail:
          'Five friends make far more than five lineups because every new friend can stand in several positions.',
        code: 'if n < 0 { return 0 }; result := 1',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value: 'Start 1; multiply by2→2, by3→6, by4→24, by5→120 possible standing orders.',
        detail:
          'For each new person, multiply the running arrangements by the new number of insertion positions.',
        code: 'for i:=2;i<=n;i++ { result*=i }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The photo counter reads 120 arrangements.',
        detail: 'Start 1; multiply by2→2, by3→6, by4→24, by5→120 possible standing orders.',
        code: 'return result',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'portrait studio with five miniature friends',
      who: 'canonical LinearBits bruno',
      impossible:
        'Five friends make far more than five lineups because every new friend can stand in several positions.',
      means:
        'For each new person, multiply the running arrangements by the new number of insertion positions.',
    },
  }),
  'prep-math-fibonacci-number': build({
    roomId: 'math-fibonacci-number-depth-v3-2026-10-27',
    canonicalName: 'Fibonacci Number',
    domain: '1-D DP · two rolling previous counts',
    imagePath: '/assets/memory-scene-previews/math-fibonacci-number-depth-v6-2026-10-29.png',
    imageWidth: 1672,
    imageHeight: 941,
    plateApproved: true,
    performer: 'ness',
    mode: 'bottom-up recurrence with two rolling previous counts',
    turn: 'Ness pours seeds from the two latest trays into the seventh tray.',
    action: 'Ness pours seeds from the two latest trays into the seventh tray.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'n=7 → 13. The full physical input stays visible.',
        detail:
          'The seventh tray holds thirteen sprouts though no earlier tray alone holds thirteen.',
        code: 'prev,cur:=0,1; n:=7',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Begin F0=0,F1=1; rolling pairs after i2..7 are (1,1),(1,2),(2,3),(3,5),(5,8),(8,13).',
        detail: 'Keep only the previous and current counts; each next count is their sum.',
        code: 'for i:=2;i<=n;i++ { prev,cur=cur,prev+cur }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The seventh tray holds 13 sprouts.',
        detail:
          'Begin F0=0,F1=1; rolling pairs after i2..7 are (1,1),(1,2),(2,3),(3,5),(5,8),(8,13).',
        code: 'if n <= 1 { return n }; return cur',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'garden nursery with paired seed trays',
      who: 'canonical child detective Ness with brown wavy hair, black detective coat and gold badge',
      impossible:
        'The seventh tray holds thirteen sprouts though no earlier tray alone holds thirteen.',
      means: 'Keep only the previous and current counts; each next count is their sum.',
    },
  }),
  'prep-math-find-missing-number': build({
    roomId: 'math-find-missing-number-depth-v3-2026-10-27',
    canonicalName: 'Find Missing Number',
    domain: 'XOR pairs cancel',
    imagePath: '/assets/memory-scene-previews/math-find-missing-number-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'xor pairs cancel',
    turn: 'Dex lifts the last shuffled input ticket 5 while hook 3 remains the only expected hook without a mate.',
    action:
      'Dex holds input ticket 5 beside its occupied matching hook, leaving hook 3 visibly empty.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the shuffled tickets',
        value: 'The tray holds 4,2,0,1 and Dex holds the fifth input ticket 5.',
        detail: 'Six expected hooks are labeled 0 through 5.',
        code: 'n := len(nums); xorAll := n',
        x: 48,
        y: 77,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Cancel matched numbers',
        value: 'Each present ticket has a matching hook number, regardless of tray order.',
        detail: 'The loop XORs each expected index and actual value; equal pairs cancel.',
        code: 'for i, v := range nums { xorAll ^= i ^ v }',
        x: 50,
        y: 50,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Read the unmatched hook',
        value: 'The missing number is 3.',
        detail: 'The remaining accumulator value matches the empty hook 3.',
        code: 'return xorAll',
        x: 67,
        y: 16,
      },
    ],
    probe: {
      room: 'a theater ticket booth with shuffled input tickets, six numbered hooks, and one striped neutral rug',
      who: 'canonical LinearBits dex',
      impossible:
        'The five shuffled input tickets each have an expected hook mate except number 3, whose hook is empty.',
      means:
        'XOR all expected numbers 0..n and all actual values; every equal pair cancels, leaving the absent number.',
    },
  }),
};
