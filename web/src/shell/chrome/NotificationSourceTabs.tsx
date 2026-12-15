import { useLayoutEffect, useRef } from 'react';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { cn } from '@/lib/utils/cn';
import type { NotificationSourceModule } from '@/platform/api/notificationsApi';

export function NotificationSourceTabs({
  options,
  value,
  onChange,
  panelId,
}: {
  options: readonly { key: NotificationSourceModule; label: string }[];
  value: NotificationSourceModule;
  onChange: (key: NotificationSourceModule) => void;
  panelId: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  const active = options.findIndex((option) => option.key === value);
  useLayoutEffect(() => {
    const strip = list.current;
    const tab = strip?.children[active];
    if (strip && tab && strip.scrollWidth > strip.clientWidth) {
      tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [active]);

  return (
    <div
      ref={list}
      role="tablist"
      aria-label="Filter notifications by module"
      className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto overscroll-x-contain"
    >
      {options.map((mod, index) => (
        <button
          key={mod.key}
          type="button"
          role="tab"
          aria-controls={panelId}
          aria-selected={index === active}
          tabIndex={index === Math.max(0, active) ? 0 : -1}
          onClick={() => onChange(mod.key)}
          onKeyDown={(event) => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
            let next: number;
            switch (event.key) {
              case 'ArrowRight':
                next = index + (rtl ? -1 : 1);
                break;
              case 'ArrowLeft':
                next = index + (rtl ? 1 : -1);
                break;
              case 'Home':
                next = 0;
                break;
              case 'End':
                next = options.length - 1;
                break;
              default:
                return;
            }
            event.preventDefault();
            const target = (next + options.length) % options.length;
            const option = options[target];
            const button = list.current?.children[target];
            if (!option || !(button instanceof HTMLButtonElement)) return;
            button.focus({ preventScroll: true });
            onChange(option.key);
          }}
          title={mod.label}
          className={cn(
            chromeText.tight,
            'max-w-full shrink-0 truncate rounded-md border px-2 py-1 font-medium transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11',
            index === active
              ? 'border-edge bg-panel text-ink shadow-xs'
              : 'border-transparent text-ink2 hover:bg-panel hover:text-ink',
          )}
        >
          {mod.label}
        </button>
      ))}
    </div>
  );
}
