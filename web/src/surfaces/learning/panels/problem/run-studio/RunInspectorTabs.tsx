import type { KeyboardEvent, ReactNode } from 'react';
import { BotIcon, BugIcon, TerminalSquareIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

/** Which inspector the console's output half is showing. */
export type RunConsoleTab = 'result' | 'debug' | 'coach';

export interface RunInspectorTab {
  id: RunConsoleTab;
  label: string;
  icon: ReactNode;
}

const TABS: readonly RunInspectorTab[] = [
  { id: 'result', label: 'Result', icon: <TerminalSquareIcon aria-hidden /> },
  { id: 'debug', label: 'Debug', icon: <BugIcon aria-hidden /> },
  { id: 'coach', label: 'Coach', icon: <BotIcon aria-hidden /> },
];

export function inspectorTabs(options: {
  debugAvailable: boolean;
  coachAvailable: boolean;
}): RunInspectorTab[] {
  return TABS.filter(
    (tab) =>
      tab.id === 'result' || (tab.id === 'debug' ? options.debugAvailable : options.coachAvailable),
  );
}

export function RunInspectorTabs({
  tabs,
  active,
  onSelect,
}: {
  tabs: readonly RunInspectorTab[];
  active: RunConsoleTab;
  onSelect: (tab: RunConsoleTab) => void;
}) {
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const at = tabs.findIndex((tab) => tab.id === active);
    const to =
      event.key === 'ArrowRight'
        ? at + 1
        : event.key === 'ArrowLeft'
          ? at - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : null;
    if (to === null) return;
    event.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    if (!next) return;
    onSelect(next.id);
    event.currentTarget.parentElement
      ?.querySelector<HTMLElement>(`[data-console-tab="${next.id}"]`)
      ?.focus();
  };

  return (
    <div className="tal-run__console-tabs" role="tablist" aria-label="Run inspector">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`run-console-tab-${tab.id}`}
          aria-selected={active === tab.id}
          aria-controls={`run-console-panel-${tab.id}`}
          tabIndex={active === tab.id ? 0 : -1}
          data-console-tab={tab.id}
          className={cn(
            'tal-run__console-tab',
            active === tab.id && 'tal-run__console-tab--active',
          )}
          onClick={() => onSelect(tab.id)}
          onKeyDown={onKeyDown}
        >
          {tab.icon}
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  );
}
