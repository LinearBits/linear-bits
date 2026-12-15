import { memo, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Check, Lock } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { StarRating } from './shared';
import type { DojoNavLevel } from './dojoNav';

function LevelRow({
  level,
  active,
  onSelect,
  tabId,
  panelId,
}: {
  level: DojoNavLevel;
  active: boolean;
  onSelect: () => void;
  tabId: string;
  panelId: string;
}) {
  return (
    <li>
      <Tooltip
        label={level.unlocked ? '' : 'Locked — clear the previous level first'}
        className="w-full"
      >
        <button
          type="button"
          id={tabId}
          role="tab"
          aria-selected={active}
          aria-controls={panelId}
          tabIndex={active ? 0 : -1}
          disabled={!level.unlocked}
          onClick={onSelect}
          aria-label={
            level.unlocked ? undefined : `${level.title} — locked, clear the previous level first`
          }
          className={cn(
            'dojo-frame__level-tab flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[length:var(--dojo-fs-body,0.9375rem)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1 focus-visible:ring-offset-bg',
            active
              ? 'bg-accentbg font-medium text-ink ring-1 ring-accent/25'
              : 'text-ink2 hover:bg-panel2 hover:text-ink',
            !level.unlocked && 'cursor-not-allowed opacity-50 hover:bg-transparent',
          )}
        >
          <span className="grid h-6 w-6 shrink-0 place-items-center">
            {!level.unlocked ? (
              <Lock className="h-4 w-4" aria-hidden />
            ) : level.completed ? (
              <Check className="h-[1.125rem] w-[1.125rem] text-good" aria-hidden />
            ) : (
              <span className="text-[length:var(--dojo-fs-meta,0.8125rem)] font-semibold tabular-nums text-ink3">
                {level.index + 1}
              </span>
            )}
          </span>
          <span className="min-w-0 flex-1 truncate">{level.title}</span>
          {level.completed ? <StarRating stars={level.stars} className="shrink-0" /> : null}
        </button>
      </Tooltip>
    </li>
  );
}

/** Level list, grouped by chapter when the game provides chapter labels. */
export const DojoLevelList = memo(function DojoLevelList({
  levels,
  activeLevelId,
  onSelectLevel,
  levelsId,
  panelId,
}: {
  levels: DojoNavLevel[];
  activeLevelId: string;
  onSelectLevel: (id: string) => void;
  /** Id prefix for each level tab, which the frame's tab panel is labelled by. */
  levelsId: string;
  panelId: string;
}) {
  const grouped = levels.some((l) => l.chapter);
  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || target.getAttribute('role') !== 'tab') return;
    const tabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'),
    );
    const index = tabs.indexOf(target);
    if (index < 0 || tabs.length === 0) return;
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? tabs.length - 1
          : (index + (event.key === 'ArrowDown' ? 1 : -1) + tabs.length) % tabs.length;
    event.preventDefault();
    event.stopPropagation();
    tabs[nextIndex]?.focus();
  };

  if (!grouped) {
    return (
      <ul
        className="flex flex-col gap-1"
        role="tablist"
        aria-label="Levels"
        onKeyDown={onTabKeyDown}
      >
        {levels.map((level) => (
          <LevelRow
            key={level.id}
            level={level}
            active={level.id === activeLevelId}
            onSelect={() => onSelectLevel(level.id)}
            tabId={`${levelsId}-tab-${level.index}`}
            panelId={panelId}
          />
        ))}
      </ul>
    );
  }

  const chapters: { name: string; levels: DojoNavLevel[] }[] = [];
  for (const level of levels) {
    const name = level.chapter ?? '';
    const last = chapters[chapters.length - 1];
    if (last && last.name === name) last.levels.push(level);
    else chapters.push({ name, levels: [level] });
  }

  return (
    <div
      className="flex flex-col gap-2.5"
      role="tablist"
      aria-label="Levels"
      onKeyDown={onTabKeyDown}
    >
      {chapters.map((chapter, ci) => (
        <div key={`${chapter.name}-${ci}`}>
          <p className="mb-1.5 px-2.5 text-[length:var(--dojo-fs-eyebrow,0.75rem)] font-bold uppercase tracking-wide text-ink3">
            {chapter.name}
          </p>
          <ul className="flex flex-col gap-1">
            {chapter.levels.map((level) => (
              <LevelRow
                key={level.id}
                level={level}
                active={level.id === activeLevelId}
                onSelect={() => onSelectLevel(level.id)}
                tabId={`${levelsId}-tab-${level.index}`}
                panelId={panelId}
              />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
});
