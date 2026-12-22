import { useMemo, useState } from 'react';
import { KeyboardIcon, SearchIcon } from 'lucide-react';
import { useBoardStore } from '@/surfaces/collaboration/board';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';

const SHORTCUTS: readonly { key: string; action: string; group: string }[] = [
  { key: '⌘ ]', action: 'Pin or collapse right side dock', group: 'View' },
  { key: 'Z', action: 'Fit entire canvas to view', group: 'View' },
  { key: 'C', action: 'Toggle focus canvas mode', group: 'View' },
  { key: 'Space', action: 'Play or pause replay / hold to pan', group: 'Navigation' },
  { key: '← / →', action: 'Step backward or forward', group: 'Navigation' },
  { key: 'A', action: 'Open Add Panel command menu', group: 'Edit' },
  { key: 'Delete', action: 'Remove selected panels or links', group: 'Edit' },
  { key: '⌘ Z', action: 'Undo last canvas edit', group: 'Edit' },
  { key: '⇧ ⌘ Z', action: 'Redo canvas edit', group: 'Edit' },
  { key: '⌘ ⇧ L', action: 'Open Collaboration Hub', group: 'Live' },
  { key: '/', action: 'Start cursor chat while live', group: 'Live' },
  { key: 'Esc', action: 'Dismiss active peek, popover, or follow', group: 'Live' },
];

export function RightSidebarShortcutsTab() {
  const [query, setQuery] = useState('');
  const collab = useCanvasCollabOptional();
  const stats = useBoardStore((s) => {
    const t = (s as { transform?: readonly [number, number, number] }).transform;
    const zoom = t && Number.isFinite(t[2]) && t[2] > 0 ? Math.round(t[2] * 100) : 100;
    const selected = s.nodes.reduce((n, node) => n + (node.selected ? 1 : 0), 0);
    return { nodes: s.nodes.length, edges: s.edges.length, selected, zoom };
  });

  const openComments = (collab?.comments ?? []).filter((c) => !c.resolved).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SHORTCUTS;
    return SHORTCUTS.filter(
      (s) =>
        s.action.toLowerCase().includes(q) ||
        s.key.toLowerCase().includes(q) ||
        s.group.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <div className="flex flex-col gap-2.5 px-[var(--hpad)]">
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Canvas health and stats">
        {[
          { label: 'Panels', value: String(stats.nodes) },
          { label: 'Links', value: String(stats.edges) },
          { label: 'Selected', value: String(stats.selected) },
          { label: 'Open comments', value: String(openComments) },
          { label: 'Zoom', value: `${stats.zoom}%` },
          { label: 'Sync', value: collab?.isCollaborating ? 'Live' : 'Local' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="flex items-baseline justify-between rounded border border-edge bg-panel2/40 px-2 py-1"
          >
            <span className={cn('text-ink3', chromeText.tight)}>{stat.label}</span>
            <span className={cn('font-mono font-semibold tabular-nums text-ink', chromeText.xs)}>
              {stat.value}
            </span>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-1.5">
        <div className={cn('flex items-center gap-1 font-medium text-ink2', chromeText.xs)}>
          <KeyboardIcon className="h-3 w-3" />
          Shortcuts
        </div>
        <div className="relative">
          <SearchIcon
            className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-ink3"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter shortcuts…"
            aria-label="Filter keyboard shortcuts"
            className={cn(
              'h-7 w-full border border-edge bg-panel pl-7 pr-2 text-ink outline-none placeholder:text-ink3 focus:border-accent',
              RADIUS_CTRL,
              chromeText.xs,
            )}
          />
        </div>
        <ul className="flex flex-col gap-0.5">
          {filtered.map((s) => (
            <li
              key={`${s.group}-${s.key}`}
              className="flex items-center justify-between gap-2 rounded px-1 py-1 hover:bg-panel2/60"
            >
              <span className={cn('min-w-0 truncate text-ink2', chromeText.xs)}>{s.action}</span>
              <kbd
                className={cn(
                  'shrink-0 rounded border border-edge bg-panel px-1.5 py-0.5 font-mono text-ink3',
                  chromeText.tight,
                )}
              >
                {s.key}
              </kbd>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
