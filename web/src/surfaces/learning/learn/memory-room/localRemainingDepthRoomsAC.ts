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

export const remainingDepthRoomsAC: Readonly<Record<string, DepthRoom>> = {
  'prep-math-add-binary': build({
    roomId: 'math-add-binary-depth-v3-2026-10-27',
    canonicalName: 'Add Binary',
    domain: 'Carry in base two',
    imagePath: '/assets/memory-scene-previews/math-add-binary-leo-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'string iteration',
        action: 'Buffer carries a binary character tile beside the lamp rack.',
      },
    ],
    mode: 'carry in base two',
    turn: 'Leo passes one amber carry bead to the next pair of bulbs.',
    action: 'Leo passes one amber carry bead to the next pair of bulbs.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'The upper strip reads 1101 and the shorter lower strip reads 0111, right aligned.',
        detail: 'Start at each strip’s rightmost bulb with carry zero and an empty output rail.',
        code: 'i,j,carry := len(a)-1,len(b)-1,0; out:=[]byte{}',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Rightmost 1+1 writes 0 carry1; then 0+1+1 writes0 carry1; then 1+1+1 writes1 carry1; then 1+carry1 writes0 carry1; final carry writes1.',
        detail:
          'At each right-aligned column, write sum%2 and carry sum/2 until both strips and carry are exhausted.',
        code: "sum:=carry; if i>=0 { sum+=int(a[i]-'0'); i-- }; if j>=0 { sum+=int(b[j]-'0'); j-- }; out=append(out,byte('0'+sum%2)); carry=sum/2",
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The result strip reads 10100; the leftmost bulb records the final carry.',
        detail:
          'Rightmost 1+1 writes 0 carry1; then 0+1+1 writes0 carry1; then 1+1+1 writes1 carry1; then 1+carry1 writes0 carry1; final carry writes1.',
        code: "for i>=0 || j>=0 || carry>0 { sum:=carry; if i>=0 { sum+=int(a[i]-'0'); i-- }; if j>=0 { sum+=int(b[j]-'0'); j-- }; out=append(out,byte('0'+sum%2)); carry=sum/2 }; for l,r:=0,len(out)-1; l<r; l,r=l+1,r-1 { out[l],out[r]=out[r],out[l] }; return string(out)",
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'attic fairy-light repair bench',
      who: 'canonical LinearBits leo',
      impossible:
        'Four upper bulbs and three lower bulbs create five result bulbs because an amber carry survives past both inputs.',
      means:
        'At each right-aligned column, write sum%2 and carry sum/2 until both strips and carry are exhausted.',
    },
  }),
  'prep-math-add-two-big-string-numbers': build({
    roomId: 'math-add-two-big-string-numbers-depth-v3-2026-10-27',
    canonicalName: 'Add Two Big String Numbers',
    domain: 'Carry in base ten',
    imagePath:
      '/assets/memory-scene-previews/math-add-two-big-string-numbers-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'string iteration',
        action: 'Buffer lays a digit tile beside the receipt rail.',
      },
    ],
    mode: 'carry in base ten',
    turn: 'Bruno slides a brass carry token one column left above the receipts.',
    action: 'Bruno slides a brass carry token one column left above the receipts.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'The right-aligned input receipts read 987 and 45 beside a longer result receipt.',
        detail: 'Start at the rightmost digits with carry zero and an empty output strip.',
        code: 'i,j,carry:=len(a)-1,len(b)-1,0; out:=[]byte{}',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Rightmost 7+5 writes2 carry1; 8+4+1 writes3 carry1; 9+1 writes0 carry1; final carry writes1.',
        detail:
          'Add digits from the right, write sum%10, carry sum/10, then reverse the collected digits.',
        code: "sum:=carry; if i>=0 { sum+=int(a[i]-'0'); i-- }; if j>=0 { sum+=int(b[j]-'0'); j-- }; out=append(out,byte('0'+sum%10)); carry=sum/10",
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The final receipt reads 1032.',
        detail:
          'Rightmost 7+5 writes2 carry1; 8+4+1 writes3 carry1; 9+1 writes0 carry1; final carry writes1.',
        code: "for i>=0 || j>=0 || carry>0 { sum:=carry; if i>=0 { sum+=int(a[i]-'0'); i-- }; if j>=0 { sum+=int(b[j]-'0'); j-- }; out=append(out,byte('0'+sum%10)); carry=sum/10 }; for l,r:=0,len(out)-1; l<r; l,r=l+1,r-1 { out[l],out[r]=out[r],out[l] }; return string(out)",
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'shop counter with long paper receipts',
      who: 'canonical LinearBits bruno',
      impossible:
        'The two input receipts end after three and two digits, but the result receipt needs a fourth digit.',
      means:
        'Add digits from the right, write sum%10, carry sum/10, then reverse the collected digits.',
    },
  }),
  'prep-math-base-26-encoding': build({
    roomId: 'math-base-26-encoding-depth-v3-2026-10-27',
    canonicalName: 'Base 26 Encoding',
    domain: 'One-indexed alphabet remainder',
    imagePath: '/assets/memory-scene-previews/math-base-26-encoding-depth-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'alphabetic string assembly',
        action:
          'Buffer holds the Z letter tile as Dex builds the AAZ label from one-indexed remainders.',
      },
    ],
    mode: 'one-indexed alphabet remainder',
    turn: 'Dex turns the brass letter wheel one notch back and stamps the last Z.',
    action: 'Dex turns the brass letter wheel one notch back and stamps the last Z.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'The tag reads drawer 728; the notebook pairs 726→AAX, 727→AAY, 728→AAZ, 729→ABA.',
        detail: 'There is no zero letter between Z and the next A position.',
        code: 'n:=728; out:=[]byte{}',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Subtract one: 727%26=25→Z, n=27; subtract one: 26%26=0→A, n=1; subtract one: 0%26=0→A; reverse ZAA.',
        detail:
          'Subtract one before each modulo because A represents one and there is no zero letter.',
        code: "n--; out=append(out,byte('A'+n%26)); n/=26",
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The drawer tag reads AAZ for column 728.',
        detail:
          'Subtract one: 727%26=25→Z, n=27; subtract one: 26%26=0→A, n=1; subtract one: 0%26=0→A; reverse ZAA.',
        code: 'if n<=0 { return "" }; for n>0 { n--; out=append(out,byte(\'A\'+n%26)); n/=26 }; for l,r:=0,len(out)-1; l<r; l,r=l+1,r-1 { out[l],out[r]=out[r],out[l] }; return string(out)',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'old office filing cabinet with letter wheel',
      who: 'canonical LinearBits dex',
      impossible:
        'The notebook advances from AAZ at drawer 728 to ABA at drawer 729 without a zero letter.',
      means:
        'Subtract one before each modulo because A represents one and there is no zero letter.',
    },
  }),
  'prep-math-basic-calculator-ii': build({
    roomId: 'math-basic-calculator-ii-depth-v3-2026-10-27',
    canonicalName: 'Basic Calculator II',
    domain: 'Immediate high-precedence collapse',
    imagePath: '/assets/memory-scene-previews/math-basic-calculator-ii-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'immediate high-precedence collapse',
    turn: 'Ness replaces the -3 dish with -6 while leaving the 14 dish intact.',
    action: 'Ness replaces the -3 dish with -6 while leaving the 14 dish intact.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'The order reads 14−3×2+8÷4; Ness has dishes marked −6 and 8÷4=2.',
        detail: 'The pending signed term changes when multiplication or division arrives.',
        code: "num:=0; op:=byte('+'); stack:=[]int{}",
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Commit +14 and -3; at multiplication replace -3 with -6; commit +8; at division replace +8 with +2; sum 14-6+2=10.',
        detail:
          'Apply the previous operator when the next operator arrives; push signed addition terms and immediately collapse multiplication or division with the latest term.',
        code: "switch op { case '+':stack=append(stack,num); case '-':stack=append(stack,-num); case '*':stack[len(stack)-1]*=num; case '/':stack[len(stack)-1]/=num }",
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The ledger total is 10.',
        detail:
          'Commit +14 and -3; at multiplication replace -3 with -6; commit +8; at division replace +8 with +2; sum 14-6+2=10.',
        code: "for i:=0;i<=len(s);i++ { if i<len(s) && s[i]==' ' { continue }; if i<len(s) && s[i]>='0' && s[i]<='9' { num=num*10+int(s[i]-'0'); continue }; switch op { case '+': stack=append(stack,num); case '-': stack=append(stack,-num); case '*': stack[len(stack)-1]*=num; case '/': stack[len(stack)-1]/=num }; num=0; if i<len(s) { op=s[i] } }; res:=0; for _,v:=range stack { res+=v }; return res",
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'cafe order ledger with operator dishes',
      who: 'canonical LinearBits ness',
      impossible:
        'Reading strictly left to right gives 7, but the ledger must honor multiplication and division first.',
      means:
        'Apply the previous operator when the next operator arrives; push signed addition terms and immediately collapse multiplication or division with the latest term.',
    },
  }),
  'prep-math-cinema-seat-allocation': build({
    roomId: 'math-cinema-seat-allocation-depth-v3-2026-10-27',
    canonicalName: 'Cinema Seat Allocation',
    domain: 'Three possible four-seat windows',
    imagePath: '/assets/memory-scene-previews/math-cinema-seat-allocation-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'three possible four-seat windows',
    turn: 'Bruno seats one tiny family in row1 middle and two in row3 side windows.',
    action: 'Bruno seats one tiny family in row1 middle and two in row3 side windows.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value:
          'n=3, reservedSeats=[[1,2],[1,3],[1,8],[2,6],[3,1],[3,10]] → 4 families. The full physical input stays visible.',
        detail:
          'Six reservations do not simply remove six family places because their overlap changes which four-seat blocks survive.',
        code: 'rows:=map[int]int{}; for _,r:=range reservedSeats { rows[r[0]] |= 1<<r[1] }; res:=2*n',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Row1 blocks left and right but middle seats4–7 remain; row2 blocks middle and right but left seats2–5 remain; row3 has side reservations only, so two families fit. Total1+1+2=4.',
        detail:
          'For each row, test the three four-seat windows 2–5, 4–7, 6–9; a clear left and right give two families, otherwise a clear middle can give one.',
        code: 'left:=mask&0b0000111100==0; mid:=mask&0b0011110000==0; right:=mask&0b1111000000==0',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The booking board holds four families.',
        detail:
          'Row1 blocks left and right but middle seats4–7 remain; row2 blocks middle and right but left seats2–5 remain; row3 has side reservations only, so two families fit. Total1+1+2=4.',
        code: 'for _,mask:=range rows { left:=mask&0b0000111100==0; mid:=mask&0b0011110000==0; right:=mask&0b1111000000==0; if left&&right {} else if left||mid||right { res-- } else { res-=2 } }; return res',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'miniature three-row cinema booking board',
      who: 'canonical LinearBits bruno',
      impossible:
        'Six reservations do not simply remove six family places because their overlap changes which four-seat blocks survive.',
      means:
        'For each row, test the three four-seat windows 2–5, 4–7, 6–9; a clear left and right give two families, otherwise a clear middle can give one.',
    },
  }),
  'prep-math-convert-decimal-to-base-n': build({
    roomId: 'math-convert-decimal-to-base-n-depth-v3-2026-10-27',
    canonicalName: 'Convert Decimal to Base N',
    domain: 'Repeated remainder without positive overflow',
    imagePath: '/assets/memory-scene-previews/math-convert-decimal-to-base-n-leo-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'base-N string assembly',
        action:
          'Buffer holds the E character tile beside the -7E8 output after Leo reverses the remainder strip.',
      },
    ],
    mode: 'repeated remainder without positive overflow',
    turn: 'Leo turns the base-sixteen wheel through 8, E, 7 and reverses the strip with the minus sign.',
    action:
      'Leo turns the base-sixteen wheel through 8, E, 7 and reverses the strip with the minus sign.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the full input',
        value: 'The odometer reads n=−2024 and base 16; its three remainder strips show 8, E, 7.',
        detail:
          'Flipping the most negative integer positive can overflow even though division into base digits is safe.',
        code: 'if n==0 { return "0" }; negative:=n<0; if n>0 { n=-n }; out:=make([]byte,0)',
        x: 48,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Perform the decisive move',
        value:
          'Keep n negative: -2024%16=-8→8, divide to -126; -126%16=-14→E, divide to -7; -7%16=-7→7; append minus and reverse 8E7-.',
        detail:
          'Keep the magnitude nonpositive, repeatedly extract absolute remainder and divide; append the minus sign before reversing.',
        code: 'rem:=-(n%base); out=append(out,digits[rem]); n/=base',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Reveal the exact result',
        value: 'The display reads -7E8.',
        detail:
          'Keep n negative: -2024%16=-8→8, divide to -126; -126%16=-14→E, divide to -7; -7%16=-7→7; append minus and reverse 8E7-.',
        code: "for n<0 { out=append(out,digits[-(n%base)]); n/=base }; if negative { out=append(out,'-') }; for left,right:=0,len(out)-1; left<right; left,right=left+1,right-1 { out[left],out[right]=out[right],out[left] }; return string(out)",
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'clockwork hexadecimal odometer',
      who: 'canonical LinearBits leo',
      impossible:
        'Flipping the most negative integer positive can overflow even though division into base digits is safe.',
      means:
        'Keep the magnitude nonpositive, repeatedly extract absolute remainder and divide; append the minus sign before reversing.',
    },
  }),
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
