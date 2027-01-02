export interface CheatSheetProblemEntry {
  readonly id: string;
  readonly title: string;
  readonly pattern: string;
  readonly difficulty?: string;
  readonly confidence?: 'solid' | 'shaky' | 'revisit' | 'tricky-edge';
  readonly gotcha?: string;
  readonly note?: string;
  readonly bookmarked?: boolean;
}

export interface CheatSheetCompileInput {
  readonly learnerLabel?: string;
  readonly targetCompany?: string;
  readonly readinessScore: number;
  readonly weakPatterns: readonly string[];
  readonly entries: readonly CheatSheetProblemEntry[];
  readonly generatedAtIso?: string;
}

const CONFIDENCE_BADGE: Record<NonNullable<CheatSheetProblemEntry['confidence']>, string> = {
  'tricky-edge': '[TRICKY EDGE]',
  revisit: '[REVISIT]',
  shaky: '[SHAKY]',
  solid: '[SOLID]',
};

const PRIORITY_ORDER: Record<string, number> = {
  'tricky-edge': 0,
  revisit: 1,
  shaky: 2,
  solid: 3,
};

/**
 * Compiles a clean, pattern-grouped Markdown Interview-Day Cheat Sheet from
 * the learner's own notes, gotchas, bookmarks, weak patterns, and confidence flags.
 */
export function compileInterviewCheatSheet(input: CheatSheetCompileInput): string {
  const dateStr = (input.generatedAtIso ?? new Date().toISOString()).slice(0, 10);
  const heading = input.targetCompany?.trim()
    ? `# Interview-Day Cheat Sheet — ${input.targetCompany.trim()}`
    : '# LinearBits Interview-Day Cheat Sheet';

  const lines: string[] = [
    heading,
    `Generated: ${dateStr} · Readiness: ${Math.round(input.readinessScore)}/100`,
    '',
  ];

  if (input.weakPatterns.length > 0) {
    lines.push('## Priority Weak Patterns to Warm Up');
    for (const pattern of input.weakPatterns.slice(0, 6)) {
      lines.push(`- ${pattern}`);
    }
    lines.push('');
  }

  // Flagged "Must-Watch Gotchas" section at top for quick morning-of scan
  const priorityWatch = input.entries
    .filter(
      (entry) =>
        entry.confidence === 'tricky-edge' ||
        entry.confidence === 'revisit' ||
        entry.confidence === 'shaky' ||
        Boolean(entry.gotcha?.trim()),
    )
    .sort((a, b) => {
      const pa = a.confidence ? (PRIORITY_ORDER[a.confidence] ?? 4) : 4;
      const pb = b.confidence ? (PRIORITY_ORDER[b.confidence] ?? 4) : 4;
      return pa - pb || a.title.localeCompare(b.title);
    });

  if (priorityWatch.length > 0) {
    lines.push('## High-Alert Gotchas & Revisit Queue');
    for (const entry of priorityWatch) {
      const flag = entry.confidence ? `${CONFIDENCE_BADGE[entry.confidence]} ` : '';
      const diff = entry.difficulty ? ` (${entry.difficulty})` : '';
      const gotcha = entry.gotcha?.trim() ? ` — **Gotcha:** ${entry.gotcha.trim()}` : '';
      lines.push(`- ${flag}**${entry.title}**${diff} _[${entry.pattern}]_${gotcha}`);
    }
    lines.push('');
  }

  // Group all entries with notes, gotchas, or bookmarks by algorithmic pattern
  const grouped = new Map<string, CheatSheetProblemEntry[]>();
  for (const entry of input.entries) {
    const hasContent =
      Boolean(entry.note?.trim()) ||
      Boolean(entry.gotcha?.trim()) ||
      Boolean(entry.bookmarked) ||
      Boolean(entry.confidence);
    if (!hasContent) continue;
    const key = entry.pattern.trim() || 'General Patterns';
    const list = grouped.get(key) ?? [];
    list.push(entry);
    grouped.set(key, list);
  }

  if (grouped.size === 0) {
    lines.push(
      '## Pattern Notes',
      '_No personal notes, gotchas, or flagged problems yet. Bookmark problems or add a 1-line gotcha cue in Studio to populate your cheat sheet._',
      '',
    );
  } else {
    lines.push('## Notes by Algorithm Pattern');
    const sortedGroups = [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b));
    for (const [pattern, items] of sortedGroups) {
      lines.push('', `### ${pattern}`);
      const sortedItems = [...items].sort((a, b) => a.title.localeCompare(b.title));
      for (const item of sortedItems) {
        const metaParts: string[] = [];
        if (item.difficulty) metaParts.push(item.difficulty);
        if (item.confidence) metaParts.push(CONFIDENCE_BADGE[item.confidence]);
        if (item.bookmarked) metaParts.push('Bookmarked');
        const meta = metaParts.length > 0 ? ` (${metaParts.join(' · ')})` : '';
        lines.push(`- **${item.title}**${meta}`);
        if (item.gotcha?.trim()) {
          lines.push(`  - Gotcha: ${item.gotcha.trim()}`);
        }
        if (item.note?.trim()) {
          const singleLine = item.note.trim().replace(/\s+/g, ' ');
          const clipped = singleLine.length > 260 ? `${singleLine.slice(0, 257)}…` : singleLine;
          lines.push(`  - Note: ${clipped}`);
        }
      }
    }
    lines.push('');
  }

  lines.push(
    '## Quick Constraint-to-Complexity Reference',
    '- `n <= 20` -> `O(2^n)` / `O(n!)` (Backtracking, Bitmask DP)',
    '- `n <= 500` -> `O(n^3)` (Interval DP, Floyd-Warshall)',
    '- `n <= 5,000` -> `O(n^2)` (2D DP, All-Pairs)',
    '- `n <= 10^5` -> `O(n log n)` or `O(n)` (Sliding Window, Two Pointers, Heap, Prefix Sum)',
    '- `n <= 10^9` -> `O(log n)` or `O(sqrt(n))` (Binary Search on Answer, Math)',
  );

  return lines.join('\n');
}
