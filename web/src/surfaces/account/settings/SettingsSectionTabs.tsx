import { Fragment, type KeyboardEvent } from 'react';
import { InnerSideBarTitle } from '@linearbits/design/ui/InnerSideMenu';
import { cn } from '@/lib/utils/cn';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import { chromeText } from '@/shell/chromeUi';
import type { SettingsTab } from '@/store/workspace';
import type { SettingsSection } from './settingsSections';

export function SettingsSectionTabs({
  sections,
  active,
  panelId,
  tabId,
  onSelect,
}: {
  readonly sections: readonly SettingsSection[];
  readonly active: SettingsTab;
  readonly panelId: string;
  readonly tabId: (id: SettingsTab) => string;
  readonly onSelect: (id: SettingsTab) => void;
}) {
  const desktop = useMediaQuery('(min-width: 640px)');

  const handleKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const step = !desktop && rtl ? -1 : 1;
    let nextIndex: number;
    switch (event.key) {
      case desktop ? 'ArrowDown' : 'ArrowRight':
        nextIndex = (index + step + sections.length) % sections.length;
        break;
      case desktop ? 'ArrowUp' : 'ArrowLeft':
        nextIndex = (index - step + sections.length) % sections.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = sections.length - 1;
        break;
      default:
        return;
    }
    const next = sections[nextIndex];
    if (!next) return;
    event.preventDefault();
    onSelect(next.id);
    document.getElementById(tabId(next.id))?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Settings sections"
      aria-orientation={desktop ? 'vertical' : 'horizontal'}
      className="settings-dialog__tabs ws-scroll flex shrink-0 flex-wrap gap-1 overscroll-contain border-b border-border-default bg-surface-75 p-2 sm:w-48 sm:flex-col sm:flex-nowrap sm:gap-0.5 sm:overflow-auto sm:border-b-0 sm:border-e"
    >
      {sections.map(({ id, icon: Icon, label, group }, index) => (
        <Fragment key={id}>
          {group !== sections[index - 1]?.group && (
            <InnerSideBarTitle
              aria-hidden="true"
              className="hidden px-2.5 pb-0.5 pt-2 first:pt-1 sm:flex"
            >
              {group}
            </InnerSideBarTitle>
          )}
          <button
            id={tabId(id)}
            type="button"
            role="tab"
            aria-selected={active === id}
            aria-controls={panelId}
            tabIndex={active === id ? 0 : -1}
            onClick={() => onSelect(id)}
            onKeyDown={(event) => handleKey(event, index)}
            className={cn(
              chromeText.sm,
              'settings-dialog__tab relative flex min-h-7 shrink-0 items-center gap-2 rounded-[var(--studio-control,6px)] ps-2.5 pe-2 py-1 text-start font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11 sm:w-full',
              active === id
                ? 'bg-selection text-ink'
                : 'text-ink2 hover:bg-surface-200 hover:text-ink',
            )}
          >
            {active === id ? (
              <span
                aria-hidden="true"
                className="hidden sm:block absolute inset-y-1 start-0 w-0.5 rounded-full bg-accent"
              />
            ) : null}
            <Icon
              aria-hidden="true"
              className={cn('size-3.5 shrink-0', active === id ? 'text-accent' : 'text-ink3')}
            />
            <span className="whitespace-nowrap sm:whitespace-normal sm:[overflow-wrap:anywhere]">
              {label}
            </span>
          </button>
        </Fragment>
      ))}
    </div>
  );
}
