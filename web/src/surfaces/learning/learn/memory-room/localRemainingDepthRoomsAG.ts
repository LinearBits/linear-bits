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
  supportingCharacters?: DepthRoom['supportingCharacters'];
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

export const remainingDepthRoomsAG: Readonly<Record<string, DepthRoom>> = {
  'prep-streams-io-add-spaces-around-parentheses-in': depthRoom({
    roomId: 'prep-streams-io-spaces-around-parentheses-depth-v3-2026-10-27',
    canonicalName: 'Add Spaces Around Parentheses',
    domain: 'Streams & I/O',
    imagePath:
      '/assets/memory-scene-previews/prep-streams-io-spaces-around-parentheses-depth-v4-2026-10-29.png',
    turn: 'Buffer passes the ribbon through a spacer press and reveals x ( a b ).',
    performer: 'buffer',
    mode: 'single-pass builder with previous-space state',
    action: 'Buffer adds one felt spacer only when the output does not already end in one.',
    stages: [
      {
        id: 'source',
        slot: 'data',
        label: 'Read one byte at a time',
        value: 'Leading whitespace should not enter an empty output.',
        detail: 'The exact input is a leading space followed by x(a  b).',
        code: 'var out strings.Builder; prevSpace := true',
        hotspot: 'Input letter ribbon',
        visual: 'Buffer starts with no output spacer.',
        x: 18,
        y: 53,
      },
      {
        id: 'spacer',
        slot: 'anchor',
        label: 'Add only missing spaces',
        value: 'A space or bracket separator is emitted only when needed.',
        detail: "The second inner space is dropped; ')' adds one separator.",
        code: "if ch == '(' || ch == ')' { if !prevSpace { out.WriteByte(' ') }; out.WriteByte(ch); out.WriteByte(' '); prevSpace = true } else if ch == ' ' { if !prevSpace { out.WriteByte(' ') }; prevSpace = true } else { out.WriteByte(ch); prevSpace = false }",
        hotspot: 'Parenthesis separator press',
        visual: 'Buffer presses exactly one spacer by each bracket.',
        x: 50,
        y: 53,
      },
      {
        id: 'trim',
        slot: 'turn',
        label: 'Trim the ends',
        value: 'The last added bracket space must not trail the answer.',
        detail: 'Return x ( a b ) with nine characters.',
        code: 'return strings.TrimSpace(out.String())',
        hotspot: 'Finished output rail',
        visual: 'Buffer cuts the trailing felt spacer.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a tile-weaver gallery with a letter ribbon x(a  b), a parenthesis separator press, and one-space felt spacers on an output rail',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'the raw ribbon has a leading space and two adjacent inner spaces, yet the output has exactly one space around each bracket and between words',
      means:
        'Write one ordinary space only when the previous output character is not an ordinary space, add bracket tokens with separators, then trim leading and trailing ordinary spaces while preserving other whitespace.',
    },
  }),
  'prep-streams-io-binary-tree-in-order-iterator': depthRoom({
    roomId: 'prep-streams-io-binary-tree-inorder-iterator-depth-v3-2026-10-27',
    canonicalName: 'Binary Tree In-Order Iterator',
    domain: 'Streams & I/O',
    imagePath:
      '/assets/memory-scene-previews/prep-streams-io-binary-tree-inorder-iterator-depth-v5-link-2026-10-29.png',
    turn: 'Link opens doors 4,2,5,1,3 in order and the stair card stack empties.',
    performer: 'link',
    mode: 'lazy inorder iterator with ancestor stack',
    action:
      "Link follows a left stair spine, opens the top card, then follows a right doorway's left spine.",
    stages: [
      {
        id: 'spine',
        slot: 'data',
        label: 'Seed the left spine',
        value: 'The next inorder node is the leftmost not-yet-opened door.',
        detail: 'Starting at 1, push 1,2,4; top is 4.',
        code: 'for node := root; node != nil; node = node.left { it.stack = append(it.stack, node) }',
        hotspot: 'Left spiral stair',
        visual: 'Link descends from 1 to 2 to 4.',
        x: 18,
        y: 53,
      },
      {
        id: 'next',
        slot: 'anchor',
        label: 'Pop and explore right',
        value: "After visiting a node, its right subtree's leftmost door is next.",
        detail: 'Pop 4; then pop 2 and push 5.',
        code: 'node := it.stack[len(it.stack)-1]; it.stack = it.stack[:len(it.stack)-1]; val := node.val; for node = node.right; node != nil; node = node.left { it.stack = append(it.stack, node) }; return val',
        hotspot: 'Ancestor step cards',
        visual: 'Link opens 2 and places 5 on the card stack.',
        x: 50,
        y: 53,
      },
      {
        id: 'empty',
        slot: 'turn',
        label: 'Stop when stack empties',
        value: 'No cards means no unseen inorder doors remain.',
        detail: 'The calls yield 4,2,5,1,3, then hasNext=false.',
        code: 'return len(it.stack) > 0',
        hotspot: 'Final stair landing',
        visual: 'Link closes the empty card holder after 3.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a grand spiral stairwell with a five-door family tree: root 1, left 2 and right 3, children 4 and 5 below 2, plus a short stack of left-branch step cards',
      who: 'canonical Link with hand-carved cedarwood head, leather vest, and working brass plumb-bob',
      impossible:
        'the first door opened is 4 although the entrance is 1, and only a narrow stack of left ancestors is needed',
      means:
        "Push each left spine; next pops its top node, then pushes the left spine of that node's right subtree.",
    },
  }),
  'prep-streams-io-check-palindrome-in-stream': depthRoom({
    roomId: 'prep-streams-io-palindrome-in-stream-depth-v3-2026-10-27',
    canonicalName: 'Palindrome in a Stream',
    domain: 'Streams & I/O',
    imagePath:
      '/assets/memory-scene-previews/prep-streams-io-palindrome-in-stream-depth-v5-2026-10-29.png',
    turn: 'Buffer compares r/r, a/a, c/c; the brass pointers meet at e and the answer is true.',
    performer: 'buffer',
    mode: 'buffer stream then two-pointer mirror check',
    action:
      'Buffer catches letters on the rack and walks two pointers inward after the stream ends.',
    stages: [
      {
        id: 'collect',
        slot: 'data',
        label: 'Collect the stream',
        value: 'One-way arrival requires stored letters for later mirrored comparison.',
        detail: 'Seven calls buffer r,a,c,e,c,a,r.',
        code: 'ps.characters = append(ps.characters, ch)',
        hotspot: 'Letter intake belt',
        visual: 'Buffer fills seven felt slots in arrival order.',
        x: 18,
        y: 53,
      },
      {
        id: 'mirror',
        slot: 'anchor',
        label: 'Compare both ends',
        value: 'All mirrored pairs must match.',
        detail: 'Check indices 0/6 r=r, 1/5 a=a, 2/4 c=c.',
        code: 'for left, right := 0, len(ps.characters)-1; left < right; left, right = left+1, right-1 { if ps.characters[left] != ps.characters[right] { return false } }',
        hotspot: 'Brass mirror pointers',
        visual: 'Buffer moves the paired pointers inward.',
        x: 50,
        y: 53,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'Return after meeting',
        value: 'If no pair differed, the full stream is a palindrome.',
        detail: 'Pointers meet at e; return true.',
        code: 'return true',
        hotspot: 'Center letter e',
        visual: 'Buffer holds both pointers at the center tile.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a tile-weaver gallery with seven letter tiles arriving on a narrow belt, a felt buffer rack, and two brass fingertips that meet at the center e',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'letters arrive only from one end, but the final test must compare both ends of the complete seven-letter word',
      means:
        'Buffer the arriving letters, then compare mirrored positions from both ends, moving inward until they meet or differ.',
    },
  }),
  'prep-streams-io-clean-directories-recursively': depthRoom({
    roomId: 'prep-streams-io-clean-directories-recursively-depth-v3-2026-10-27',
    canonicalName: 'Clean Directories Recursively',
    domain: 'Streams & I/O',
    imagePath:
      '/assets/memory-scene-previews/prep-streams-io-clean-directories-recursively-depth-v4-2026-10-29.png',
    turn: 'Buffer removes b, then a, then d, while retaining c with note.txt and root r.',
    performer: 'buffer',
    mode: 'postorder recursive empty-directory cleanup',
    action: 'Buffer empties a child drawer before testing its parent drawer again.',
    stages: [
      {
        id: 'children',
        slot: 'data',
        label: 'Enter child directories',
        value: 'A parent may become empty after its children are cleaned.',
        detail: 'r has child folders a,c,d; a has b; c has note.txt.',
        code: 'entries, err := os.ReadDir(root); if err != nil { return err }; for _, e := range entries { if e.IsDir() { sub := filepath.Join(root, e.Name()); if err := cleanDirectoriesRecursively(sub); err != nil { return err } } }',
        hotspot: 'Directory drawer tree',
        visual: 'Buffer opens b before deciding about a.',
        x: 18,
        y: 53,
      },
      {
        id: 'postorder',
        slot: 'anchor',
        label: 'Re-read after descendants',
        value: 'Only postorder reveals newly empty parents.',
        detail: 'Remove b; re-read a as empty; remove a; remove d.',
        code: 'remaining, err := os.ReadDir(root); if err != nil { return err }; if len(remaining) == 0 { return os.Remove(root) }',
        hotspot: 'Empty drawer latch',
        visual: 'Buffer removes b and then slides out a.',
        x: 50,
        y: 53,
      },
      {
        id: 'retain',
        slot: 'turn',
        label: 'Keep nonempty ancestors',
        value: 'A file in c keeps c and root r.',
        detail: 'Remaining paths are r/, r/c/, r/c/note.txt.',
        code: 'return nil',
        hotspot: 'Surviving file cabinet',
        visual: 'Buffer leaves c and r intact beside the note.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a brass foundry filing cabinet shaped as a directory tree: r holds a/b empty, c/note.txt nonempty, and d empty, with removable empty drawer shells',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'a is initially nonempty because it contains b, but becomes empty only after its child b is removed',
      means:
        'Traverse directories in postorder, remove empty child directories, then re-read the parent and remove it only if now empty.',
    },
  }),
  'prep-streams-io-count-words-in-file': depthRoom({
    roomId: 'prep-streams-io-count-words-in-file-depth-v3-2026-10-27',
    canonicalName: 'Count Words in File',
    domain: 'Streams & I/O',
    imagePath:
      '/assets/memory-scene-previews/prep-streams-io-count-words-in-file-depth-v5-2026-10-29.png',
    turn: 'Buffer marks hi, cat, dog and the counter stops at 3.',
    performer: 'buffer',
    mode: 'streaming whitespace token scanner',
    supportingCharacters: [
      {
        id: 'destiny',
        role: 'support',
        mode: 'scanner error exit',
        action:
          'Destiny peeks from the separate brass hatch with scan error → 0,err while the clean sample returns three words.',
      },
    ],
    action:
      'Buffer advances a paper tape through a word scanner and clicks once for each emitted token.',
    stages: [
      {
        id: 'open',
        slot: 'data',
        label: 'Open buffered file scanner',
        value: 'Read a file without loading all contents at once.',
        detail: 'The 13-byte sample contains hi, tab, cat, newline, dog, trailing space.',
        code: 'f, err := os.Open(path); if err != nil { return 0, err }; defer f.Close(); scanner := bufio.NewScanner(f); scanner.Split(bufio.ScanWords)',
        hotspot: 'Paper tape feeder',
        visual: 'Buffer feeds the mixed-whitespace tape.',
        x: 18,
        y: 53,
      },
      {
        id: 'count',
        slot: 'anchor',
        label: 'Count emitted words',
        value: 'A token is counted only after the scanner recognizes non-whitespace text.',
        detail: 'Scanner yields hi, cat, dog: counts 1,2,3.',
        code: 'count := 0; for scanner.Scan() { count++ }',
        hotspot: 'Three-click counter',
        visual: 'Buffer clicks for each printed word tile.',
        x: 50,
        y: 53,
      },
      {
        id: 'finish',
        slot: 'turn',
        label: 'Ignore trailing separators',
        value: 'The final blank emits no fourth token.',
        detail: 'Return 3 with no scanner error.',
        code: 'return count, scanner.Err()',
        hotspot: 'Final count dial',
        visual: 'Buffer reads 3 after the trailing blank.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a brass typesetting workshop with a paper tape reading hi, tab, cat, newline, dog, trailing space, and a three-click word counter',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, wire spectacles, and grey BUFFERING cap',
      impossible:
        'spaces, tabs, and newlines all separate words, while a trailing blank makes no new word',
      means:
        'Scan whitespace-delimited tokens and increment only when ScanWords yields an actual word.',
    },
  }),
  'prep-streams-io-find-files-size-larger-than-5m': depthRoom({
    roomId: 'prep-streams-io-files-larger-than-5m-depth-v3-2026-10-27',
    canonicalName: 'Find Files Larger Than 5 MiB',
    domain: 'Streams & I/O',
    imagePath:
      '/assets/memory-scene-previews/prep-streams-io-files-larger-than-5m-depth-v4-2026-10-29.png',
    turn: 'Buffer passes 7,9,12 MiB files through the scale and arranges the three retained paths in lexical order.',
    performer: 'buffer',
    mode: 'recursive file walk, strict size filter, sorted output',
    action:
      'Buffer weighs each file against a strict five-MiB limit and files passing paths alphabetically.',
    stages: [
      {
        id: 'walk',
        slot: 'data',
        label: 'Visit every regular file',
        value: 'Nested song.wav must be reached inside music/.',
        detail: 'The root has cat.jpg, music/, music.zip, notes.txt, video.mp4.',
        code: 'const limit = 5 * 1024 * 1024; matches := []string{}',
        hotspot: 'Nested archive shelves',
        visual: 'Buffer opens the music folder to reach song.wav.',
        x: 18,
        y: 53,
      },
      {
        id: 'filter',
        slot: 'anchor',
        label: 'Keep only strict heavy files',
        value: 'Exactly 5 MiB does not meet a larger-than-5-MiB request.',
        detail: 'Keep 7,9,12; reject 3 and 5.',
        code: 'err := filepath.Walk(root, func(path string, info os.FileInfo, err error) error { if err != nil { return err }; if info.IsDir() { return nil }; if info.Size() > limit { matches = append(matches, path) }; return nil })',
        hotspot: 'Strict threshold scale',
        visual: 'Buffer lets notes.txt balance at the line without retaining it.',
        x: 50,
        y: 53,
      },
      {
        id: 'sort',
        slot: 'turn',
        label: 'Sort full paths',
        value: 'Return matches in deterministic lexical order.',
        detail: 'The order is music.zip, music/song.wav, video.mp4.',
        code: 'sort.Strings(matches); return matches, err',
        hotspot: 'Sorted path-card rail',
        visual: 'Buffer files the three surviving paths.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a brass foundry archive with root /r and paper file boxes cat.jpg 3 MiB, music/song.wav 7 MiB, music.zip 9 MiB, notes.txt 5 MiB, video.mp4 12 MiB, plus a strict five-MiB balance scale',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'the note file weighing exactly 5 MiB sits on the threshold but must stay out; only strictly heavier files pass',
      means:
        'Visit every file under the root, keep regular files with byte size strictly greater than 5*1024*1024, then sort their full paths.',
    },
  }),
  'prep-streams-io-find-kth-largest-in-stream': depthRoom({
    roomId: 'prep-streams-io-kth-largest-stream-depth-v3-2026-10-27',
    canonicalName: 'Find Kth Largest in Stream',
    domain: 'Streams & I/O',
    imagePath:
      '/assets/memory-scene-previews/prep-streams-io-kth-largest-stream-depth-v4-2026-10-29.png',
    turn: 'Buffer keeps three heap cups; the root sequence reads 4,5,5,8,8.',
    performer: 'buffer',
    mode: 'bounded min-heap of k largest stream values',
    action: 'Buffer admits each arriving weight and ejects the smallest if a fourth cup appears.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Seed a size-three min-heap',
        value: 'The heap retains only the three largest initial values.',
        detail: 'From [4,5,8,2], eject 2 and keep [4,5,8].',
        code: 'h := &kthHeap{}; for _, v := range nums { h.push(v); if len(h.vals) > k { h.popMin() } }',
        hotspot: 'Three permanent heap cups',
        visual: 'Buffer drops initial 2 out of the hopper.',
        x: 18,
        y: 53,
      },
      {
        id: 'admit',
        slot: 'anchor',
        label: 'Push and trim every new value',
        value: 'An extra fourth cup contains a candidate to discard.',
        detail: 'After add 3 root 4; after add 5 root 5.',
        code: 'h.push(v); if len(h.vals) > k { h.popMin() }',
        hotspot: 'Temporary fourth intake cup',
        visual: 'Buffer removes the smallest after each arrival.',
        x: 50,
        y: 53,
      },
      {
        id: 'root',
        slot: 'turn',
        label: 'Read the kth-largest root',
        value: 'The smallest retained top-k value is rank k.',
        detail: 'The add calls return [4,5,5,8,8].',
        code: 'return h.vals[0]',
        hotspot: 'Root value display',
        visual: 'Buffer points to the final root 8.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a brass clockwork heap hopper with exactly three permanent weight cups, a temporary fourth intake cup, and arriving number weights 3,5,10,9,4 after starting weights 4,5,8,2',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'the smallest of the three retained largest weights is exactly the third-largest of everything seen',
      means:
        'Keep a min-heap of only the k largest values seen; the heap root is the kth largest after each add.',
    },
  }),
  'prep-streams-io-rate-limiter-iterator': depthRoom({
    roomId: 'prep-streams-io-rate-limiter-iterator-depth-v3-2026-10-27',
    canonicalName: 'Rate Limiter Iterator',
    domain: 'Streams & I/O',
    imagePath:
      '/assets/memory-scene-previews/prep-streams-io-rate-limiter-iterator-depth-v5-tya-2026-10-29.png',
    turn: 'Tya releases 10 and 20 at t=0, 30 at t=1, then 40 and 50 at t=6 after the rest.',
    performer: 'tya',
    mode: 'token-bucket iterator with elapsed-time refill',
    action:
      'Tya reads the clock, refills up to two tokens, waits if empty, and spends one ticket per item.',
    stages: [
      {
        id: 'bucket',
        slot: 'data',
        label: 'Start at burst capacity',
        value: 'The first two items can leave immediately.',
        detail: 'At t=0, tokens=2, yield 10 then 20.',
        code: 'it := &rateLimiterIterator{source: source, rate: ratePerSec, burst: burst, tokens: burst, lastTime: time.Now()}',
        hotspot: 'Two-ticket bucket',
        visual: 'Tya spends both starting tickets at t=0.',
        x: 18,
        y: 53,
      },
      {
        id: 'refill',
        slot: 'anchor',
        label: 'Refill by elapsed time and cap',
        value: 'When empty, wait until one token accrues.',
        detail: 'Parcel 30 leaves at t=1; after five idle seconds, tokens cap at 2.',
        code: 'elapsed := now.Sub(it.lastTime).Seconds(); it.tokens += elapsed * it.rate; if it.tokens > it.burst { it.tokens = it.burst }; it.lastTime = now',
        hotspot: 'Clock pendulum and refill chute',
        visual: 'Tya waits one second, then refills after the rest.',
        x: 50,
        y: 53,
      },
      {
        id: 'yield',
        slot: 'turn',
        label: 'Spend one token per item',
        value:
          'The iterator preserves underlying order and consumes at most burst available tokens.',
        detail: 'At t=6, yield 40 and 50; hasNext then becomes false.',
        code: 'for { it.refill(); if it.tokens >= 1 { it.tokens--; val := it.source[it.index]; it.index++; return val, true }; time.Sleep(time.Millisecond * 10) }',
        hotspot: 'Final parcel gate',
        visual: 'Tya releases the last two parcels together at t=6.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a skyway relay workshop with five numbered parcels 10,20,30,40,50, a brass token bucket holding two tickets, and a clock pendulum that replenishes one token per second',
      who: 'canonical Tya with terracotta clay face, black embroidery-floss braids, dyed-linen tunic, and brass timing lanyards',
      impossible:
        "two parcels leave at time zero, the third waits until one second, but a five-second rest refills only the bucket's two-token capacity",
      means:
        'Refill tokens from elapsed time capped at burst capacity; next waits until at least one token, spends one, and then yields exactly one underlying item.',
    },
  }),
  'prep-streams-io-reverse-content-of-file-in-place': depthRoom({
    roomId: 'prep-streams-io-reverse-file-in-place-depth-v3-2026-10-27',
    canonicalName: 'Reverse Content of File in Place',
    domain: 'Streams & I/O',
    imagePath:
      '/assets/memory-scene-previews/prep-streams-io-reverse-file-in-place-depth-v4-2026-10-29.png',
    turn: 'Buffer makes four opposite-end swaps and the same file sleeve now reads desserts.',
    performer: 'buffer',
    mode: 'two-pointer symmetric byte swaps',
    action: 'Buffer clips opposite letters, exchanges them, and advances the clips inward.',
    stages: [
      {
        id: 'read',
        slot: 'data',
        label: 'Read the file bytes',
        value: 'The example is eight ASCII bytes, so four swaps suffice.',
        detail: 'stressed has 8 bytes; left=0 and right=7.',
        code: 'data, err := os.ReadFile(path); if err != nil { return err }',
        hotspot: 'Pinned source strip',
        visual: 'Buffer sets clips at s and d.',
        x: 18,
        y: 53,
      },
      {
        id: 'swap',
        slot: 'anchor',
        label: 'Exchange symmetric bytes',
        value: 'A swap preserves both original byte values.',
        detail: 'After four swaps, stressed becomes desserts.',
        code: 'for i, j := 0, len(data)-1; i < j; i, j = i+1, j-1 { data[i], data[j] = data[j], data[i] }',
        hotspot: 'Opposite-end brass clips',
        visual: 'Buffer moves both clips inward after each exchange.',
        x: 50,
        y: 53,
      },
      {
        id: 'write',
        slot: 'turn',
        label: 'Write back to the same file',
        value: "The reversed bytes replace that file's previous contents.",
        detail: 'The same file now reads desserts.',
        code: 'return os.WriteFile(path, data, 0644)',
        hotspot: 'Original file sleeve',
        visual: 'Buffer returns the reversed strip to its sleeve.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a brass typesetting workshop with an eight-letter paper strip stressed pinned at both ends, two movable brass clips, and a writable file sleeve',
      who: 'canonical Buffer with green clay face, carved walnut-shell carapace, riveted brass braces, wire spectacles, and wool cap',
      impossible:
        'copying the far letter over the near one would destroy data, but exchanging both end letters preserves all eight while the word reverses',
      means:
        'Swap symmetric byte positions i and j while i<j, moving both inward, then write the reversed byte buffer back to the same file.',
    },
  }),
};
