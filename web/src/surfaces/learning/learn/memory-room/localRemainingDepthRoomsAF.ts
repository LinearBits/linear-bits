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
  supportingCharacters?: DepthRoom['supportingCharacters'];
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
    supportingCharacters: input.supportingCharacters,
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

export const remainingDepthRoomsAF: Readonly<Record<string, DepthRoom>> = {
  'prep-stacks-queues-basic-calculator': depthRoom({
    roomId: 'prep-stacks-queues-basic-calculator-depth-v3-2026-10-27',
    canonicalName: 'Basic Calculator',
    domain: 'Stacks & Queues',
    imagePath:
      '/assets/memory-scene-previews/prep-stacks-queues-basic-calculator-leo-v5-2026-10-29.png',
    turn: 'Leo folds nested brass hoops from the inside out and the total dial settles at 15.',
    performer: 'leo',
    mode: 'stack saved total and sign at each open parenthesis',
    action: 'Leo stores a total-sign pair before entering a smaller calculation hoop.',
    stages: [
      {
        id: 'read',
        slot: 'data',
        label: 'Read digits and signs',
        value: 'A run of digits is one number; a sign controls its contribution.',
        detail: '12 enters before the outer subtraction in "12-(3-(1+5))".',
        code: 'res += sign * num',
        hotspot: 'Running-total dial',
        visual: 'Leo turns the dial to 12 and marks the minus card.',
        x: 18,
        y: 54,
      },
      {
        id: 'save',
        slot: 'anchor',
        label: "Save context at each '('",
        value: 'Every nested hoop needs its previous total and sign.',
        detail: 'At the innermost hoop, the stack holds outer (12,-1) and inner (3,-1).',
        code: 'stack = append(stack, res, sign); res, sign = 0, 1',
        hotspot: 'Nested brass hoop stack',
        visual: 'Leo places paired cards on the stack before stepping inside.',
        x: 50,
        y: 53,
      },
      {
        id: 'fold',
        slot: 'turn',
        label: 'Fold completed parentheses',
        value: 'Pop sign and total; combine with the completed inner value.',
        detail: '1+5=6; 3-6=-3; 12-(-3)=15.',
        code: 'prevSign := stack[len(stack)-1]; prevRes := stack[len(stack)-2]; stack = stack[:len(stack)-2]; res = prevRes + prevSign*res; return res',
        hotspot: 'Final answer dial',
        visual: 'Leo closes both hoops inside-out and reveals 15.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a brass clockwork calculation foundry with nested parenthesis hoops, a running-total dial, and stacked sign-and-total brass cards',
      who: 'canonical Leo with sculpted peach-clay face, round dark spectacles, and olive canvas jacket with miniature brass buckles',
      impossible:
        'the inner subtraction changes sign twice, so a negative inner result adds back to the outer total',
      means:
        "On '(', save the current total and sign; on ')', combine the inner value as savedTotal + savedSign*inner.",
    },
  }),
  'prep-stacks-queues-buildings-with-an-ocean-view': depthRoom({
    roomId: 'prep-stacks-queues-buildings-ocean-view-depth-v3-2026-10-27',
    canonicalName: 'Buildings With an Ocean View',
    domain: 'Stacks & Queues',
    imagePath:
      '/assets/memory-scene-previews/prep-stacks-queues-buildings-ocean-view-depth-v6-rug-2026-11-04.png',
    turn: 'Buffer walks left from the sea, records only new height records, and reverses the slate to 0,3,4.',
    performer: 'buffer',
    mode: 'right-to-left running maximum',
    action: 'Buffer compares each chimney with the highest one closer to the sea.',
    stages: [
      {
        id: 'coast',
        slot: 'data',
        label: 'Start at the sea',
        value: 'Only towers to the right can block a view.',
        detail: 'The source roofline is [4,2,3,3,1], with ocean to the right.',
        code: 'var res []int; maxH := 0',
        hotspot: 'Ocean-side starting rail',
        visual: 'Buffer positions the gauge at the rightmost chimney.',
        x: 18,
        y: 53,
      },
      {
        id: 'record',
        slot: 'anchor',
        label: 'Keep strict height records',
        value: 'A tower survives only if it rises above every tower nearer the sea.',
        detail: 'From right to left, keep indices 4 (1), 3 (3), then 0 (4).',
        code: 'if heights[i] > maxH { res = append(res, i); maxH = heights[i] }',
        hotspot: 'Sliding skyline gauge',
        visual: 'Buffer rejects the equal height-3 tower at index 2.',
        x: 50,
        y: 53,
      },
      {
        id: 'order',
        slot: 'turn',
        label: 'Restore street order',
        value: 'The scan records the answer backwards.',
        detail: 'Reverse [4,3,0] to return [0,3,4].',
        code: 'for i, j := 0, len(res)-1; i < j; i, j = i+1, j-1 { res[i], res[j] = res[j], res[i] }; return res',
        hotspot: 'Reversed sightline slate',
        visual: 'Buffer flips the slate to street order.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a brass foundry roofline facing a painted ocean on the right, with five numbered chimney towers of heights 4,2,3,3,1 and a sliding sightline gauge',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'two neighboring height-3 towers compete, but the left one is blocked by the equal tower nearer the sea',
      means:
        'Sweep from the ocean leftward; retain index i only when height[i] exceeds the tallest height seen so far, then reverse the retained indices.',
    },
  }),
  'prep-stacks-queues-calculate-infix': depthRoom({
    roomId: 'prep-stacks-queues-calculate-infix-depth-v3-2026-10-27',
    canonicalName: 'Calculate Infix',
    domain: 'Stacks & Queues',
    imagePath:
      '/assets/memory-scene-previews/prep-stacks-queues-calculate-infix-buffer-v6-2026-10-29.png',
    turn: 'Leo processes stronger operations first and the final brass total reads 11.',
    performer: 'leo',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'infix string token handling',
        action: 'Small Buffer holds a plus tile beside the complete infix expression.',
      },
    ],
    mode: 'two stacks with precedence',
    action: 'Leo presses a waiting operator when it is at least as strong as the incoming one.',
    stages: [
      {
        id: 'tokens',
        slot: 'data',
        label: 'Load number and operator trays',
        value: 'Digits can form multi-digit operands; operators must wait.',
        detail: 'The example tokens read 2,+,3,*,4,-,6,/,2.',
        code: 'var nums []int64; var ops []byte; nums = append(nums, val)',
        hotspot: 'Twin token trays',
        visual: 'Leo sorts number tiles and operator stamps.',
        x: 18,
        y: 53,
      },
      {
        id: 'precedence',
        slot: 'anchor',
        label: 'Apply strong or equal waiting ops',
        value: 'The top operator must settle before a weaker or equal newcomer.',
        detail: "At '-', the waiting '*' turns 3 and 4 into 12.",
        code: 'for len(ops) > 0 && opPrec(ops[len(ops)-1]) >= opPrec(c) { applyTop() }',
        hotspot: 'Strong-operator piston',
        visual: 'Leo presses multiplication before hanging minus.',
        x: 50,
        y: 53,
      },
      {
        id: 'flush',
        slot: 'turn',
        label: 'Flush the operator rack',
        value: 'Finish remaining operations after all tokens arrive.',
        detail: '2+12-3=11.',
        code: 'for len(ops) > 0 { applyTop() }; return nums[0]',
        hotspot: 'Answer gauge',
        visual: 'Leo clears the rack and reveals 11.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a pneumatic arithmetic workshop with a number tray, operator rack, and strong-operator press that settles multiplication and division before addition and subtraction',
      who: 'canonical Leo with sculpted peach-clay face, round dark spectacles, and olive canvas jacket with miniature brass buckles',
      impossible:
        '2+3*4-6/2 looks sequential, but left-to-right evaluation would ignore the stronger presses and produce the wrong total',
      means:
        'Before pushing operator op, apply every waiting operator with equal-or-higher precedence; preserve operand order for subtraction and division.',
    },
  }),
  'prep-stacks-queues-calculate-postfix': depthRoom({
    roomId: 'prep-stacks-queues-calculate-postfix-depth-v3-2026-10-27',
    canonicalName: 'Calculate Postfix',
    domain: 'Stacks & Queues',
    imagePath:
      '/assets/memory-scene-previews/prep-stacks-queues-calculate-postfix-leo-v5-2026-10-29.png',
    turn: 'Leo folds the long postfix token belt into one output tile marked 22.',
    performer: 'leo',
    mode: 'operand stack postfix evaluation',
    action: 'Leo pops right operand b before left operand a when each operator arrives.',
    stages: [
      {
        id: 'classify',
        slot: 'data',
        label: 'Classify whole tokens',
        value: "The token '-11' is one signed number, not a subtraction operator.",
        detail: 'The exact 13-token catalog input ends with 17,+,5,+.',
        code: "sign, start := 1, 0; if tok[0] == '-' { sign, start = -1, 1 }; v := 0; for i := start; i < len(tok); i++ { v = v*10 + int(tok[i]-'0') }; stack = append(stack, sign*v)",
        hotspot: 'Signed token belt',
        visual: 'Leo routes the -11 tile into the operand stack.',
        x: 18,
        y: 53,
      },
      {
        id: 'apply',
        slot: 'anchor',
        label: 'Pop b then a',
        value: 'A postfix operator consumes its preceding two completed values.',
        detail: "The top operand is the right operand for '-' and '/'.",
        code: 'b := stack[len(stack)-1]; a := stack[len(stack)-2]; stack = stack[:len(stack)-2]; stack = append(stack, applyOp(a, b, tok))',
        hotspot: 'Two-input press',
        visual: 'Leo feeds left and right operand slots in order.',
        x: 50,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Return the lone value',
        value: 'After all tokens, one value remains.',
        detail: 'The catalog sequence evaluates to 22.',
        code: 'return stack[0]',
        hotspot: 'Final result tray',
        visual: 'Leo lifts the single 22 tile.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a pneumatic foundry token belt feeding an operand stack and a two-input arithmetic press, with an operator always arriving after its operands',
      who: 'canonical Leo with sculpted peach-clay face, round dark spectacles, and olive canvas jacket with miniature brass buckles',
      impossible:
        'an operator reaches the press with no parentheses, yet its top two stored operands determine exactly what it acts on',
      means:
        'Push every numeric token; for an operator pop b then a, compute a op b, and push the result.',
    },
  }),
  'prep-stacks-queues-decode-string': depthRoom({
    roomId: 'prep-stacks-queues-decode-string-depth-v3-2026-10-27',
    canonicalName: 'Decode String',
    domain: 'Stacks & Queues',
    imagePath:
      '/assets/memory-scene-previews/prep-stacks-queues-decode-string-depth-v4-2026-10-29.png',
    turn: 'Buffer unfolds the inner c ribbon twice, adds a, then repeats acc three times.',
    performer: 'buffer',
    mode: 'paired count and prefix stacks',
    action: 'Buffer saves a count and already-written prefix before opening each nested cylinder.',
    stages: [
      {
        id: 'count',
        slot: 'data',
        label: 'Accumulate multi-digit counts',
        value: 'A number can span more than one digit before a bracket.',
        detail: 'The sample starts with outer count 3, then inner count 2.',
        code: "num = num*10 + int(c-'0')",
        hotspot: 'Count-setting wheel',
        visual: 'Buffer turns the wheel to 3 before the first bracket.',
        x: 18,
        y: 53,
      },
      {
        id: 'save',
        slot: 'anchor',
        label: 'Save count and prefix',
        value: "Each '[' records the context outside it.",
        detail: "Before the inner '[', save count 2 and prefix a.",
        code: 'cntStack = append(cntStack, num); strStack = append(strStack, cur); num, cur = 0, ""',
        hotspot: 'Nested prefix shelves',
        visual: 'Buffer parks a on the prefix shelf while decoding c.',
        x: 50,
        y: 53,
      },
      {
        id: 'expand',
        slot: 'turn',
        label: 'Expand inside-out',
        value: "Each ']' combines the popped prefix with repeated current text.",
        detail: 'c→cc, a+cc→acc, three copies→accaccacc.',
        code: 'k := cntStack[len(cntStack)-1]; prev := strStack[len(strStack)-1]; cur = prev + strings.Repeat(cur, k)',
        hotspot: 'Final ribbon press',
        visual: 'Buffer pulls out accaccacc.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a brass foundry print workshop with nested folding letter cylinders labeled 3[a2[c]], count and prefix shelves, and a paper ribbon press',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        "the inner 2[c] must expand before the outer 3[...] can repeat the combined 'acc' ribbon",
      means:
        "At '[', stack the count and prefix; at ']', pop them and form prefix + repeated current substring, working from inner brackets outward.",
    },
  }),
  'prep-stacks-queues-find-moving-average-in-sliding': depthRoom({
    roomId: 'prep-stacks-queues-moving-average-sliding-depth-v3-2026-10-27',
    canonicalName: 'Moving Average in Sliding Window',
    domain: 'Stacks & Queues',
    imagePath:
      '/assets/memory-scene-previews/prep-stacks-queues-moving-average-sliding-depth-v5-rug-2026-10-29.png',
    turn: 'Buffer slides the score window and the dial shows 1,5.5,4.666…,6,3.333….',
    performer: 'buffer',
    mode: 'fixed-size queue and running sum',
    action: 'Buffer drops the oldest score before admitting a new one when the tray is full.',
    stages: [
      {
        id: 'open',
        slot: 'data',
        label: 'Start a bounded queue',
        value: 'Keep only the last three game scores.',
        detail: 'After next(1), the average is 1; after next(10), it is 5.5.',
        code: 'm.dq = append(m.dq, val); m.sum += float64(val)',
        hotspot: 'Three-slot score conveyor',
        visual: 'Buffer opens three slots and seats the first score.',
        x: 18,
        y: 53,
      },
      {
        id: 'slide',
        slot: 'anchor',
        label: 'Subtract outgoing, add incoming',
        value: 'A full window ejects exactly one oldest score.',
        detail: 'From [1,10,3] sum 14, next(5) makes [10,3,5] sum 18.',
        code: 'if len(m.dq) > m.winSize { m.sum -= float64(m.dq[0]); m.dq = m.dq[1:] }',
        hotspot: 'Intake and exit chutes',
        visual: 'Buffer ejects 1 while placing 5.',
        x: 50,
        y: 53,
      },
      {
        id: 'divide',
        slot: 'turn',
        label: 'Divide by occupied slots',
        value: 'Early windows use the actual count.',
        detail: 'The five answers are 1,5.5,14/3,6,10/3.',
        code: 'return m.sum / float64(len(m.dq))',
        hotspot: 'Average dial',
        visual: 'Buffer reads the final 10/3 mark.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a pneumatic scoreboard workshop with a three-slot score conveyor, an intake chute, an exit chute, and a brass running-sum dial',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'the average changes when a new score arrives, yet only the entering and leaving scores need touch the sum dial',
      means:
        'Maintain a queue of at most size scores and their running sum; subtract the outgoing score, add the incoming one, then divide by current count.',
    },
  }),
  'prep-stacks-queues-implement-queue-with-max': depthRoom({
    roomId: 'prep-stacks-queues-queue-with-max-depth-v3-2026-10-27',
    canonicalName: 'Queue with Max',
    domain: 'Stacks & Queues',
    imagePath:
      '/assets/memory-scene-previews/prep-stacks-queues-queue-with-max-depth-v4-2026-10-29.png',
    turn: 'Buffer keeps the arrival belt intact while the helper belt changes from [3,1] to [3,2] to [5].',
    performer: 'buffer',
    mode: 'FIFO queue plus monotonic maximum deque',
    action: 'Buffer removes dominated tail candidates when a larger coin weight enters.',
    stages: [
      {
        id: 'two-belt',
        slot: 'data',
        label: 'Keep the real FIFO order',
        value: 'The queue and helper deque have different jobs.',
        detail: 'After 3,1 arrive, queue=[3,1] and maxDQ=[3,1].',
        code: 'q.queue = append(q.queue, val)',
        hotspot: 'Dual arrival and helper belts',
        visual: 'Buffer routes each new weight to both tracks.',
        x: 18,
        y: 53,
      },
      {
        id: 'dominate',
        slot: 'anchor',
        label: 'Drop smaller helper tails',
        value: 'A later larger value outlives and dominates a smaller helper tail.',
        detail: 'enqueue(2) makes queue=[3,1,2], maxDQ=[3,2].',
        code: 'for len(q.maxDQ) > 0 && q.maxDQ[len(q.maxDQ)-1] < val { q.maxDQ = q.maxDQ[:len(q.maxDQ)-1] }; q.maxDQ = append(q.maxDQ, val)',
        hotspot: 'Descending helper belt',
        visual: 'Buffer ejects helper 1 but leaves real queue 1 untouched.',
        x: 50,
        y: 53,
      },
      {
        id: 'expire',
        slot: 'turn',
        label: 'Expire matching fronts only',
        value: 'A removed queue front leaves helper only if it is still the candidate front.',
        detail: 'The calls return max 3, dequeue 3, max 2, max 5, dequeue 1, max 5.',
        code: 'v := q.queue[0]; q.queue = q.queue[1:]; if len(q.maxDQ) > 0 && q.maxDQ[0] == v { q.maxDQ = q.maxDQ[1:] }; return v',
        hotspot: 'Twin exit gates',
        visual: 'Buffer lets queue 1 leave while helper 5 remains.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a brass pneumatic workshop with a FIFO arrival belt and a second descending helper belt of coin-weight tokens, each with independently hinged exit gates',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'the helper belt throws away smaller arrivals yet still knows the maximum of every future queue state',
      means:
        'Keep a descending candidate deque; on enqueue remove smaller tail candidates, on dequeue remove its head only when it equals the outgoing queue value.',
    },
  }),
  'prep-stacks-queues-implement-stack-with-min': depthRoom({
    roomId: 'prep-stacks-queues-stack-with-min-depth-v3-2026-10-27',
    canonicalName: 'Stack with Min',
    domain: 'Stacks & Queues',
    imagePath:
      '/assets/memory-scene-previews/prep-stacks-queues-stack-with-min-depth-v4-2026-10-29.png',
    turn: 'Buffer lifts the 2 plate; the new top immediately exposes its saved minimum 3.',
    performer: 'buffer',
    mode: 'per-node running minimum',
    action: 'Buffer stamps each new plate with the smaller of its value and the prior top note.',
    stages: [
      {
        id: 'pair',
        slot: 'data',
        label: 'Pair value with its current minimum',
        value: 'Every stack state has a minimum note on its top.',
        detail: 'Push 5,3,7 creates (5,5),(3,3),(7,3).',
        code: 'type minStackNode struct { val int; min int; next *minStackNode }',
        hotspot: 'Annotated metal plates',
        visual: 'Buffer attaches a note to every new plate.',
        x: 18,
        y: 53,
      },
      {
        id: 'push',
        slot: 'anchor',
        label: 'Stamp the smaller minimum',
        value: 'A new top note is min(new value, old top min).',
        detail: 'Push 2 makes the top pair (2,2).',
        code: 'm := val; if s.top != nil && s.top.min < m { m = s.top.min }; s.top = &minStackNode{val: val, min: m, next: s.top}',
        hotspot: 'Minimum stamping press',
        visual: 'Buffer compares 2 with the previous 3 note.',
        x: 50,
        y: 53,
      },
      {
        id: 'pop',
        slot: 'turn',
        label: 'Read the exposed top note',
        value: 'Popping restores the previous stack state and its exact minimum.',
        detail: 'After pop 2, Min()=3; later pop 7 and 3 leaves Min()=5.',
        code: 'v := s.top.val; s.top = s.top.next; return v',
        hotspot: 'Exposed prior minimum',
        visual: 'Buffer lifts plates and reads the note beneath.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a clockwork foundry stack of pancake-shaped metal plates, each plate carrying a tiny attached minimum note that descends with it when popped',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'the minimum can disappear when its plate is popped, yet the next exposed plate already knows the earlier minimum',
      means:
        'Store with each pushed value the minimum of that value and the previous top minimum; the top note is always the current stack minimum.',
    },
  }),
  'prep-stacks-queues-infix-to-postfix': depthRoom({
    roomId: 'prep-stacks-queues-infix-to-postfix-depth-v3-2026-10-27',
    canonicalName: 'Infix to Postfix',
    domain: 'Stacks & Queues',
    imagePath:
      '/assets/memory-scene-previews/prep-stacks-queues-infix-to-postfix-buffer-v6-2026-10-29.png',
    turn: 'Leo releases the operator stamps in the correct order, spelling 234*+5-.',
    performer: 'leo',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'infix string token handling',
        action: 'Small Buffer holds a 2 tile beside the complete infix input and postfix output.',
      },
    ],
    mode: 'operator stack shunting into postfix',
    action: 'Leo holds + while * enters, then releases * before + when - arrives.',
    stages: [
      {
        id: 'operands',
        slot: 'data',
        label: 'Emit operands immediately',
        value: 'Operands keep their encounter order in the postfix output.',
        detail: 'The input 2+3*4-5 begins output 234 as its numbers arrive.',
        code: "if c >= '0' && c <= '9' { out = append(out, byte(c)) }",
        hotspot: 'Output conveyor',
        visual: 'Leo passes each numeral straight through.',
        x: 18,
        y: 53,
      },
      {
        id: 'operators',
        slot: 'anchor',
        label: 'Hold operators by precedence',
        value: 'Pop waiting stronger or equal operators before a newcomer.',
        detail: 'At -, pop * then + before pushing -.',
        code: 'for len(ops) > 0 && prec(ops[len(ops)-1]) >= prec(c) { out = append(out, byte(ops[len(ops)-1))); ops = ops[:len(ops)-1] }; ops = append(ops, c)',
        hotspot: 'Precedence rack',
        visual: 'Leo releases multiplication before addition.',
        x: 50,
        y: 53,
      },
      {
        id: 'flush',
        slot: 'turn',
        label: 'Drain the rack',
        value: 'All operators eventually follow their operands.',
        detail: 'Return postfix 234*+5-.',
        code: 'for len(ops) > 0 { out = append(out, byte(ops[len(ops)-1))); ops = ops[:len(ops)-1] }; return string(out)',
        hotspot: 'Postfix ribbon',
        visual: 'Leo pulls out the complete 234*+5- strip.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a brass clockwork notation workshop where number tiles travel straight along an output conveyor while operator stamps wait on a precedence rack',
      who: 'canonical Leo with sculpted peach-clay face, round dark spectacles, and olive canvas jacket with miniature brass buckles',
      impossible:
        'the input reads 2+3*4-5, but the multiplication stamp must emerge before the waiting addition stamp',
      means:
        'Send operands directly to output; before pushing an operator, pop waiting operators of equal-or-higher precedence; flush at the end.',
    },
  }),
  'prep-stacks-queues-prefix-to-postfix': depthRoom({
    roomId: 'prep-stacks-queues-prefix-to-postfix-depth-v3-2026-10-27',
    canonicalName: 'Prefix to Postfix',
    domain: 'Stacks & Queues',
    imagePath:
      '/assets/memory-scene-previews/prep-stacks-queues-prefix-to-postfix-buffer-v6-2026-10-29.png',
    turn: 'Leo joins AB+ and CD- under the final * stamp to form AB+CD-*.',
    performer: 'leo',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'prefix string token handling',
        action: 'Small Buffer holds an A tile beside the reverse-scan prefix belt.',
      },
    ],
    mode: 'reverse scan with expression stack',
    action:
      'Leo reads the prefix belt backward and glues the top two partial ribbons before appending the operator.',
    stages: [
      {
        id: 'reverse',
        slot: 'data',
        label: 'Scan prefix backward',
        value: 'Operands enter the partial-expression stack as one-character strings.',
        detail: 'Read *+AB-CD from the final D toward the opening *.',
        code: 'for i := len(exp) - 1; i >= 0; i-- { c := exp[i] }',
        hotspot: 'Reverse prefix belt',
        visual: 'Leo turns the belt toward the rightmost operand.',
        x: 18,
        y: 53,
      },
      {
        id: 'join',
        slot: 'anchor',
        label: 'Pop a then b',
        value: "The top string is the operator's left expression during reverse scanning.",
        detail: 'Processing - builds CD-; processing + builds AB+.',
        code: 'a := stack[len(stack)-1]; b := stack[len(stack)-2]; stack = stack[:len(stack)-2]; stack = append(stack, a+b+string(c))',
        hotspot: 'Partial ribbon stack',
        visual: 'Leo glues the left ribbon, then right, then operator.',
        x: 50,
        y: 53,
      },
      {
        id: 'finish',
        slot: 'turn',
        label: 'Read the sole expression',
        value: 'The final operator joins both completed sides.',
        detail: 'The result is AB+CD-*.',
        code: 'return stack[len(stack)-1]',
        hotspot: 'Final notation ribbon',
        visual: 'Leo lifts the finished AB+CD-* strip.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a pneumatic notation workshop with prefix tiles *+AB-CD on a right-to-left conveyor and a stack of partial paper ribbons',
      who: 'canonical Leo with sculpted peach-clay face, round dark spectacles, and olive canvas jacket with miniature brass buckles',
      impossible:
        'an operator appears before its operands in prefix, but scanning backward makes two already-built operand ribbons available before the operator is processed',
      means:
        'Scan prefix from right to left; push operand strings; for operator pop a then b and push a+b+operator.',
    },
  }),
  'prep-stacks-queues-simplify-path': depthRoom({
    roomId: 'prep-stacks-queues-simplify-path-depth-v3-2026-10-27',
    canonicalName: 'Simplify Path',
    domain: 'Stacks & Queues',
    imagePath:
      '/assets/memory-scene-previews/prep-stacks-queues-simplify-path-depth-v4-2026-10-29.png',
    turn: 'Buffer removes pics after .. and the path plaque resolves to /home/docs.',
    performer: 'buffer',
    mode: 'directory-segment stack',
    action: 'Buffer pushes named door plaques and pops one for each valid parent step.',
    stages: [
      {
        id: 'split',
        slot: 'data',
        label: 'Split into path segments',
        value: "Empty segments and '.' do not change location.",
        detail: 'The catalog path is /../home/./pics/../docs/.',
        code: 'var stack []string; for _, part := range strings.Split(path, "/") { if part == "" || part == "." { continue } }',
        hotspot: 'Slash-separated plaque rail',
        visual: 'Buffer passes empty and current-room plaques without stacking.',
        x: 18,
        y: 53,
      },
      {
        id: 'navigate',
        slot: 'anchor',
        label: 'Push names and pop parents',
        value: "Each real name enters a directory; '..' cancels the latest one.",
        detail: 'home stays; pics is pushed then removed; docs is pushed.',
        code: 'if part == ".." { if len(stack) > 0 { stack = stack[:len(stack)-1] } } else { stack = append(stack, part) }',
        hotspot: 'Directory stack gate',
        visual: 'Buffer lifts pics away as the parent plaque arrives.',
        x: 50,
        y: 53,
      },
      {
        id: 'join',
        slot: 'turn',
        label: 'Join remaining directories',
        value: 'A canonical absolute path has one slash between retained names.',
        detail: 'The remaining [home,docs] becomes /home/docs.',
        code: 'return "/" + strings.Join(stack, "/")',
        hotspot: 'Canonical path sign',
        visual: 'Buffer mounts the final /home/docs plaque.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a brass pneumatic directory workshop with slash-separated name plaques moving through a corridor gate and a stack of entered room plaques',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'the written path enters pics, backs out through .., then ends inside docs, while extra slashes and . leave no trace',
      means:
        "Split on '/'; ignore empty and '.', pop one level for '..' when possible, push real names, then join the stack under a leading slash.",
    },
  }),
};
