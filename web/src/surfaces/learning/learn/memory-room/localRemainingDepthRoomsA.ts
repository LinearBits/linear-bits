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

export const remainingDepthRoomsA: Readonly<Record<string, DepthRoom>> = {
  'valid-palindrome-core': build({
    roomId: 'free-valid-palindrome-depth-v3-2026-10-27',
    canonicalName: 'Valid palindrome',
    domain: 'Strings · two pointers',
    imagePath: '/assets/memory-scene-previews/free-valid-palindrome-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'The left Buffer lifts A after the right reader has skipped the exclamation tile.',
    performer: 'buffer',
    mode: 'inward two-pointer comparison',
    supportingCharacters: [
      {
        id: 'destiny',
        role: 'support',
        mode: 'mismatch exit',
        action:
          'Destiny peeks from the separate hatch with A ≠ x → false when a normalized pair differs.',
      },
    ],
    action:
      'The left Buffer lifts A while the right Buffer holds a at the opposing end of the rail.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Skip nonletters and nondigits',
        value: 'The punctuation tile stays on the rail while the right reader steps inward.',
        detail: 'Only alphanumeric characters participate; empty cleaned input is a palindrome.',
        code: 'for l < r && !isAlnum(s[l]) { l++ }; for l < r && !isAlnum(s[r]) { r-- }',
        x: 91,
        y: 55,
      },
      {
        id: 'compare',
        slot: 'anchor',
        label: 'Compare folded case',
        value: 'The outer A and a tiles match once case is folded.',
        detail: 'The two pointers compare only retained symbols, and any mismatch returns false.',
        code: 'if toLower(s[l]) != toLower(s[r]) { return false }',
        x: 60,
        y: 50,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Walk toward the middle',
        value: 'Both readers advance only after a matching pair.',
        detail:
          'Ab_a! folds to aba; advance both readers after each match and return true when the loop ends.',
        code: 'l++; r--',
        x: 35,
        y: 55,
      },
    ],
    probe: {
      room: 'the tile weaver’s gallery with a long cedar character rail and a punctuation tile',
      who: 'two canonical Buffers at opposite ends, with Bruno watching from the rear',
      impossible:
        'The right reader ignores a visible exclamation tile and still judges the whole string.',
      means:
        'Only alphanumeric characters count; after case folding, every inward pair must match.',
    },
  }),
  'frequency-counts-core': build({
    roomId: 'free-frequency-counts-depth-v3-2026-10-27',
    canonicalName: 'Build a frequency table',
    domain: 'Hash maps',
    imagePath: '/assets/memory-scene-previews/frequency-table-shared-cabinet-v1.png',
    imageWidth: 1671,
    imageHeight: 941,
    plateApproved: true,
    turn: 'Quest slides the third 1 tile under key 1 and clicks its third tally bead into place.',
    performer: 'prof-quest',
    mode: 'single-pass frequency tally',
    action: 'Quest uses his lens to check each numbered key before adding its tally bead.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Start an empty table',
        value: 'Six tiles read [1,1,1,2,2,3]; each distinct value has one cabinet key.',
        detail: 'The table starts empty, so a missing key has count zero.',
        code: 'counts := map[int]int{}',
        x: 31,
        y: 66,
      },
      {
        id: 'count',
        slot: 'anchor',
        label: 'Count each occurrence',
        value: 'Quest adds one bead to the matching key for each tile, including the third 1.',
        detail:
          'One pass uses a hash map; merge adds one to an existing count or starts it at one.',
        code: 'for _, value := range nums { counts[value]++ }',
        x: 55,
        y: 66,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Return every count',
        value: 'The three key pouches read 1→3, 2→2, and 3→1.',
        detail: 'Return {1:3, 2:2, 3:1}; Top K reuses these same counts.',
        code: 'return counts',
        x: 80,
        y: 65,
      },
    ],
    probe: {
      room: 'the warm timber hall with the shared brass key cabinet and six numbered tiles',
      who: 'canonical Prof. Quest holding the magnifying lens beside the count pouches',
      impossible: 'Three separate 1 tiles raise one key pouch to a count of three.',
      means:
        'A hash key identifies the item kind; increment its count once for each input occurrence.',
    },
  }),
  'reverse-linked-list': build({
    roomId: 'free-reverse-linked-list-depth-v3-2026-10-27',
    canonicalName: 'Reverse linked list',
    domain: 'Linked lists',
    imagePath: '/assets/memory-scene-previews/free-reverse-linked-list-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya saves the next gold link before turning the current link backward toward the reversed chain.',
    performer: 'tya',
    mode: 'iterative pointer rewiring',
    action: 'Tya grips the gold connector while Ben watches the intact remaining chain.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Name both sides',
        value: 'The left part is already reversed; the right part remains reachable from current.',
        detail: 'Start with prev=nil and curr=head; an empty list returns nil.',
        code: 'var prev *ListNode; curr := head',
        x: 26,
        y: 29,
      },
      {
        id: 'save',
        slot: 'anchor',
        label: 'Save before turning',
        value: 'Tya holds the next connector before turning the current one toward prev.',
        detail: 'If current.Next is overwritten first, the untouched suffix is lost.',
        code: 'next := curr.Next; curr.Next = prev',
        x: 62,
        y: 27,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Advance both hands',
        value: 'The saved connector keeps the remaining fobs reachable for the next turn.',
        detail: 'After all five fobs are rewired, prev is the new head of [5,4,3,2,1].',
        code: 'prev, curr = curr, next',
        x: 80,
        y: 28,
      },
    ],
    probe: {
      room: 'the family chain workshop with five leather fobs joined by gold links',
      who: 'canonical Tya on her stool, with Ben holding a donut as witness',
      impossible: 'The chain changes direction without dropping the unturned half.',
      means:
        'Save the forward pointer before reversing the current link, then advance both pointers.',
    },
  }),
  'validate-parentheses-core': build({
    roomId: 'free-validate-parentheses-depth-v3-2026-10-27',
    canonicalName: 'Validate parentheses',
    domain: 'Stacks',
    imagePath:
      '/assets/memory-scene-previews/free-validate-parentheses-depth-v5-rug-2026-10-29.png',
    imageWidth: 1672,
    imageHeight: 941,
    plateApproved: true,
    turn: 'Buffer brings a round closer to the square opener at the top of the stack; the mismatch jams the press.',
    performer: 'buffer',
    mode: 'LIFO opener matching',
    action: 'Buffer presses one round closer against the top square opener.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Push each opener',
        value: 'The earlier round opener sits below the newer square opener.',
        detail: 'For ([)], scanning the first two symbols leaves [ on top of (.',
        code: 'if isOpen(ch) { stack = append(stack, ch); continue }',
        x: 27,
        y: 66,
      },
      {
        id: 'compare',
        slot: 'anchor',
        label: 'Match only the top',
        value: 'The round closer cannot reach the buried round opener past the square top.',
        detail: 'A closing delimiter must match the most recent unmatched opening delimiter.',
        code: 'if len(stack) == 0 || stack[len(stack)-1] != matchingOpen(ch) { return false }',
        x: 56,
        y: 31,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Empty stack means valid',
        value: 'The jam proves ([)] is false; a fully matched sequence empties the press.',
        detail: 'After each correct match, pop once; at the end no opener may remain.',
        code: 'stack = stack[:len(stack)-1]',
        x: 86,
        y: 51,
      },
    ],
    probe: {
      room: 'the brass clockwork foundry with a spring-loaded bracket press',
      who: 'canonical Buffer with gray BUFFERING cap and brass glasses',
      impossible:
        'A visible round opener exists in the machine, yet the arriving round closer is rejected.',
      means:
        'Only the top unmatched opener may meet a closer; nesting enforces last-in-first-out order.',
    },
  }),
  'tree-traversals': build({
    roomId: 'free-tree-traversals-depth-v3-2026-10-27',
    canonicalName: 'Tree traversals',
    domain: 'Trees',
    imagePath: '/assets/memory-scene-previews/free-tree-traversals-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Badger rings the root bell before descending left, recording preorder tickets as he goes.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'destiny',
        role: 'support',
        mode: 'nil-node recursive guard',
        action:
          'Destiny peeks from the right trap door behind a blank twig as Badger returns before recording a nonexistent node.',
      },
    ],
    mode: 'recursive preorder traversal',
    action: 'Badger steps from the root landing toward the left branch.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Begin at the root',
        value:
          'The highest landing branches to two smaller landings; an empty stairwell yields no tickets.',
        detail: 'The sample tree is [4,2,6,1,3,5,7].',
        code: 'if node == nil { return }; result = append(result, node.Val)',
        x: 52,
        y: 20,
      },
      {
        id: 'branch',
        slot: 'anchor',
        label: 'Finish left before right',
        value: 'Badger descends the left branch and returns before taking the right branch.',
        detail: 'Preorder visits node, left subtree, then right subtree.',
        code: 'walk(node.Left); walk(node.Right)',
        x: 29,
        y: 44,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Read the visit tickets',
        value: 'The ticket rail records 4,2,1,3,6,5,7.',
        detail:
          'Inorder moves the append between calls; postorder moves it after both calls; level order uses a queue.',
        code: 'return result',
        x: 67,
        y: 82,
      },
    ],
    probe: {
      room: 'the grand spiral stairwell with seven numbered tree landings and a visit-ticket rail',
      who: 'canonical Badger in a yellow miner helmet, with a full-height human witness',
      impossible:
        'The visit tickets show the root before its descendants even though the stairwell has no straight corridor.',
      means:
        'Preorder emits a node on arrival, then recursively finishes the left subtree before the right.',
    },
  }),
  'trie-methods-core': build({
    roomId: 'free-trie-methods-depth-v3-2026-10-27',
    canonicalName: 'Implement trie methods',
    domain: 'Tries',
    imagePath: '/assets/memory-scene-previews/free-trie-methods-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Buffer follows the shared A-P-P drawers, then opens L and E without removing the word marker at APP.',
    performer: 'buffer',
    mode: 'prefix path with terminal markers',
    action: 'Buffer opens the L drawer while the APP rooster marker remains latched behind him.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Follow or create a path',
        value: 'The A-P-P drawers are shared by app and apple.',
        detail: 'Insert creates missing child nodes, one character at a time.',
        code: "for i := 0; i < len(word); i++ { idx := word[i] - 'a'; if node.children[idx] == nil { node.children[idx] = &TrieNode{} }; node = node.children[idx] }; node.isEnd = true",
        x: 30,
        y: 31,
      },
      {
        id: 'terminal',
        slot: 'anchor',
        label: 'Mark complete words',
        value: 'A rooster knocker marks APP and another marks APPLE; AP has no knocker.',
        detail: 'Search(app) is true, but search(ap) is false despite the AP path existing.',
        code: 'return node != nil && node.isEnd',
        x: 52,
        y: 31,
      },
      {
        id: 'prefix',
        slot: 'turn',
        label: 'Ask only for a prefix path',
        value: 'The path through A-P-P exists whether or not the walk stops at a knocker.',
        detail: 'startsWith(app) is true; a prefix query does not require a terminal flag.',
        code: 'return node != nil',
        x: 82,
        y: 31,
      },
    ],
    probe: {
      room: 'the grand atrium conservatory with branching cedar letter drawers and rooster knockers',
      who: 'canonical Buffer with a full-height human witness for tree scale',
      impossible: 'The AP path exists but cannot claim to be a complete word, while APP can.',
      means:
        'Trie paths encode prefixes; a separate terminal flag distinguishes complete inserted words.',
    },
  }),
};
