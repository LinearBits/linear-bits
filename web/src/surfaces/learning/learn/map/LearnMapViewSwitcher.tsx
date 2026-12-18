import { Compass, GitFork, GraduationCap } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export type MapRootView = 'courses' | 'roadmap' | 'flowchart';

export function readMapRootView(): MapRootView {
  if (typeof location === 'undefined') return 'courses';
  const raw = new URLSearchParams(location.search).get('view');
  if (raw === 'roadmap' || raw === 'flowchart') return raw;
  return 'courses';
}

const TABS = [
  { id: 'courses', label: 'Courses', icon: GraduationCap },
  { id: 'roadmap', label: 'Skill Roadmap', icon: Compass },
  { id: 'flowchart', label: 'Pattern Flowchart', icon: GitFork },
] as const;

export function LearnMapViewSwitcher({
  value,
  onChange,
}: {
  value: MapRootView;
  onChange: (next: MapRootView) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Course map view"
      className="inline-flex items-center gap-0.5 rounded-lg border border-edge bg-panel2 p-0.5"
    >
      {TABS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          data-testid={`map-view-tab-${id}`}
          onClick={() => onChange(id)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition',
            value === id ? 'bg-panel text-ink shadow-sm' : 'text-ink3 hover:text-ink',
          )}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
