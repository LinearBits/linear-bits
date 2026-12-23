import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { build } from './localRemainingDepthRoomsBuilders';

export const remainingDepthRoomsACPart1: Readonly<Record<string, DepthRoom>> = {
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
};
