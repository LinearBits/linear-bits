import { publicAppUrl } from '@linearbits/shared/api/config';

export const STARTER_APP_URL_TOKEN = '{{APP_URL}}';

export type ProductUpdateStarter = {
  id: string;
  label: string;
  badge: string;
  subject: string;
  body: string;
  bodyTemplate?: string;
  sortOrder?: number;
};

export function resolveStarterBody(template: string, appUrl = publicAppUrl()): string {
  const base = appUrl.trim().replace(/\/+$/, '');
  if (!base) return template;
  return template.replaceAll(STARTER_APP_URL_TOKEN, base);
}

type RawStarter = Omit<ProductUpdateStarter, 'body'> & { bodyTemplate: string };

const RAW_PRODUCT_UPDATE_STARTERS: readonly RawStarter[] = [
  {
    id: 'interview-canvas',
    label: 'Interview Canvas',
    badge: 'Whiteboard',
    subject: 'Practicing system design on a blank doc?',
    bodyTemplate: [
      'Hi there,',
      '',
      'Reading about system design is easy. Drawing a distributed architecture live while an interviewer probes your bottlenecks? **That is the hard part.**',
      '',
      'Most candidates struggle not because they lack the theory, but because they rarely practice sketching trade-offs and explaining them out loud in real time.',
      '',
      'LinearBits Interview Canvas lets you simulate the pressure of a real round:',
      '',
      '- **Draw live architecture diagrams** right in your browser with zero setup.',
      '- **Structure your walkthrough** using interview rubrics and prompts.',
      '- **Pair system design and coding** inside one focused workspace.',
      '',
      'Try the Interview Canvas:',
      `${STARTER_APP_URL_TOKEN}/interviews?utm_source=email&utm_medium=email&utm_campaign=product_update`,
      '',
      '— LinearBits',
    ].join('\n'),
  },
  {
    id: 'memory-rooms',
    label: 'Memory Rooms',
    badge: 'Recall',
    subject: 'Why you blank on problems you solved last month',
    bodyTemplate: [
      'Hi there,',
      '',
      'You solved dozens of problems last month. Then an interviewer tweaks two sentences in the prompt — and **your mind goes completely blank.**',
      '',
      'That happens when you memorize code line-by-line instead of storing the **physical invariant** that makes the algorithm work.',
      '',
      'LinearBits Memory Rooms turn core patterns into vivid scenes you walk through:',
      '',
      '- **See the visual paradox first** so you understand why brute force breaks.',
      '- **Anchor the invariant** instead of memorizing brittle boilerplate.',
      '- **Navigate Big O City** to see how every pattern connects on one map.',
      '',
      'Step into a Memory Room:',
      `${STARTER_APP_URL_TOKEN}/learn/memory?utm_source=email&utm_medium=email&utm_campaign=product_update`,
      '',
      '— LinearBits',
    ].join('\n'),
  },
  {
    id: 'visual-replay',
    label: 'Visual Replay',
    badge: 'Animation',
    subject: 'Stop tracing pointers in your head',
    bodyTemplate: [
      'Hi there,',
      '',
      'Staring at a wall of pointer swaps (`prev`, `curr`, `next`) and trying to simulate five loop iterations mentally? **One off-by-one slip breaks the whole solution.**',
      '',
      'LinearBits Visual Replay lets you scrub through algorithms **one frame at a time** — watching every pointer, heap sift, and sliding window move live:',
      '',
      '- **Catch boundary bugs immediately** on empty and single-node edge cases.',
      '- **Build clear complexity intuition** you can explain calmly to an interviewer.',
      '- **Code right below the replay** in your browser with zero setup.',
      '',
      'Step through Reverse Linked List:',
      `${STARTER_APP_URL_TOKEN}/learn/memory/rooms?utm_source=email&utm_medium=email&utm_campaign=product_update#p/reverse-linked-list`,
      '',
      '— LinearBits',
    ].join('\n'),
  },
  {
    id: 'blindspot-quiz',
    label: '5-Min Blindspot Quiz',
    badge: 'Dojo',
    subject: 'Find your interview blindspots in 5 minutes',
    bodyTemplate: [
      'Hi there,',
      '',
      'In a 45-minute coding interview, **spending 20 minutes on the wrong pattern is game over.**',
      '',
      'You do not need a three-hour study block to sharpen pattern recognition. **Problem Dojo** gives you fast diagnostic rounds that surface weak topics immediately:',
      '',
      '- **Spot exact pattern blindspots** instead of drilling topics you already know.',
      '- **Train rapid intuition** across sliding windows, heaps, trees, and graphs.',
      '- **Keep your momentum alive** in five focused minutes.',
      '',
      'Start a 5-minute Blindspot Quiz:',
      `${STARTER_APP_URL_TOKEN}/learn/dojo?utm_source=email&utm_medium=email&utm_campaign=product_update`,
      '',
      '— LinearBits',
    ].join('\n'),
  },
  {
    id: 'interview-sprint',
    label: '7-Day Sprint Playbook',
    badge: 'Prep Plans',
    subject: 'Interview coming up? Run this 4-stage drill',
    bodyTemplate: [
      'Hi there,',
      '',
      'When an interview hits your calendar, grinding random problems burns your best energy. Run this focused four-stage drill on LinearBits instead:',
      '',
      '1. **Diagnose blindspots** in Problem Dojo (5 minutes).',
      '2. **Lock in the invariant** with a Memory Room and Visual Replay (15 minutes).',
      '3. **Follow a structured Prep Plan** instead of guessing what to solve next.',
      '4. **Rehearse out loud** on the live Interview Canvas.',
      '',
      'Open your Prep Plan:',
      `${STARTER_APP_URL_TOKEN}/learn/plans?utm_source=email&utm_medium=email&utm_campaign=product_update`,
      '',
      '— LinearBits',
    ].join('\n'),
  },
  {
    id: 'memory-room-diorama',
    label: 'Memory Room Diorama',
    badge: 'Diorama',
    subject: 'Why Two Sum II clicks the second you see the brass clamps',
    bodyTemplate: [
      'Hi there,',
      '',
      'Most people memorize `left++` and `right--` for Two Sum II — and forget why it works the moment the prompt changes.',
      '',
      'Inside the **Two Sum II Memory Room**, the invariant is a physical workshop scene: two brass clamps closing inward along a sorted rail of numbered tiles. **Once the sum is too large, every smaller left partner with that right end is already dead.**',
      '',
      '- **Visual Paradox:** why checking every pair wastes `O(n²)` work on a sorted rail.',
      '- **Constraint Question:** what single move safely eliminates an entire row or column?',
      '- **Invariant Rule:** shrink from the side that can no longer reach the target.',
      '',
      'Walk into the Two Sum II Room:',
      `${STARTER_APP_URL_TOKEN}/learn/memory/rooms?utm_source=email&utm_medium=email&utm_campaign=product_update#p/two-sum-sorted`,
      '',
      '— Leo · The LinearBits team',
    ].join('\n'),
  },
  {
    id: 'pattern-similarity',
    label: 'Pattern Similarity Map',
    badge: 'Similarity',
    subject: 'Solve Two Sum II once — unlock 4 interview twins',
    bodyTemplate: [
      'Hi there,',
      '',
      'Interviewers love disguising the same pointer skeleton inside four different stories. If you study problems in isolation, **every disguise feels like a brand-new problem.**',
      '',
      'LinearBits **Code-to-Pattern** maps your solution directly to its structural twins:',
      '',
      '- **Container With Most Water** (`Shared code shape`) — same inward clamp, greedy min-height drop.',
      '- **Valid Palindrome** (`Same family`) — same opposing pointers checking mirror symmetry.',
      '- **3Sum** (`Same technique`) — fix one anchor, run the exact same sorted squeeze.',
      '- **Reverse Words in a String** (`Same family`) — twin cursors marching from both ends.',
      '',
      'Explore Code-to-Pattern:',
      `${STARTER_APP_URL_TOKEN}/learn/memory/code-to-pattern?utm_source=email&utm_medium=email&utm_campaign=product_update`,
      '',
      '— Dex · The LinearBits team',
    ].join('\n'),
  },
  {
    id: 'big-o-city-cast',
    label: 'Meet Big O City Cast',
    badge: 'Characters',
    subject: 'Meet the guides living inside Big O City',
    bodyTemplate: [
      'Hi there,',
      '',
      'Algorithms stick when they have a face, a workshop, and a physical rule you can picture under pressure.',
      '',
      'Every pattern on LinearBits lives inside **Big O City** with its own handcrafted guide:',
      '',
      '- **Leo & Buffer** — Two Pointers and Sliding Windows across sorted rails and expanding frames.',
      '- **Dex & Bitty** — Hash Maps, Bitwise tricks, and instant `O(1)` lookup cabinets.',
      '- **Bruno Uno & Gigabyte** — Recursive Trees, LCA climbs, and level-by-level BFS waves.',
      '- **Professor Quest & Tya** — Complexity Stairs and the Dynamic Programming ledger.',
      '',
      'Enter Big O City:',
      `${STARTER_APP_URL_TOKEN}/learn/memory?utm_source=email&utm_medium=email&utm_campaign=product_update`,
      '',
      '— The LinearBits team',
    ].join('\n'),
  },
  {
    id: 'career-suite',
    label: 'Linear Job & Careers',
    badge: 'Careers',
    subject: 'From coding prep to offers — in one place',
    bodyTemplate: [
      'Hi there,',
      '',
      'Solving problems is only half the search. Juggling scattered job boards, rewriting résumés in separate tabs, and guessing which patterns a team tests **drains your momentum.**',
      '',
      'LinearBits connects your technical practice straight to your next role:',
      '',
      '- **Discover matched engineering roles** with saved-search alerts in Linear Job.',
      '- **Tailor your applications** with built-in Resume Tooling.',
      '- **Drill the exact patterns** those roles test using Prep Plans and Interview Canvas.',
      '',
      'Explore Linear Job:',
      `${STARTER_APP_URL_TOKEN}/jobs?utm_source=email&utm_medium=email&utm_campaign=product_update`,
      '',
      '— LinearBits',
    ].join('\n'),
  },
];

/**
 * Built-in fallback starters matching the Postgres seed
 * (`20261221160000_admin_product_update_starters.sql`). Live starters from
 * `/api/admin/engagement/product-updates/starters` always take precedence.
 */
export const PRODUCT_UPDATE_STARTERS: readonly ProductUpdateStarter[] =
  RAW_PRODUCT_UPDATE_STARTERS.map((starter, index) => ({
    ...starter,
    sortOrder: (index + 1) * 10,
    body: resolveStarterBody(starter.bodyTemplate),
  }));
