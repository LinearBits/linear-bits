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

export const remainingDepthRoomsV: Readonly<Record<string, DepthRoom>> = {
  'prep-linked-lists-insert-into-a-sorted-circular-linked-list': build({
    roomId: 'linked-lists-insert-sorted-circular-depth-v3-2026-10-27',
    canonicalName: 'Insert into a Sorted Circular Linked List',
    domain: 'Linked lists · normal gap or maximum-to-minimum wrap',
    imagePath:
      '/assets/memory-scene-previews/linked-lists-insert-sorted-circular-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya clips a pale 2 fob between 1 and the given 3 fob on a circular brass carousel.',
    performer: 'tya',
    mode: 'scan a circular gap and splice once',
    action: 'Tya links the new fob into the ordinary increasing 1-to-3 gap.',
    stages: [
      {
        id: 'circle',
        slot: 'data',
        label: 'Start at the given fob, not the minimum',
        value: 'The original circle, read from given fob 3, is 3→4→1→back to 3.',
        detail:
          'Full verified input: values=[3,4,1], insertVal=2. The target traversal from the same given node is [3,4,1,2].',
        code: 'if head == nil { node := &Node{Val: insertVal}; node.Next = node; return node }; prev, cur := head, head.Next',
        x: 82,
        y: 32,
      },
      {
        id: 'gap',
        slot: 'anchor',
        label: 'Choose the legal gap',
        value:
          'The 4→1 edge crosses the maximum-to-minimum seam; 1→3 is an ordinary gap that accepts 2.',
        detail:
          'Insert in a normal prev<=value<=cur gap, or at the wrap when value is above the maximum or below the minimum.',
        code: 'for { normal := prev.Val <= insertVal && insertVal <= cur.Val; wrap := prev.Val > cur.Val && (insertVal >= prev.Val || insertVal <= cur.Val); if normal || wrap { break }; prev, cur = cur, cur.Next; if prev == head { break } }',
        x: 65,
        y: 68,
      },
      {
        id: 'insert',
        slot: 'turn',
        label: 'Splice without changing the returned start',
        value: 'The finished circle reads 3→4→1→2→back to the original 3.',
        detail:
          'For [3,4,1] inserting 2, return the original given node 3 and preserve circular sorted order.',
        code: 'node := &Node{Val: insertVal, Next: cur}; prev.Next = node; return head',
        x: 47,
        y: 65,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop brass carousel with one pale new fob and a marked given start',
      who: 'canonical Tya clipping a 2 fob into the ring',
      impossible:
        'The visible circle starts at 3 rather than its minimum, yet it remains sorted around the wrap.',
      means:
        'Scan circular neighboring gaps; use a normal ordered gap or the high-to-low seam, then return the given node.',
    },
  }),
  'prep-linked-lists-last-men-standing': build({
    roomId: 'linked-lists-last-men-standing-depth-v3-2026-10-27',
    canonicalName: 'Last Men Standing',
    domain: 'Linked lists · circular Josephus elimination',
    imagePath:
      '/assets/memory-scene-previews/linked-lists-last-men-standing-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya unclips the final numbered seat 5, leaving only seat 3 on the carousel.',
    performer: 'tya',
    mode: 'count k around a circular chain and unlink each selected seat',
    action: 'Tya gently removes the fourth selected wooden seat tag.',
    stages: [
      {
        id: 'seats',
        slot: 'data',
        label: 'Stand five numbered seats in a circle',
        value: 'The toy seats 1, 2, 3, 4, 5 form a circular next-link chain; counting starts at 1.',
        detail: 'Full verified input: n=5, k=2. The target surviving number is 3.',
        code: 'head := &ListNode{Val: 1}; cur := head; for i := 2; i <= n; i++ { cur.Next = &ListNode{Val: i}; cur = cur.Next }; cur.Next = head',
        x: 37,
        y: 38,
      },
      {
        id: 'remove',
        slot: 'anchor',
        label: 'Remove every second counted seat',
        value:
          'The removed seat tags land in order 2, 4, 1, 5 while the pointer continues from each successor.',
        detail:
          'Count k-1 moves from the current seat, unlink the selected seat, then resume at the next linked seat.',
        code: 'for cur.Next != cur { for i := 1; i < k; i++ { cur = cur.Next }; cur.Next = cur.Next.Next }',
        x: 75,
        y: 74,
      },
      {
        id: 'survivor',
        slot: 'turn',
        label: 'One seat remains',
        value: 'Only wooden seat 3 remains attached to the central carousel.',
        detail: 'For n=5 and k=2, the removal order is 2,4,1,5, so return 3.',
        code: 'return cur.Val',
        x: 32,
        y: 56,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop wooden seat carousel with a brass counting pointer and felt removal tray',
      who: 'canonical Tya unclipping one harmless toy seat tag',
      impossible:
        'A count that restarts after each removal leaves seat 3 despite seat 3 being counted earlier.',
      means:
        'Keep the remaining seats circular, advance k counts from the current successor, and unlink exactly that seat.',
    },
  }),
  'prep-linked-lists-merge-two-sorted-lists': build({
    roomId: 'linked-lists-merge-two-sorted-depth-v3-2026-10-27',
    canonicalName: 'Merge Two Sorted Lists',
    domain: 'Linked lists · two-head ordered splice',
    imagePath:
      '/assets/memory-scene-previews/linked-lists-merge-two-sorted-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya clips the blue 2 after the two 1 fobs while comparing the heads of both source racks.',
    performer: 'tya',
    mode: 'attach smaller current node, then append leftover chain',
    action: 'Tya reuses the next smallest existing fob in a lower output chain.',
    stages: [
      {
        id: 'sources',
        slot: 'data',
        label: 'Two already sorted input chains',
        value: 'Blue input is 1→2→4 and red input is 1→3→4.',
        detail:
          'Full verified input: l1=[1,2,4], l2=[1,3,4]. The target merged chain is [1,1,2,3,4,4].',
        code: 'dummy := &ListNode{}; tail := dummy',
        x: 54,
        y: 30,
      },
      {
        id: 'choose',
        slot: 'anchor',
        label: 'Take the smaller head',
        value:
          'The red 1 precedes blue 1 on a tie; blue 2 is smaller than red 3 and is clipped next.',
        detail:
          'Compare only current heads because both remaining suffixes are already sorted; reuse each node.',
        code: 'for l1 != nil && l2 != nil { if l1.Val < l2.Val { tail.Next, l1 = l1, l1.Next } else { tail.Next, l2 = l2, l2.Next }; tail = tail.Next }',
        x: 52,
        y: 63,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Attach whichever suffix remains',
        value: 'The lower chain reads 1→1→2→3→4→4, still using blue and red leather identities.',
        detail:
          'For [1,2,4] and [1,3,4], return [1,1,2,3,4,4]; either empty input simply contributes no nodes.',
        code: 'if l1 != nil { tail.Next = l1 } else { tail.Next = l2 }; return dummy.Next',
        x: 54,
        y: 72,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop blue and red source racks feeding one lower merged rail',
      who: 'canonical Tya clipping an existing blue fob into the output',
      impossible:
        'Two colored chains become one ordered chain without changing any fob’s numeric label.',
      means:
        'Repeatedly splice the smaller current node from the two sorted heads, then attach the remaining suffix.',
    },
  }),
  'prep-linked-lists-print-from-end': build({
    roomId: 'linked-lists-print-from-end-depth-v3-2026-10-27',
    canonicalName: 'Print from End',
    domain: 'Linked lists · postorder output without mutation',
    imagePath:
      '/assets/memory-scene-previews/linked-lists-print-from-end-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya places a paper rubbing of tail fob 4 first while leaving the real chain intact.',
    performer: 'tya',
    mode: 'recurse to tail, append values while unwinding',
    action: 'Tya puts the tail rubbing at the beginning of a separate output tray.',
    stages: [
      {
        id: 'original',
        slot: 'data',
        label: 'Keep the source links untouched',
        value: 'The real upper chain remains 1→2→3→4, with every gold link still connected.',
        detail:
          'Full verified input: values=[1,2,3,4]. The target returned value array is [4,3,2,1], with no list mutation.',
        code: 'out := []int{}',
        x: 54,
        y: 21,
      },
      {
        id: 'tail',
        slot: 'anchor',
        label: 'Travel forward before writing',
        value:
          'Tya follows Next to the end and makes a rubbing only when returning from the last fob.',
        detail:
          'Recursion holds the earlier fobs while the walk reaches nil; it does not reverse any actual link.',
        code: 'var walk func(*ListNode); walk = func(node *ListNode) { if node == nil { return }; walk(node.Next); out = append(out, node.Val) }',
        x: 52,
        y: 51,
      },
      {
        id: 'unwind',
        slot: 'turn',
        label: 'Record tail before head',
        value: 'The paper output reads 4, 3, 2, 1 while the leather source still reads 1→2→3→4.',
        detail:
          'For [1,2,3,4], return [4,3,2,1] and keep the original nodes and Next links unchanged.',
        code: 'walk(head); return out',
        x: 57,
        y: 78,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop rubbing press with an untouched upper chain and separate paper output tray',
      who: 'canonical Tya placing the tail’s paper rubbing first',
      impossible:
        'The output reads backward while every original gold Next link still points forward.',
      means:
        'Traverse to the tail first and record node values on the way back, leaving the list unchanged.',
    },
  }),
  'prep-linked-lists-reverse-nodes-in-k-group': build({
    roomId: 'linked-lists-reverse-k-group-depth-v3-2026-10-27',
    canonicalName: 'Reverse Nodes in K Group',
    domain: 'Linked lists · complete-group pointer reversal',
    imagePath:
      '/assets/memory-scene-previews/linked-lists-reverse-k-group-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya closes the second pair’s gold link as 4→3 while the lone 5 stays untouched.',
    performer: 'tya',
    supportingCharacters: [
      {
        id: 'destiny',
        role: 'support',
        mode: 'incomplete k-group exit',
        action:
          'Destiny peeks from the right hatch behind a lone 5 fob; the short final group triggers getKth==nil and returns unchanged.',
      },
    ],
    mode: 'find full k group, reverse links, reconnect boundary',
    action: 'Tya relinks two whole fobs within the second complete pair.',
    stages: [
      {
        id: 'groups',
        slot: 'data',
        label: 'Count complete groups only',
        value: 'The original reference chain is 1→2→3→4→5, with k=2.',
        detail:
          'Full verified input: values=[1,2,3,4,5], k=2. The target linked order is [2,1,4,3,5].',
        code: 'dummy := &ListNode{Next: head}; groupPrev := dummy; for { kth := groupPrev; for i := 0; i < k; i++ { kth = kth.Next; if kth == nil { return dummy.Next } }',
        x: 33,
        y: 18,
      },
      {
        id: 'reverse',
        slot: 'anchor',
        label: 'Reverse each full pair’s links',
        value: 'The first pair becomes 2→1 and the second becomes 4→3.',
        detail:
          'Save the node after a full group, reverse exactly k Next links, and leave the lone final 5 in original order.',
        code: 'groupNext := kth.Next; prev, cur := groupNext, groupPrev.Next; for cur != groupNext { next := cur.Next; cur.Next = prev; prev, cur = cur, next }',
        x: 61,
        y: 68,
      },
      {
        id: 'reconnect',
        slot: 'turn',
        label: 'Reconnect boundaries, keep short tail',
        value: 'The real chain reads 2→1 | 4→3 | 5, and the final single 5 was never turned.',
        detail: 'For [1,2,3,4,5] with k=2, return [2,1,4,3,5]. Node values stay on their own fobs.',
        code: 'oldHead := groupPrev.Next; groupPrev.Next = kth; groupPrev = oldHead }',
        x: 78,
        y: 68,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop felt bench with paired gold fobs and copper group dividers',
      who: 'canonical Tya closing a link between the 4 and 3 fobs',
      impossible:
        'Both complete pairs reverse direction but the final unpaired fob 5 remains fixed.',
      means:
        'Reverse links only after finding a full k-node group, reconnect its ends, and leave a short suffix alone.',
    },
  }),
  'prep-linked-lists-sort-linked-list': build({
    roomId: 'linked-lists-sort-list-depth-v3-2026-10-27',
    canonicalName: 'Sort Linked List',
    domain: 'Linked lists · merge sort by split and splice',
    imagePath: '/assets/memory-scene-previews/linked-lists-sort-list-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya clips the fob 2 behind fob 1 while merging two sorted half chains.',
    performer: 'tya',
    mode: 'slow-fast split, recursively sort halves, merge by smaller head',
    action: 'Tya chooses the next smaller head from two sorted halves.',
    stages: [
      {
        id: 'source',
        slot: 'data',
        label: 'Start with an unsorted chain',
        value: 'The source reference chain reads 4→2→1→3.',
        detail:
          'Full verified input: values=[4,2,1,3]. The target sorted linked order is [1,2,3,4].',
        code: 'if head == nil || head.Next == nil { return head }; slow, fast := head, head.Next',
        x: 65,
        y: 17,
      },
      {
        id: 'halves',
        slot: 'anchor',
        label: 'Split and sort halves',
        value: 'The left half sorts into 2→4 and the right half sorts into 1→3.',
        detail:
          'A slow-fast walk finds the midpoint; cut one link, recursively sort both smaller chains, then merge.',
        code: 'for fast != nil && fast.Next != nil { slow, fast = slow.Next, fast.Next.Next }; mid := slow.Next; slow.Next = nil; left := sortLinkedList(head); right := sortLinkedList(mid)',
        x: 74,
        y: 47,
      },
      {
        id: 'merged',
        slot: 'turn',
        label: 'Merge into one sorted chain',
        value: 'The foreground fobs read 1→2→3→4, reusing the same four leather identities.',
        detail:
          'For [4,2,1,3], return [1,2,3,4]; the merge chooses the smaller current head each time.',
        code: 'return mergeSorted(left, right)',
        x: 61,
        y: 74,
      },
    ],
    probe: {
      room: 'the Family Chain Workshop merge-sort bench with a source card, two sorted half bins, and one final felt strip',
      who: 'canonical Tya fastening fob 2 behind fob 1',
      impossible:
        'One unsorted chain becomes ordered while its original four fobs retain their individual leather identities.',
      means:
        'Split by slow and fast pointers, sort each half recursively, then splice the smaller heads into one chain.',
    },
  }),
};
