import {
  CalculatorIcon,
  CompassIcon,
  FileSpreadsheetIcon,
  GitCompareArrowsIcon,
  GraduationCapIcon,
  LayersIcon,
  LayoutGridIcon,
  LayoutTemplateIcon,
  MessageSquareTextIcon,
  type LucideIcon,
} from 'lucide-react';
import { TECH_COMPARISONS } from '@linearbits/encyclopedia/comparisons';
import { CAREER_ROADMAPS } from '@linearbits/encyclopedia/roadmaps';
import { REFERENCE_STACKS } from '@linearbits/encyclopedia/stacks';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { rovingKeyDown } from '@/lib/utils/rovingFocus';

export type EncyclopediaHubMode =
  | 'browse'
  | 'prep'
  | 'questions'
  | 'compare'
  | 'stacks'
  | 'roadmaps'
  | 'capacity'
  | 'blueprint'
  | 'adr';

export function normalizeHubMode(raw: string | null): EncyclopediaHubMode {
  switch (raw) {
    case 'prep':
    case 'questions':
    case 'compare':
    case 'stacks':
    case 'roadmaps':
    case 'capacity':
    case 'blueprint':
    case 'adr':
      return raw;
    default:
      return 'browse';
  }
}

export function TechHubModeBar({
  mode,
  questionCount,
  dueCount,
  onModeChange,
}: {
  mode: EncyclopediaHubMode;
  questionCount?: number | undefined;
  /** Questions whose review is due, across every topic. */
  dueCount: number;
  onModeChange: (next: EncyclopediaHubMode) => void;
}) {
  const tabs: { id: EncyclopediaHubMode; label: string; icon: LucideIcon }[] = [
    { id: 'browse', label: 'Topics', icon: LayoutGridIcon },
    {
      id: 'prep',
      label: dueCount > 0 ? `Interview prep (${dueCount} due)` : 'Interview prep',
      icon: GraduationCapIcon,
    },
    {
      id: 'questions',
      label: questionCount ? `Interview Bank (${questionCount})` : 'Interview Bank',
      icon: MessageSquareTextIcon,
    },
    { id: 'compare', label: `Compare (${TECH_COMPARISONS.length})`, icon: GitCompareArrowsIcon },
    { id: 'stacks', label: `Stacks (${REFERENCE_STACKS.length})`, icon: LayersIcon },
    { id: 'roadmaps', label: `Roadmaps (${CAREER_ROADMAPS.length})`, icon: CompassIcon },
    { id: 'capacity', label: 'Capacity Math', icon: CalculatorIcon },
    { id: 'blueprint', label: 'Design Blueprint', icon: LayoutTemplateIcon },
    { id: 'adr', label: 'ADR', icon: FileSpreadsheetIcon },
  ];

  return (
    <div
      className="tech-mode-bar mb-4 flex flex-wrap items-center gap-1 border-b border-edge pb-2.5"
      role="tablist"
      aria-label="Encyclopedia tools"
      {...tourAnchor(TOUR_ANCHORS.techModes)}
      onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = mode === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onModeChange(tab.id)}
            className={`tech-mode-tab ${active ? 'is-active' : ''}`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden />
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
