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

export const remainingDepthRoomsAH: Readonly<Record<string, DepthRoom>> = {
  'prep-tries-find-distinct-palindromic-sub': depthRoom({
    roomId: 'prep-tries-distinct-palindromic-substrings-depth-v3-2026-10-27',
    canonicalName: 'Find Distinct Palindromic Substrings',
    domain: 'Trie · distinct palindrome paths',
    imagePath:
      '/assets/memory-scene-previews/prep-tries-distinct-palindromic-substrings-depth-v4-rug-2026-10-29.png',
    turn: 'Buffer traces the four mirrored path badges a, aa, aba, b and the tally reads 4.',
    performer: 'buffer',
    mode: 'suffix trie path enumeration with palindrome test',
    action:
      'Buffer weaves all suffix paths through shared nodes and stamps only mirrored spellings.',
    stages: [
      {
        id: 'suffixes',
        slot: 'data',
        label: 'Insert every suffix into one trie',
        value: 'Shared prefixes reuse existing paths.',
        detail: 'For aaba, suffix starts are aaba, aba, ba, a.',
        code: 'for i := 0; i < len(s); i++ { node := root; for j := i; j < len(s); j++ { ch := rune(s[j]); if node.children[ch] == nil { node.children[ch] = newSuffixTrieNode() }; node = node.children[ch] } }',
        hotspot: 'Woven suffix branches',
        visual: 'Buffer threads the four suffix ribbons through shared pins.',
        x: 18,
        y: 53,
      },
      {
        id: 'paths',
        slot: 'anchor',
        label: 'Spell each unique node path',
        value: 'One trie path represents one distinct substring spelling.',
        detail: 'The a path is shared; aa, aba, and b have their own mirrored paths.',
        code: 'for ch, child := range node.children { count += findPaliSub(child, s+string(ch), seen) }',
        hotspot: 'Shared a branch',
        visual: 'Buffer follows each branch once and tests its spelling.',
        x: 50,
        y: 53,
      },
      {
        id: 'count',
        slot: 'turn',
        label: 'Count mirrored paths',
        value: 'A path contributes only if it is nonempty and palindromic.',
        detail: 'a, aa, aba, b pass; the distinct count is 4.',
        code: 'if isPalindrome(s) && s != "" && !seen[s] { seen[s] = true; count++ }; return count',
        hotspot: 'Four mirrored badges',
        visual: 'Buffer sets four unique badges in the tray.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a tile-weaver gallery where the four-letter ribbon aaba branches into a handmade suffix trie of woven paths, with four mirrored felt badges for a, aa, aba, and b',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'the letter a appears in several substring positions, but the path spelling a is shared and must count only once',
      means:
        'Insert every suffix path into one trie; each unique node path spells one substring, so count a path only if it reads the same backward and forward.',
    },
  }),
  'prep-tries-longest-repeated-substring': depthRoom({
    roomId: 'prep-tries-longest-repeated-substring-depth-v3-2026-10-27',
    canonicalName: 'Longest Repeated Substring',
    domain: 'Strings · suffix ordering',
    imagePath:
      '/assets/memory-scene-previews/prep-tries-longest-repeated-substring-depth-v4-rug-2026-10-29.png',
    turn: 'Buffer aligns sorted anana and ana ribbons; the caliper reads their shared ana and the target tray holds ana.',
    performer: 'buffer',
    mode: 'sorted suffixes and adjacent LCP',
    action: 'Buffer sorts suffix ribbons and measures overlap only between neighboring ribbons.',
    stages: [
      {
        id: 'suffixes',
        slot: 'data',
        label: 'Create every suffix',
        value: 'A repeated substring is a common prefix of two suffixes.',
        detail: 'banana gives banana, anana, nana, ana, na, a.',
        code: 'n := len(str); suffixes := make([]string, n); for i := 0; i < n; i++ { suffixes[i] = str[i:] }',
        hotspot: 'Six hanging suffix ribbons',
        visual: 'Buffer cuts a ribbon at each starting position.',
        x: 18,
        y: 53,
      },
      {
        id: 'sort',
        slot: 'anchor',
        label: 'Sort and compare neighbors',
        value: 'Lexical neighbors with shared starts expose repeated prefixes.',
        detail: 'Sorted order: a, ana, anana, banana, na, nana; ana/anana share ana.',
        code: 'sort.Strings(suffixes); longest := ""; for i := 1; i < n; i++ { common := lcp(suffixes[i-1], suffixes[i]); if len(common) > len(longest) { longest = common } }',
        hotspot: 'Adjacent overlap caliper',
        visual: 'Buffer aligns ana against anana.',
        x: 50,
        y: 53,
      },
      {
        id: 'best',
        slot: 'turn',
        label: 'Retain the longest overlap',
        value: 'A new overlap replaces best only when longer.',
        detail: 'Return ana; it occurs starting at indices 1 and 3.',
        code: 'return longest',
        hotspot: 'Three-letter target ribbon',
        visual: 'Buffer places ana in the final tray.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a tile-weaver gallery with six banana suffix ribbons hanging in alphabetical order and adjacent brass overlap calipers that find the shared three-letter prefix ana',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'the same ana ribbon overlaps itself inside banana, yet two neighboring sorted suffixes expose that repetition without comparing every pair',
      means:
        "Sort all suffixes, compare each adjacent pair's common prefix, and keep the longest; any repeated substring begins two suffixes that become neighbors within its shared-prefix group.",
    },
  }),
  'binary-search-recursive': depthRoom({
    roomId: 'binary-search-recursive-depth-v3-2026-10-27',
    canonicalName: 'Recursive Binary Search',
    domain: 'Binary search · recursive halving',
    imagePath: '/assets/memory-scene-previews/binary-search-recursive-depth-v6-2026-10-29.png',
    turn: 'Tya passes [0,5] to [3,5] to [3,3], and the innermost helper returns index 3 for jar 5.',
    performer: 'tya',
    mode: 'recursive inclusive binary search',
    action: 'Tya checks one midpoint and passes only the viable half-shelf to the next helper.',
    stages: [
      {
        id: 'bounds',
        slot: 'data',
        label: 'Start with full inclusive range',
        value: 'The first helper owns indices 0 through 5.',
        detail: 'At mid 2, jar 3 is lower than target 5.',
        code: 'lo,hi:=0,len(nums)-1; mid:=lo+(hi-lo)/2',
        hotspot: 'Full six-jar shelf',
        visual: 'Tya braces the frame around all jars.',
        x: 18,
        y: 53,
      },
      {
        id: 'halve',
        slot: 'anchor',
        label: 'Recurse into one viable half',
        value: 'The midpoint comparison discards an impossible half.',
        detail: 'rec(0,5)→rec(3,5) at mid 4 value 9→rec(3,3).',
        code: 'if nums[mid]<target { return rec(mid+1,hi) }; if nums[mid]>target { return rec(lo,mid-1) }',
        hotspot: 'Nested half-shelf frames',
        visual: 'Tya slides the frame to 3..5, then 3..3.',
        x: 50,
        y: 53,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Return found or missing',
        value: 'A matching midpoint is its index in the original array.',
        detail: 'Jar 5 is at index 3; target 2 would reach lo>hi and return -1.',
        code: 'if lo>hi { return -1 }; if nums[mid]==target { return mid }',
        hotspot: 'Found index marker',
        visual: 'Tya hands index 3 back through the nested frames.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a sunlit linear pantry with six sorted numbered jars -1,0,3,5,9,12 and nested half-shelf frames passed from one Tya time echo to the next',
      who: 'canonical Tya with terracotta clay face, black embroidery-floss braids, dyed-linen tunic, and brass timing lanyards',
      impossible:
        'each helper sees only half the jars, yet the returned index still names the original full shelf',
      means:
        'At each recursive call compare the middle jar with the target, recurse only into the possible half, and return the found original index or -1 when lo>hi.',
    },
  }),
  'linked-list-cycle': depthRoom({
    roomId: 'linked-list-cycle-depth-v3-2026-10-27',
    canonicalName: 'Linked List Cycle',
    domain: 'Linked lists · cycle detection',
    imagePath: '/assets/memory-scene-previews/linked-list-cycle-link-v5-rug-2026-10-29.png',
    turn: 'Link advances the two pace markers until they share the -4 fob and returns true.',
    performer: 'link',
    mode: 'Floyd slow and fast cycle detection',
    action: 'Link moves one green marker one step and an orange marker two steps on each beat.',
    stages: [
      {
        id: 'start',
        slot: 'data',
        label: 'Start both markers at head',
        value: 'The markers track node identity, not printed values.',
        detail: 'The sample links 3→2→0→-4→2.',
        code: 'slow,fast:=head,head',
        hotspot: 'Brass return link',
        visual: 'Link places both markers on fob 3.',
        x: 18,
        y: 53,
      },
      {
        id: 'pace',
        slot: 'anchor',
        label: 'Advance at different speeds',
        value: 'The fast marker gains one link per beat in a loop.',
        detail: 'Beat 1 slow 2/fast 0; beat 2 slow 0/fast 2; beat 3 both -4.',
        code: 'for fast!=nil && fast.Next!=nil { slow=slow.Next; fast=fast.Next.Next; if slow==fast { return true } }',
        hotspot: 'Two pace markers',
        visual: 'Link moves green one link and orange two.',
        x: 50,
        y: 53,
      },
      {
        id: 'decide',
        slot: 'turn',
        label: 'Distinguish meeting from nil',
        value: 'Meeting means a cycle; a nil fast pointer means a straight chain.',
        detail: 'The looped chain returns true; 1→2→3→4→nil returns false.',
        code: 'return false',
        hotspot: 'Shared -4 fob',
        visual: 'Link points to the two markers meeting at -4.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a cedar workshop necklace of four physical fobs 3→2→0→-4, where the last brass link curves back to the same 2 fob, plus two distinct pace markers',
      who: 'canonical Link with hand-carved cedarwood head, leather vest, and working brass plumb-bob',
      impossible:
        'the chain looks finite when counted by fobs but walking its links never reaches an end; the faster marker must lap the slower one',
      means:
        'Move slow one link and fast two links; if they meet at the same node, a cycle exists; if fast reaches nil, no cycle exists.',
    },
  }),
};
