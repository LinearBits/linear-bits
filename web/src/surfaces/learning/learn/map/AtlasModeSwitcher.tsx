import { CompassIcon, GitBranchIcon, MapIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { DSA_ROADMAP_ID, PATTERN_FLOWCHART_ID } from './CatalogGraph';

export interface AtlasModeSwitcherProps {
  readonly selectedId: string;
  readonly onSelect: (id: string) => void;
}

/**
 * Prominent 3-mode switcher at the top of `/learn/map` so learners immediately
 * discover the DSA Skill Roadmap and Pattern Decision Flowchart alongside Courses.
 */
export function AtlasModeSwitcher({ selectedId, onSelect }: AtlasModeSwitcherProps) {
  const mode =
    selectedId === DSA_ROADMAP_ID
      ? 'roadmap'
      : selectedId === PATTERN_FLOWCHART_ID
        ? 'flowchart'
        : 'courses';

  return (
    <div
      role="tablist"
      aria-label="Course Map view"
      data-testid="atlas-mode-switcher"
      className="inline-flex items-center gap-0.5 rounded-lg border border-edge bg-panel/95 p-0.5 shadow-xs"
    >
      {(
        [
          { id: 'courses', target: '', label: 'Courses', icon: MapIcon },
          { id: 'roadmap', target: DSA_ROADMAP_ID, label: 'DSA Roadmap', icon: CompassIcon },
          {
            id: 'flowchart',
            target: PATTERN_FLOWCHART_ID,
            label: 'Pattern Flowchart',
            icon: GitBranchIcon,
          },
        ] as const
      ).map((item) => {
        const Icon = item.icon;
        const active = mode === item.id;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            tabIndex={active ? 0 : -1}
            aria-selected={active}
            onClick={() => onSelect(item.target)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              active
                ? 'bg-accent-bg text-accent font-semibold'
                : 'text-ink2 hover:bg-panel2 hover:text-ink',
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
