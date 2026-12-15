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

type Seed = Omit<DepthRoom, 'facts' | 'hotspots'> &
  Readonly<{ stages: readonly [Stage, Stage, Stage] }>;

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
    hotspots: stages.map(({ id, label, value, code, x, y }) => ({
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

export const remainingDepthRoomsT: Readonly<Record<string, DepthRoom>> = {
  'prep-linked-lists-add-two-numbers': build({
    roomId: 'linked-lists-add-two-numbers-depth-v3-2026-10-27',
    canonicalName: 'Add Two Numbers',
    domain: 'Linked lists · digit addition with carry',
    imagePath:
      '/assets/memory-scene-previews/linked-lists-add-two-numbers-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya passes a gold carry bead from the tens fobs toward the hundreds fobs.',
    performer: 'tya',
    mode: 'walk both ones-first digit chains with carry',
    action: 'Tya transfers one carry bead after the middle digits sum to ten.',
    stages: [
      {
        id: 'inputs',
        slot: 'data',
        label: 'Start at both ones fobs',
        value: 'The two input chains are 2→4→3 and 5→6→4, with ones digits at the left.',
        detail:
          'Full verified input: l1=[2,4,3], l2=[5,6,4]. The target result is [7,0,8], representing 807.',
        code: 'dummy := &ListNode{}; tail := dummy; carry := 0',
        x: 58,
        y: 42,
      },
      {
        id: 'carry',
        slot: 'anchor',
        label: 'Carry out of the tens column',
        value: 'Ones give 2+5=7; tens give 4+6=10, so write 0 and carry 1.',
        detail:
          'The next output fob stores sum%10, and the gold bead stores sum/10 for the next pair.',
        code: 'for l1 != nil || l2 != nil || carry > 0 { sum := carry; if l1 != nil { sum += l1.Val; l1 = l1.Next }; if l2 != nil { sum += l2.Val; l2 = l2.Next }; tail.Next = &ListNode{Val: sum % 10}; tail = tail.Next; carry = sum / 10 }',
        x: 67,
        y: 42,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Finish the highest digit',
        value: 'Hundreds give 3+4+1=8, completing the lower 7→0→8 chain.',
        detail:
          'For l1=[2,4,3] and l2=[5,6,4], return [7,0,8]; keep looping while either chain or carry remains.',
        code: 'return dummy.Next',
        x: 67,
        y: 75,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop three-rail addition press with ones-first leather digit fobs',
      who: 'canonical Tya on her stool passing a gold carry bead',
      impossible: 'The middle output fob is zero even though its two input fobs sum to ten.',
      means: 'Write sum modulo ten at each node and carry the quotient into the next pair of fobs.',
    },
  }),
  'prep-linked-lists-copy-list-with-random-pointer': build({
    roomId: 'linked-lists-copy-random-pointer-depth-v3-2026-10-27',
    canonicalName: 'Copy List with Random Pointer',
    domain: 'Linked lists · deep-copy next and random edges',
    imagePath:
      '/assets/memory-scene-previews/linked-lists-copy-random-pointer-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya secures the source end of clone 13’s red random ribbon; its sewn arrowhead points back to pale clone 7, never to dark original 7.',
    performer: 'tya',
    mode: 'interweave clones, map random through original.Next, detach',
    action: 'Tya secures a random ribbon entirely within the fresh cloned chain.',
    stages: [
      {
        id: 'original',
        slot: 'data',
        label: 'Keep original identity distinct',
        value:
          'Dark original fobs are 7→13; only original 13 has a random ribbon back to original 7.',
        detail:
          'Verified two-node trace: values=[7,13], random=[null,0]. The target is a separate new 7→13 chain with clone 13 random→clone 7.',
        code: 'if head == nil { return nil }; for cur := head; cur != nil; { clone := &Node{Val: cur.Val, Next: cur.Next}; cur.Next = clone; cur = clone.Next }',
        x: 42,
        y: 40,
      },
      {
        id: 'random',
        slot: 'anchor',
        label: 'Route random to a cloned target',
        value:
          'The lower fresh 13 ribbon returns to lower fresh 7; no pale link touches the dark row.',
        detail:
          'After interweaving, every original target’s immediate Next is its corresponding clone.',
        code: 'for cur := head; cur != nil; cur = cur.Next.Next { if cur.Random != nil { cur.Next.Random = cur.Random.Next } }',
        x: 70,
        y: 68,
      },
      {
        id: 'detach',
        slot: 'turn',
        label: 'Separate the two chains',
        value: 'Dark 7→13 and pale 7→13 now have matching structure and no shared node or ribbon.',
        detail:
          'Return the pale clone head. This deep-copy rule also covers the catalog alias deep-copy-random-pointers.',
        code: 'dummy := &Node{}; tail := dummy; for cur := head; cur != nil; { tail.Next = cur.Next; tail = tail.Next; cur.Next = cur.Next.Next; cur = cur.Next }; return dummy.Next',
        x: 37,
        y: 69,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop two-felt-pad cloning bench with dark original and pale fresh leather fobs',
      who: 'canonical Tya fastening the lower random ribbon',
      impossible:
        'The copied ribbon returns to the same value but must never touch the original object.',
      means:
        'Every next and random edge in the copy must lead to a new corresponding node, never into the original list.',
    },
  }),
  'prep-linked-lists-delete-every-kth-node-in-dll': build({
    roomId: 'linked-lists-delete-every-kth-dll-depth-v3-2026-10-27',
    canonicalName: 'Delete Every Kth Node in DLL',
    domain: 'Linked lists · original-position deletion with two-way repairs',
    imagePath:
      '/assets/memory-scene-previews/linked-lists-delete-every-kth-dll-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya closes both directions of the gold link between surviving fobs 3 and 5.',
    performer: 'tya',
    mode: 'delete positions divisible by k and repair prev and next',
    action: 'Tya reconnects two surviving neighbors after removing the fourth original fob.',
    stages: [
      {
        id: 'positions',
        slot: 'data',
        label: 'Count original positions',
        value: 'The original six-fob double chain is 1↔2↔3↔4↔5↔6.',
        detail:
          'Full verified input: values=[1,2,3,4,5,6], k=2. The target survivor list is [1,3,5].',
        code: 'if head == nil || k <= 0 { return head }; position := 1; for node := head; node != nil; position++ { next := node.Next',
        x: 33,
        y: 28,
      },
      {
        id: 'remove',
        slot: 'anchor',
        label: 'Remove 2, 4, and 6',
        value:
          'Every second original fob goes into the red tray; the count does not restart on survivors.',
        detail:
          'For each selected node, link its prior survivor forward and its next survivor backward.',
        code: 'if position%k == 0 { prev, after := node.Prev, node.Next; if prev != nil { prev.Next = after } else { head = after }; if after != nil { after.Prev = prev } }',
        x: 76,
        y: 73,
      },
      {
        id: 'survivors',
        slot: 'turn',
        label: 'Both directions stay consistent',
        value: 'The lower survivor chain reads 1↔3↔5 with direct two-way links.',
        detail:
          'Return [1,3,5] for k=2; k<=0 or k greater than the list length leaves the chain unchanged.',
        code: 'node = next }; return head',
        x: 50,
        y: 63,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop two-rail fob display with a red tray for removed nodes',
      who: 'canonical Tya repairing a gold link with brass pliers',
      impossible:
        'Removing every even original fob leaves a chain that still travels correctly both forward and backward.',
      means:
        'Count positions in the original traversal, then update both neighboring pointers when deleting a selected node.',
    },
  }),
  'prep-linked-lists-delete-node': build({
    roomId: 'linked-lists-delete-node-depth-v3-2026-10-27',
    canonicalName: 'Delete Node',
    domain: 'Linked lists · delete known non-tail node without head',
    imagePath: '/assets/memory-scene-previews/linked-lists-delete-node-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya rubs a 5 label into 1 on the held fob and bypasses the old next fob.',
    performer: 'tya',
    mode: 'copy next value and skip next node',
    action: 'Tya relabels only the handed middle fob and reconnects it to 9.',
    stages: [
      {
        id: 'given',
        slot: 'data',
        label: 'Only the middle fob is handed over',
        value: 'The reference chain reads 4→5→1→9; Tya holds the fob at index 1, labeled 5.',
        detail:
          'Full verified input: values=[4,5,1,9], target index=1. The target list after deletion is [4,1,9].',
        code: 'node := givenNode; next := node.Next',
        x: 46,
        y: 20,
      },
      {
        id: 'copy',
        slot: 'anchor',
        label: 'Borrow next value',
        value:
          'The same held fob now carries 1 with a faint rubbed 5 imprint; no head access was needed.',
        detail: 'The handed node is guaranteed not to be the tail, so its Next value exists.',
        code: 'node.Val = next.Val',
        x: 36,
        y: 52,
      },
      {
        id: 'skip',
        slot: 'turn',
        label: 'Bypass the old next fob',
        value: 'The old 1 fob rests in the tray; the in-place chain reads 4→1→9.',
        detail:
          'For values=[4,5,1,9] deleting index 1, set node.Next=next.Next and return the resulting [4,1,9] list.',
        code: 'node.Next = next.Next',
        x: 72,
        y: 76,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop rubbing-and-relinking bench with one handed middle leather fob',
      who: 'canonical Tya holding the relabeled fob',
      impossible:
        'The node value 5 disappears without the worker ever reaching the head or unlinking the held node itself.',
      means:
        'Copy the following node’s value into the given node, then bypass that following node.',
    },
  }),
  'prep-linked-lists-detect-loop': build({
    roomId: 'linked-lists-detect-loop-depth-v3-2026-10-27',
    canonicalName: 'Detect Loop',
    domain: 'Linked lists · cycle entry by two pointers',
    imagePath: '/assets/memory-scene-previews/linked-lists-detect-loop-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya places two pointer markers together on leather fob 2, the entrance to the gold loop.',
    performer: 'tya',
    mode: 'Floyd meeting, reset one pointer, equal-speed entry walk',
    action: 'Tya marks the first fob reached twice by following next links.',
    stages: [
      {
        id: 'chain',
        slot: 'data',
        label: 'A tail link returns into the chain',
        value: 'The chain follows 1→2→3→4→5, then the tail link returns to fob 2.',
        detail:
          'Full verified input: values=[1,2,3,4,5], loopAt=1. The target is the node at index 1, value 2.',
        code: 'slow, fast := head, head',
        x: 71,
        y: 70,
      },
      {
        id: 'meet',
        slot: 'anchor',
        label: 'Find any meeting inside the loop',
        value: 'A one-link marker and a two-link marker eventually meet on the circular section.',
        detail:
          'If fast reaches nil, no cycle exists; a meeting proves there is a loop but not yet its entrance.',
        code: 'for fast != nil && fast.Next != nil { slow = slow.Next; fast = fast.Next.Next; if slow == fast { break } }',
        x: 64,
        y: 57,
      },
      {
        id: 'entry',
        slot: 'turn',
        label: 'Reset and meet at the entry',
        value: 'One marker restarts at fob 1; both advance one link and meet at fob 2.',
        detail:
          'Return the actual node 2 for loopAt=1, not merely true. A chain with tail→nil returns nil.',
        code: 'if fast == nil || fast.Next == nil { return nil }; slow = head; for slow != fast { slow = slow.Next; fast = fast.Next }; return slow',
        x: 45,
        y: 68,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop necklace table with a five-fob chain returning from 5 to 2',
      who: 'canonical Tya placing two inspection markers at the entrance',
      impossible:
        'The chain loops forever, yet two differently timed walkers can identify exactly where it begins.',
      means:
        'After slow and fast meet, restart one at head and walk both one step until their shared node is the cycle entry.',
    },
  }),
  'prep-linked-lists-find-intersection-of-two-lists': build({
    roomId: 'linked-lists-find-intersection-depth-v3-2026-10-27',
    canonicalName: 'Find Intersection of Two Lists',
    domain: 'Linked lists · shared-node identity via switched heads',
    imagePath:
      '/assets/memory-scene-previews/linked-lists-find-intersection-depth-v5-rug-2026-11-04.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya joins two prefix chains onto the same physical gold ring at fob 8.',
    performer: 'tya',
    mode: 'two walkers switch to opposite head and meet by identity',
    action: 'Tya fastens both colored prefixes to the one shared tail.',
    stages: [
      {
        id: 'prefixes',
        slot: 'data',
        label: 'Separate prefixes, one tail',
        value: 'Blue A begins 3→7; red B begins 9; both feed the same 8→4→5 physical tail.',
        detail:
          'Full verified input: prefixA=[3,7], prefixB=[9], shared=[8,4,5]. The target is the shared node holding 8.',
        code: 'if headA == nil || headB == nil { return nil }; pa, pb := headA, headB',
        x: 50,
        y: 42,
      },
      {
        id: 'switch',
        slot: 'anchor',
        label: 'Equalize path lengths',
        value: 'Each walker traverses its own prefix, the shared tail, then the other prefix.',
        detail:
          'Switching heads after nil makes both walkers travel the same total distance, even when prefixes differ in length.',
        code: 'for pa != pb { if pa == nil { pa = headB } else { pa = pa.Next }; if pb == nil { pb = headA } else { pb = pb.Next } }',
        x: 49,
        y: 62,
      },
      {
        id: 'shared',
        slot: 'turn',
        label: 'Meet on the same object',
        value: 'Both hands reach the one brown 8 fob, after which only one 4→5 tail continues.',
        detail:
          'Return the actual shared node 8, not any separate node with the same value; disjoint lists meet at nil.',
        code: 'return pa',
        x: 52,
        y: 58,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop V-shaped workbench with blue and red prefix chains merging into one brown tail',
      who: 'canonical Tya fastening both chains to fob 8',
      impossible:
        'Two unequal prefix lengths arrive at the same physical tail node when their walkers switch starts.',
      means:
        'Switching each walker to the other head equalizes traveled distance; pointer equality finds the shared object.',
    },
  }),
  'prep-linked-lists-find-node': build({
    roomId: 'linked-lists-find-node-depth-v3-2026-10-27',
    canonicalName: 'Find Node',
    domain: 'Linked lists · first matching node traversal',
    imagePath: '/assets/memory-scene-previews/linked-lists-find-node-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya clips a brass bookmark onto the first fob labeled 4, keeping its 1→5 suffix attached.',
    performer: 'tya',
    mode: 'walk next links until first value match',
    action: 'Tya lights and bookmarks the matching fob itself.',
    stages: [
      {
        id: 'head',
        slot: 'data',
        label: 'Start from the head',
        value: 'The intact five-fob chain reads 3→1→4→1→5.',
        detail:
          'Full verified input: values=[3,1,4,1,5], val=4. The target is node index 2 holding 4, with suffix 4→1→5.',
        code: 'cur := head',
        x: 27,
        y: 31,
      },
      {
        id: 'scan',
        slot: 'anchor',
        label: 'Compare in chain order',
        value: 'The lamp passes 3 and 1 before the first 4 fob catches its beam.',
        detail: 'Only follow Next; return as soon as a value equals the requested 4.',
        code: 'for cur != nil && cur.Val != val { cur = cur.Next }',
        x: 54,
        y: 39,
      },
      {
        id: 'node',
        slot: 'turn',
        label: 'Return the fob, not a copied value',
        value: 'The bookmark sits on original fob 4, whose links still lead to 1 and 5.',
        detail: 'Return node[2], value 4; if no value matches, return nil.',
        code: 'return cur',
        x: 77,
        y: 69,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop inspection rail with one movable lamp and bookmark clip',
      who: 'canonical Tya lighting the original 4 fob',
      impossible:
        'The requested answer includes the remaining chain, although the search condition names only a value.',
      means: 'Return the first matching node pointer itself; its Next links preserve the suffix.',
    },
  }),
  'prep-linked-lists-flatten-doubly-linked-list': build({
    roomId: 'linked-lists-flatten-doubly-depth-v3-2026-10-27',
    canonicalName: 'Flatten Doubly Linked List',
    domain: 'Linked lists · depth-first multilevel splice',
    imagePath:
      '/assets/memory-scene-previews/linked-lists-flatten-doubly-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya hoists the 7 child fob directly after parent 2 while preserving a return path to 3.',
    performer: 'tya',
    mode: 'stack next then child, splice both directions, clear child',
    action: 'Tya clips the child chain into the main chain before the saved next fob.',
    stages: [
      {
        id: 'levels',
        slot: 'data',
        label: 'Keep the parent and child order',
        value: 'Main chain 1↔2↔3↔4 has a child at 2 descending through 7↔8↔9.',
        detail:
          'Full verified input: main=[1,2,3,4], child(2)=[7,8,9]. The target flat order is [1,2,7,8,9,3,4].',
        code: 'if head == nil { return nil }; stack := []*MultilevelNode{head}; var prev *MultilevelNode',
        x: 57,
        y: 20,
      },
      {
        id: 'priority',
        slot: 'anchor',
        label: 'Visit child before saved next',
        value: 'The child fob 7 is hoisted after 2; fob 3 waits until after 9.',
        detail:
          'Push original Next before Child on a LIFO stack so the child list comes out first.',
        code: 'for len(stack) > 0 { node := stack[len(stack)-1]; stack = stack[:len(stack)-1]; if node.Next != nil { stack = append(stack, node.Next) }; if node.Child != nil { stack = append(stack, node.Child); node.Child = nil }',
        x: 51,
        y: 43,
      },
      {
        id: 'flat',
        slot: 'turn',
        label: 'Repair both link directions',
        value: 'The foreground strip reads 1↔2↔7↔8↔9↔3↔4 with no child hook left.',
        detail:
          'Return head after reconnecting both Next and Prev for every popped node and clearing every Child pointer.',
        code: 'if prev != nil { prev.Next = node; node.Prev = prev } else { node.Prev = nil }; prev = node }; return head',
        x: 52,
        y: 77,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop hoist with a main rail, child chain, and flat foreground strip',
      who: 'canonical Tya lifting child fob 7 with a gold hook',
      impossible:
        'The lower child chain lands inside the upper chain before the parent’s original successor.',
      means:
        'Save original next, traverse child first, splice bidirectional links, and remove child pointers.',
    },
  }),
};
