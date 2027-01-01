import { useRef, type Dispatch, type KeyboardEvent, type SetStateAction } from 'react';
import {
  CrosshairIcon,
  LayoutIcon,
  PenToolIcon,
  ShieldIcon,
  ClockIcon,
} from 'lucide-react';
import type { ToolsTab } from './recordingTypes';

const DECK_TABS = [
  ['draw', PenToolIcon, 'Draw & Shapes'],
  ['optics', CrosshairIcon, 'Optics & Guides'],
  ['dom', ShieldIcon, 'DOM & Privacy'],
  ['boards', LayoutIcon, 'Boards & Stage'],
  ['timers', ClockIcon, 'Timers & Scenes'],
] as const;

export function RecordingDeckTabList({
  activeTab,
  setActiveTab,
}: {
  activeTab: ToolsTab;
  setActiveTab: Dispatch<SetStateAction<ToolsTab>>;
}) {
  const tabRefs = useRef<Partial<Record<ToolsTab, HTMLButtonElement | null>>>({});

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentId: ToolsTab) => {
    const currentIndex = DECK_TABS.findIndex(([id]) => id === currentId);
    if (currentIndex < 0) return;
    const isRtl =
      typeof window !== 'undefined' &&
      window.getComputedStyle(event.currentTarget).direction === 'rtl';
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + (isRtl ? -1 : 1) + DECK_TABS.length) % DECK_TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex + (isRtl ? 1 : -1) + DECK_TABS.length) % DECK_TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = DECK_TABS.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const nextId = DECK_TABS[nextIndex]?.[0];
    if (!nextId) return;
    setActiveTab(nextId);
    requestAnimationFrame(() => tabRefs.current[nextId]?.focus());
  };

  return (
    <div className="recording-tools-tabs" role="tablist" aria-label="Tool categories">
      {DECK_TABS.map(([id, Icon, label]) => {
        const isActive = activeTab === id;
        return (
          <button
            ref={(node) => {
              tabRefs.current[id] = node;
            }}
            tabIndex={isActive ? 0 : -1}
            key={id}
            id={`recording-tools-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={`recording-tools-panel-${id}`}
            className={`recording-tools-tab ${isActive ? 'is-active' : ''}`}
            onClick={() => setActiveTab(id)}
            onKeyDown={(event) => handleTabKeyDown(event, id)}
          >
            <Icon size={12} aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
