const TINT_CLASS = {
  emerald: 'lbx-chip lbx-chip--emerald',
  sky: 'lbx-chip lbx-chip--sky',
  violet: 'lbx-chip lbx-chip--violet',
  amber: 'lbx-chip lbx-chip--amber',
  coral: 'lbx-chip lbx-chip--coral',
} as const;

interface PatternChip {
  readonly name: string;
  readonly badge: string;
  readonly tint: keyof typeof TINT_CLASS;
}

const ROWS: readonly (readonly PatternChip[])[] = [
  [
    { name: 'Two Pointers', badge: 'O(n)', tint: 'emerald' },
    { name: 'Sliding Window', badge: 'O(n)', tint: 'sky' },
    { name: 'Binary Search', badge: 'O(log n)', tint: 'violet' },
    { name: 'Hash Map', badge: 'O(1)', tint: 'amber' },
    { name: 'Breadth-First Search', badge: 'O(V+E)', tint: 'coral' },
    { name: 'Depth-First Search', badge: 'O(V+E)', tint: 'emerald' },
    { name: 'Topological Sort', badge: 'O(V+E)', tint: 'sky' },
    { name: 'Dijkstra', badge: 'O(E log V)', tint: 'violet' },
    { name: 'Union-Find', badge: 'α(n)', tint: 'amber' },
  ],
  [
    { name: 'Dynamic Programming', badge: 'O(n²)', tint: 'coral' },
    { name: 'Backtracking', badge: 'O(2ⁿ)', tint: 'emerald' },
    { name: 'Heap · Top-K', badge: 'O(n log k)', tint: 'sky' },
    { name: 'Monotonic Stack', badge: 'O(n)', tint: 'violet' },
    { name: 'Prefix Sum', badge: 'O(n)', tint: 'amber' },
    { name: 'Trie', badge: 'O(L)', tint: 'coral' },
    { name: 'Merge Intervals', badge: 'O(n log n)', tint: 'emerald' },
    { name: 'Bit Manipulation', badge: 'O(1)', tint: 'sky' },
    { name: 'Segment Tree', badge: 'O(log n)', tint: 'violet' },
  ],
  [
    { name: 'Coding round', badge: '45 min', tint: 'emerald' },
    { name: 'System design', badge: '60 min', tint: 'sky' },
    { name: 'Behavioral · STAR', badge: '45 min', tint: 'violet' },
    { name: 'Full-stack debug', badge: '60 min', tint: 'amber' },
    { name: 'Architecture review', badge: '60 min', tint: 'coral' },
    { name: 'Live mock interview', badge: 'scorecard', tint: 'emerald' },
    { name: 'Company prep plan', badge: 'every round', tint: 'sky' },
    { name: 'Question bank', badge: 'by focus', tint: 'violet' },
    { name: 'Recall sprint', badge: 'day before', tint: 'amber' },
  ],
];

function ChipList({
  chips,
  hidden,
}: {
  readonly chips: readonly PatternChip[];
  readonly hidden?: boolean;
}) {
  return (
    <ul className="lbx-marquee__list" aria-hidden={hidden || undefined}>
      {chips.map((chip) => (
        <li key={chip.name} className={TINT_CLASS[chip.tint]}>
          <span className="lbx-chip__dot" aria-hidden="true" />
          <span className="lbx-chip__name">{chip.name}</span>
          <span className="lbx-chip__badge">{chip.badge}</span>
        </li>
      ))}
    </ul>
  );
}

export function PatternMarquee() {
  return (
    <div className="lbx-marquee" role="group" aria-label="Interview patterns and rounds covered">
      {ROWS.map((chips, index) => (
        <div
          key={index}
          className={
            index % 2 === 0 ? 'lbx-marquee__row' : 'lbx-marquee__row lbx-marquee__row--reverse'
          }
        >
          <div className="lbx-marquee__track">
            <ChipList chips={chips} />
            <ChipList chips={chips} hidden />
          </div>
        </div>
      ))}
    </div>
  );
}
