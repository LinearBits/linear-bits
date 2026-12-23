import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { build } from './localRemainingDepthRoomsBuilders';

export const remainingDepthRoomsAEPart1: Readonly<Record<string, DepthRoom>> = {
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
};
