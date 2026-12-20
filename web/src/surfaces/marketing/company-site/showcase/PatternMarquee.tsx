const TINT_CLASS = {
  emerald: 'lbx-chip lbx-chip--emerald',
  sky: 'lbx-chip lbx-chip--sky',
  violet: 'lbx-chip lbx-chip--violet',
  amber: 'lbx-chip lbx-chip--amber',
  coral: 'lbx-chip lbx-chip--coral',
} as const;

interface PatternChip {
  readonly name: string;
  readonly bigO: string;
  readonly tint: keyof typeof TINT_CLASS;
}

const ROWS: readonly (readonly PatternChip[])[] = [
  [
    { name: 'Two Pointers', bigO: 'O(n)', tint: 'emerald' },
    { name: 'Sliding Window', bigO: 'O(n)', tint: 'sky' },
    { name: 'Binary Search', bigO: 'O(log n)', tint: 'violet' },
    { name: 'Hash Map', bigO: 'O(1)', tint: 'amber' },
    { name: 'Breadth-First Search', bigO: 'O(V+E)', tint: 'coral' },
    { name: 'Depth-First Search', bigO: 'O(V+E)', tint: 'emerald' },
    { name: 'Topological Sort', bigO: 'O(V+E)', tint: 'sky' },
    { name: 'Dijkstra', bigO: 'O(E log V)', tint: 'violet' },
    { name: 'Union-Find', bigO: 'α(n)', tint: 'amber' },
  ],
  [
    { name: 'Dynamic Programming', bigO: 'O(n²)', tint: 'coral' },
    { name: 'Backtracking', bigO: 'O(2ⁿ)', tint: 'emerald' },
    { name: 'Heap · Top-K', bigO: 'O(n log k)', tint: 'sky' },
    { name: 'Monotonic Stack', bigO: 'O(n)', tint: 'violet' },
    { name: 'Prefix Sum', bigO: 'O(n)', tint: 'amber' },
    { name: 'Trie', bigO: 'O(L)', tint: 'coral' },
    { name: 'Merge Intervals', bigO: 'O(n log n)', tint: 'emerald' },
    { name: 'Bit Manipulation', bigO: 'O(1)', tint: 'sky' },
    { name: 'Segment Tree', bigO: 'O(log n)', tint: 'violet' },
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
          <span className="lbx-chip__big-o">{chip.bigO}</span>
        </li>
      ))}
    </ul>
  );
}

export function PatternMarquee() {
  return (
    <div className="lbx-marquee" role="group" aria-label="Interview patterns covered">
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
